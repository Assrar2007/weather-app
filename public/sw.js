/*
 * Minimal offline support for the app shell.
 *  - Page navigations: network first, falling back to the cached page offline.
 *  - Hashed build assets (/assets/*): cache first (they never change).
 *  - Other same-origin files: stale-while-revalidate.
 *  - Weather API requests are NOT intercepted; the app keeps its own data
 *    cache in localStorage and labels how old it is.
 */
const SHELL = 'wx-shell-v1';
const ASSETS = 'wx-assets-v1';
const MAX_ASSETS = 40;
const scope = new URL(self.registration.scope);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll([scope.href, new URL('icon.svg', scope).href]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(key);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put(scope.href, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(scope.href)) || Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith(scope.pathname + 'assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches
                .open(ASSETS)
                .then((c) => c.put(req, copy))
                .then(() => trim(ASSETS, MAX_ASSETS));
            }
            return res;
          }),
      ),
    );
    return;
  }

  event.respondWith(
    caches.open(SHELL).then(async (cache) => {
      const hit = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit || Response.error());
      return hit || network;
    }),
  );
});
