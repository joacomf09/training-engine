// Cada versión instala una copia completa antes de retirar la anterior.
const C = 'training-engine-v13';
const shell = [
  'index.html', 'app.js', 'engine.js', 'body.js','mobile.js','routines.js','library.js','lookup.js','cloud.js','atlas.webp', 'charts.js', 'manifest.webmanifest',
  'fonts/chakra-petch-latin-600-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-600-normal.woff2',
  'fonts/inter-latin-700-normal.woff2', 'forza-180.png', 'forza-192.png', 'forza-512.png'
];
const scope = self.registration.scope;
const urls = new Set(shell.map(p => new URL(p, scope).href));
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(C);
  await cache.addAll([...urls].map(url => new Request(url, {cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) {
    if (/^training-engine-v[0-9]+$/.test(k) && k !== C) await caches.delete(k);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;
  const url = new URL(req.url);
  url.search = '';
  if (url.href === scope) url.pathname += 'index.html';
  if (!urls.has(url.href)) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r.ok) return r;
      return (await (await caches.open(C)).match(url.href)) || r;
    } catch {
      return (await (await caches.open(C)).match(url.href)) || Response.error();
    }
  })());
});
