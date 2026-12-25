import * as maplibregl from './vendor/maplibre-gl.mjs';
import { ChunkSource, savedBytes, download } from './store.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { school: ['學校', '#7a3e9d'], move: ['交通', '#17639b'], shop: ['採買', '#a65a00'], health: ['就醫報警', '#c0302b'], office: ['辦事', '#4a5a63'], see: ['景點', '#2c7a51'] };
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const inApp = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [manifest, { places, checked }] = await Promise.all(['data/manifest.json', 'places.json'].map(u => fetch(u).then(r => r.json())));

/* ---------- 地圖 ---------- */
const archives = Object.fromEntries(['map', 'terrain'].map(n => [n, new pmtiles.PMTiles(new ChunkSource(n, manifest))]));
maplibregl.addProtocol('bodensee', async ({ url }) => {
  const [, name, z, x, y] = url.match(/^bodensee:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
  const t = await archives[name].getZxy(+z, +x, +y);
  if (!t && name === 'terrain') throw new Error('no tile');
  return { data: t ? t.data : new ArrayBuffer(0) };
});

const WIDE = [8.3, 46.8, 10.7, 48.4];
const F = basemaps.namedFlavor('light');
Object.assign(F, { background: '#e4e8dc', earth: '#e4e8dc', water: '#7fb4c8', buildings: '#d8cfc2', park_a: '#c4dbb0', park_b: '#a9cf95', wood_a: '#bcd6ae', wood_b: '#9dc48f' });
const all = basemaps.layers('core', F, { lang: 'zh-Hant' });
const drop = new Set(['background', 'buildings', 'landcover', 'pois', 'address_label', 'water_label_ocean', 'roads_oneway']);
const ground = all.filter(l => l.id === 'earth');
const landuse = all.filter(l => l['source-layer'] === 'landuse' && l.type === 'fill' && !drop.has(l.id)).map(l => ({ ...l, paint: { ...l.paint, 'fill-opacity': 0.65 } }));
const lines = all.filter(l => !drop.has(l.id) && l.id !== 'earth' && l['source-layer'] !== 'landuse' && l.type !== 'symbol');
const labels = all.filter(l => l.type === 'symbol' && !drop.has(l.id));
const dem = { type: 'raster-dem', tiles: ['bodensee://terrain/{z}/{x}/{y}'], tileSize: 512, maxzoom: 12, encoding: 'terrarium', bounds: WIDE };

const style = {
  version: 8,
  glyphs: new URL('fonts/', location.href).href + '{fontstack}/{range}.pbf',
  sprite: new URL('sprites/light', location.href).href,
  sources: {
    core: { type: 'vector', tiles: ['bodensee://map/{z}/{x}/{y}'], maxzoom: 15, bounds: WIDE, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>・<a href="https://protomaps.com">Protomaps</a>・<a href="https://mapterhorn.com/attribution">Mapterhorn</a>' },
    // 湖區以外只有 z9 的資料，放大時拿來墊底，遠方的山才不會是空的
    wide: { type: 'vector', tiles: ['bodensee://map/{z}/{x}/{y}'], maxzoom: 9, bounds: WIDE },
    dem, shade: { ...dem },
    places: { type: 'geojson', data: { type: 'FeatureCollection', features: places.map(p => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { cat: p.cat, name: p.zh } })) } }
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': F.background } },
    { id: 'wide-earth', type: 'fill', source: 'wide', 'source-layer': 'earth', paint: { 'fill-color': F.earth } },
    ...ground,
    { id: 'relief', type: 'color-relief', source: 'shade', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], 390, '#e6ead9', 600, '#dbe5c6', 900, '#c3d6a8', 1300, '#a9c18f', 1700, '#b9bb9d', 2100, '#c9c5b8', 2500, '#e9e9e6', 2900, '#ffffff'] } },
    ...landuse,
    { id: 'hills', type: 'hillshade', source: 'shade', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#40555c', 'hillshade-highlight-color': '#fffdf2' } },
    { id: 'wide-water', type: 'fill', source: 'wide', 'source-layer': 'water', minzoom: 10, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': F.water } },
    ...lines,
    { id: 'buildings2d', type: 'fill', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: ['!=', ['get', 'kind'], 'address'], layout: { visibility: 'none' }, paint: { 'fill-color': '#d9c8b4', 'fill-outline-color': '#a8947d' } },
    { id: 'buildings3d', type: 'fill-extrusion', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: ['!=', ['get', 'kind'], 'address'],
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'height'], 6], 3, '#e6ddd0', 15, '#d9c8b4', 40, '#c4a98f'], 'fill-extrusion-height': ['coalesce', ['get', 'height'], 6], 'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0], 'fill-extrusion-opacity': 0.92 } },
    ...labels,
    { id: 'place-dot', type: 'circle', source: 'places', minzoom: 9, paint: { 'circle-color': ['match', ['get', 'cat'], ...Object.entries(CATS).flatMap(([k, v]) => [k, v[1]]), '#000'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 4, 14, 8], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } },
    { id: 'place-name', type: 'symbol', source: 'places', minzoom: 12.5, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': 14, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9 }, paint: { 'text-color': '#16303b', 'text-halo-color': '#fff', 'text-halo-width': 2 } }
  ],
  sky: { 'sky-color': '#86b6cf', 'horizon-color': '#e6eef0', 'fog-color': '#dfe9ea', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7 }
};

const HOME = { center: [9.6137, 47.7796], zoom: 16, pitch: 58, bearing: 20 };
const map = new maplibregl.Map({
  container: 'map', style, ...HOME, minZoom: 8, maxZoom: 18, maxPitch: 75, maxBounds: [[8.3, 46.85], [10.7, 48.35]],
  pixelRatio: Math.min(devicePixelRatio, 2), attributionControl: { compact: true }, localIdeographFontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif',
  locale: { 'NavigationControl.ZoomIn': '放大', 'NavigationControl.ZoomOut': '縮小', 'NavigationControl.ResetBearing': '轉回北方', 'GeolocateControl.FindMyLocation': '我的位置', 'GeolocateControl.LocationNotAvailable': '無法取得位置' }
});
window.__map = map;
map.touchZoomRotate.enableRotation();
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
const geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 20000 }, trackUserLocation: true, showAccuracyCircle: true, fitBoundsOptions: { maxZoom: 16 } });
map.addControl(geo, 'top-right');
map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');

const EXAG = 1.3;
map.on('load', () => { map.setTerrain({ source: 'dem', exaggeration: EXAG }); applyFilter(); });
map.on('error', e => { if (!/no tile/.test(e.error?.message)) console.warn('map', e.error?.message); });

let is3d = true;
$('#view3d').onclick = () => {
  is3d = !is3d;
  $('#view3d').setAttribute('aria-pressed', is3d); $('#view3d').textContent = is3d ? '3D' : '平面';
  map.setTerrain(is3d ? { source: 'dem', exaggeration: EXAG } : null);
  map.setLayoutProperty('buildings3d', 'visibility', is3d ? 'visible' : 'none');
  map.setLayoutProperty('buildings2d', 'visibility', is3d ? 'none' : 'visible');
  map.easeTo({ pitch: is3d ? 60 : 0, bearing: is3d ? map.getBearing() : 0, duration: calm ? 0 : 600 });
};

/* ---------- 定位 ---------- */
let me = null;
geo.on('geolocate', e => { me = [e.coords.longitude, e.coords.latitude]; if (sheet.classList.contains('open') && !current) render(); });
geo.on('outofmaxbounds', () => toast('你現在不在地圖範圍內，到了波登湖附近再按'));
geo.on('error', e => toast(e.code === 1 ? '沒有定位權限，請到手機設定允許這個網頁使用位置' : '暫時收不到 GPS，到戶外再試一次'));
const dist = p => {
  if (!me) return null;
  const r = Math.PI / 180, a = Math.sin((p.lat - me[1]) * r / 2) ** 2 + Math.cos(me[1] * r) * Math.cos(p.lat * r) * Math.sin((p.lon - me[0]) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
const km = d => d == null ? '' : d < 1 ? `${Math.round(d * 100) * 10} m` : `${d.toFixed(d < 10 ? 1 : 0)} km`;

/* ---------- 地點面板 ---------- */
const sheet = $('#sheet'); let cat = null, current = null;
function openSheet(on) { sheet.classList.toggle('open', on); $('#grip').setAttribute('aria-expanded', on); }
$('#grip').onclick = () => { const on = !sheet.classList.contains('open'); if (on && !current) render(); openSheet(on); };
let y0 = null;
$('#grip').addEventListener('touchstart', e => y0 = e.touches[0].clientY, { passive: true });
$('#grip').addEventListener('touchend', e => { const d = e.changedTouches[0].clientY - y0; if (Math.abs(d) > 24) { e.preventDefault(); if (d < 0 && !current) render(); openSheet(d < 0); } });

$('#cats').innerHTML = Object.entries(CATS).map(([k, [n, c]]) => `<button type="button" data-cat="${k}" style="--c:${c}" aria-pressed="false">${n}</button>`).join('');
$('#cats').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  cat = cat === b.dataset.cat && !current ? null : b.dataset.cat; current = null;
  for (const x of $('#cats').children) x.setAttribute('aria-pressed', x.dataset.cat === cat);
  applyFilter(); render(); openSheet(!!cat);
};
function applyFilter() { if (map.getLayer('place-dot')) for (const l of ['place-dot', 'place-name']) map.setFilter(l, cat ? ['==', ['get', 'cat'], cat] : null); }
function render() {
  const list = places.filter(p => !cat || p.cat === cat);
  if (me) list.sort((a, b) => dist(a) - dist(b));
  $('#body').innerHTML = list.map(p => `<button class="row" type="button" data-id="${p.id}"><span><b>${esc(p.zh)}</b>${p.zh.startsWith(p.de) ? '' : `<small>${esc(p.de)}</small>`}</span><span class="d">${km(dist(p))}</span></button>`).join('');
  $('#body').scrollTop = 0;
}
function show(p) {
  current = p;
  const maps = isIOS ? `https://maps.apple.com/?q=${encodeURIComponent(p.de)}&ll=${p.lat},${p.lon}` : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
  const d = km(dist(p));
  $('#body').innerHTML = `<button class="back" type="button">← 回清單</button><h2>${esc(p.zh)}</h2><p lang="de">${esc(p.de)}${d ? `・離你 ${d}` : ''}</p>
    ${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}
    <dl>${p.addr ? `<dt>地址</dt><dd lang="de">${esc(p.addr)}</dd>` : ''}${p.hours ? `<dt>時間</dt><dd>${esc(p.hours).replace(/\n/g, '<br>')}</dd>` : ''}${p.tel ? `<dt>電話</dt><dd><a href="tel:${esc(p.tel)}">${esc(p.tel)}</a></dd>` : ''}</dl>
    <div class="acts"><button class="btn main" type="button" data-fly>在地圖上看</button>${p.addr ? '<button class="btn" type="button" data-copy>複製地址</button>' : ''}<a class="btn" href="${maps}" target="_blank" rel="noopener">導航（要網路）</a></div>
    <p class="src">資料：${esc(p.src)}，${checked} 整理。時間可能變動，去之前先確認。</p>`;
  $('#body').scrollTop = 0;
}
function fly(p) {
  openSheet(false);
  map.flyTo({ center: [p.lon, p.lat], zoom: p.cat === 'see' ? 15 : 16, pitch: is3d ? 58 : 0, padding: { bottom: 130, top: 60, left: 0, right: 0 }, duration: calm ? 0 : 2200 });
}
$('#body').onclick = async e => {
  const row = e.target.closest('.row');
  if (row) show(places[row.dataset.id]);
  else if (e.target.closest('.back')) { current = null; render(); }
  else if (e.target.closest('[data-fly]')) fly(current);
  else if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(current.addr); toast('地址已複製'); } catch { toast('複製失敗，請長按地址'); } }
};
map.on('click', e => {
  const r = 14, hit = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['place-dot', 'place-name'] })[0];
  if (hit) { show(places[hit.id]); openSheet(true); } else openSheet(false);
});

/* ---------- 離線下載 ---------- */
const dlg = $('#dlg'), mb = b => Math.round(b / 1048576);
let ctl = null;
// 網頁程式本身也要存好，斷網才打得開
async function shellSaved() {
  try { return !!(await navigator.serviceWorker.getRegistration())?.active && !!await caches.match('app.js') && !!await caches.match('vendor/maplibre-gl.mjs'); } catch { return false; }
}
async function waitShell() { for (let i = 0; i < 40 && !await shellSaved(); i++) await new Promise(r => setTimeout(r, 500)); }
async function status() {
  try {
    const s = await savedBytes(manifest), data = s.done === s.total, ready = data && await shellSaved();
    $('#offline').classList.toggle('ready', ready);
    $('#offlineText').textContent = ready ? '可離線使用' : ctl ? `下載中 ${Math.floor(s.done / s.total * 100)}%` : data ? '程式未存好' : s.done ? '下載未完成' : '下載離線地圖';
    return { ...s, data, ready };
  } catch { $('#offlineText').textContent = '無法離線儲存'; return null; }
}
const close = '<button class="btn" type="button" data-close>先看地圖</button>';
async function offlineDialog() {
  const s = await status(); let h;
  if (!s) h = `<h2>這個瀏覽器不能存離線資料</h2><p>關掉無痕模式，或改用 ${isIOS ? 'Safari' : 'Chrome'} 打開。</p><div class="acts">${close}</div>`;
  else if (s.ready) h = `<h2>可以離線使用</h2><p>地圖、地形和地點都存在這支手機裡，開飛航模式也能看。</p><p>${isIOS ? 'iPhone 可能會清掉太久沒打開的資料，' : ''}出發前一天再打開一次，確認這裡還是綠燈。</p><p class="src">圖資日期 ${manifest.built}，共 ${mb(s.total)} MB。導航和轉乘查詢仍然需要網路。</p><div class="acts"><button class="btn main" type="button" data-close>好</button></div>`;
  else if (s.data) h = `<h2>還差一步</h2><p>圖資已經存好，但網頁程式還沒存進手機，現在斷網會打不開。連著網路按下面的按鈕重新載入。</p><div class="acts"><button class="btn main" type="button" data-reload>重新載入</button>${close}</div>`;
  else if (inApp) h = `<h2>先用瀏覽器打開</h2><p>現在是在聊天軟體裡面看，資料存不住。從選單選「用${isIOS ? ' Safari' : '預設瀏覽器'}開啟」，再下載。</p><div class="acts">${close}</div>`;
  else if (isIOS && !installed) h = `<h2>先加到主畫面，再下載</h2><p>iPhone 的 Safari 和主畫面圖示各存各的，所以順序不能反。</p><ol><li>用 Safari 打開這一頁，點「分享」</li><li>選「加入主畫面」</li><li>從主畫面的「波登湖地圖」打開</li><li>再按一次左上角的下載</li></ol><div class="acts">${close}</div>`;
  else h = `<h2>下載離線地圖</h2><p>共 ${mb(s.total)} MB${s.done ? `，已經存了 ${mb(s.done)} MB，會接著下載` : ''}。用 Wi-Fi 下載，過程中不要關掉畫面。</p><progress max="${s.total}" value="${s.done}"></progress><p id="dlText" role="status"></p><div class="acts"><button class="btn main" type="button" data-dl>${s.done ? '繼續下載' : '開始下載'}</button>${close}</div>`;
  $('#dlgBody').innerHTML = h; if (!dlg.open) dlg.showModal();
  if (ctl) { const b = $('[data-dl]'); if (b) { b.disabled = true; b.textContent = '下載中'; } }
}
async function start() {
  if (ctl) return;
  ctl = new AbortController(); let lock;
  const b = $('[data-dl]'); b.disabled = true; b.textContent = '下載中';
  try {
    await navigator.storage?.persist?.().catch(() => {});
    lock = await navigator.wakeLock?.request('screen').catch(() => null);
    await download(manifest, (d, t) => {
      const bar = $('#dlgBody progress'); if (bar) bar.value = d;
      const tx = $('#dlText'); if (tx) tx.textContent = `${mb(d)} / ${mb(t)} MB`;
      $('#offlineText').textContent = `下載中 ${Math.floor(d / t * 100)}%`;
    }, ctl.signal);
    await waitShell(); ctl = null; await offlineDialog();
  } catch (e) {
    ctl.abort(); ctl = null; await offlineDialog();
    const tx = $('#dlText'); if (tx) tx.textContent = /quota/i.test(e.name + e.message) ? '手機空間不夠，清出約 300 MB 再繼續。' : '下載中斷。檢查網路後按「繼續下載」，已經存好的不會重抓。';
  } finally { lock?.release?.(); }
}
$('#offline').onclick = offlineDialog;
dlg.onclick = e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); else if (e.target.closest('[data-dl]')) start(); else if (e.target.closest('[data-reload]')) location.reload(); };

/* ---------- 其他 ---------- */
let tt;
function toast(s, fn) { const t = $('#toast'); t.textContent = s; t.onclick = fn || null; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), fn ? 15000 : 4000); }
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => {
    waitShell().then(() => { if (!ctl) status(); });
    const tell = w => toast('有新版本，點這裡更新', () => w.postMessage('update'));
    if (r.waiting && had) tell(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && had) tell(w); }); });
  }).catch(e => console.warn('sw', e.message));
  if (had) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
}
navigator.storage?.persist?.().catch(() => {});
status();
