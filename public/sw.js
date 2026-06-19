/* Legends of the Lake — service worker (§10 offline shell + tile caching).
   Hand-rolled (no next-pwa) so we control exactly what's cached on the water.
   Registered only in production by ServiceWorkerRegister. */

const VERSION = 'v1';
const STATIC_CACHE = `lol-static-${VERSION}`;
const PAGE_CACHE = `lol-pages-${VERSION}`;
const TILE_CACHE = 'lol-tiles'; // shared with downloadable tile packs (unversioned)
const WEATHER_CACHE = `lol-weather-${VERSION}`;
const API_CACHE = `lol-api-${VERSION}`;
const TILE_CACHE_MAX = 1500;

const PRECACHE = ['/offline', '/manifest.webmanifest', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('lol-') && k !== TILE_CACHE && !k.endsWith(VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isTile(url) {
  return (
    url.hostname.includes('arcgisonline.com') ||
    url.hostname.endsWith('tile.openstreetmap.org')
  );
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

// Cache-first — for immutable-ish tiles. Populates the shared tile cache that
// downloadable packs also write to, so browsing a lake makes it available offline.
async function cacheFirst(request, cacheName, { trim } = {}) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) {
    cache.put(request, res.clone());
    if (trim) trimCache(cacheName, TILE_CACHE_MAX);
  }
  return res;
}

// Network-first with cache fallback — for data that should be fresh online but
// still render offline (weather, catch reads).
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const fetching = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || fetching;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return; // never cache writes (saves, uploads, auth)
  const url = new URL(request.url);

  // Map tiles (cross-origin) — cache-first, shared with tile packs.
  if (isTile(url)) {
    event.respondWith(cacheFirst(request, TILE_CACHE, { trim: true }));
    return;
  }

  // Weather — network-first so the forecast updates, serves stale offline.
  if (url.hostname === 'api.open-meteo.com') {
    event.respondWith(networkFirst(request, WEATHER_CACHE));
    return;
  }

  // Supabase reads (catches, profiles) — network-first, cached for offline view.
  if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/rest/')) {
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }

  if (url.origin !== self.location.origin) return; // other cross-origin: passthrough

  // App navigations — network-first, fall back to cached page, then /offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request);
          const cache = await caches.open(PAGE_CACHE);
          cache.put(request, res.clone());
          return res;
        } catch (err) {
          const cached = await caches.match(request);
          return cached || (await caches.match('/offline')) || Response.error();
        }
      })(),
    );
    return;
  }

  // Build assets + icons — stale-while-revalidate.
  if (url.pathname.startsWith('/_next/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
  }
});

// Let the app trigger immediate activation after an update.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
