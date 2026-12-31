// Network first, cache when offline. Only touches this app's own caches.
const CACHE = 'qada-app-v6';
const ASSETS = ['./', 'index.html', 'styles.css', 'art.js', 'zikir.js', 'store.js', 'app.js', 'manifest.webmanifest',
  'icons/masjid.svg', 'icons/masjid-180.png', 'icons/masjid-192.png', 'icons/masjid-512.png', 'fonts/nunito-sans.woff2', 'fonts/fraunces.woff2', 'fonts/amiri-quran.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('qada-app-') && k !== CACHE).map(k => caches.delete(k))))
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
