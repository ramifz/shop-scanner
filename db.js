// Permanent product storage (IndexedDB).
'use strict';

const db = (() => {
  let handle;
  const open = () => handle || (handle = new Promise((resolve, reject) => {
    const req = indexedDB.open('shop-scanner', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('products', { keyPath: 'code' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));

  // Resolves only once the transaction has committed.
  async function run(mode, work) {
    const conn = await open();
    return new Promise((resolve, reject) => {
      const tx = conn.transaction('products', mode);
      const req = work(tx.objectStore('products'));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  return {
    get: (code) => run('readonly', (s) => s.get(code)),
    all: () => run('readonly', (s) => s.getAll()),
    put: (product) => run('readwrite', (s) => s.put(product)),
    putMany: (list) => run('readwrite', (s) => { list.forEach((p) => s.put(p)); }),
    remove: (code) => run('readwrite', (s) => s.delete(code)),
  };
})();
