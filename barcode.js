// Barcode normalisation and TND money helpers.
'use strict';

const FORMATS = ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128'];

function checkDigit(body) {
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = 4 - w) sum += Number(body[i]) * w;
  return String((10 - (sum % 10)) % 10);
}

// 8-digit UPC-E -> 12-digit UPC-A, or null if it is not a valid UPC-E.
function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [n, a, b, c, d, e, f, check] = code;
  let body;
  if ('012'.includes(f)) body = n + a + b + f + '0000' + c + d + e;
  else if (f === '3') body = n + a + b + c + '00000' + d + e;
  else if (f === '4') body = n + a + b + c + d + '00000' + e;
  else body = n + a + b + c + d + e + '0000' + f;
  return checkDigit(body) === check ? body + check : null;
}

// One key per physical product: UPC-A and UPC-E are stored as their 13-digit form.
function normalise(text, format) {
  const code = text.trim();
  if (format === 'Code128') return code;
  if (format === 'EAN8') return code;
  if (format === 'UPCE' && code.length === 8) return '0' + (expandUpcE(code) || code);
  if (/^\d{12}$/.test(code)) return '0' + code;
  // Typed by hand: an 8-digit code with a valid UPC-E check digit is UPC-E.
  if (!format && expandUpcE(code)) return '0' + expandUpcE(code);
  return code;
}

// Prices are kept as whole millimes (1 TND = 1000 millimes) to avoid rounding errors.
function parsePrice(text) {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(t)) return null;
  const millimes = Math.round(Number(t) * 1000);
  return millimes > 0 ? millimes : null;
}

const formatPrice = (millimes) => (millimes / 1000).toFixed(3) + ' TND';
