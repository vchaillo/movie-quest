const CACHE = 'moviequest-shell-v2';
const ASSETS = ['./offline.html', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
const assetUrls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('moviequest-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Personal data, authentication, API responses and remote images stay outside this cache.
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request, {signal: AbortSignal.timeout(6000)});
      } catch {
        return (await caches.match(new URL('./offline.html', self.registration.scope).href)) || Response.error();
      }
    })());
  } else if (assetUrls.has(url.href)) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request)));
  }
});
