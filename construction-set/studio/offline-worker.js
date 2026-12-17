// Make the private loopback preview available after the local server has stopped.
const scope = self.registration.scope;
const cachePrefix = 'plybox-studio-preview:' + new URL(scope).pathname + ':';
const cacheName = cachePrefix + '14';
const url = path => new URL(path, scope).href;
const home = url('index.html');
const study = url('../joint-study.html');
const assets = new Set([
  ...['frame-corner','rubber-foot','removable-back','inset-door','drawer-cover','c04','b01'].flatMap(name=>['joints/'+name+'.webp','joints/'+name+'-card.webp']),
  'layouts/sideboard.webp','layouts/drawer.webp','layouts/bedside.webp',
  'parts.js', 'stock-review.js', 'cutting.js', 'job.js', 'brief.js', 'transport.js', 'transport.css', 'workshop.js', 'workshop.css',
  'index.html', 'studio.css', 'kit.css', 'enquiry.css', 'library.css',
  'model.js', 'detail.js', 'viewer.js', 'kit.js', 'enquiry.js', 'library.js', 'studio.js',
  '../vendor/three.min.js', '../joint-study.html',
  '../../model.js', '../../kit.js', '../pricing.js', '../../fabrication.js',
  '../../plybox-mark.svg', '../../plywood-face-1k.webp', '../../plywood-face-4k.webp',
  '../../plywood-edge.webp'
].map(url));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Include the high-resolution grain and the optional joint study even on devices
    // that initially choose the smaller texture or never open the joint detail.
    await cache.addAll([...assets].map(path => new Request(path, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const target = new URL(request.url);
  if (target.origin !== self.location.origin) return;
  const path = target.origin + target.pathname;
  const key = path === scope ? home : path === url('joint-study.html') ? study : path;
  if (!assets.has(key)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      // Going to the server first keeps this a live development preview.
      response = await fetch(key, {cache: 'no-cache'});
    } catch (error) {
      const offline = await cache.match(key);
      if (offline) return offline;
      throw error;
    }
    if (response.ok && !response.redirected) {
      event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }
    return response;
  })());
});
