// Lets the app open without internet. Network first, so updates are picked up.
const CACHE = 'shop-scanner-v1';
const FILES = ['./', 'index.html', 'style.css', 'barcode.js', 'db.js', 'app.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
