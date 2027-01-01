// version and hashes are prepended by offline.mjs. Never cache runtime requests.
const scope = self.registration.scope
const prefix = 'lantern-keep:' + scope + ':'
const name = prefix + version
const files = new Map(Object.entries(hashes).map(([path, digest]) => [new URL(path, scope).href, digest]))
const index = new URL('index.html', scope).href

async function windowsInScope() {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return list.filter(client => client.url.startsWith(scope))
}

async function complete() {
  if (!await caches.has(name)) return false
  const keys = new Set((await (await caches.open(name)).keys()).map(key => key.url))
  return [...files.keys()].every(url => keys.has(url))
}

async function download() {
  if (new URL(scope).pathname !== '/lantern-keep/') throw Error('Wrong scope')
  const cache = await caches.open(name)
  let done = 0
  for (const [url, expected] of files) {
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) })
    if (response.status !== 200) throw Error('Unavailable asset')
    const bytes = await response.clone().arrayBuffer()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    if (Array.from(hash, x => x.toString(16).padStart(2, '0')).join('') !== expected)
      throw Error('Mixed release')
    await cache.put(url, response)
    done++
    for (const client of await windowsInScope())
      client.postMessage({ type: 'lantern-progress', done, total: files.size })
  }
  if (!await complete()) throw Error('Incomplete download')
}

self.addEventListener('install', event => {
  // No automatic skipWaiting. A failed release must never affect the active pack.
  event.waitUntil(download().catch(async error => {
    await caches.delete(name)
    throw error
  }))
})

async function removePacks(keep) {
  for (const key of await caches.keys())
    if (key.startsWith(prefix) && key !== keep) await caches.delete(key)
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim()
    if (await complete()) await removePacks(name)
  })().catch(() => {}))
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('Range')) return
  const url = new URL(request.url)
  const navigation = request.mode === 'navigate'
  if (navigation) {
    url.search = ''
    if (url.href !== scope && url.href !== index) return
  } else if (!files.has(url.href)) return
  event.respondWith((async () => {
    // Don't boot an old shell with missing chunks after partial storage eviction.
    try {
      if (!navigation || await complete()) {
        const hit = await caches.match(navigation ? index : url.href, { cacheName: name })
        if (hit) return hit
      }
    } catch { /* storage denied or evicted */ }
    return fetch(request)
  })())
})

async function command(action, client) {
  if (!client?.url.startsWith(scope)) return 'failed'
  if (action === 'status') return await complete() ? 'ready' : 'missing'
  if (action === 'repair') {
    await download()
    return 'ready'
  }
  if ((await windowsInScope()).some(other => other.id !== client.id)) return 'busy'
  if (action === 'apply' && await complete()) {
    await self.skipWaiting()
    return 'ok'
  }
  if (action === 'remove' && !self.registration.installing) {
    await self.registration.unregister()
    await removePacks()
    return 'ok'
  }
  return 'failed'
}

self.addEventListener('message', event => {
  const port = event.ports[0]
  if (!port) return
  event.waitUntil(command(event.data, event.source)
    .then(result => port.postMessage(result), () => port.postMessage('failed')))
})
