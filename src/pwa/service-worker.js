const CACHE_PREFIX = 'offside-rush-6v6-';
const CACHE_NAME = `${CACHE_PREFIX}shell-${APP_SHELL.version}`;
const scope = new URL(self.registration.scope);
const shellUrl = new URL(APP_SHELL.page, scope).href;
const legacyPath = new URL('index.html', scope).pathname;
const startupUrls = new Set(APP_SHELL.files.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Activate only after the matching page, code and launch artwork are ready.
    await cache.addAll([...startupUrls].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isGamePage(response) {
  return response?.ok && response.headers.get('content-type')?.startsWith('text/html');
}

async function openGame(request, retry) {
  const cache = await caches.open(CACHE_NAME);
  const shell = await cache.match(shellUrl);
  const hasShell = isGamePage(shell);
  if (hasShell && !retry) return shell;

  const current = await fetch(request, { cache: 'reload' }).catch(() => undefined);
  if (isGamePage(current)) return current;
  return hasShell ? shell : Response.error();
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  const appLaunch = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === legacyPath);
  if (appLaunch) {
    event.respondWith(openGame(request, url.searchParams.get('retry') === '1'));
    return;
  }

  if (startupUrls.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request)) ?? fetch(request);
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.status === 200 && response.type === 'basic') {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch {
      return (await cache.match(request)) ?? Response.error();
    }
  })());
});
