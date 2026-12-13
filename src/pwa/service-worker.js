const CACHE_PREFIX = 'offside-rush-6v6-';
const CACHE_NAME = `${CACHE_PREFIX}shell-${APP_SHELL.version}`;
const scope = new URL(self.registration.scope);
const shellUrl = new URL(APP_SHELL.page, scope).href;
// Keep serving both previous generations of installed home-screen icons.
const gamePaths = new Set(['./', 'index.html', 'play.html'].map(path => new URL(path, scope).pathname));
const startupUrls = new Set(APP_SHELL.files.map(file => new URL(file, scope).href));

function refreshShell(cache) {
  return cache.addAll([...startupUrls].map(url => new Request(url, { cache: 'reload' })));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Activate only after the matching page, code and launch artwork are ready.
    await refreshShell(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys().catch(() => []);
    await Promise.all(keys
      .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key).catch(() => false)));
    await self.clients.claim();
  })());
});

function isGamePage(response) {
  return response?.ok && response.headers.get('content-type')?.startsWith('text/html');
}

async function readStartupFile(cache, url) {
  // Module loads and prefetches can differ in their Origin header. These are
  // public, versioned game files and must also match offline on Vary: Origin.
  return cache?.match(url, { ignoreVary: true }).catch(() => undefined);
}

async function openGame(request, retry) {
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  // Reloading just the HTML leaves broken scripts in the cache on every retry.
  // addAll replaces this version's files atomically, so an offline retry is safe.
  if (retry && cache) await refreshShell(cache).catch(() => {});
  const shell = await readStartupFile(cache, shellUrl);
  const hasShell = isGamePage(shell) &&
    (await shell.clone().text().catch(() => '')).includes('id="game-launch"');
  if (hasShell && !retry) return shell;

  const current = await fetch(request, { cache: 'reload' }).catch(() => undefined);
  if (isGamePage(current)) return current;
  return hasShell ? shell : Response.error();
}

async function startupFile(request) {
  const cache = await caches.open(CACHE_NAME).catch(() => null);
  const saved = await readStartupFile(cache, request);
  const type = saved?.headers.get('content-type') || '';
  const validType = request.url.endsWith('.js') ? /javascript|ecmascript/i.test(type)
    : request.url.endsWith('.css') ? type.startsWith('text/css') : true;
  if (saved?.ok && validType) return saved;
  const fresh = await fetch(request, { cache: 'reload' });
  if (cache && fresh.ok) await cache.put(request, fresh.clone()).catch(() => {});
  return fresh;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  const appLaunch = request.mode === 'navigate' && gamePaths.has(url.pathname);
  if (appLaunch) {
    event.respondWith(openGame(request, url.searchParams.get('retry') === '1'));
    return;
  }

  if (startupUrls.has(url.href)) {
    event.respondWith(startupFile(request));
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME).catch(() => null);
    try {
      const response = await fetch(request);
      if (cache && response.status === 200 && response.type === 'basic') {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch {
      return (await cache?.match(request)) ?? Response.error();
    }
  })());
});
