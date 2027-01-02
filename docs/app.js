import * as maplibregl from './vendor/maplibre-gl.mjs';
import { ChunkSource, savedBytes, download } from './store.js';
import { Router, inArea, offLine } from './route.js';
import { TODO, SAME, WARM, COLD } from './todo.js';
import { idOf, tidy, pack, unpack, merge, MINE, tidyTodo, SEC, tidyHid, anyHid, mergeHid, tidyHrs, mergeHrs } from './favs.js';
import { today, closed, holiday, berlin, parse, format, problem, DAYS } from './hours.js';
import { sosHtml, cardHtml, sayHtml, SAY } from './sos.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { school: ['學校', '#7a3e9d'], move: ['交通', '#17639b'], shop: ['採買', '#a65a00'], eat: ['吃喝', '#a13f6d'], health: ['就醫報警', '#c0302b'], office: ['辦事', '#4a5a63'], see: ['景點', '#2c7a51'] };
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const inApp = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
const isLine = /Line\//i.test(ua);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [manifest, { places, checked }, landmarks] = await Promise.all(['data/manifest.json', 'places.json', 'landmarks.json'].map(u => fetch(u).then(r => r.json())));

/* ---------- 地圖 ---------- */
const archives = Object.fromEntries(['map', 'terrain'].map(n => [n, [n, n + '2'].filter(k => manifest.files[k]).map(k => new pmtiles.PMTiles(new ChunkSource(k, manifest)))])); // 名稱加 2 的是後來擴大的範圍
maplibregl.addProtocol('bodensee', async ({ url }) => {
  const [, name, z, x, y] = url.match(/^bodensee:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
  let t; for (const a of archives[name]) if (t = await a.getZxy(+z, +x, +y)) break;
  if (!t && name === 'terrain') throw new Error('no tile');
  return { data: t ? t.data : new ArrayBuffer(0) };
});

const WIDE = [8.3, 46.8, 10.7, 48.4];
const F = basemaps.namedFlavor('light');
Object.assign(F, { background: '#e9e9db', earth: '#e9e9db', water: '#6fabc4', buildings: '#d8cfc2', park_a: '#c9dcae', park_b: '#aecb8e', wood_a: '#b4cda0', wood_b: '#8fb67f' });
const all = basemaps.layers('core', F, { lang: 'zh-Hant' });
const drop = new Set(['background', 'buildings', 'landcover', 'pois', 'address_label', 'water_label_ocean', 'roads_oneway']);
const ground = all.filter(l => l.id === 'earth');
const landuse = all.filter(l => l['source-layer'] === 'landuse' && l.type === 'fill' && !drop.has(l.id)).map(l => ({ ...l, paint: { ...l.paint, 'fill-opacity': 0.65 } }));
const lines = all.filter(l => !drop.has(l.id) && l.id !== 'earth' && l['source-layer'] !== 'landuse' && l.type !== 'symbol');
const labels = all.filter(l => l.type === 'symbol' && !drop.has(l.id)).map(l => l.id === 'places_locality' ? { ...l, maxzoom: 15.5 } : l);
const dem = { type: 'raster-dem', tiles: ['bodensee://terrain/{z}/{x}/{y}'], tileSize: 512, maxzoom: 12, encoding: 'terrarium', bounds: WIDE };

// 地圖上的名字不必重複城市和用途，清單和卡片仍是全名
const short = s => s.replace(/：.*$/, '').replace(/（(?!商學|工程)[^）]*）$/, '').replace(/^拉芬斯堡 /, '');
const CAT_COLOR = ['match', ['get', 'cat'], ...Object.entries(CATS).flatMap(([k, v]) => [k, v[1]]), '#000'];
const H = ['coalesce', ['get', 'height'], 6];
// 地標自己有模型，原本的方塊拿掉；先比高度再算距離，才不會每棟都算
const ownModel = ['all', ['in', H, ['literal', [22, 36, 40, 51, 55]]], ['<', ['distance', { type: 'MultiPoint', coordinates: [[9.615553, 47.779353], [9.6137005, 47.782105], [9.464655, 47.650082], [9.464706, 47.649917], [9.482092, 47.648624], [9.683591, 47.542921]] }], 2]];
const solid = ['all', ['!=', ['get', 'kind'], 'address'], ['!', ownModel], ...(landmarks.hide.length ? [['!', ['in', ['id'], ['literal', landmarks.hide]]]] : [])];
const dots = (id, minzoom, r) => ({ id, type: 'circle', source: 'places', minzoom, paint: { 'circle-color': CAT_COLOR, 'circle-radius': r, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2, 'circle-pitch-alignment': 'viewport' } });
const names = (id, minzoom, size) => ({ id, type: 'symbol', source: 'places', minzoom, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': size, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 9, 'text-padding': 5, 'symbol-sort-key': ['match', ['get', 'cat'], 'school', 0, 'office', 1, 'move', 2, 'see', 3, 4] }, paint: { 'text-color': CAT_COLOR, 'text-halo-color': '#fffdf8', 'text-halo-width': 2 } });

const style = {
  version: 8,
  glyphs: new URL('fonts/', location.href).href + '{fontstack}/{range}.pbf',
  sprite: new URL('sprites/light', location.href).href,
  sources: {
    core: { type: 'vector', tiles: ['bodensee://map/{z}/{x}/{y}'], maxzoom: 15, bounds: WIDE, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>・<a href="https://protomaps.com">Protomaps</a>・<a href="https://mapterhorn.com/attribution">Mapterhorn</a>' },
    // 湖區以外只有 z9 的資料，放大時拿來墊底，遠方的山才不會是空的
    wide: { type: 'vector', tiles: ['bodensee://map/{z}/{x}/{y}'], maxzoom: 9, bounds: WIDE },
    dem, shade: { ...dem },
    places: { type: 'geojson', data: { type: 'FeatureCollection', features: places.filter(p => !p.off && !p.way).map(p => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { cat: p.cat, name: short(p.zh), key: p.key, near: p.near || 0, s: p.s || '' } })) } },
    landmarks: { type: 'geojson', data: landmarks, tolerance: 0, maxzoom: 16 },
    route: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    favs: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
  },
  light: { anchor: 'map', position: [1.4, 215, 38], color: '#fffaf0', intensity: 0.22 },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': F.background } },
    { id: 'wide-earth', type: 'fill', source: 'wide', 'source-layer': 'earth', paint: { 'fill-color': F.earth } },
    ...ground,
    { id: 'relief', type: 'color-relief', source: 'shade', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], 390, '#ebeadb', 600, '#dde4c4', 900, '#c2d3a2', 1300, '#a3bb87', 1700, '#b6b797', 2100, '#c8c3b4', 2500, '#e9e9e6', 2900, '#ffffff'] } },
    ...landuse,
    { id: 'hills', type: 'hillshade', source: 'shade', paint: { 'hillshade-exaggeration': 0.5, 'hillshade-shadow-color': '#46565f', 'hillshade-highlight-color': '#fffdf2' } },
    { id: 'wide-water', type: 'fill', source: 'wide', 'source-layer': 'water', minzoom: 10, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': F.water } },
    ...lines,
    { id: 'route-case', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'go'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6, 17, 13] } },
    { id: 'route-line', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'go'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1a56d6', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 17, 8] } },
    { id: 'route-push', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'push'], paint: { 'line-color': '#1a56d6', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 17, 8], 'line-dasharray': [1.2, 0.9] } },
    { id: 'route-gap', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'gap'], paint: { 'line-color': '#4a5a63', 'line-width': 3, 'line-dasharray': [0.6, 1.2] } },
    { id: 'buildings2d', type: 'fill', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: ['!=', ['get', 'kind'], 'address'], layout: { visibility: 'none' }, paint: { 'fill-color': '#e0c4b0', 'fill-outline-color': '#b08d78' } },
    { id: 'buildings3d', type: 'fill-extrusion', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: solid,
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], H, 3, '#f1eadd', 15, '#ebe2d3', 40, '#dcd1c1'], 'fill-extrusion-height': H, 'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0] } },
    // 屋頂薄片跟上一層共用同一份形狀，只多顏色和高度
    { id: 'roofs3d', type: 'fill-extrusion', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: solid,
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], H, 5, '#c69a84', 14, '#bd8d78', 22, '#c2ae9d', 40, '#cbbfb0'], 'fill-extrusion-height': ['+', H, 0.7], 'fill-extrusion-base': H } },
    { id: 'landmarks', type: 'fill-extrusion', source: 'landmarks', minzoom: 13, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-vertical-gradient': false } },
    { id: 'house-no', type: 'symbol', source: 'core', 'source-layer': 'buildings', minzoom: 16.8, filter: ['all', ['==', ['get', 'kind'], 'address'], ['has', 'addr_housenumber']], layout: { 'text-field': ['get', 'addr_housenumber'], 'text-font': ['Noto Sans Medium'], 'text-size': 13, 'text-padding': 1 }, paint: { 'text-color': '#4a3527', 'text-halo-color': '#fffdf8', 'text-halo-width': 1.6 } },
    ...labels,
    { id: 'route-end', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 10, 'circle-color': ['match', ['get', 'k'], 'from', '#ffffff', '#1a56d6'], 'circle-stroke-width': 4, 'circle-stroke-color': ['match', ['get', 'k'], 'from', '#1a56d6', '#ffffff'], 'circle-pitch-alignment': 'viewport' } },
    dots('dot-near', 15.7, 4.5), dots('dot-more', 14.6, 5.5), dots('place-dot', 9, ['interpolate', ['linear'], ['zoom'], 9, 4, 14, ['case', ['==', ['get', 'near'], 1], 6, 8]]),
    names('name-near', 17.2, 12), names('name-more', 16.6, 12.5), names('place-name', 12.5, 14),
    { id: 'fav', type: 'symbol', source: 'favs', layout: { 'icon-image': ['get', 'k'], 'icon-allow-overlap': true, 'text-field': ['step', ['zoom'], '', 11, ['get', 'name']], 'text-font': ['Noto Sans Medium'], 'text-size': 14, 'text-anchor': 'bottom', 'text-offset': [0, -1], 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': '#7a4f00', 'text-halo-color': '#fffdf8', 'text-halo-width': 2 } }
  ],
  sky: { 'sky-color': '#7fb3d0', 'horizon-color': '#f3efe2', 'fog-color': '#e6ebe4', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7 }
};

const MAXTILT = 60, TILT = 40;
const saved = () => { try { return localStorage.getItem('tilt'); } catch { return null; } };
let tilt = saved() === null ? TILT : Math.min(MAXTILT, Math.max(0, +saved() || 0)); // 上次調的角度
const HOME = { center: [9.6137, 47.7796], zoom: 16, pitch: tilt, bearing: 20 };
const map = new maplibregl.Map({
  container: 'map', style, ...HOME, minZoom: 8, maxZoom: 18, maxPitch: MAXTILT, maxBounds: [[8.3, 46.85], [10.7, 48.35]],
  pixelRatio: Math.min(devicePixelRatio, 2), attributionControl: false, localIdeographFontFamily: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif',
  locale: { 'GeolocateControl.FindMyLocation': '我的位置', 'GeolocateControl.LocationNotAvailable': '無法取得位置' }
});
window.__map = map;
map.touchZoomRotate.enableRotation();
const geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true, timeout: 20000 }, trackUserLocation: true, showAccuracyCircle: true, fitBoundsOptions: { maxZoom: 16 } });
map.addControl(geo, 'top-right'); $('#ctl').append(geo._container);
map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

// 街道畫出來就收掉載入提示；地形比較慢，不必等。第一次打開時，離線程式和紙卡也等這時才下載，不跟地圖搶網路
let shown; const visible = new Promise(r => { shown = () => { if ($('#loading').hidden) return; $('#loading').hidden = true; performance.mark('shown'); r(); }; });
const calmNet = navigator.serviceWorker?.controller ? Promise.resolve() : Promise.race([visible, new Promise(r => setTimeout(r, 20000))]);
const ready1 = () => { if (!map.isSourceLoaded('core')) return; map.off('sourcedata', onTile); map.once('render', shown); map.triggerRepaint(); };
const onTile = e => { if (e.sourceId === 'core' && e.tile) ready1(); };
map.on('sourcedata', onTile); map.once('load', shown);

const EXAG = 1.3;
map.on('load', () => { if (is3d) map.setTerrain({ source: 'dem', exaggeration: EXAG }); else set3d(false); applyFilter(); map.addImage('star', star(), { pixelRatio: 2 }); map.addImage('home', house(), { pixelRatio: 2 }); for (const k in MINE) map.addImage('c-' + k, badge(MINE[k]), { pixelRatio: 2 }); drawFavs(); });
map.on('error', e => { if (!/no tile/.test(e.error?.message)) console.warn('map', e.error?.message); });

let is3d = true;
function set3d(on, pitch) {
  is3d = on;
  $('#view3d').setAttribute('aria-pressed', is3d); $('#view3d').textContent = is3d ? '3D' : '平面';
  if (map.getLayer('landmarks')) { // 還沒載入就按的，載完再套用
    map.setTerrain(is3d ? { source: 'dem', exaggeration: EXAG } : null);
    for (const l of ['buildings3d', 'roofs3d', 'landmarks']) map.setLayoutProperty(l, 'visibility', is3d ? 'visible' : 'none');
    map.setLayoutProperty('buildings2d', 'visibility', is3d ? 'none' : 'visible');
  }
  if (pitch != null) map.easeTo({ pitch, bearing: is3d ? map.getBearing() : 0, duration: calm ? 0 : 600 });
}
$('#view3d').onclick = () => set3d(!is3d, is3d ? 0 : tilt < 10 ? TILT : tilt);

/* ---------- 右下按鈕 ---------- */
const ease = o => map.easeTo({ duration: calm ? 0 : 300, ...o });
let aim = null; // 連按時從目標值往下加，不會被動畫吃掉
map.on('moveend', () => aim = null);
$('#ctl').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.zoom) { aim = { zoom: Math.min(18, Math.max(8, (aim?.zoom ?? map.getZoom()) + +b.dataset.zoom)) }; const a = aim; ease(a); aim = a; }
  else if (b.dataset.turn) { aim = { bearing: (aim?.bearing ?? map.getBearing()) + +b.dataset.turn }; const a = aim; ease(a); aim = a; }
  else if (b.id === 'north') ease({ bearing: 0 });
  else if (b.id === 'tiltBtn') { const on = $('#tiltBox').hidden; $('#tiltBox').hidden = !on; b.setAttribute('aria-expanded', on); }
};
const bar = $('#tilt');
function drawCtl() {
  const p = Math.round(map.getPitch()), a = map.getBearing();
  bar.firstChild.style.bottom = `${p / MAXTILT * 100}%`; bar.setAttribute('aria-valuenow', p); bar.setAttribute('aria-valuetext', `${p} 度`); $('#tiltVal').textContent = `${p}°`;
  $('#north').hidden = Math.abs(a) < 1; $('#north svg').style.transform = `rotate(${-a}deg)`;
}
map.on('move', drawCtl); drawCtl();
map.on('pitchend', () => { if (is3d) { tilt = Math.round(map.getPitch()); try { localStorage.setItem('tilt', tilt); } catch {} } });
function setTilt(v) { v = Math.min(MAXTILT, Math.max(0, v)); if (!is3d && v > 0) set3d(true); map.jumpTo({ pitch: v }); }
const drag = e => { const r = bar.getBoundingClientRect(); setTilt((r.bottom - e.clientY) / r.height * MAXTILT); };
bar.onpointerdown = e => { bar.setPointerCapture(e.pointerId); drag(e); };
bar.onpointermove = e => { if (bar.hasPointerCapture(e.pointerId)) drag(e); };
bar.onkeydown = e => { const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]; if (d) { e.preventDefault(); setTilt(map.getPitch() + d); } };

/* ---------- 定位 ---------- */
let me = null, meAt = 0, away = false; // away：人在地圖範圍外（例如還在台灣），舊位置不能再用
function setMe(c) { const [w, s, e, n] = map.getMaxBounds().toArray().flat(); away = c.longitude < w || c.longitude > e || c.latitude < s || c.latitude > n; me = away ? null : [c.longitude, c.latitude]; meAt = Date.now(); if (me) { const r = regOf(me[1], me[0]); if (r !== hereReg) setReg(hereReg = r); } }
geo.on('geolocate', e => { setMe(e.coords); if (sheet.classList.contains('open') && !current && cat !== 'todo' && cat !== 'fav') render(); onMove(e.coords.accuracy); });
geo.on('outofmaxbounds', e => { setMe(e.coords); toast('你現在不在地圖範圍內，到了波登湖附近再按'); });
geo.on('error', e => toast(e.code === 1 ? '沒有定位權限，請到手機設定允許這個網頁使用位置' : '暫時收不到 GPS，到戶外再試一次'));
const dist = p => {
  if (!me) return null;
  const r = Math.PI / 180, a = Math.sin((p.lat - me[1]) * r / 2) ** 2 + Math.cos(me[1] * r) * Math.cos(p.lat * r) * Math.sin((p.lon - me[0]) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
const km = d => d == null ? '' : d < 1 ? `${Math.round(d * 100) * 10} m` : `${d.toFixed(d < 10 ? 1 : 0)} km`;

/* ---------- 地點面板 ---------- */
const sheet = $('#sheet'); let cat = null, kind = '', current = null; // kind 是清單裡的小分類，空的就是全部
// 三種高度：拉開、平常（露出分類）、縮到只剩橫槓。縮著時點地圖不會自己彈回來
function openSheet(on) { sheet.classList.toggle('open', on); if (on) mini(false); document.body.classList.toggle('sheet-open', on); $('#grip').setAttribute('aria-expanded', on); }
function mini(on) { sheet.classList.toggle('mini', on); document.body.classList.toggle('sheet-mini', on); }
$('#grip').onclick = () => { if (sheet.classList.contains('mini')) return mini(false); const on = !sheet.classList.contains('open'); if (on && !current) render(); openSheet(on); };
// 橫槓和分類按鈕都能上下滑，面板跟著手指走；輕撥一下到下一段，慢慢拖就停在最近的一段
let sw = null;
const stops = () => { const h = sheet.offsetHeight, sb = parseFloat(getComputedStyle($('#body')).paddingBottom) - 20; return [0, h - 142 - sb, h - 44 - sb]; };
function settle(i) { sheet.classList.remove('drag'); sheet.style.transform = ''; openSheet(i === 0); mini(i === 2); }
for (const el of [$('#grip'), $('#cats')]) {
  el.addEventListener('touchstart', e => {
    if (e.touches.length > 1) return; const t = e.touches[0];
    sw = { x: t.clientX, y: t.clientY, top: new DOMMatrix(getComputedStyle(sheet).transform).m42, at: stops(), was: sheet.classList.contains('open') ? 0 : sheet.classList.contains('mini') ? 2 : 1, log: [[e.timeStamp, t.clientY]] };
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (!sw) return; const t = e.touches[0], d = t.clientY - sw.y;
    if (sw.side) return e.preventDefault(); // 橫滑不動面板，但要攔下來，不然瀏覽器會吃掉接著的那一下點擊
    if (!sw.on) { const w = Math.abs(t.clientX - sw.x); if (Math.max(Math.abs(d), w) < 10) return; if (w > Math.abs(d)) { sw.side = true; return e.preventDefault(); } sw.on = true; sheet.classList.add('drag'); }
    e.preventDefault(); sw.now = Math.min(sw.at[2], Math.max(0, sw.top + d)); sw.log.push([e.timeStamp, t.clientY]);
    if (sw.now < sw.at[1] && sw.was && !sw.drawn) { sw.drawn = true; if (!current) render(); }
    sheet.style.transform = `translateY(${sw.now}px)`;
  }, { passive: false });
  el.addEventListener('touchend', e => {
    const s = sw; sw = null; if (s?.side) return e.preventDefault(); if (!s?.on) return; e.preventDefault(); // 滑完不算按到按鈕
    const [t1, y1] = s.log.at(-1), [t0, y2] = s.log.find(l => t1 - l[0] <= 100), v = e.timeStamp - t1 > 80 ? 0 : (y1 - y2) / Math.max(1, t1 - t0);
    let i = [0, 1, 2].sort((a, b) => Math.abs(s.at[a] - s.now) - Math.abs(s.at[b] - s.now))[0];
    if (v < -.3) i = s.now < s.at[1] ? 0 : 1; else if (v > .3) i = s.now > s.at[1] ? 2 : 1;
    settle(i);
  });
  el.addEventListener('touchcancel', () => { const s = sw; sw = null; if (s?.on) settle(s.was); });
}

const TABS = { todo: ['待辦', '#8a4b08'], ...Object.fromEntries(['school', 'eat', 'shop', 'move'].map(k => [k, CATS[k]])), fav: ['收藏', '#946200'], ...Object.fromEntries(['health', 'office', 'see'].map(k => [k, CATS[k]])) };
$('#cats').innerHTML = Object.entries(TABS).map(([k, [n, c]]) => `<button type="button" data-cat="${k}" style="--c:${c}" aria-pressed="false">${n}</button>`).join('');
$('#cats').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  showAll = false; const was = cat; cat = cat === b.dataset.cat && !current ? null : b.dataset.cat; if (cat !== was) kind = ''; current = null; trail = [];
  for (const x of $('#cats').children) x.setAttribute('aria-pressed', x.dataset.cat === cat);
  applyFilter(); render(); openSheet(!!cat);
};
// 今天有開：藏起今天確定休息的，查不到時間的留著。關掉再開 App 就恢復成關
let openNow = false, openDay = 0;
const canOpen = () => ['eat', 'shop', 'health', 'office', 'see'].includes(cat), sieve = () => openNow && canOpen();
const onDay = () => { const t = berlin(); return t.m * 100 + t.d; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && sieve() && onDay() !== openDay) { applyFilter(); if (!current) render(); } });
// 全部地點：不分類別，整張地圖的點都畫出來；再按一次或選分類就恢復
let showAll = false;
const DOT = ['interpolate', ['linear'], ['zoom'], 9, 4, 14, ['case', ['==', ['get', 'near'], 1], 6, 8]], DOT_ALL = ['interpolate', ['linear'], ['zoom'], 9, 3, 13, 5, 16, 8];
$('#allBtn').onclick = () => {
  showAll = !showAll; if (showAll) { cat = current = null; kind = ''; trail = []; for (const x of $('#cats').children) x.setAttribute('aria-pressed', false); render(); openSheet(false); }
  applyFilter(); toast(showAll ? `地圖上顯示全部 ${places.filter(p => !p.off && !p.way).length} 個地點，放大才看得到店名` : '恢復成只標重點地點');
};
// 沒選分類時只突出重點地點；選了分類就全部列出
function applyFilter() {
  openDay = onDay(); $('#allBtn').setAttribute('aria-pressed', showAll); if (!map.getLayer('place-dot')) return;
  const key = ['==', ['get', 'key'], 1], one = ['all', ['==', ['get', 'cat'], cat], kind ? ['==', ['get', 's'], kind] : true, sieve() ? ['!', ['in', ['id'], ['literal', places.filter(p => p.cat === cat && closed(p.hours)).map(p => p.id)]]] : true], near = ['==', ['get', 'near'], 1], on = cat in CATS;
  for (const l of ['place-dot', 'place-name']) map.setFilter(l, showAll ? null : on ? one : key); map.setPaintProperty('place-dot', 'circle-radius', showAll ? DOT_ALL : DOT);
  for (const l of ['dot-more', 'name-more', 'dot-near', 'name-near']) { map.setFilter(l, l.endsWith('near') ? near : ['all', ['!', key], ['!', near]]); map.setLayoutProperty(l, 'visibility', on || showAll ? 'none' : 'visible'); }
}
// 城市切換：記住上次選的；定位到另一個城市時跟著換
const REG = { rv: '拉芬斯堡', fn: '腓特烈港', x: '其他地方' };
const regOf = (y, x) => y >= 47.74 && y <= 47.83 && x >= 9.55 && x <= 9.68 ? 'rv' : y >= 47.63 && y <= 47.70 && x >= 9.38 && x <= 9.55 ? 'fn' : 'x';
let reg = 'rv', hereReg = null; try { reg = REG[localStorage.getItem('reg')] ? localStorage.getItem('reg') : 'rv'; } catch {}
function setReg(r) { reg = r; try { localStorage.setItem('reg', r); } catch {} }
const far = p => { const [x, y] = p.r === 'fn' ? [9.4737, 47.6532] : HOME.center; return Math.hypot((p.lon - x) * .67, p.lat - y); }; // 沒定位時：腓特烈港從市區車站算，其他從校區算
const brief = p => p.r === 'x' ? p.zh : p.zh.replace(new RegExp(`（${REG[p.r]}[ 的]?`), '（').replace('（）', ''); // 清單已經選了城市，不用再寫一次
/* ---------- 收藏 ---------- */
let favs = []; try { favs = tidy(JSON.parse(localStorage.getItem('fav') || '[]')); } catch {}
const favOf = p => favs.find(f => idOf(f) === (p.pin ? p.z || idOf({ x: p.lon, y: p.lat }) : p.zh));
const titleOf = f => f.n || f.z || MINE[f.c]?.[0] || '我的點';
const asPlace = f => byName[f.z] || { pin: 1, z: f.z, zh: titleOf(f), de: `${f.y.toFixed(5)}, ${f.x.toFixed(5)}`, lat: f.y, lon: f.x, addr: f.a, tel: f.t, hours: f.s, hd: f.d };
// 住處：有設就用設的；以前只取名「宿舍」的也認得
const homeOf = () => favs.find(f => f.h) || favs.find(f => !f.c && !f.o && !byName[f.z]?.way && (/宿舍/.test(f.n) || /學生宿舍/.test(f.z || ''))); // 選過類別或說過不是住處（o）的，名字有宿舍也不算
const isHome = p => { const f = favOf(p); return !!f && f === homeOf(); };
function star() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 60; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = Math.PI * (i / 5 - .5), r = i % 2 ? 11 : 25; g.lineTo(30 + r * Math.cos(a), 32 + r * Math.sin(a)); }
  g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#7a4f00'; g.stroke(); g.fillStyle = '#f2b01e'; g.fill();
  return g.getImageData(0, 0, 60, 60);
}
function house() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 68; g.lineJoin = 'round'; g.beginPath();
  for (const [x, y] of [[34, 8], [61, 33], [53, 33], [53, 59], [15, 59], [15, 33], [7, 33]]) g.lineTo(x, y);
  g.closePath(); g.lineWidth = 9; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#17465c'; g.fill(); g.fillStyle = '#ffd36b'; g.fillRect(28, 40, 12, 19);
  return g.getImageData(0, 0, 68, 68);
}
// 自己加的點：類別顏色的圓牌，中間一個字
function badge([, color, word]) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 60; g.beginPath(); g.arc(30, 30, 25, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 28px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 30, 32); return g.getImageData(0, 0, 60, 60);
}
// 地圖字型沒有表情符號，標籤上先拿掉，清單裡照樣顯示
const label = s => s.replace(/[^\u0020-\u024f\u1e00-\u1eff\u2010-\u2026\u3001-\u30ff\u3400-\u9fff\uff01-\uff5e]/g, '').trim();
function drawFavs() { const H = homeOf(); map.getSource('favs')?.setData({ type: 'FeatureCollection', features: favs.map((f, i) => ({ type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [f.x, f.y] }, properties: { h: f === H ? 1 : 0, k: f === H ? 'home' : f.c ? 'c-' + f.c : 'star', name: byName[f.z] && !f.n ? '' : label(titleOf(f)) } })) }); }
function saveFavs() { try { localStorage.setItem('fav', JSON.stringify(favs)); } catch { toast('這個瀏覽器不能存收藏，關掉就會不見'); } drawFavs(); }
const favRow = (f, at) => `<button class="row" type="button" ${at} style="--c:${MINE[f.c]?.[1] || '#946200'}"><span><b>${f === homeOf() ? '🏠 ' : ''}${esc(titleOf(f))}</b>${f.m || (f.n && f.z) ? `<small>${esc(f.m.split('\n')[0] || f.z)}</small>` : ''}</span><span class="end"><span class="d">${km(dist({ lat: f.y, lon: f.x }))}</span>${f.s && f !== homeOf() ? open({ hours: f.s }) : ''}</span></button>`;
let sorting = false;
function renderFav() {
  const H = homeOf(), rest = favs.filter(f => f !== H); if (rest.length < 2) sorting = false;
  const top = H ? favRow(H, `data-fav="${favs.indexOf(H)}"`) + '<div class="acts"><button class="btn main" type="button" data-gohome="walk">走回住處</button><button class="btn" type="button" data-gohome="bike">騎回住處</button></div>' + (Math.hypot((H.x - 9.60304) * 74900, (H.y - 47.75745) * 111200) < 300 ? rows([byName['從 Weingartshof 宿舍去商學院']]) : '')
    : favs.length ? '<p class="sub">還沒設住處。打開你住的地方，按「設為我住的地方」。</p><div class="acts"><button class="btn" type="button" data-home>找宿舍</button></div>' : '';
  const list = rest.map((f, k) => !sorting ? favRow(f, `data-fav="${favs.indexOf(f)}"`) : `<div class="row sort" style="--c:#946200"><span><b>${esc(titleOf(f))}</b></span><button class="btn" type="button" data-up="${k}" aria-label="往上移"${k ? '' : ' disabled'}>↑</button><button class="btn" type="button" data-down="${k}" aria-label="往下移"${k < rest.length - 1 ? '' : ' disabled'}>↓</button></div>`).join('');
  $('#body').innerHTML = (favs.length ? top + list + (rest.length > 1 ? `<div class="acts"><button class="btn" type="button" data-sort>${sorting ? '排好了' : '調整順序'}</button></div>` : '') : '<p class="sub">還沒有收藏。打開地點卡片按「收藏」，或長按地圖加自己的點。</p><p class="sub">先設好你住的地方，迷路時按一下就能算路回去。</p><div class="acts"><button class="btn main" type="button" data-home>找宿舍</button></div>')
    + `<h3>備份</h3><p class="sub">收藏、待辦和你改的時間只存在這支手機，刪掉主畫面圖示就會不見。把備份文字存到 LINE 或備忘錄，之後可以貼回來。</p><div class="acts">${favs.length || ticks.size || mine.length || hrs.length || anyHid(hid) ? '<button class="btn" type="button" data-bak>複製備份文字</button>' : ''}<button class="btn" type="button" data-res>貼上還原</button></div>`;
}
const favBox = p => { const f = favOf(p); return f ? `<div class="note fav"><b>${isHome(p) ? '🏠 我住的地方' + (f.n && f.n !== '我住的地方' ? '：' + esc(f.n) : '') : '★ ' + esc(f.n || '已收藏')}</b>${f.m ? `<p>${esc(f.m).replace(/\n/g, '<br>')}</p>` : ''}<button class="btn" type="button" data-edit>${p.pin ? '修改內容' : '改名字和筆記'}</button></div>` : ''; };
const form = $('#form'), shut = () => { form.hidden = true; document.activeElement?.blur(); };
const newFav = p => { const f = p.pin ? { x: p.lon, y: p.lat, n: p.street || '', m: '' } : { z: p.zh, x: p.lon, y: p.lat, n: '', m: '' }; favs.push(f); return f; };
// 住處只有一個：換之前先問，舊的留在收藏
function setHome(p) {
  const old = homeOf(), f0 = favOf(p); if (old && old === f0) return;
  const done = () => { const f = f0 || newFav(p); if (!f0 && p.pin) f.n = '我住的地方'; for (const x of favs) delete x.h; f.h = 1; delete f.c; delete f.o; saveFavs(); show(p.pin ? asPlace(f) : p); toast('已設為住處，算路時可以從這裡出發'); };
  if (!old) return done();
  form.innerHTML = `<div class="bar"><h2>換住處</h2><button type="button" data-ok>取消</button></div><div class="in"><p>現在的住處是「${esc(titleOf(old))}」。</p><p>要改成「${esc(p.zh)}」嗎？舊的會留在收藏裡。</p><div class="acts"><button class="btn main" type="button" data-swap>改成這裡</button></div></div>`;
  form.hidden = false; form.oninput = null; form.onclick = e => { if (e.target.closest('[data-ok]')) shut(); else if (e.target.closest('[data-swap]')) { shut(); done(); } };
}
function goHome(mode) { const f = homeOf(); if (!f) return; from = null; keepFrom = false; current = null; go(mode, { p: [f.x, f.y], name: titleOf(f) }); }
// 自己加的點可以重選位置
function moveFav(f) {
  shut(); endTrip(); trail = []; perch(null); openSheet(false); level(); map.jumpTo({ center: [f.x, f.y], zoom: Math.max(map.getZoom(), 17.3) });
  panel(`${X}<b>點一下「${esc(titleOf(f))}」正確的位置</b><p>可以先移動地圖再點，放大看得到門牌號碼。</p>`);
  picking = ([x, y]) => {
    const o = [f.x, f.y], put = c => { [f.x, f.y] = c; saveFavs(); show(asPlace(f)); };
    let nx = +x.toFixed(6); const ny = +y.toFixed(6); while (!f.z && favs.some(g => g !== f && idOf(g) === idOf({ x: nx, y: ny }))) nx = +(nx + .00001).toFixed(6); // 收藏靠座標認，完全重疊會被當成同一個，錯開約 1 公尺
    panel(''); put([nx, ny]); peek(current); openSheet(true); toast('已移動，點這裡復原', () => { put(o); peek(current); toast('已復原'); });
  };
}
// 住處附近最近的公車站、超市、藥局、家醫科：照走路距離排，斷網也算得出來
let nearData = null, nearHits = []; const loadNear = () => nearData ??= fetch('near.json').then(r => r.json()).catch(() => { nearData = null; return null; });
async function nearHome(p) {
  const N = await loadNear(), at = $('#near'); if (!at || current !== p) return; if (!N) { at.innerHTML = ''; return; }
  const m = (x, y) => Math.hypot((x - p.lon) * .674, y - p.lat) * 111.2;
  const gp = places.filter(q => q.s === '診所' && /家醫|家庭醫/.test(q.zh + q.note) && !/目前不收新病人|沒有列家醫科/.test(q.note)).map(q => [q.zh, q.lon, q.lat, q]);
  let R = null; if (inArea([p.lon, p.lat])) { at.innerHTML = '<h3>離住處最近的</h3><p class="sub">計算走路距離中…</p>'; R = await loadRouter().catch(() => null); }
  const hits = [];
  for (const [L, k, n, same] of [[N.b, 'b', '公車站', q => q.cat === 'move' && /公車站/.test(q.zh)], [N.s, 's', '超市', q => q.s === '超市食品'], [N.p, 'p', '藥局', q => q.s === '藥局'], [gp, 'g', '家醫科（要先預約）']]) {
    const C = L.map(s => [m(s[1], s[2]), s]).sort((a, b) => a[0] - b[0]), want = k === 's' ? 4 : 1; let best = []; // 超市列四家，其他列一家
    // 走路不會比直線短，所以直線已經超過目前最遠的那一家就不用再算
    if (R) for (const [d, s] of C) { if (best.length === want && d >= best.at(-1).d || d > 12) break; await new Promise(r => setTimeout(r)); if (!at.isConnected) return; const w = R.find([p.lon, p.lat], [s[1], s[2]], 'walk'); if (!w.error) best = [...best, { d: w.m / 1000, min: w.min, s }].sort((a, b) => a.d - b.d).slice(0, want); }
    if (!best.length) best = C.slice(0, want).map(([d, s]) => ({ d, s }));
    for (const h of best) {
      const s = h.s, c = s[3] || places.filter(same).map(q => [Math.hypot((q.lon - s[1]) * .674, q.lat - s[2]) * 111.2, q]).filter(x => x[0] < .07).sort((a, b) => a[0] - b[0])[0]?.[1];
      hits.push({ ...h, n, p: c || { pin: 1, plain: 1, zh: k === 'b' ? `${s[0]} 公車站` : s[0], de: `${n}・OpenStreetMap 的資料，沒有另外查證`, lat: s[2], lon: s[1] } });
    }
  }
  if (!at.isConnected || current !== p) return; nearHits = hits;
  at.innerHTML = `<h3>離住處最近的</h3>${hits.map((h, i) => `<button class="row" type="button" data-near="${i}" style="--c:#17465c"><span><b>${esc(h.p.zh)}</b><small>${h.n}${h.min == null ? '・直線距離' : `・走路約 ${hm(h.min)}`}</small></span><span class="d">${km(h.d)}</span></button>`).join('')}<p class="src">${hits.every(h => h.min != null) ? '照實際走路的距離排。' : '直線距離的那幾項，實際走路會比較遠。'}家醫科只從這張地圖收錄的診所裡找。有沒有開、公車班次，出門前先查。</p>`;
}
// 分享：名字、地址和 Google 地圖連結；筆記和電話不傳
async function share(p) {
  const text = [p.zh, p.addr, `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`].filter(Boolean).join('\n');
  if (navigator.share) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('已複製，貼到 LINE 就能傳'); } catch { toast('分享失敗，請改用「複製地址」'); }
}
const homeBtn = p => p.off || p.plain || isHome(p) || !(p.pin || favOf(p) || /宿舍|旅館/.test(p.zh)) ? '' : '<button class="btn" type="button" data-home1>設為我住的地方</button>';
// 換成別的類別，或說這裡不是住處
function notHome(f, c) {
  const o = { ...f }, was = f === homeOf(); if (c) f.c = c; else delete f.c;
  if (was) { delete f.h; f.o = 1; if (f.n === '我住的地方') f.n = ''; } saveFavs(); if (!was) return;
  toast(`${c ? `已改成${MINE[c][0]}，` : ''}不再是你住的地方，點這裡復原`, () => { for (const x of favs) delete x.h; for (const k in f) delete f[k]; Object.assign(f, o); saveFavs(); shut(); if (current) show(asPlace(f)); else render(); });
}
// back：從營業時間那張回來，停在那顆鈕，不要又跳出鍵盤
function editFav(p, c, back) {
  let f = favOf(p); if (!f) { f = newFav(p); if (c) f.c = c; saveFavs(); }
  const H = f === homeOf();
  form.innerHTML = `<div class="bar"><h2>收藏</h2><button type="button" data-ok>完成</button></div><div class="in"><p class="sub">${esc(p.pin ? p.de : p.zh)}</p><label>名字<input id="fn" maxlength="30" placeholder="例如：宿舍" autocomplete="off" value="${esc(f.n)}"></label>${f.z ? '' : `<p class="lab" id="cl">類別</p><div class="pick" role="group" aria-labelledby="cl">${[['home', ['我住的地方', '#946200']], ...Object.entries(MINE), ['', ['其他', '#946200']]].map(([k, [n, c]]) => `<button type="button" data-c="${k}" style="--c:${c}" aria-pressed="${k === (H ? 'home' : f.c || '')}">${n}</button>`).join('')}</div><label>地址<input id="fa" maxlength="120" placeholder="例如：Saumweg 8, 88214 Ravensburg" autocomplete="off" value="${esc(f.a || '')}"></label><label>電話<input id="ft1" type="tel" maxlength="30" autocomplete="off" value="${esc(f.t || '')}"></label><div id="fh"></div>`}<label>筆記<textarea id="fm" maxlength="500" rows="5" placeholder="例如：洗衣房在地下室">${esc(f.m)}</textarea></label><p class="src">邊打邊存，只存在這支手機。不要寫密碼。</p><div class="acts">${f.z ? H ? '<button class="btn" type="button" data-nohome>這裡不是我住的地方</button>' : '' : '<button class="btn" type="button" data-move>移動位置</button>'}<button class="btn" type="button" data-del>移除收藏</button></div></div>`;
  // 住處不用填時間；填過的先留著不顯示，換回別的類別就會再出現
  const hoursBox = () => { if (!f.z) $('#fh').innerHTML = f === homeOf() ? '' : `<p class="lab">營業時間</p>${f.s ? `<p class="sub">${esc(f.s).replace(/\n/g, '<br>')}</p>` : ''}<div class="acts"><button class="btn" type="button" data-fhours>${f.s ? '改' : '填'}營業時間</button></div>`; };
  hoursBox(); form.hidden = false; const fb = back && $('[data-fhours]'); if (fb) { fb.scrollIntoView({ block: 'center' }); fb.focus({ preventScroll: true }); } else $('#fn').focus();
  form.oninput = () => { f.n = $('#fn').value.trim(); f.m = $('#fm').value.trim(); if (!f.z) for (const [k, i] of [['a', '#fa'], ['t', '#ft1']]) { const v = $(i).value.trim(); if (v) f[k] = v; else delete f[k]; } saveFavs(); };
  form.onclick = e => { if (e.target.closest('[data-fhours]')) return editHours(asPlace(f), () => editFav(asPlace(f), '', true)); const k = e.target.closest('[data-c]'); if (k) { if (k.dataset.c === 'home') { if (f === homeOf()) return; const old = homeOf(); if (old) return setHome(asPlace(f)); f.h = 1; f.n ||= '我住的地方'; delete f.c; delete f.o; saveFavs(); toast('已設為住處，算路時可以從這裡出發'); } else notHome(f, k.dataset.c); $('#fn').value = f.n; for (const b of form.querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', b === k); hoursBox(); } else if (e.target.closest('[data-nohome]')) { shut(); notHome(f, ''); show(p); } else if (e.target.closest('[data-move]')) moveFav(f); else if (e.target.closest('[data-del]')) { favs = favs.filter(x => x !== f); saveFavs(); shut(); current = null; if (cat === 'fav') { trail = []; render(); } else show(p); toast('已移除，點這裡復原', () => { favs.push(f); saveFavs(); if (cat === 'fav' && !current) render(); else if (current) show(current); toast('已復原'); }); } else if (e.target.closest('[data-ok]')) { shut(); show(p.pin ? asPlace(f) : p); } };
}
function restore() {
  form.innerHTML = '<div class="bar"><h2>貼上還原</h2><button type="button" data-ok>取消</button></div><div class="in"><label>把整段備份文字貼在這裡<textarea id="ft" rows="7"></textarea></label><p id="fe" class="tip" role="alert"></p><button class="btn main" type="button" data-go2>還原</button><p class="src">會跟現在的收藏合併，不會刪掉原本的。</p></div>';
  form.hidden = false; $('#ft').focus(); form.oninput = null;
  form.onclick = e => {
    if (e.target.closest('[data-ok]')) return shut(); if (!e.target.closest('[data-go2]')) return;
    try {
      const { f, t, w = [], h, s = [] } = unpack($('#ft').value), ids = new Set(TODO.flatMap(s => s[2].map(i => i[0])));
      favs = merge(favs, f); saveFavs(); for (const x of t) if (ids.has(x)) ticks.add(x); try { localStorage.setItem('todo', JSON.stringify([...ticks])); } catch {}
      mine = tidyTodo([...w, ...mine]); saveMine(); if (h) { hid = mergeHid(hid, h); saveHid(); } if (s.length) { hrs = mergeHrs(hrs, s); saveHrs(); } shut(); render(); toast(`還原了 ${f.length} 個收藏${w.length ? `、${w.length} 個待辦` : ''}${s.length ? `、${s.length} 個改過的時間` : ''}`);
    } catch (err) { $('#fe').textContent = err.message === 'broken' ? '這段文字被改過或少了一截，回去整段重新複製。' : '找不到備份內容，要從「波登湖地圖備份」開始整段貼上。'; }
  };
}
async function backup() {
  const s = pack(favs, [...ticks], mine, hid, hrs);
  try { await navigator.clipboard.writeText(s); toast('備份文字已複製，貼到 LINE 或備忘錄存好'); }
  catch { form.innerHTML = `<div class="bar"><h2>備份文字</h2><button type="button" data-ok>完成</button></div><div class="in"><label>長按全選再複製<textarea rows="9" readonly>${s}</textarea></label></div>`; form.hidden = false; form.oninput = null; form.onclick = e => { if (e.target.closest('[data-ok]')) shut(); }; $('#form textarea').select(); }
}

/* 自己改營業時間：直接換掉卡片的時間，清單和「今天有開」就跟著變；原本的留在 h0 */
let hrs = []; try { hrs = tidyHrs(JSON.parse(localStorage.getItem('hrs') || '[]')); } catch {}
function wear() { const M = new Map(hrs.map(h => [h.z, h])); for (const p of places) { const h = M.get(p.zh); if (!h && !('h0' in p)) continue; p.h0 ??= p.hours || ''; p.hours = h ? h.s : p.h0; p.hd = h ? h.d || '之前' : ''; } }
wear();
function saveHrs() { try { localStorage.setItem('hrs', JSON.stringify(hrs)); } catch { toast('這個瀏覽器不能存時間，關掉就會不見'); } wear(); applyFilter(); }
const canHours = p => p.pin ? !p.z && !!favOf(p) && !isHome(p) : !!p.hours || (p.cat !== 'move' && !/宿舍/.test(p.zh));
// 官網要連網路；車站和公車站連到的是查班次的頁面
const webBtn = p => p.web ? `<a class="btn" href="${esc(p.web)}" target="_blank" rel="noopener noreferrer" data-web>${/bahnhof\.de|bodo\.de/.test(p.web) ? '查班次' : '官方網站'}</a>` : '';
const hoursBtn = p => canHours(p) ? `<button class="btn" type="button" data-hours>${p.hours ? '改' : '填'}營業時間</button>` : '';
const hoursRow = p => p.hd ? `<dt>時間</dt><dd>${esc(p.hours).replace(/\n/g, '<br>')}<small class="hd">你${p.pin || !p.h0 ? '填' : '改'}的（${esc(p.hd)}）</small><button class="undo" type="button" data-unhours>${p.pin || !p.h0 ? '清掉這個時間' : '還原成原本的時間'}</button></dd>`
  : p.hours || p.nh ? `<dt>時間</dt><dd>${p.nh ? '沒查到可靠來源，去之前先確認' : esc(p.hours).replace(/\n/g, '<br>')}</dd>` : '';
// s 空的就是拿掉自己改的
function setHours(p, s) {
  const t = berlin(), d = `${t.y}-${String(t.m).padStart(2, 0)}-${String(t.d).padStart(2, 0)}`;
  if (p.pin) { const f = favOf(p); if (!f) return; if (s) { f.s = s; f.d = d; } else { delete f.s; delete f.d; } saveFavs(); }
  else { hrs = hrs.filter(h => h.z !== p.zh); if (s && s !== p.h0) hrs.push({ z: p.zh, s, d }); saveHrs(); }
  if (current) show(current);
}
function clearHours(p) {
  const f = p.pin && favOf(p), o = p.pin ? { s: f.s, d: f.d } : hrs.find(h => h.z === p.zh); setHours(p, '');
  toast(p.pin || !p.h0 ? '已清掉，點這裡復原' : '已還原，點這裡復原', () => { if (p.pin) { Object.assign(f, o); saveFavs(); } else { hrs = hrs.filter(h => h.z !== p.zh); hrs.push(o); saveHrs(); } if (current) show(current); toast('已復原'); });
}
// back：從收藏表單進來的，存好或取消後回到那張
function editHours(p, back) {
  const known = parse(p.hours), W = structuredClone(known || Array(8).fill(null)); for (const x of W) for (const r of x || []) if (r[1] === '24:00') r[1] = '00:00'; // 時間選單沒有 24:00
  const time = (i, k, e) => `<input type="time" data-t="${i},${k},${e}" value="${W[i][k][e]}" aria-label="${DAYS[i]}${W[i].length > 1 ? `第 ${k + 1} 段` : ''}${e ? '關店' : '開店'}">`;
  const draw = () => {
    const box = $('#form .in'), y = box?.scrollTop || 0;
    $('#hrs').innerHTML = W.map((x, i) => `<div class="hr"><div><b>${DAYS[i]}</b><span class="seg" role="group" aria-label="${DAYS[i]}">${[['open', '有開'], ['shut', '休息'], ['', '不確定']].map(([v, n]) => `<button type="button" data-d="${i}" data-v="${v}" aria-pressed="${v === (x ? x.length ? 'open' : 'shut' : '')}">${n}</button>`).join('')}</span></div>${(x || []).map((r, k) => `<div class="ts">${time(i, k, 0)}<span>到</span>${time(i, k, 1)}${k ? `<button type="button" data-less="${i}" aria-label="拿掉${DAYS[i]}第 2 段">✕</button>` : ''}</div>`).join('')}${x?.length === 1 ? `<button class="undo" type="button" data-more="${i}">＋ 中午有休息，加第二段</button>` : ''}${i ? '' : '<button class="undo" type="button" data-same>週二到週五都跟週一一樣</button>'}</div>`).join(''); if (box) box.scrollTop = y;
  };
  form.innerHTML = `<div class="bar"><h2>營業時間</h2><button type="button" data-ok>取消</button><button type="button" data-keep>存好</button></div><div class="in"><p id="he" class="tip" role="alert"></p><p class="sub">${esc(p.zh)}</p>${p.hours && !known ? `<p class="sub">原本寫的是：<br>${esc(p.hours).replace(/\n/g, '<br>')}</p>` : ''}<div id="hrs"></div><p class="src">照門口貼的填。不知道的留「不確定」。開到半夜，關店選 00:00。只存在這支手機。</p><button class="btn main" type="button" data-keep>存好</button></div>`;
  draw(); form.hidden = false; $('#form .in').scrollTop = 0;
  // 「都跟週一一樣」的復原：was 記每天原本的和蓋上去的；按完又自己改過的那天就不動。表單關了提示跟著收
  const was = {}, box = $('#hrs'), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const undo = () => { if (form.hidden || !box.isConnected) return; for (const i in was) { if (eq(W[i], was[i].put)) W[i] = was[i].old; delete was[i]; } draw(); $('#he').textContent = ''; toast('已復原'); };
  const leave = () => { if ($('#toast').onclick === undo) { $('#toast').onclick = null; $('#toast').classList.remove('on'); } shut(); };
  form.oninput = e => { const t = e.target.dataset.t?.split(','); if (t) W[t[0]][t[1]][t[2]] = e.target.value; $('#he').textContent = ''; };
  form.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { d, v, more, less } = b.dataset; $('#he').textContent = '';
    if ('ok' in b.dataset) { leave(); return back?.(); }
    if (d) { if (v === 'open') { if (!W[d]?.length) W[d] = [['', '']]; } else W[d] = v ? [] : null; draw(); $(`#hrs [data-d="${d}"][data-v="${v}"]`).focus({ preventScroll: true }); }
    else if (more) { W[more].push(['', '']); draw(); } else if (less) { W[less].pop(); draw(); }
    else if ('same' in b.dataset) { for (let i = 1; i < 5; i++) { was[i] = { old: was[i] && eq(W[i], was[i].put) ? was[i].old : W[i], put: structuredClone(W[0]) }; W[i] = structuredClone(W[0]); } draw(); toast('週二到週五已改成跟週一一樣，點這裡復原', undo); }
    else if ('keep' in b.dataset) {
      const bad = problem(W) || (format(W) ? '' : '至少要填一天，或按「取消」'); if (bad) { $('#he').textContent = bad; $('#form .in').scrollTop = 0; return; }
      leave(); const s = format(W); if (known && s === format(parse(p.hours))) return back?.(); setHours(p, !p.pin && p.h0 && s === format(parse(p.h0) || [null]) ? '' : s); toast('時間已存好'); back?.();
    }
  };
}

/* 待辦：勾選只存在這支手機 */
let ticks = new Set(); try { ticks = new Set(JSON.parse(localStorage.getItem('todo') || '[]')); } catch {}
const saveTicks = () => { try { localStorage.setItem('todo', JSON.stringify([...ticks])); } catch { toast('這個瀏覽器不能存勾選，關掉就會不見'); } };
// 自己打的待辦：沒有分段的放在最上面，其他的放在那一段底下
let mine = [], myEdit = null; try { mine = tidyTodo(JSON.parse(localStorage.getItem('mine') || '[]')); } catch {}
function saveMine() { try { localStorage.setItem('mine', JSON.stringify(mine)); } catch { toast('這個瀏覽器不能存待辦，關掉就會不見'); } }
let hid = tidyHid(); try { hid = tidyHid(JSON.parse(localStorage.getItem('hid') || '{}')); } catch {}
function saveHid() { try { localStorage.setItem('hid', JSON.stringify(hid)); } catch { toast('這個瀏覽器不能存待辦，關掉就會不見'); } }
const mineRows = L => L.map(x => x.i === myEdit ? `<form class="my" data-my="${x.i}"><input type="text" maxlength="100" aria-label="修改待辦" value="${esc(x.s)}"><button class="btn">存好</button></form>`
  : `<div class="my${x.d ? ' done' : ''}" data-my="${x.i}"><label><input type="checkbox"${x.d ? ' checked' : ''}><span>${esc(x.s)}</span></label><button type="button" data-myedit aria-label="修改">改</button><button type="button" data-mydel aria-label="刪除">刪</button></div>`).join('');
const addBox = (g, hint) => `<form class="add" data-sec="${g}"><input${g ? '' : ' id="newTodo"'} type="text" maxlength="100" placeholder="${hint}" aria-label="${g ? hint : '新增待辦'}" autocomplete="off" enterkeyhint="done"><button class="btn">新增</button></form>`;
// 一段的狀況：不需要的不算；全部做完才能收起來或刪除，又有沒做的就會自己出現
function sec(k) {
  const [t, sub, items] = TODO[SEC.indexOf(k)], L = items.filter(i => !hid.d.includes(i[0])), own = mine.filter(x => x.g === k), n = L.filter(i => ticks.has(i[0])).length + own.filter(x => x.d).length, all = L.length + own.length, full = all > 0 && n === all;
  return { k, t, sub, L, own, n, all, full, gone: full && hid.x.includes(k), fold: full && hid.f.includes(k) };
}
const secOf = id => SEC[TODO.findIndex(s => s[2].some(i => i[0] === id))];
function progress() { const S = SEC.map(sec).filter(s => !s.gone), all = S.reduce((a, s) => a + s.all, 0), n = S.reduce((a, s) => a + s.n, 0); return [n, all]; }
// 重畫但留在原位，展開的也留著
function redraw() { if (cat !== 'todo' || current) return; const y = $('#body').scrollTop, o = opened(), c = $('.cold')?.open; renderTodo(true); for (const id of o) { const d = $(`[data-todo=${id}]`); if (d) d.open = true; } if (c) $('.cold').open = true; $('#body').scrollTop = y; }
const offer = k => { if (k && sec(k).full && !hid.k.includes(k)) tidyUp(k); };
// 整段做完：收起來、刪除或留著
function tidyUp(k) {
  const s = sec(k), done = how => {
    const old = structuredClone(hid); shut(); hid.f = hid.f.filter(x => x !== k); if (!hid.k.includes(k)) hid.k.push(k); if (how) hid[how].push(k); saveHid(); redraw();
    if (how === 'x') toast(`已刪除「${s.t}」，點這裡復原`, () => { hid = old; if (!hid.k.includes(k)) hid.k.push(k); saveHid(); redraw(); toast('已復原'); });
  };
  form.innerHTML = `<div class="bar"><h2>「${s.t}」做完了</h2><button type="button" data-how="">取消</button></div><div class="in"><p>這一段的 ${s.all} 項都打勾了，要怎麼處理？</p><div class="acts col"><button class="btn main" type="button" data-how="f">收起來</button><button class="btn" type="button" data-how="x">刪除</button><button class="btn" type="button" data-how="">留著</button></div><p class="src">收起來只剩一行，點一下就能再打開。刪除會連自己加的一起刪，之後在待辦最下面找得回來。</p></div>`;
  form.hidden = false; form.oninput = null; form.onclick = e => { const b = e.target.closest('[data-how]'); if (b) done(b.dataset.how); };
}
function regain() {
  const L = [...SEC.map(sec).filter(s => s.gone).map(s => ['x', s.k, `整段「${s.t}」`, `${s.all} 項`]), ...TODO.flatMap(s => s[2].filter(i => hid.d.includes(i[0])).map(i => ['d', i[0], i[1], s[0]]))]; if (!L.length) return shut();
  form.innerHTML = `<div class="bar"><h2>找回刪掉的</h2><button type="button" data-ok>完成</button></div><div class="in">${L.map(([k, id, t, sub]) => `<div class="my"><span class="was"><b>${t}</b><small>${sub}</small></span><button class="btn" type="button" data-put="${k}" data-v="${id}">放回去</button></div>`).join('')}${L.length > 1 ? '<div class="acts"><button class="btn main" type="button" data-all>全部放回去</button></div>' : ''}</div>`;
  form.hidden = false; form.oninput = null; form.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if ('ok' in b.dataset) return shut();
    if ('all' in b.dataset) hid.x = [], hid.d = []; else hid[b.dataset.put] = hid[b.dataset.put].filter(v => v !== b.dataset.v); saveHid(); redraw(); regain();
  };
}
$('#body').addEventListener('submit', e => {
  e.preventDefault(); const box = e.target.querySelector('input'), s = box.value.trim(), id = e.target.dataset.my, g = e.target.dataset.sec;
  if (id) { if (s) mine.find(x => x.i === id).s = s; myEdit = null; } else { if (!s) return; if (mine.length >= 100) return toast('最多 100 項，先刪掉做完的'); mine.push({ i: Math.random().toString(36).slice(2, 12), s, ...(g ? { g } : {}) }); if (g) { hid.k = hid.k.filter(x => x !== g); saveHid(); } }
  saveMine(); redraw(); if (!id) $(`.add[data-sec="${g}"] input`).focus({ preventScroll: true });
});
$('#body').addEventListener('click', e => {
  const a = e.target.closest('[data-tidy],[data-unfold],[data-regain],[data-skip]');
  if (a) {
    const { tidy: t, unfold: u, skip } = a.dataset;
    if (t) tidyUp(t); else if (u) { hid.f = hid.f.filter(x => x !== u); saveHid(); redraw(); } else if (skip) {
      hid.d.push(skip); saveHid(); redraw(); toast('已拿掉，點這裡復原', () => { hid.d = hid.d.filter(x => x !== skip); saveHid(); redraw(); toast('已復原'); }); offer(secOf(skip));
    } else regain();
    return;
  }
  const b = e.target.closest('[data-myedit],[data-mydel]'); if (!b) return; const id = b.closest('[data-my]').dataset.my, k = mine.findIndex(x => x.i === id);
  if ('myedit' in b.dataset) { myEdit = id; redraw(); $('#body .my input[type=text]').focus({ preventScroll: true }); return; }
  const [x] = mine.splice(k, 1); saveMine(); redraw(); toast('已刪除，點這裡復原', () => { mine.splice(k, 0, x); saveMine(); redraw(); toast('已復原'); }); offer(x.g);
});
const byName = Object.fromEntries(places.map(p => [p.zh, p]));
function renderTodo(keep) {
  const asked = hid.k.filter(k => sec(k).full); if (asked.length < hid.k.length) { hid.k = asked; saveHid(); } // 又有沒做的，下次整段做完要再問
  const [n, all] = progress(), S = SEC.map(sec), lost = hid.d.length + S.filter(s => s.gone).length;
  if (!keep) myEdit = null; $('#body').innerHTML = `<div id="mine"><h3>我的待辦</h3>${mineRows(mine.filter(x => !x.g))}${addBox('', '例如：買雪靴')}</div><h3>交換生待辦</h3>${all ? `<p class="prog"><span>做完 ${n} / ${all}</span><progress max="${all}" value="${n}"></progress></p>` : ''}${COLD}` + S.filter(s => !s.gone).map(({ k, t, sub, L, own, all, full, fold }) => fold ? `<button class="fold" type="button" data-unfold="${k}" aria-expanded="false"><b>${t}</b><span>${all} 項都做完了</span></button>` : `<h3 class="sec">${t}${full ? `<button type="button" data-tidy="${k}">收起來或刪除</button>` : ''}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}` + L.map(([id, what, why, bring, ok, at, day]) => `<details class="todo${ticks.has(id) ? ' done' : ''}" data-todo="${id}"><summary><input type="checkbox" aria-label="${what}，做完了"${ticks.has(id) ? ' checked' : ''}><span>${what}</span></summary><p>${why}</p>${bring ? `<p><b>要帶：</b>${bring}</p>` : ''}${at.map(z => `<button class="btn" type="button" data-id="${byName[z].id}">${esc(z)}</button>`).join('')}${id === 'card' ? '<button class="btn" type="button" data-opencard>打開紙卡</button>' : ''}${['offline', 'home', 'card'].includes(id) ? '' : `<p class="src"><b class="${ok ? 'yes' : 'no'}">${ok ? '已查證' : '未能查證'}</b>${ok ? `${day || checked} 對過${ok}` : '一般情況，去之前先確認'}</p>`}<button class="skip" type="button" data-skip="${id}">我不需要這項</button></details>`).join('') + mineRows(own) + addBox(k, `在「${t}」加一項`)).join('') + (lost ? `<div class="acts"><button class="btn" type="button" data-regain>找回刪掉的項目（${lost}）</button></div>` : '') + '<p class="src">規定可能改變，學校、居留和保險以國際處和官方通知為準。</p>';
}
$('#body').addEventListener('change', e => {
  const on = e.target.checked, my = e.target.closest('[data-my]'), d = e.target.closest('[data-todo]'); if (e.target.type !== 'checkbox' || !(my || d)) return;
  const x = my && mine.find(x => x.i === my.dataset.my), k = my ? x.g : secOf(d.dataset.todo), was = k && sec(k).full; (my || d).classList.toggle('done', on);
  if (my) { if (on) x.d = 1; else delete x.d; saveMine(); } else { ticks[on ? 'add' : 'delete'](d.dataset.todo); saveTicks(); }
  if (!k) return; const [n, all] = progress(); $('.prog span').textContent = `做完 ${n} / ${all}`; $('.prog progress').value = n;
  if (sec(k).full !== was) { redraw(); if (on) offer(k); }
});
const KINDS = ['當天來回', '鄰國', '德國其他城市', '更遠的城市', '轉車和機場', '餐廳', '快餐', '咖啡甜點', '麵包', '酒吧', '超市食品', '商場', '藥妝', '衣鞋', '書和生活用品', '手機電器', '理髮', '修理和服務', '醫院和報警', '藥局', '診所', '牙醫', '市府和居留', '銀行', '郵局', '電信', '健保', '其他', '景點', '博物館', '電影和表演', '運動', '溫泉'];
// 清單右邊的今天時間；沒查到就留白，點開卡片才說明
function open(p) { const t = today(p.hours); return t ? `<small>${t.split('、').join('<br>')}</small>` : ''; }
function render() {
  if (cat === 'todo' || cat === 'fav') { cat === 'todo' ? renderTodo() : renderFav(); $('#body').scrollTop = 0; return; }
  const all = places.filter(p => !cat || p.cat === cat), num = k => all.filter(p => p.r === k).length, r = num(reg) ? reg : 'rv', here = all.filter(p => p.r === r), S = sieve(), ok = p => !S || !closed(p.hours), n = L => L.filter(ok).length, subs = cat ? [...new Set(here.map(p => p.s).filter(Boolean))].sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b)) : [];
  if (kind && !subs.includes(kind)) { kind = ''; applyFilter(); }
  const list = here.filter(p => (!kind || p.s === kind) && ok(p)), chip = (k, n, c) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${n} ${c}</button>`;
  list.sort(me ? (a, b) => dist(a) - dist(b) : (a, b) => b.key - a.key || far(a) - far(b));
  if (S) { const known = p => /^(\d|全天)/.test(today(p.hours) || '') ? 0 : 1; list.sort((a, b) => known(a) - known(b)); } // 確定有開的排前面
  $('#body').innerHTML = `<div class="seg" role="group" aria-label="城市">${Object.entries(REG).filter(([k]) => num(k)).map(([k, n]) => `<button type="button" data-reg="${k}" aria-pressed="${k === r}">${n} ${num(k)}</button>`).join('')}</div>${subs.length > 1 || canOpen() ? `<div class="kinds" role="group" aria-label="篩選">${canOpen() ? `<button type="button" data-open aria-pressed="${openNow}">今天有開</button>` : ''}${subs.length > 1 ? chip('', '全部', n(here)) + subs.map(k => chip(k, k, n(here.filter(p => p.s === k)))).join('') : ''}</div>` : ''}${S && holiday(berlin()) ? '<p class="sub">今天是假日，留下來的也可能沒開。</p>' : ''}` + (list.length ? rows(list) : '<p class="sub">這裡今天都休息。關掉「今天有開」就會全部列出來。</p>');
  if (kind) $('[data-kind][aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#body').scrollTop = 0;
}
// 超過三個月沒重新確認的資料要講明
const stale = p => p.ok && Date.now() - new Date(p.d || checked) > 92 * 864e5;
const rows = L => L.map(p => `<button class="row" type="button" data-id="${p.id}" style="--c:${CATS[p.cat][1]}"><span><b>${esc(brief(p))}</b>${p.zh.startsWith(p.de) ? '' : `<small>${esc(p.de)}</small>`}</span><span class="end"><span class="d">${km(dist(p))}</span>${open(p)}</span></button>`).join('');
const backBtn = () => `<button class="back" type="button">${trail.at(-1)?.p ? '← 上一頁' : '← 回清單'}</button>`;
function show(p) {
  current = p;
  if (p.own) { const L = p.own.filter(f => favs.includes(f)); $('#body').innerHTML = `${backBtn()}<h2>這裡有 ${L.length} 個你加的點</h2><p>點一個打開。</p>${L.map(f => favRow(f, `data-fav="${favs.indexOf(f)}"`)).join('')}`; $('#body').scrollTop = 0; return; } // 圖示疊在一起的收藏
  if (p.inside) { $('#body').innerHTML = `${backBtn()}<h2>${esc(p.zh)}</h2><p>點一個打開。</p>${rows(p.inside)}`; $('#body').scrollTop = 0; return; } // 一棟裡有好幾張卡
  if (p.pin) {
    const d = km(dist(p)), f = favOf(p); if (f) { const s = isHome(p) ? '' : f.s; Object.assign(p, { zh: titleOf(f), addr: f.a, tel: f.t, hours: s, hd: s && (f.d || '之前') }); } const num = (p.tel || '').replace(/(?!^\+)\D/g, '');
    $('#body').innerHTML = `${backBtn()}${f?.c && !isHome(p) ? `<p class="tag" style="--c:${MINE[f.c][1]}">${MINE[f.c][0]}</p>` : ''}<h2>${esc(p.zh)}</h2><p>${p.de}${d ? `・離你 ${d}` : ''}</p>${favBox(p)}${f || p.street ? '' : `<p class="lab" id="sl">這是什麼地方？選一個就會收藏</p><div class="pick" role="group" aria-labelledby="sl"><button type="button" data-home1 style="--c:#946200">我住的地方</button>${Object.entries(MINE).map(([k, [n, c]]) => `<button type="button" data-save="${k}" style="--c:${c}">${n}</button>`).join('')}<button type="button" data-edit style="--c:#946200">其他</button></div>`}${p.addr || p.tel || p.hours ? `<dl>${p.addr ? `<dt>地址</dt><dd lang="de">${esc(p.addr)}</dd>` : ''}${hoursRow(p)}${p.tel ? `<dt>電話</dt><dd>${num ? `<a href="tel:${num}">${esc(p.tel)}</a>` : esc(p.tel)}</dd>` : ''}</dl>` : ''}<div class="acts">${p.street && !f ? `<button class="btn main" type="button" data-num>放大找${p.no ? ` ${esc(p.no)} 號` : '門牌'}</button>` : ''}<button class="btn${p.street && !f ? '' : ' main'}" type="button" data-go="walk">走過去</button><button class="btn" type="button" data-go="bike">騎過去</button><button class="btn" type="button" data-from>從這裡出發</button>${f || p.street ? homeBtn(p) : ''}${hoursBtn(p)}${p.addr ? '<button class="btn" type="button" data-copy>複製地址</button>' : ''}${f || !p.street ? '' : '<button class="btn" type="button" data-edit>☆ 收藏</button>'}<button class="btn" type="button" data-share>分享</button></div>${isHome(p) ? '<div id="near"></div>' : ''}`;
    $('#body').scrollTop = 0; if (isHome(p)) nearHome(p); return;
  }
  const maps = isIOS ? `https://maps.apple.com/?q=${encodeURIComponent(p.de)}&ll=${p.lat},${p.lon}` : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
  const d = km(dist(p));
  $('#body').innerHTML = `${backBtn()}<p class="tag" style="--c:${CATS[p.cat][1]}">${CATS[p.cat][0]}</p><h2>${esc(p.zh)}</h2><p lang="de">${esc(p.de)}${d ? `・離你 ${d}` : ''}</p>
    ${favBox(p)}${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}${p.way ? '<div id="way"></div>' : ''}
    <dl>${p.addr ? `<dt>地址</dt><dd lang="de">${esc(p.addr)}</dd>` : ''}${hoursRow(p)}${p.tel ? `<dt>電話</dt><dd><a href="tel:${esc(p.tel)}">${esc(p.tel)}</a></dd>` : ''}</dl>
    ${p.go ? `<h3>往哪裡、多久一班</h3><ul class="go">${p.go.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="sub">班次不是即時的，出門前用 <a href="https://bodo.de/fahren/fahrplanauskunft/" target="_blank" rel="noopener">bodo 官網</a> 查當天時間（要網路）。</p>` : ''}${p.off && !p.info ? '<p class="sub">這裡在離線地圖的範圍外，到那邊要用線上地圖。</p>' : ''}
    ${(p.sec || []).map(([t, L]) => `<h3>${esc(t)}</h3><ul class="go">${L.map(x => Array.isArray(x) ? `<li>${phone(esc(x[0]))} <a class="lk" href="${esc(x[1])}" target="_blank" rel="noopener noreferrer">${esc(x[2])}</a></li>` : `<li>${phone(esc(x))}</li>`).join('')}</ul>`).join('')}${p.see ? `<h3>相關卡片</h3>${rows(p.see.map(z => byName[z]))}` : ''}
    <div class="acts">${p.off || p.way ? '' : '<button class="btn main" type="button" data-go="walk">走過去</button><button class="btn" type="button" data-go="bike">騎過去</button><button class="btn" type="button" data-fly>在地圖上看</button>'}${favOf(p) ? '' : '<button class="btn" type="button" data-edit>☆ 收藏</button>'}${p.way ? '' : homeBtn(p)}${p.info ? '' : hoursBtn(p)}${p.addr ? '<button class="btn" type="button" data-copy>複製地址</button>' : ''}<button class="btn" type="button" data-share>分享</button>${webBtn(p)}${p.way || p.info ? '' : `<a class="btn" href="${maps}" target="_blank" rel="noopener">用 ${isIOS ? 'Apple' : 'Google'} 地圖導航</a>`}</div>${isHome(p) ? '<div id="near"></div>' : ''}
    ${stale(p) ? '<p class="src old"><b class="no">太久沒確認</b>去之前先上網查。</p>' : ''}<p class="src"><b class="${p.ok ? 'yes' : 'no'}">${p.ok ? '已查證' : '未能查證'}</b>${p.ok ? `${p.d || checked} 對過${esc(p.ok)}。時間可能變動，去之前先確認。` : `${p.d || checked} 找不到官方資料可以對，內容來自${esc(p.src)}，去之前一定要再確認。`}${p.hd ? '你改的時間不算在內。' : ''}</p>`;
  if (p.way) drawWay(p);
  $('#body').scrollTop = 0; if (isHome(p)) nearHome(p);
}
const phone = s => s.replace(/\+49[\d ]{8,}\d|\b0800[\d ]{6,}\d/, n => `<a href="tel:${n.replace(/ /g, '')}">${n}</a>`);
// 固定路線卡（宿舍到商學院）：路線和步驟都寫在卡片裡，不用算路，斷網也能看
const WAYS = { bus: '公車', walk: '走路', bike: '單車', night: '末班車後' }; let wayM = 'bus', wayD = 'to';
const wayLeg = p => p.way[wayM][wayD] || p.way[wayM].back;
function drawWay(p) {
  const w = wayLeg(p), one = !p.way[wayM].to, tab = (k, n, on) => `<button type="button" data-${k}="${n[0]}" aria-pressed="${on}">${n[1]}</button>`;
  $('#way').innerHTML = `<div class="seg" role="group" aria-label="怎麼去">${Object.entries(WAYS).map(n => tab('way', n, n[0] === wayM)).join('')}</div>${one ? '' : `<div class="seg" role="group" aria-label="方向">${[['to', '去學校'], ['back', '回宿舍']].map(n => tab('wayd', n, n[0] === wayD)).join('')}</div>`}<p class="sum"><b>${esc(w.sum)}</b></p><ol class="go">${w.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol><div class="acts"><button class="btn main" type="button" data-wayshow>在地圖上看這條路</button></div>${w.when ? `<h3>多久一班</h3><ul class="go">${w.when.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}<p class="sub">${wayM === 'bus' ? '班次是 2027 年 1 月查的，國定假日照週日開。出門前用 <a href="https://bodo.de/fahren/fahrplanauskunft/" target="_blank" rel="noopener">bodo 官網</a> 查當天時間（要網路）。' : '路燈和路況照開放地圖的資料寫，沒有實地走過。下雪結冰時建議搭公車。'}</p>`;
}
function showWay(p) {
  const { line, sum } = wayLeg(p), a = line[0], b = line.at(-1), name = wayM === 'night' || wayD === 'back' ? '商學院回宿舍' : '宿舍去商學院';
  endTrip(); perch(null); path = { a, b, line, own: false }; draw({ parts: [{ line }], a, b, from: a, to: b, gap: [0, 0] });
  panel(`${X}<b>${name}：${WAYS[wayM === 'night' ? 'walk' : wayM]}</b><p>${esc(wayM === 'night' ? p.way.walk.back.sum : sum)}</p><div class="acts"><button class="btn main" type="button" data-wayback="${p.id}" data-m="${wayM}" data-d="${wayD}">看步驟</button><button class="btn" type="button" data-r="all">看全程</button></div><p class="src">白圈是起點，藍圈是終點。以現場標誌為準。</p>`);
  openSheet(false); overview();
}
function fly(p) {
  openSheet(false);
  map.flyTo({ center: [p.lon, p.lat], zoom: p.cat === 'see' ? 15 : 16, padding: { bottom: 170, top: 60, left: 0, right: 0 }, duration: calm ? 0 : 2200 });
}
// 看卡片時地圖停在面板上方看得到的那一塊
function peek(p) { if (!p.off) map.jumpTo({ center: [p.lon, p.lat], zoom: p.cat === 'see' ? 15 : 16, padding: { bottom: Math.min(innerHeight * .66, 600), top: 60, left: 0, right: 0 } }); }
// 一次退一張：打開卡片前記住地圖的位置、清單捲到哪、待辦展開了哪些
let trail = [], perched = null;
const opened = () => [...document.querySelectorAll('.todo[open]')].map(d => d.dataset.todo);
const view = () => ({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding(), d3: is3d });
const look = ({ d3, ...v }) => map.jumpTo(d3 === is3d ? v : { ...v, pitch: map.getPitch() }); // 中途切過 3D 或平面，就保持現在的
const fromHomeList = () => { const t = trail.at(-1)?.p, f = homeOf(); return f && t && isHome(t) && nearHits.some(h => h.p === current) ? [f.x, f.y] : null; }; // 這張卡是從住處的「離住處最近的」點進來的
const sameAs = p => current && current.zh === p.zh && current.lat === p.lat && current.lon === p.lon;
function enter(p, move) {
  const on = sheet.classList.contains('open') || perched; if (!on) trail = []; // 面板收著時點地圖，算重新開始
  if (!on || !sameAs(p)) { trail.push({ p: on ? current : null, v: view(), y: $('#body').scrollTop, open: opened() }); if (trail.length > 30) trail.splice(1, 1); }
  perch(null); show(p); if (move) move(p);
}
function goBack() {
  const t = trail.pop(); perch(null); if (t) look(t.v);
  if (t?.p) show(t.p); else { current = null; render(); if (cat === 'todo') for (const id of t?.open || []) { const d = $(`[data-todo=${id}]`); if (d) d.open = true; } }
  $('#body').scrollTop = t?.y || 0;
}
// 按「在地圖上看」以後留一顆鈕，回到打開這張卡之前：前一張卡或清單，還有地圖原本的位置。要再看這張卡，把面板拉上來就是
function perch(s) { perched = s; $('#undoFly').hidden = !s; }
$('#undoFly').onclick = () => { const s = perched; trail = s.trail; look(s.v); goBack(); openSheet(!!current || !!cat); };
$('#body').onclick = async e => {
  const row = e.target.closest('[data-id]');
  const seg = e.target.closest('[data-reg]'); if (seg) { setReg(seg.dataset.reg); render(); return; }
  const kd = e.target.closest('[data-kind]'); if (kd) { kind = kd.dataset.kind; applyFilter(); render(); return; }
  if (e.target.closest('[data-open]')) { openNow = !openNow; applyFilter(); render(); return; }
  const wt = e.target.closest('[data-way],[data-wayd]'); if (wt) { if (wt.dataset.way) wayM = wt.dataset.way; else wayD = wt.dataset.wayd; drawWay(current); $(wt.dataset.way ? `[data-way=${wayM}]` : `[data-wayd=${wayD}]`).focus({ preventScroll: true }); return; }
  if (e.target.closest('[data-wayshow]')) return showWay(current);
  if (row) enter(places[row.dataset.id], peek);
  else if (e.target.closest('.back')) goBack();
  else if (e.target.closest('[data-fav]')) enter(asPlace(favs[e.target.closest('[data-fav]').dataset.fav]), peek);
  else if (e.target.closest('[data-near]')) enter(nearHits[e.target.closest('[data-near]').dataset.near].p, peek);
  else if (e.target.closest('[data-home1]')) setHome(current);
  else if (e.target.closest('[data-web]')) { if (!navigator.onLine) { e.preventDefault(); toast('這個要連網路才能看'); } }
  else if (e.target.closest('[data-share]')) share(current);
  else if (e.target.closest('[data-gohome]')) goHome(e.target.closest('[data-gohome]').dataset.gohome);
  else if (e.target.closest('[data-num]')) { const p = current; openSheet(false); level(); map.jumpTo({ center: [p.lon, p.lat], zoom: 17.3 }); toast(`沿著街找${p.no ? ` ${p.no} 號` : '門牌'}，長按那一棟`, null, 9000); }
  else if (e.target.closest('[data-sort]')) { sorting = !sorting; const y = $('#body').scrollTop; renderFav(); $('#body').scrollTop = y; }
  else if (e.target.closest('[data-up],[data-down]')) {
    const b = e.target.closest('[data-up],[data-down]'), H = homeOf(), rest = favs.filter(f => f !== H), i = +(b.dataset.up ?? b.dataset.down), j = b.dataset.up != null ? i - 1 : i + 1, y = $('#body').scrollTop;
    if (rest[j]) { [rest[i], rest[j]] = [rest[j], rest[i]]; favs = H ? [H, ...rest] : rest; saveFavs(); renderFav(); $('#body').scrollTop = y; }
  }
  else if (e.target.closest('[data-save]')) editFav(current, e.target.closest('[data-save]').dataset.save);
  else if (e.target.closest('[data-hours]')) editHours(current);
  else if (e.target.closest('[data-unhours]')) clearHours(current);
  else if (e.target.closest('[data-edit]')) editFav(current);
  else if (e.target.closest('[data-bak]')) backup();
  else if (e.target.closest('[data-res]')) restore();
  else if (e.target.closest('[data-opencard]')) openSos('sosCard');
  else if (e.target.closest('[data-home]')) { $('#q').value = '宿舍'; $('#find').onclick(); }
  else if (e.target.closest('[data-fly]')) { perch({ v: view(), trail: [...trail] }); fly(current); }
  else if (e.target.closest('[data-go]')) go(e.target.closest('[data-go]').dataset.go, current.pin ? { p: [current.lon, current.lat], name: current.zh } : { p: [current.lon, current.lat], name: current.zh }, fromHomeList());
  else if (e.target.closest('[data-from]')) { startAt([current.lon, current.lat], isHome(current) ? '住處' : current.zh, !trip); openSheet(false); if (trip) compute(); else toast('出發點記住了，再選要去哪裡'); }
  else if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(current.addr); toast('地址已複製'); } catch { toast('複製失敗，請長按地址'); } }
};
// 手指常偏幾個像素：先看正下方，沒有再往外找一圈，最遠 10 px，不然小建築很容易點不到
function model({ x, y }) {
  for (const r of [0, 5, 10]) for (let i = 0; i < (r ? 8 : 1); i++) { const a = i * Math.PI / 4, b = map.queryRenderedFeatures([x + r * Math.cos(a), y + r * Math.sin(a)], { layers: ['landmarks'] })[0]; if (b) return b.properties.p; }
}
map.on('click', e => {
  if (picking) { const f = picking; picking = null; f([e.lngLat.lng, e.lngLat.lat]); return; }
  const r = 14, on = L => L.filter(l => map.getZoom() >= (map.getLayer(l).minzoom || 0)); let hit = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: on(['fav', 'place-dot', 'place-name', 'dot-more', 'name-more', 'dot-near', 'name-near']) }).sort((a, b) => (b.layer.id === 'fav') - (a.layer.id === 'fav'))[0];
  // 只查手指附近偶爾會漏掉（引擎的問題，查整個畫面就有），所以圓點和收藏點再用座標算一次；疊在一起的收藏先列出來選
  if (!hit) hit = map.queryRenderedFeatures({ layers: on(['place-dot', 'dot-more', 'dot-near']) }).map(f => [e.point.dist(map.project([places[f.id].lon, places[f.id].lat])), f]).filter(x => x[0] < 20).sort((a, b) => a[0] - b[0])[0]?.[1];
  const at = f => map.project([f.x, f.y]), near = (o, r) => favs.filter(f => o.dist(at(f)) < r).sort((a, b) => o.dist(at(a)) - o.dist(at(b))), mark = near(e.point, 24)[0] || (hit?.layer.id === 'fav' && favs[hit.id]);
  if (mark) { const L = near(at(mark), 22); enter(L.length > 1 ? { zh: '這裡有好幾個你加的點', lat: mark.y, lon: mark.x, own: L } : asPlace(mark)); openSheet(true); } else if (hit) { enter(places[hit.id]); openSheet(true); }
  else { // 沒點到圓點，但點在立體模型上，就開它的卡片
    const p = is3d && byName[model(e.point)], more = p && landmarks.also?.[p.zh]; if (p) enter(more ? { zh: `這棟有 ${more.length + 1} 個地點`, lat: p.lat, lon: p.lon, inside: [p, ...more.map(z => byName[z])] } : p); openSheet(!!p);
  }
});

/* ---------- 搜尋 ---------- */
// 德文不用打對：ä=a=ae、ß=ss、Straße=Str.=strasse
const norm = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/str(a|as|ass|asse)?(?![a-z])/g, 'str').replace(/[^\p{L}\p{N}]+/gu, '');
const same = SAME.map(([w, r]) => [w.split(' ').map(norm), r]);
const hay = places.map(p => ({ p, zh: norm(p.zh), de: norm(p.de), all: norm([p.zh, p.de, p.addr, p.s, CATS[p.cat][0], p.way ? '上學路線|通學|末班車' : ''].join('|')), addr: norm(p.addr || ''), words: same.filter(([, r]) => r === p.cat || (typeof r === 'function' ? r(p) : r.test?.(p.zh))).flatMap(s => s[0]) }));
let streets = null; const loadStreets = () => streets ??= fetch('streets.json').then(r => r.json()).then(j => j.s.map(([n, t, x, y]) => ({ n, t: j.towns[t], x, y, far: Math.hypot((x - HOME.center[0]) * .67, y - HOME.center[1]), k: norm(n), all: norm(n + j.towns[t]) }))).catch(() => { streets = null; return []; });
const score = (h, t) => h.zh.startsWith(t) || h.de.startsWith(t) || h.words.some(w => w === t) ? 0 : h.zh.includes(t) || h.de.includes(t) ? 2 : h.words.some(w => w.startsWith(t) || (t.length > 1 && t.includes(w) && w.length > 1)) ? 3 : h.all.includes(t) ? 4 : 99;
// 整段德國地址貼進來也要找得到街道：拿掉郵遞區號和門牌，城市名換成清單裡的中文
const TOWN = { ravensburg: '拉芬斯堡', weingarten: '魏恩加滕', friedrichshafen: '腓特烈港', meckenbeuren: '梅肯博伊倫' };
function readAddr(q) {
  const all = q.replace(/[,，]/g, ' ').trim().split(/\s+/).filter(w => !/^(D-)?\d{5}$/.test(w)), isNo = w => /^\d{1,4}[a-z]?([+\-–/]\d+[a-z]?)*$/i.test(w);
  let W = all.filter(w => !isNo(w)); const no = W.length ? all.find(isNo) || '' : ''; if (!W.length) W = all;
  const C = W.filter(w => TOWN[norm(w)]), rest = W.filter(w => !TOWN[norm(w)]);
  return { no, words: (rest.length ? rest : W).map(norm).filter(Boolean), towns: rest.length ? C.map(w => norm(TOWN[norm(w)])) : [] };
}
async function search(q) {
  const T = q.trim().split(/\s+/).map(norm).filter(Boolean); if (!T.length) return null;
  const P = hay.map((h, i) => [Math.max(...T.map(t => score(h, t))), me ? dist(h.p) : i, h.p]).filter(r => r[0] < 99).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 60).map(r => r[2]);
  const A = readAddr(q), one = A.words.join(''), S = one.length < 2 ? [] : (await loadStreets()).map(s => [!A.towns.every(c => s.all.includes(c)) ? 9 : s.k.startsWith(one) ? 0 : A.words.every(t => s.all.includes(t)) && A.words.some(t => s.k.includes(t)) ? 1 : 9, s]).filter(r => r[0] < 9).sort((a, b) => a[0] - b[0] || (b[1].k === one) - (a[1].k === one) || a[1].far - b[1].far).slice(0, 25).map(r => r[1]);
  const F = favs.filter(f => T.every(t => norm([f.n, f.z || '', f.m, f.a || '', f === homeOf() ? '宿舍住處' : ''].join('|')).includes(t)));
  return { F, P: P.filter(p => !F.some(f => f.z === p.zh)), S, no: A.no };
}
let hits = { F: [], P: [], S: [] }, turn = 0;
async function drawHits() {
  const q = $('#q').value, n = ++turn, r = await search(q); if (n !== turn) return; hits = r || { F: [], P: [], S: [] };
  $('#hits').innerHTML = !r ? `<p class="sub">可以打中文、德文，或直接說要做什麼。</p><div class="acts">${['看醫生', '提款', '超市', '宿舍', '火車', '買藥'].map(w => `<button class="btn" type="button" data-w="${w}">${w}</button>`).join('')}</div>`
    : !r.F.length && !r.P.length && !r.S.length ? '<p class="sub">找不到。換個說法，或只打前幾個字母試試。街道只收可以離線算路的範圍。</p>'
    : r.F.map((f, i) => favRow(f, `data-f="${i}"`)).join('') + r.P.map((p, i) => `<button class="row" type="button" data-p="${i}" style="--c:${CATS[p.cat][1]}"><span><b>${esc(p.zh)}</b><small>${esc(p.de)}</small></span><span class="d">${km(dist(p))}</span></button>`).join('') + (r.S.length ? '<h3>街道</h3>' : '') + r.S.map((s, i) => `<button class="row" type="button" data-s="${i}" style="--c:#7b8b90"><span><b lang="de">${esc(s.n)}</b><small>${esc(s.t)}</small></span></button>`).join('') + (/宿舍|住處|wohnheim|dorm/i.test(q) ? '<h3>都不是你的宿舍？</h3><div class="acts"><button class="btn main" type="button" data-addr>用地址找</button></div>' : '');
  $('#hits').scrollTop = 0;
}
const closeFind = () => { $('#search').hidden = true; $('#q').blur(); };
$('#find').onclick = () => { $('#search').hidden = false; $('#q').focus(); $('#q').select(); drawHits(); loadStreets(); };
$('#qx').onclick = closeFind; $('#q').oninput = drawHits;
$('#q').onkeydown = e => { if (e.key === 'Escape') closeFind(); else if (e.key === 'Enter' && !e.isComposing) $('#q').blur(); };
$('#hits').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.w) { $('#q').value = b.dataset.w; drawHits(); return; }
  if ('addr' in b.dataset) { turn++; $('#q').value = ''; $('#q').focus(); $('#hits').innerHTML = '<h3>用地址找住的地方</h3><ol class="how"><li>在上面貼地址或打街名，例如 Saumweg 8。</li><li>點那條街，再按「放大找門牌」。</li><li>長按那一棟房子。</li><li>選「我住的地方」。</li></ol>'; return; }
  const s = hits.S[b.dataset.s], p = b.dataset.f ? asPlace(hits.F[b.dataset.f]) : b.dataset.p ? hits.P[b.dataset.p] : { pin: 1, street: s.n, no: hits.no, zh: s.n, de: `${s.t}・這是街道中段，不是門牌位置`, lat: s.y, lon: s.x };
  closeFind(); enter(p, peek); openSheet(true);
};

/* ---------- 離線算路 ---------- */
const VERB = { walk: '走到', bike: '騎到' }, box = $('#route');
let router = null, trip = null, from = null, fromName = '', keepFrom = false, picking = null, held = false, path = null; // from：手動指定的出發點；沒有就用定位。只管這一趟，換目的地就不沿用；按過「從這裡出發」（keepFrom）才留給下一趟
const loadRouter = () => router ??= new ChunkSource('graph', manifest).getBytes(0, manifest.files.graph.size).then(r => new Router(r.data)).catch(e => { router = null; throw e; });
const draw = r => map.getSource('route').setData({ type: 'FeatureCollection', features: !r ? [] : [
  ...r.parts.map(p => ({ type: 'Feature', properties: { k: p.push ? 'push' : 'go' }, geometry: { type: 'LineString', coordinates: p.line } })),
  ...[[r.a, r.from, r.gap[0]], [r.to, r.b, r.gap[1]]].filter(g => g[2] > 8).map(g => ({ type: 'Feature', properties: { k: 'gap' }, geometry: { type: 'LineString', coordinates: g.slice(0, 2) } })),
  ...[['from', r.a], ['to', r.b]].map(([k, c]) => ({ type: 'Feature', properties: { k }, geometry: { type: 'Point', coordinates: c } }))] });
// 右側按鈕碰到路線說明就先收起來，說明收起或關掉再出現
const clear = () => { const b = box.hidden ? null : box.getBoundingClientRect(); for (const e of $('#ctl').children) { const c = e.getBoundingClientRect(); e.classList.toggle('under', !!b && c.height > 0 && c.top < b.bottom + 4 && c.left < b.right); } };
{ const o = new ResizeObserver(clear); o.observe(box); o.observe($('#ctl')); addEventListener('resize', clear); }
const panel = (h, cls = '') => { box.innerHTML = h; box.className = cls; box.hidden = !h; document.body.classList.toggle('routing', !!h); };
const X = '<button class="x" type="button" data-r="end" aria-label="結束路線">×</button>';
// 路線說明收成一行，只留目的地和距離；走偏時警告和重新算路線仍會出現
let small = false;
const mn = () => `<button class="mn" type="button" data-r="mini" aria-expanded="${!small}">${small ? '展開' : '收起'}</button>`;
const startAt = (p, name, keep = false) => { from = p; fromName = name; keepFrom = keep; };
function endTrip() { if (trip || !keepFrom) { from = null; keepFrom = false; } trip = path = null; // 看固定路線時按的「從這裡出發」要留給下一趟
  picking = null; draw(null); panel(''); }
// 常用出發點：住處、Weingartshof 宿舍、商學院；目的地就是那裡時不列，住處就在宿舍時只列住處
function starts() {
  const at = z => [byName[z].lon, byName[z].lat], gap = (a, b) => Math.hypot((a[0] - b[0]) * .67, a[1] - b[1]) * 111200;
  const f = homeOf(), h = f && [f.x, f.y], d = at('學生宿舍 Weingartshof（拉芬斯堡）');
  return [h && ['住處', h], !(h && gap(h, d) < 150) && ['學生宿舍（Weingartshof）', d, 150], ['商學院', at('DHBW 拉芬斯堡校區（商學）')]].filter(s => s && inArea(s[1]) && gap(s[1], trip.p) > (s[2] || 60));
}
const quick = () => starts().map(([n], i) => `<button class="btn" type="button" data-start="${i}">從${n}出發</button>`).join('');
function ask(why) { // 沒有可用的出發點
  path = null; draw(null);
  panel(`${X}<b>${VERB[trip.mode]}${esc(trip.name)}</b><p>${why}</p><div class="acts">${quick()}<button class="btn" type="button" data-r="gps">用我的位置</button><button class="btn" type="button" data-r="pick">在地圖上點出發點</button></div>`);
}
const level = () => map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); // 清掉看卡片時留的空白，不然目的地會被路線框蓋住、看全程時也會多算
function go(mode, to, start) {
  const same = trip && trip.p[0] === to.p[0] && trip.p[1] === to.p[1]; if (!same && !keepFrom) from = null; keepFrom = false;
  if (!from && start && !inArea(me || [0, 0])) startAt(start, '住處'); // 從「離住處最近的」點進來，人又不在當地
  perch(null); small = false; trip = { mode, ...to }; openSheet(false); level(); compute(); }
function pick() {
  panel(`${X}<b>點一下地圖，選出發的地方</b><p>可以先移動或縮放地圖再點。</p><div class="acts">${quick()}</div>`);
  picking = p => { startAt(p, '你選的地點'); compute(); };
}
const OUT = '你現在的位置不在可以算路線的範圍，先在地圖上選一個出發點。';
let winter = false; try { winter = localStorage.getItem('winter') === '1'; } catch {}
// 路線 50 公尺內能進去取暖的地點，照走到的先後排；太多就平均挑五個
function warmOn(line) {
  const L = places.filter(WARM).map(p => { let best = 51, at = 0; for (let i = 1; i < line.length; i++) { const d = offLine([p.lon, p.lat], [line[i - 1], line[i]]); if (d < best) { best = d; at = i; } } return { p, best, at }; }).filter(x => x.best <= 50).sort((a, b) => a.at - b.at);
  return (L.length > 5 ? [0, 1, 2, 3, 4].map(i => L[Math.round(i * (L.length - 1) / 4)]) : L).map(x => x.p);
}
const hm = t => t < 60 ? `${t} 分鐘` : `${Math.floor(t / 60)} 小時${t % 60 ? ` ${t % 60} 分` : ''}`;
function coldBox(r, base, all) {
  const more = Math.round((r.m - base.m) / 10) * 10, mins = r.min - base.min, s0 = Math.round(base.steps / 5) * 5, s1 = Math.round(r.steps / 5) * 5, W = warmOn(r.line);
  const diff = more < 10 && s0 <= s1 ? '跟最短路一樣，沒有更好走的路。' : `比最短路多 ${km(Math.max(0, more) / 1000)}${mins > 0 ? `、約 ${hm(mins)}` : ''}${s0 > s1 ? `，階梯從 ${s0} m 減到 ${s1} m` : ''}。`;
  return `<p>${diff}${s1 && s0 <= s1 ? `有 ${s1} m 階梯避不開。` : ''}${all !== r ? `要避開全部難走的路得多走 ${km((all.m - base.m) / 1000)}，雪大時建議改搭公車。` : ''}地面仍可能結冰。</p>${W.length ? `<details class="warm"><summary>沿路可以進去取暖：${W.length} 處</summary>${W.map(p => `<button class="btn" type="button" data-warm="${p.id}"><span>${esc(p.zh)}</span><small>${esc((p.hours || '沒有營業時間資料').split('\n').join('、'))}</small></button>`).join('')}<p>週日和國定假日商店大多不開。</p></details>` : '<p>沿路沒有查到可以取暖的地方。</p>'}`;
}
async function compute(keep) {
  const t = trip, a = from || me; picking = null;
  if (!inArea(t.p)) { endTrip(); return toast('那裡不在離線算路的範圍。能算的是拉芬斯堡騎車一小時左右的範圍，還有腓特烈港、林道、梅爾斯堡和旺根，其他地方請用卡片上的地圖導航', null, 8000); }
  if (!a) return ask(away ? OUT : '還不知道你從哪裡出發。');
  if (!from && Date.now() - meAt > 6e4 && !document.querySelector('.maplibregl-user-location-dot')) return locate(); // 定位已經關掉，舊位置可能差很遠
  if (!inArea(a)) return ask(from ? '那個出發點不在可以算路線的範圍。' : OUT);
  panel(`${X}<b>計算中</b>`);
  try {
    const R = await loadRouter(); await new Promise(r => setTimeout(r, 30)); if (trip !== t) return;
    const cold = t.mode === 'walk' && winter, { r, base, all } = cold ? R.cold(a, t.p) : { r: R.find(a, t.p, t.mode) };
    if (r.error === 'from') return ask('出發點附近沒有可以走的路。'); if (r.error) { endTrip(); return toast('那個地方附近沒有可以走的路，請用卡片上的地圖導航'); }
    Object.assign(r, { a, b: t.p, own: !from }); path = r; draw(r);
    const tip = t.mode === 'walk' && r.m > 5000 ? '<p class="tip">這段路很長，建議搭火車或公車。</p>' : '';
    const walk = r.pushM >= 20 ? `<p><i class="dash"></i>虛線要下來牽車，共 ${km(r.pushM / 1000)}</p>` : '';
    panel(`${X}${mn()}<b>${VERB[t.mode]}${esc(t.name)}</b><p class="start">從${esc(from ? fromName : '你現在的位置')}出發</p><p class="sum"><strong>${km(r.m / 1000)}</strong>・約 ${hm(r.min)}・${r.up >= 5 ? `上坡約 ${Math.round(r.up / 5) * 5} m` : '幾乎沒有上坡'}</p>${tip}${walk}${cold ? coldBox(r, base, all) : ''}<p class="off">你離開路線了</p><div class="acts"><button class="btn main" type="button" data-r="again">重新算路線</button><button class="btn" type="button" data-r="all">看全程</button>${t.mode === 'walk' ? `<button class="btn" type="button" data-r="winter" aria-pressed="${winter}">❄ 冬天走法</button>` : ''}<button class="btn" type="button" data-r="pick">換出發點</button>${from ? '<button class="btn" type="button" data-r="gps">從我這裡</button>' : ''}</div><p class="src">以現場標誌為準。</p>`, small ? 'mini' : '');
    if (!keep) overview();
  } catch (e) { console.warn('route', e); if (trip === t) { endTrip(); toast('路線資料還沒存好，連上網路再試一次'); } }
}
function overview() {
  level();
  const b = new maplibregl.LngLatBounds(path.a, path.a); for (const c of [...path.line, path.b]) b.extend(c);
  map.fitBounds(b, { padding: { top: box.offsetHeight + 90, bottom: Math.max(190, Math.min(275, innerHeight * .32)), left: 40, right: 100 }, maxZoom: 17, bearing: map.getBearing(), pitch: Math.min(map.getPitch(), 40), duration: calm ? 0 : 900 });
}
// 走偏約 40 公尺才提醒；GPS 不準時放寬，免得站著不動也跳
function onMove(acc = 0) { if (me && path?.own) box.classList.toggle('lost', offLine(me, [path.a, ...path.line, path.b]) > Math.max(40, Math.min(acc, 150))); }
function locate() {
  from = null; panel(`${X}<b>正在找你的位置</b>`); const t = trip;
  navigator.geolocation.getCurrentPosition(p => { setMe(p.coords); if (trip === t) compute(); if (me && inArea(me) && !document.querySelector('.maplibregl-user-location-dot')) geo.trigger(); },
    e => { if (trip === t) ask(e.code === 1 ? '沒有定位權限，請到手機設定允許這個網頁使用位置，或直接在地圖上選。' : '暫時收不到 GPS，可以到戶外再試，或直接在地圖上選。'); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
}
box.onclick = e => {
  const wb = e.target.closest('[data-wayback]'); if (wb) { const p = places[wb.dataset.wayback]; wayM = wb.dataset.m; wayD = wb.dataset.d; if (current === p) { drawWay(p); $('#body').scrollTop = 0; } else enter(p); openSheet(true); return; } // 清單裡可能又點了別種走法，回到地圖上畫的那一條
  const w = e.target.closest('[data-warm]'); if (w) { enter(places[w.dataset.warm]); openSheet(true); return; }
  const s = e.target.closest('[data-start]'); if (s) { const [n, p] = starts()[s.dataset.start]; startAt(p, n); compute(); return; }
  const k = e.target.closest('[data-r]')?.dataset.r;
  if (k === 'end') endTrip(); else if (k === 'mini') { small = !small; box.classList.toggle('mini', small); const m = box.querySelector('.mn'); m.textContent = small ? '展開' : '收起'; m.setAttribute('aria-expanded', !small); } else if (k === 'pick') pick(); else if (k === 'gps') locate(); else if (k === 'all') overview(); else if (k === 'again') compute(true);
  else if (k === 'winter') { winter = !winter; try { localStorage.setItem('winter', winter ? '1' : '0'); } catch {} compute(); }
};
// 長按地圖選一個點
function pin(ll) {
  if (picking) return;
  enter({ pin: 1, zh: '地圖上的點', de: `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`, lat: ll.lat, lon: ll.lng }); openSheet(true);
}
let hold = null, h0 = null;
map.on('touchstart', e => { clearTimeout(hold); held = false; if (e.points.length !== 1) return; h0 = e.point; const ll = e.lngLat; hold = setTimeout(() => { held = true; pin(ll); }, 600); });
map.on('touchmove', e => { if (h0 && (e.points.length > 1 || h0.dist(e.point) > 8)) clearTimeout(hold); });
for (const k of ['touchend', 'touchcancel']) map.on(k, () => { clearTimeout(hold); if (held) setTimeout(() => held = false, 400); });
// 長按放開的那一下，不能順便按到剛滑上來的面板
document.addEventListener('click', e => { if (held) { e.stopPropagation(); e.preventDefault(); } }, true);
map.on('contextmenu', e => { e.preventDefault(); if (e.originalEvent.pointerType !== 'touch') pin(e.lngLat); });

/* ---------- 緊急頁 ---------- */
const sos = $('#sos');
// 從主畫面打開時，直接點 PDF 連結會回不來，所以走系統的分享選單，裡面就有列印
let cardFile = null;
calmNet.then(() => fetch('card.pdf')).then(r => r.ok ? r.blob() : null).then(b => { const f = b && new File([b], '緊急紙卡.pdf', { type: 'application/pdf' }); if (f && navigator.canShare?.({ files: [f] })) cardFile = f; }).catch(() => {});
function openSos(to) {
  sos.innerHTML = `<div class="bar"><h2>緊急</h2><button type="button" data-x>關閉</button></div><nav><button type="button" data-to="sos0">救命</button><button type="button" data-to="sos1">迷路</button><button type="button" data-to="sos2">護照</button><button type="button" data-to="sos3">看病</button><button type="button" data-to="sos4">歧視</button><button type="button" data-to="sosSay">德文</button><button type="button" data-to="sosCard">紙卡</button></nav><div class="in">${sosHtml(byName)}${sayHtml()}${cardHtml(!!cardFile)}</div>`;
  if (homeOf()) $('#sos [data-find]').insertAdjacentHTML('afterend', '<button class="btn at" type="button" data-gohome="walk">走回住處</button>');
  sos.hidden = false; if (me) here(me, null); if (to) $('#' + to).scrollIntoView();
}
// 報位置用：最近的卡片地點加座標，沒有網路也算得出來
function here([x, y], acc) {
  const near = places.filter(p => p.addr).map(p => [Math.hypot((p.lon - x) * .67, p.lat - y) * 111.2, p]).sort((a, b) => a[0] - b[0])[0], far = near[0] > 1;
  $('#here').innerHTML = `<b>你在這裡</b><p class="pos">${y.toFixed(5)}, ${x.toFixed(5)}</p>${far ? '' : `<p>離「${esc(near[1].zh)}」約 ${km(near[0])}</p><p lang="de">${esc(near[1].addr)}</p>`}<p class="src">${acc ? `誤差約 ${Math.round(acc)} m。` : ''}先看路牌和門牌，找不到再唸座標。</p><button class="btn" type="button" data-here>重新找</button>`;
}
$('#sosBtn').onclick = () => openSos();
sos.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if ('x' in b.dataset) sos.hidden = true;
  else if (b.dataset.gohome) { sos.hidden = true; goHome(b.dataset.gohome); }
  else if (b.dataset.to) $('#' + b.dataset.to).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  else if (b.dataset.say) { const [de, how, zh] = SAY[b.dataset.say]; sos.insertAdjacentHTML('beforeend', `<div id="big"><p lang="de">${de}</p><small>${how}</small><span>${zh}</span><button class="btn main" type="button" data-small>關閉</button></div>`); $('#big button').focus(); }
  else if ('small' in b.dataset) $('#big').remove();
  else if (b.dataset.card) navigator.share({ files: [cardFile] }).catch(e => { if (e.name !== 'AbortError') toast('打不開分享選單，改按「下載 PDF」'); });
  else if (b.dataset.place) { sos.hidden = true; enter(places[b.dataset.place], fly); openSheet(true); }
  else if ('find' in b.dataset) { sos.hidden = true; openSheet(false); if (me && document.querySelector('.maplibregl-ctrl-geolocate-active')) map.easeTo({ center: me, zoom: Math.max(map.getZoom(), 16) }, { geolocateSource: true }); else geo.trigger(); }
  else if ('here' in b.dataset) {
    b.textContent = '找位置中'; b.disabled = true;
    const bad = s => { if ($('#here')) $('#here').innerHTML = `<p>${s}</p><button class="btn" type="button" data-here>再試一次</button>`; };
    navigator.geolocation.getCurrentPosition(p => { if ($('#here')) here([p.coords.longitude, p.coords.latitude], p.coords.accuracy); },
      e => bad(e.code === 1 ? '沒有定位權限，請到手機設定允許這個網頁使用位置。先看路牌和門牌。' : '暫時收不到 GPS。先看路牌和門牌，或到窗邊、戶外再試。'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  }
};
addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#big')) $('#big').remove(); else sos.hidden = true; } });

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
  } catch { $('#offline').classList.remove('ready'); $('#offlineText').textContent = '無法離線儲存'; return null; }
}
const close = '<button class="btn" type="button" data-close>先看地圖</button>';
async function offlineDialog() {
  const s = await status(); let h;
  if (inApp) h = `<h2>先用瀏覽器打開</h2><p>現在是在聊天軟體裡面看，資料存不住。${isLine ? '按下面的按鈕換過去；如果沒反應，' : ''}從選單選「用${isIOS ? ' Safari' : '預設瀏覽器'}開啟」。</p><div class="acts">${isLine ? '<a class="btn main" href="./?openExternalBrowser=1">用瀏覽器打開</a>' : ''}${close}</div>`;
  else if (isIOS && !installed) h = `<h2>先加到主畫面，再下載</h2><p>iPhone 的 Safari 和主畫面圖示各存各的，所以順序不能反。</p><ol><li>用 Safari 打開這一頁，點「分享」</li><li>選「加入主畫面」</li><li>從主畫面的「波登湖地圖」打開</li><li>再按一次左上角的下載</li></ol><div class="acts">${close}</div>`;
  else if (!s) h = `<h2>這個瀏覽器不能存離線資料</h2><p>關掉無痕模式，或改用 ${isIOS ? 'Safari' : 'Chrome'} 打開。</p><div class="acts">${close}</div>`;
  else if (s.ready) h = `<h2>可以離線使用</h2><p>地圖、地形和地點都存在這支手機裡，開飛航模式也能看。</p><p>${isIOS ? 'iPhone 可能會清掉太久沒打開的資料，' : ''}出發前一天再打開一次，確認這裡還是綠燈。</p><p class="src">圖資日期 ${manifest.built}，共 ${mb(s.total)} MB。查班次仍然需要網路。</p><div class="acts"><button class="btn main" type="button" data-close>好</button></div>`;
  else if (s.data) h = `<h2>還差一步</h2><p>圖資已經存好，但網頁程式還沒存進手機，現在斷網會打不開。連著網路按下面的按鈕重新載入。</p><div class="acts"><button class="btn main" type="button" data-reload>重新載入</button>${close}</div>`;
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
$('#help').onclick = () => {
  $('#dlgBody').innerHTML = `<h2>怎麼用</h2>
    <dl class="how"><dt>看地圖</dt><dd>一指移動，兩指縮放或旋轉。單手拿時，點兩下、第二下不放開，上下滑就能縮放。</dd>
    <dt>下方面板</dt><dd>手指放在橫槓或分類按鈕上，上滑打開清單，下滑收起來。再往下滑一次只剩橫槓，周圍的圖示也會藏起來，地圖看得更多。橫槓往上滑或點一下就回來。</dd>
    <dt>右下按鈕</dt><dd>放大、縮小、左右轉。「傾斜」按開後，上下拉滑桿調角度，下次打開會記得。地圖轉歪時會出現指北針，按一下轉回北方。</dd>
    <dt>全部地點</dt><dd>左下角的按鈕。按下去，學校、吃喝、採買、交通、看病、辦事、景點的點會一起出現，顏色跟分類一樣。再按一次或選一個分類就恢復。</dd>
    <dt>路線說明</dt><dd>算好路線後，按「收起」只留目的地和距離，按「展開」叫回來。按 × 才會結束路線。</dd>
    <dt>找地點</dt><dd>按上面的放大鏡，打中文、德文或「看醫生」「提款」都可以，德文字母不用打對；也能貼地址找街道，再放大地圖看門牌號碼。或點下面的分類，再點清單。不選分類時，地圖上只標重點地點的名字。按「今天有開」會藏起今天休息的地方，查不到時間的排在後面。</dd>
    <dt>找自己</dt><dd>按右下最底下的圓圈圖示，清單會改成由近到遠。沒網路也能定位。</dd>
    <dt>住的地方</dt><dd>打開宿舍卡片按「設為我住的地方」，或長按地圖上的那一棟，選「我住的地方」。設錯了，在收藏的「修改內容」換成別的類別就好。之後在「收藏」或緊急頁按「走回住處」就能算路，卡片上也會列出最近的公車站、超市和藥局。</dd>
    <dt>收藏</dt><dd>打開地點卡片按「收藏」，或長按地圖選類別（朋友家、吃喝、採買等）加自己的點，可以取名和寫筆記。自己加的點還能換類別、填地址和電話、移動位置。收藏只存在這支手機，記得到「收藏」最下面複製備份文字存起來，自己的待辦和改過的時間也會一起備份。</dd>
    <dt>官方網站</dt><dd>有官網的卡片下面有「官方網站」，車站和公車站是「查班次」。都要連網路，內容大多是德文。</dd>
    <dt>營業時間</dt><dd>跟門口寫的不一樣，或卡片上沒有時間，按「改營業時間」或「填營業時間」自己填。自己加的點，在收藏的表單裡就能填。填好後清單和「今天有開」都照你填的算，按「還原成原本的時間」可以改回來。</dd>
    <dt>待辦</dt><dd>最上面可以加自己的待辦，下面是剛到時要辦的事，每一段底下也能加自己的，做完可以打勾。整段做完可以收起來或刪除，刪掉的在最下面找得回來。勾選只存在這支手機。</dd>
    <dt>路線</dt><dd>打開地點卡片按「走過去」或「騎過去」，或長按地圖任一點，不用網路。走偏時會出現「重新算路線」。能算的範圍是拉芬斯堡騎車一小時左右，還有腓特烈港、林道、梅爾斯堡和旺根；螢幕關掉時定位會停，打開就會繼續。</dd>
    <dt>冬天走法</dt><dd>走路路線可以按「❄ 冬天走法」，會盡量避開階梯、陡坡和沒鋪面的小路，並列出沿路能進去取暖的地方。地圖沒有鏟雪資料，這只代表比較不容易滑，不代表路面沒有冰。</dd>
    <dt>騎車路線</dt><dd>會避開大路、階梯、禁騎和逆向。藍色虛線是行人區或禁騎的短路段，要下來牽車。路線可能有錯，一律照現場標誌。</dd>
    <dt>沒網路</dt><dd>左上角是綠燈就能離線用。查火車班次，或用 Google、Apple 地圖導航，還是要網路。</dd>
    <dt>卡片上的標示</dt><dd>「已查證」是在寫的那天對過官方網站。「未能查證」是找不到官方資料，去之前先確認。營業時間沒有可靠來源時不會列出來。</dd></dl>
    <h2>壞了怎麼辦</h2>
    <dl class="how"><dt>打不開</dt><dd>連上網路，從主畫面圖示再開一次。</dd>
    <dt>不是綠燈</dt><dd>連 Wi-Fi，按左上角繼續下載，已經存好的不會重抓。</dd>
    <dt>畫面卡住</dt><dd>整個關掉重開；或按「3D」切成平面，會順很多。</dd>
    <dt>找不到我</dt><dd>到手機設定允許定位，走到戶外再試。</dd></dl>
    <p class="src">緊急電話：救護和消防 112，報警 110。其他號碼按上面紅色的「緊急」。</p>
    <div class="acts"><button class="btn main" type="button" data-close>知道了</button></div>`;
  dlg.showModal(); dlg.scrollTop = 0;
};
dlg.onclick = e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); else if (e.target.closest('[data-dl]')) start(); else if (e.target.closest('[data-reload]')) location.reload(); };

/* ---------- 其他 ---------- */
let tt;
function toast(s, fn, ms = 4000) { const t = $('#toast'); t.textContent = s; t.onclick = fn || null; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), fn ? 15000 : ms); }
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  calmNet.then(() => navigator.serviceWorker.register('sw.js')).then(r => {
    waitShell().then(() => { if (!ctl) status(); });
    const tell = w => toast('有新版本，點這裡更新', () => w.postMessage('update'));
    if (r.waiting && had) tell(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && had) tell(w); }); });
  }).catch(e => console.warn('sw', e.message));
  // 更新後說一次多了什麼；第一次用的人不用看
  try { if (localStorage.getItem('news') !== '2.0') { localStorage.setItem('news', '2.0'); if (had) toast('新增：宿舍附近和上學路線，點這裡看', () => { $('#toast').classList.remove('on'); enter(byName['從 Weingartshof 宿舍去商學院'], peek); openSheet(true); }); } } catch {}
  if (had) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
}
navigator.storage?.persist?.().catch(() => {});
status();
// 找畫面閃爍的原因用：網址加 ?check 才會出現，平常看不到
if (new URLSearchParams(location.search).has('check')) {
  const gl = $('#map canvas').getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info'), vis = L => on => { for (const l of L) map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none'); };
  const T = { 地形: on => map.setTerrain(on ? { source: 'dem', exaggeration: EXAG } : null), 建築: vis(['buildings3d', 'roofs3d', 'landmarks']), 陰影: vis(['hills', 'relief']), 高畫質: on => map.setPixelRatio(on ? Math.min(devicePixelRatio, 2) : 1),
    // 引擎每次移動都會先畫一張看不見的深度圖，底是白的、內容是黑綠條紋；關掉還閃就不是它
    深度: on => { const p = map.painter; if (on) delete p.maybeDrawDepth; else p.maybeDrawDepth = () => {}; map.triggerRepaint(); } };
  const d = document.createElement('div'); d.id = 'check';
  d.innerHTML = `<p>${esc(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '讀不到顯示晶片')}</p>` + Object.keys(T).map(k => `<button class="btn" type="button" aria-pressed="true" data-k="${k}">${k} 開</button>`).join('');
  d.onclick = e => { const b = e.target.closest('button'); if (!b || !map.getLayer('landmarks')) return; const on = b.getAttribute('aria-pressed') !== 'true'; T[b.dataset.k](on); b.setAttribute('aria-pressed', on); b.textContent = `${b.dataset.k} ${on ? '開' : '關'}`; };
  document.body.append(d);
}
// 從聊天軟體打開、或 iPhone 還沒加到主畫面時，一打開就說該怎麼做
if (inApp || (isIOS && !installed)) offlineDialog();
