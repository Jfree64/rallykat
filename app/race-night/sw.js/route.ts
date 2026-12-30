export const dynamic = 'force-static'

// Lets the app open with no signal. It keeps one copy of the page and the
// scripts it needs, and never touches API requests.
const WORKER = `
const CACHE = 'race-night-v1'
const PAGE = '/race-night'
const PENDING = '/race-night?pending'
const SLOW_MS = 4000

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Only the real app is worth keeping, not the sign-in screen.
async function remember(response) {
  const html = await response.clone().text()
  if (!response.ok || response.redirected || !html.includes('data-race-night="app"')) return
  const cache = await caches.open(CACHE)
  await cache.put(PENDING, response)
}

async function openPage(event) {
  const cached = await (await caches.open(CACHE)).match(PAGE)
  const network = fetch(event.request).then((response) => {
    event.waitUntil(remember(response.clone()).catch(() => {}))
    return response
  })
  if (!cached) return network
  const slow = new Promise((resolve) => setTimeout(() => resolve(null), SLOW_MS))
  const answer = network.then(async (response) => {
    if (response.status >= 500) return null
    // Nobody can sign in during an outage, and the race is on this phone.
    const html = await response.clone().text()
    return html.includes('data-race-night="unavailable"') ? null : response
  })
  return (await Promise.race([answer.catch(() => null), slow])) ?? cached
}

async function openStatic(request) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate' && url.pathname === PAGE) event.respondWith(openPage(event))
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(openStatic(event.request))
})

// The app says it has loaded and lists its files. Only once every one of them is
// kept does the new page replace the old, so a half-loaded update can't stick.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'loaded') return
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await Promise.all(event.data.files.map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file)
    }))
    if (!(await cache.match(PENDING))) await remember(await fetch(PAGE))
    const page = await cache.match(PENDING)
    if (page) {
      await cache.put(PAGE, page)
      await cache.delete(PENDING)
    }
  })().catch(() => {}))
})
`

export const GET = () =>
  new Response(WORKER, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      // The default scope would be /race-night/, which leaves out the page itself.
      'Service-Worker-Allowed': '/race-night',
    },
  })
