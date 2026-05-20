// Scaffolded for future Web Push. No caching, no offline shell — this exists
// so the app can be installed as a PWA and so a future sprint can add a
// `push` event listener (+ `pushManager.subscribe()` from the client) without
// re-architecting registration.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})
