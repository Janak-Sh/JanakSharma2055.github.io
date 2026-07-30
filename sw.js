/* Self-destructing service worker.
   The old Chirpy PWA registered a service worker at /sw.js that cached and served
   the previous site. This replacement takes over, deletes every cache it left
   behind, unregisters itself, and reloads open tabs with the live files. */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
    var clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(function (c) { c.navigate(c.url); });
  })());
});
