'use strict';

const $ = (id) => document.getElementById(id);
const video = $('video');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? 'vendor/' + path : prefix + path) },
});
const decode = (source) => ZXingWASM.readBarcodes(source, { formats: FORMATS, tryHarder: true, maxNumberOfSymbols: 1 });

let stream = null;
let current = null;           // product shown in the result card
let editing = null;           // barcode being registered or edited
let candidate = '', hits = 0; // a code must be read twice in a row
let lastCode = '', lastSeen = 0;

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 2200);
}

// ---------- camera ----------
async function startCamera() {
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    $('status').textContent = 'Camera blocked: open the app over https:// (or use “Read from a photo”).';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (err) {
    $('status').textContent = err.name === 'NotAllowedError'
      ? 'Camera permission refused. Allow it in your browser settings, then tap Start again.'
      : 'Could not open the camera (' + err.name + ').';
    return;
  }
  video.srcObject = stream;
  await video.play();
  $('start').hidden = true;
  $('status').textContent = 'Hold the barcode inside the frame.';
  const track = stream.getVideoTracks()[0];
  track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  $('torch').hidden = !track.getCapabilities?.().torch;
  scanLoop(stream);
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  $('start').hidden = false;
  $('torch').hidden = true;
}

let torchOn = false;
$('torch').onclick = () => {
  torchOn = !torchOn;
  stream?.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torchOn }] }).catch(() => toast('Light not available'));
};

async function scanLoop(mine) {
  let full = false;
  while (stream === mine) {
    const w = video.videoWidth, h = video.videoHeight;
    if (w && !editing) {
      // Alternate between the centre band (fast, sharp) and the whole frame.
      full = !full;
      const sw = full ? w : Math.round(w * 0.85), sh = full ? h : Math.round(h * 0.5);
      canvas.width = sw;
      canvas.height = sh;
      ctx.drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, sw, sh);
      try {
        const [hit] = await decode(ctx.getImageData(0, 0, sw, sh));
        if (hit && stream === mine && !editing) onFrame(normalise(hit.text, hit.format));
      } catch (err) {
        console.error(err);
        $('status').textContent = 'The barcode reader failed to load. Reload the page.';
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 80));
  }
}

function onFrame(code) {
  hits = code === candidate ? hits + 1 : 1;
  candidate = code;
  if (hits < 2) return;
  const now = Date.now();
  // Do not react again while the same item stays in front of the camera.
  const repeat = code === lastCode && now - lastSeen < 1500;
  lastCode = code;
  lastSeen = now;
  if (!repeat) lookup(code);
}

// ---------- lookup, register ----------
async function lookup(code) {
  if (!code) return;
  navigator.vibrate?.(60);
  const product = await db.get(code);
  if (product) showProduct(product);
  else openForm(code, null);
}

function showProduct(product) {
  current = product;
  editing = null;
  $('form').hidden = true;
  $('result').hidden = false;
  $('r-code').textContent = product.code;
  $('r-name').textContent = product.name;
  $('r-price').textContent = formatPrice(product.price);
}

function openForm(code, product) {
  editing = code;
  current = null;
  $('result').hidden = true;
  $('form').hidden = false;
  $('f-title').textContent = product ? 'Edit product' : 'Unknown barcode: register it';
  $('f-code').textContent = code;
  $('f-name').value = product?.name || '';
  $('f-price').value = product ? (product.price / 1000).toFixed(3) : '';
  $('form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeForm() {
  editing = null;
  $('form').hidden = true;
  lastSeen = Date.now();
}

$('form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('f-name').value.trim();
  const price = parsePrice($('f-price').value);
  if (!name) return toast('Enter the product name');
  if (!price) return toast('Enter a price such as 2.500');
  const product = { code: editing, name, price };
  try {
    await db.put(product);
  } catch {
    return toast('Not saved: phone storage refused the write');
  }
  navigator.storage?.persist?.();
  lastSeen = Date.now();
  showProduct(product);
  const line = cart.find((l) => l.code === product.code);
  if (line) { Object.assign(line, product); saveCart(); }
  toast('Product saved');
};

$('f-cancel').onclick = closeForm;
$('r-edit').onclick = () => openForm(current.code, current);
$('r-add').onclick = () => { addToCart(current); toast(current.name + ' added to cart'); };
$('start').onclick = startCamera;

$('manual').onsubmit = (e) => {
  e.preventDefault();
  lookup(normalise($('m-code').value, null));
  $('m-code').value = '';
};

$('photo').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const [hit] = await decode(file);
    if (hit) lookup(normalise(hit.text, hit.format));
    else toast('No barcode found. Move closer and retake.');
  } catch {
    toast('Could not read that picture');
  }
};

// ---------- cart ----------
let cart = [];
try { cart = JSON.parse(localStorage.getItem('cart')) || []; } catch {}

function saveCart() {
  try { localStorage.setItem('cart', JSON.stringify(cart)); } catch {}
  renderCart();
}

function addToCart(product) {
  const line = cart.find((l) => l.code === product.code);
  if (line) line.qty++;
  else cart.push({ ...product, qty: 1 });
  saveCart();
}

function row(title, subtitle, ...buttons) {
  const li = document.createElement('li');
  const info = document.createElement('div');
  info.className = 'info';
  const small = document.createElement('small');
  info.textContent = title;
  small.textContent = subtitle;
  info.append(small);
  li.append(info);
  for (const [label, aria, action] of buttons) {
    const b = document.createElement('button');
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.onclick = action;
    li.append(b);
  }
  return li;
}

function renderCart() {
  $('cart-list').replaceChildren(...cart.map((l) => row(
    l.name,
    `${l.qty} × ${formatPrice(l.price)} = ${formatPrice(l.qty * l.price)}`,
    ['−', 'Remove one', () => { if (--l.qty < 1) cart.splice(cart.indexOf(l), 1); saveCart(); }],
    ['+', 'Add one', () => { l.qty++; saveCart(); }],
  )));
  const count = cart.reduce((n, l) => n + l.qty, 0);
  $('cart-total').textContent = formatPrice(cart.reduce((n, l) => n + l.qty * l.price, 0));
  $('badge').textContent = count ? `(${count})` : '';
  $('cart-empty').hidden = count > 0;
  $('checkout').disabled = !count;
}

$('checkout').onclick = () => {
  if (confirm('Empty the cart?')) { cart = []; saveCart(); }
};

// ---------- products and backup ----------
async function renderProducts() {
  const query = $('search').value.trim().toLowerCase();
  const list = (await db.all())
    .filter((p) => p.name.toLowerCase().includes(query) || p.code.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));
  $('product-list').replaceChildren(...list.map((p) => row(
    p.name,
    `${formatPrice(p.price)} · ${p.code}`,
    ['Edit', 'Edit ' + p.name, () => { showTab('scan'); openForm(p.code, p); }],
    ['✕', 'Delete ' + p.name, async () => {
      if (!confirm(`Delete “${p.name}”?`)) return;
      await db.remove(p.code);
      if (current?.code === p.code) $('result').hidden = true;
      renderProducts();
    }],
  )));
}
$('search').oninput = renderProducts;

$('export').onclick = async () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(await db.all(), null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `shop-products-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

$('import').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const list = JSON.parse(await file.text());
    const valid = Array.isArray(list) && list.every((p) =>
      p && typeof p.code === 'string' && p.code && typeof p.name === 'string' && p.name &&
      Number.isInteger(p.price) && p.price > 0);
    if (!valid) throw new Error('bad file');
    if (!confirm(`Import ${list.length} products? Same barcodes will be overwritten.`)) return;
    await db.putMany(list.map(({ code, name, price }) => ({ code, name, price })));
    renderProducts();
    toast('Backup imported');
  } catch {
    toast('This is not a valid backup file');
  }
};

// ---------- tabs ----------
function showTab(name) {
  document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.id !== 'tab-' + name; });
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  if (name !== 'scan') stopCamera();
  if (name === 'products') renderProducts();
}
document.querySelectorAll('nav button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });

renderCart();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
