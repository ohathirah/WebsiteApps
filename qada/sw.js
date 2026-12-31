// The app moved to /QadaSolat/. Clear this address's old cache and step aside. Saved records are not touched.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('qada-app-')).map(k => caches.delete(k))))
  .then(() => self.registration.unregister())));
