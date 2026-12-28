# Shop Scanner

Barcode scanner for a shop: EAN-13, EAN-8, UPC-A, UPC-E and Code 128, prices in TND,
cart, and a product database stored on the phone.

## Put it on your phone (GitHub Pages)

The camera only works over `https://`, so opening `index.html` as a file is not enough.

1. Create a new GitHub repository, for example `shop-scanner`.
2. Upload everything in this folder to it, keeping the `vendor` folder.
3. In the repository: Settings > Pages > Source "Deploy from a branch" > `main`, `/ (root)` > Save.
4. After a minute or two open `https://<your-user>.github.io/shop-scanner/` on your phone.
5. Allow the camera, then use "Add to Home screen" in the browser menu.

## Test on a computer

    python3 -m http.server 8000     # then open http://localhost:8000

## Data

Products live in the browser's storage (IndexedDB) on that one phone, at that one address.
Clearing site data or losing the phone erases them: use Products > Export backup.
Sharing one database between several phones needs a server, which this version does not have.

## Files

- `app.js`      camera, scanning, register form, cart, backup
- `barcode.js`  barcode normalisation and prices (stored in millimes)
- `db.js`       IndexedDB storage
- `vendor/`     zxing-wasm 3.1.9 barcode decoder (MIT), bundled so no CDN is needed
