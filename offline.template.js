/* global __ASSETS__ */
// Only the build manifest is cached. No file contents or runtime URLs.
const assets = __ASSETS__.map((path) => new URL(path, self.registration.scope).href);
const version = 'scrollback-' + self.registration.scope + '-';
const key = version + '__VERSION__';
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(key).then((cache) => cache.addAll(assets))),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(version) && name !== key) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const target = url.href === self.registration.scope ? new URL('index.html', url).href : url.href;
  if (event.request.method === 'GET' && assets.includes(target))
    event.respondWith(
      caches
        .open(key)
        .then((cache) => cache.match(target))
        .then((response) => response || fetch(event.request)),
    );
});
