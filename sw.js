const CACHE_NAME = 'my-vocab-shell-v27';
const SHELL_URLS = ['./', './index.html', './examples-patch.js', './nv-polysemy-pack.js', './ai-notes-pack.js', './kk-pack.js', './gsat-high-freq-pack.js', './cloze-distractors-pack.js'];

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
          .filter((key) => key !== CACHE_NAME && key !== 'my-vocab-audio-v1')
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

  const isHtmlShell = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  const isPatchJs = url.pathname.endsWith('/examples-patch.js');
  const isNvPackJs = url.pathname.endsWith('/nv-polysemy-pack.js');
  const isAiNotesJs = url.pathname.endsWith('/ai-notes-pack.js');
  const isKkPackJs = url.pathname.endsWith('/kk-pack.js');
  const isGsatPackJs = url.pathname.endsWith('/gsat-high-freq-pack.js');
  const isClozeDistJs = url.pathname.endsWith('/cloze-distractors-pack.js');
  if (!isHtmlShell && !isPatchJs && !isNvPackJs && !isAiNotesJs && !isKkPackJs && !isGsatPackJs && !isClozeDistJs) return;

  const shellRelPath = isHtmlShell ? './index.html' : isPatchJs ? './examples-patch.js' : isNvPackJs ? './nv-polysemy-pack.js' : isAiNotesJs ? './ai-notes-pack.js' : isKkPackJs ? './kk-pack.js' : isGsatPackJs ? './gsat-high-freq-pack.js' : './cloze-distractors-pack.js';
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
