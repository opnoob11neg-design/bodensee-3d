// VER 與 SHELL 由 tools/pack.py 寫入
const VER = '9d43ebb635';
const SHELL = ["./", "app.js", "app.webmanifest", "card.pdf", "data/manifest.json", "favs.js", "fonts/Noto Sans Italic/0-255.pbf", "fonts/Noto Sans Italic/256-511.pbf", "fonts/Noto Sans Italic/512-767.pbf", "fonts/Noto Sans Italic/7680-7935.pbf", "fonts/Noto Sans Italic/8192-8447.pbf", "fonts/Noto Sans Medium/0-255.pbf", "fonts/Noto Sans Medium/256-511.pbf", "fonts/Noto Sans Medium/512-767.pbf", "fonts/Noto Sans Medium/7680-7935.pbf", "fonts/Noto Sans Medium/8192-8447.pbf", "fonts/Noto Sans Regular/0-255.pbf", "fonts/Noto Sans Regular/256-511.pbf", "fonts/Noto Sans Regular/512-767.pbf", "fonts/Noto Sans Regular/7680-7935.pbf", "fonts/Noto Sans Regular/8192-8447.pbf", "hours.js", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "index.html", "landmarks.json", "near.json", "places.json", "route.js", "sos.js", "sprites/light.json", "sprites/light.png", "sprites/light@2x.json", "sprites/light@2x.png", "store.js", "streets.json", "style.css", "todo.js", "vendor/basemaps.js", "vendor/maplibre-gl-shared.mjs", "vendor/maplibre-gl-worker.mjs", "vendor/maplibre-gl.css", "vendor/maplibre-gl.mjs", "vendor/pmtiles.js"];
const NAME = 'bodensee-shell-' + VER;
self.addEventListener('install', e => e.waitUntil(
  caches.open(NAME).then(c => c.addAll(SHELL.map(u => new Request(encodeURI(u), { cache: 'reload' }))))
));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('bodensee-shell-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // 圖資分段由 store.js 自己管理，不進快取
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.bin')) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    return await c.match(e.request, { ignoreSearch: true }) || fetch(e.request);
  })());
});
