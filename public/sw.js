const CACHE = 'radio-v3'

// Keeps a page as the offline fallback, always under the same name (an address can carry a login
// token), with the built files it names; those of earlier versions are let go.
async function keepPage(res) {
  const cache = await caches.open(CACHE)
  const html = await res.clone().text()
  const files = [...new Set(html.match(/assets\/[\w.-]+/g))].map((f) => new URL(f, self.registration.scope).href)
  if (!files.length) return
  const kept = (await cache.keys()).map((r) => r.url)
  await cache.addAll(files.filter((f) => !kept.includes(f)))
  await cache.put('./', res)
  await Promise.all(kept.filter((u) => u.includes('/assets/') && !files.includes(u)).map((u) => cache.delete(u)))
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  // From the first visit on, the app opens without a network. (Failing that, the next page does it.)
  event.waitUntil(
    fetch('./')
      .then((res) => res.ok && keepPage(res))
      .catch(() => {}),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  // YouTube and thumbnails go straight to the network. So does the app's own check for a newer
  // version (update.js), which asks for the page afresh with ?fresh: nothing of it is kept.
  if (req.method !== 'GET' || url.origin !== self.location.origin || req.cache === 'no-store' || url.searchParams.has('fresh')) return

  // Pages: network first so a new deploy shows up right away; cache as offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) event.waitUntil(keepPage(res.clone()).catch(() => {}))
          return res
        })
        .catch(() => caches.match('./').then((r) => r || Response.error())),
    )
    return
  }

  // Built assets have hashed names, so cache-first is safe.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)))
          }
          return res
        }),
    ),
  )
})
