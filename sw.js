// Bump the version whenever a bundled file changes.
const prefix = 'miga:' + self.registration.scope + ':';
const version = prefix + 'v2';
const assets = [
  'index.html', 'styles.css', 'recipes.js', 'calculator.js', 'experiments.js',
  'kitchen.js', 'app.js', 'conchas.jpg', 'donas.jpg', 'roles.jpg', 'panDeCaja.jpg', 'bocadillo.jpg', 'amasado.jpg', 'manifest.webmanifest', 'miga-192.png', 'miga-512.png'
].map(file => new URL(file, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== version)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === self.registration.scope ? assets[0] : url.href;
  if (!assets.includes(key)) return;
  event.respondWith(caches.match(key, { cacheName: version })
    .then(response => response || fetch(event.request)));
});
