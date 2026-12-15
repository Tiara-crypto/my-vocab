const CACHE_NAME = 'my-vocab-shell-v6';
const SHELL_URLS = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        SHELL_URLS.map((u) =>
          fetch(new Request(u, { cache: 'no-cache' }))
            .then((res) => (res && res.ok ? cache.put(u, res) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isShell = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (!isShell) return;

  const shellIndexUrl = new URL('./index.html', self.registration.scope).href;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const fresh = await fetch(new Request(req.url, { cache: 'no-cache' }));
        if (fresh && fresh.ok) {
          cache.put(shellIndexUrl, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        const cached = (await cache.match(shellIndexUrl)) || (await cache.match(req));
        if (cached) return cached;
        throw err;
      }
    })
  );
});
