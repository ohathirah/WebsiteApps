// Network first, cache when offline. Only touches this app's own caches.
const CACHE = 'receipts-app-v2';
const ASSETS = ['./', 'index.html', 'styles.css', 'config.js', 'store.js', 'pdf.js', 'merge.js', 'drive.js', 'art.js', 'app.js', 'manifest.webmanifest',
  'icons/receipt.svg', 'icons/receipt-180.png', 'icons/receipt-192.png', 'icons/receipt-512.png', 'fonts/archivo.woff2', 'fonts/dela-gothic-one.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('receipts-app-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
