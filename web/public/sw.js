const CACHE = 'offline-1'
const PAGE = '/offline.html'
const PATIENCE = 8000

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(PAGE, { cache: 'reload' }))))
})

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))
    await self.clients.claim()
  }
  event.waitUntil(removeOld())
})

/** All data is on the computer. Without it the app can only say what is wrong, instead of an error of the browser. */
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  const tooSlow = new Promise((_, reject) => setTimeout(reject, PATIENCE))
  event.respondWith(Promise.race([fetch(event.request), tooSlow]).catch(() => caches.match(PAGE)))
})
