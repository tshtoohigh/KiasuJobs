// Retire the old cache-first worker. No authenticated response is cached.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("kiasujobs-")).map(key => caches.delete(key)));
    await self.clients.claim();
    await self.registration.unregister();
  })());
});
