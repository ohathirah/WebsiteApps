// Rangkaian dahulu, cache jika tiada internet. Hanya sentuh cache milik app ini.
const CACHE = 'resit-drive-v2';
const ASSETS = ['./', 'index.html', 'styles.css', 'config.js', 'store.js', 'pdf.js', 'drive.js', 'app.js', 'manifest.webmanifest',
  'icons/resit.svg', 'icons/resit-180.png', 'icons/resit-192.png', 'icons/resit-512.png', 'fonts/inter-tight.woff2', 'fonts/newsreader.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('resit-drive-') && k !== CACHE).map(k => caches.delete(k))))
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
