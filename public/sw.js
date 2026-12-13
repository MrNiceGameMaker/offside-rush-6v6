const CACHE_PREFIX = 'offside-rush-6v6-';
const CACHE_NAME = `${CACHE_PREFIX}v7`;
const CORE_SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Strip redirect flag on navigation responses so Android/Safari PWA launchers never abort! */
async function cleanNavigationResponse(response) {
  if (!response || !response.redirected) return response;
  const body = await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // 1. HTML / App Navigation (PWA launch!): Network-first, cache latest copy, NEVER return undefined!
  if (event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      (async () => {
        try {
          const networkResp = await fetch(event.request, { cache: 'no-store' });
          if (networkResp && networkResp.ok) {
            const clean = await cleanNavigationResponse(networkResp);
            const copy = clean.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
            return clean;
          }
        } catch {
          // Fall through to cached app shell
        }
        const cached =
          (await caches.match(event.request)) ||
          (await caches.match('./index.html')) ||
          (await caches.match('./'));
        if (cached) return cached;
        return new Response('Offline — please reconnect to launch Goal Giant.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })(),
    );
    return;
  }

  // 2. JS/CSS bundles: Network-first (no-store) so mobile always gets latest updates, with safe cache fallback
  const isCode =
    url.pathname.includes('/src/') ||
    url.pathname.includes('/@') ||
    url.pathname.includes('/node_modules/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.css');

  if (isCode) {
    event.respondWith(
      (async () => {
        try {
          const resp = await fetch(event.request, { cache: 'no-store' });
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return resp;
        } catch {
          const cached = await caches.match(event.request);
          if (cached) return cached;
          return new Response('', { status: 504 });
        }
      })(),
    );
    return;
  }

  // 3. Static images/icons: Network-first with cache fallback
  event.respondWith(
    (async () => {
      try {
        const resp = await fetch(event.request);
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return resp;
      } catch {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        return new Response('', { status: 404 });
      }
    })(),
  );
});
