/* The push part of the service worker, pulled into the generated one with workbox importScripts. */
// Safari takes the subscription away if a push shows nothing, so there it always shows.
const mustShow = /AppleWebKit/.test(self.navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(self.navigator.userAgent)

/** Only a page of this app; anything else opens the front page. */
function inApp(path) {
  try {
    const url = new URL(path, self.location.origin)
    return typeof path === 'string' && path.startsWith('/') && url.origin === self.location.origin ? url.pathname + url.search : '/'
  } catch {
    return '/'
  }
}

self.addEventListener('push', (event) => {
  let m
  try { m = event.data.json() } catch { return }
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window' })
    // Open and in front: the app already shows what it shows.
    if (!mustShow && open.some((c) => c.visibilityState === 'visible' && c.focused)) return
    await self.registration.showNotification(String(m.title), {
      body: String(m.body),
      tag: m.tag,
      renotify: !!m.tag,
      icon: '/icons/markr-192.png',
      data: { path: inApp(m.path) },
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = inApp(event.notification.data && event.notification.data.path)
  event.waitUntil((async () => {
    const [app] = await self.clients.matchAll({ type: 'window' })
    if (!app) return self.clients.openWindow(path)
    await app.focus()
    // The app moves there itself, so a half-filled form can still ask before it is left.
    app.postMessage({ type: 'push-open', path })
  })())
})
