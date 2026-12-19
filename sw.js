const CACHE_NAME = 'my-vocab-shell-v20';
const AUDIO_CACHE_NAME = 'my-vocab-audio-v1';
const SHELL_URLS = ['./', './index.html', './examples-patch.js', './nv-polysemy-pack.js', './ai-notes-pack.js', './kk-pack.js'];

function isAllowedAudioRequest(url) {
  return (
    (url.hostname === 'ssl.gstatic.com' && url.pathname.startsWith('/dictionary/static/sounds/')) ||
    (url.hostname === 'dict.youdao.com' && url.pathname === '/dictvoice')
  );
}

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
          .filter((key) => key !== CACHE_NAME && key !== AUDIO_CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Audio hosts: network-first so online iOS Safari Range requests stay native;
  // fall back to my-vocab-audio-v1 when offline.
  if (url.origin !== self.location.origin) {
    if (!isAllowedAudioRequest(url)) return;
    event.respondWith(
      fetch(req).catch(async () => {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cached = await cache.match(url.href);
        if (cached) return cached;
        return Response.error();
      })
    );
    return;
  }

  const isHtmlShell = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  const isPatchJs = url.pathname.endsWith('/examples-patch.js');
  const isNvPackJs = url.pathname.endsWith('/nv-polysemy-pack.js');
  const isAiNotesJs = url.pathname.endsWith('/ai-notes-pack.js');
  const isKkPackJs = url.pathname.endsWith('/kk-pack.js');
  if (!isHtmlShell && !isPatchJs && !isNvPackJs && !isAiNotesJs && !isKkPackJs) return;

  const shellRelPath = isHtmlShell ? './index.html' : isPatchJs ? './examples-patch.js' : isNvPackJs ? './nv-polysemy-pack.js' : isAiNotesJs ? './ai-notes-pack.js' : './kk-pack.js';
  const cacheKey = new URL(shellRelPath, self.registration.scope).href;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const fresh = await fetch(new Request(req.url, { cache: 'no-cache' }));
        if (fresh && fresh.ok) {
          cache.put(cacheKey, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        const cached = (await cache.match(cacheKey)) || (await cache.match(req));
        if (cached) return cached;
        throw err;
      }
    })
  );
});
