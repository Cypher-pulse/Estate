const CACHE = "estate-shell-0ae071486793d24d";
const shell = ["./","manifest.webmanifest","assets/index-D9aRVTF9.js","assets/index-Dpt04U9J.css","icons/apple-touch-icon.png","icons/estate-192.png","icons/estate-512.png","icons/estate-maskable-512.png"];
const scope = new URL(self.registration.scope);
const cachePrefix = 'estate-' + encodeURIComponent(scope.pathname) + '-';
const cacheName = cachePrefix + CACHE;
const shellUrls = shell.map(path => new URL(path, scope).href);
const assets = new Set(shellUrls.slice(1).map(url => new URL(url).pathname));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shellUrls)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== scope.origin) return;

  const openingApp = url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html';
  if (event.request.mode === 'navigate' && openingApp) {
    event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(scope.href))));
  } else if (assets.has(url.pathname)) {
    const asset = new URL(url.pathname, scope).href;
    event.respondWith(caches.open(cacheName).then(cache => cache.match(asset)).then(hit => hit || fetch(event.request)));
  }
});
