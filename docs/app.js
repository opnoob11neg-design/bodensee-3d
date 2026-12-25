import * as maplibregl from './vendor/maplibre-gl.mjs';
import { ChunkSource, savedBytes, download } from './store.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { school: ['學校', '#7a3e9d'], move: ['交通', '#17639b'], shop: ['採買', '#a65a00'], health: ['就醫報警', '#c0302b'], office: ['辦事', '#4a5a63'], see: ['景點', '#2c7a51'] };
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const inApp = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
const isLine = /Line\//i.test(ua);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const [manifest, { places, checked }, landmarks] = await Promise.all(['data/manifest.json', 'places.json', 'landmarks.json'].map(u => fetch(u).then(r => r.json())));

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
const solid = ['all', ['!=', ['get', 'kind'], 'address'], ['!', ownModel]];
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
    places: { type: 'geojson', data: { type: 'FeatureCollection', features: places.map(p => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { cat: p.cat, name: short(p.zh), key: p.key } })) } },
    landmarks: { type: 'geojson', data: landmarks, tolerance: 0, maxzoom: 16 }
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
    { id: 'buildings2d', type: 'fill', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: ['!=', ['get', 'kind'], 'address'], layout: { visibility: 'none' }, paint: { 'fill-color': '#e0c4b0', 'fill-outline-color': '#b08d78' } },
    { id: 'buildings3d', type: 'fill-extrusion', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: solid,
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], H, 3, '#f1eadd', 15, '#ebe2d3', 40, '#dcd1c1'], 'fill-extrusion-height': H, 'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0] } },
    // 屋頂薄片跟上一層共用同一份形狀，只多顏色和高度
    { id: 'roofs3d', type: 'fill-extrusion', source: 'core', 'source-layer': 'buildings', minzoom: 13.5, filter: solid,
      paint: { 'fill-extrusion-color': ['interpolate', ['linear'], H, 5, '#c69a84', 14, '#bd8d78', 22, '#c2ae9d', 40, '#cbbfb0'], 'fill-extrusion-height': ['+', H, 0.7], 'fill-extrusion-base': H } },
    { id: 'landmarks', type: 'fill-extrusion', source: 'landmarks', minzoom: 13, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-vertical-gradient': false } },
    ...labels,
    dots('dot-more', 14.6, 5.5), dots('place-dot', 9, ['interpolate', ['linear'], ['zoom'], 9, 4, 14, 8]),
    names('name-more', 16.6, 12.5), names('place-name', 12.5, 14)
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

const EXAG = 1.3;
map.on('load', () => { map.setTerrain({ source: 'dem', exaggeration: EXAG }); applyFilter(); });
map.on('error', e => { if (!/no tile/.test(e.error?.message)) console.warn('map', e.error?.message); });

let is3d = true;
function set3d(on, pitch) {
  is3d = on;
  $('#view3d').setAttribute('aria-pressed', is3d); $('#view3d').textContent = is3d ? '3D' : '平面';
  map.setTerrain(is3d ? { source: 'dem', exaggeration: EXAG } : null);
  for (const l of ['buildings3d', 'roofs3d', 'landmarks']) map.setLayoutProperty(l, 'visibility', is3d ? 'visible' : 'none');
  map.setLayoutProperty('buildings2d', 'visibility', is3d ? 'none' : 'visible');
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
function openSheet(on) { sheet.classList.toggle('open', on); document.body.classList.toggle('sheet-open', on); $('#grip').setAttribute('aria-expanded', on); }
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
// 沒選分類時只突出重點地點；選了分類就全部列出
function applyFilter() {
  if (!map.getLayer('place-dot')) return;
  const key = ['==', ['get', 'key'], 1], one = ['==', ['get', 'cat'], cat];
  for (const l of ['place-dot', 'place-name']) map.setFilter(l, cat ? one : key);
  for (const l of ['dot-more', 'name-more']) { map.setFilter(l, ['!', key]); map.setLayoutProperty(l, 'visibility', cat ? 'none' : 'visible'); }
}
function render() {
  const list = places.filter(p => !cat || p.cat === cat);
  if (me) list.sort((a, b) => dist(a) - dist(b));
  $('#body').innerHTML = list.map(p => `<button class="row" type="button" data-id="${p.id}" style="--c:${CATS[p.cat][1]}"><span><b>${esc(p.zh)}</b>${p.zh.startsWith(p.de) ? '' : `<small>${esc(p.de)}</small>`}</span><span class="d">${km(dist(p))}</span></button>`).join('');
  $('#body').scrollTop = 0;
}
function show(p) {
  current = p;
  const maps = isIOS ? `https://maps.apple.com/?q=${encodeURIComponent(p.de)}&ll=${p.lat},${p.lon}` : `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
  const d = km(dist(p));
  $('#body').innerHTML = `<button class="back" type="button">← 回清單</button><p class="tag" style="--c:${CATS[p.cat][1]}">${CATS[p.cat][0]}</p><h2>${esc(p.zh)}</h2><p lang="de">${esc(p.de)}${d ? `・離你 ${d}` : ''}</p>
    ${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}
    <dl>${p.addr ? `<dt>地址</dt><dd lang="de">${esc(p.addr)}</dd>` : ''}${p.hours ? `<dt>時間</dt><dd>${esc(p.hours).replace(/\n/g, '<br>')}</dd>` : ''}${p.tel ? `<dt>電話</dt><dd><a href="tel:${esc(p.tel)}">${esc(p.tel)}</a></dd>` : ''}</dl>
    <div class="acts"><button class="btn main" type="button" data-fly>在地圖上看</button>${p.addr ? '<button class="btn" type="button" data-copy>複製地址</button>' : ''}<a class="btn" href="${maps}" target="_blank" rel="noopener">導航（要網路）</a></div>
    <p class="src"><b class="${p.ok ? 'yes' : 'no'}">${p.ok ? '已查證' : '未能查證'}</b>${p.ok ? `${checked} 對過${esc(p.ok)}。時間可能變動，去之前先確認。` : `${checked} 找不到官方資料可以對，內容來自${esc(p.src)}，去之前一定要再確認。`}</p>`;
  $('#body').scrollTop = 0;
}
function fly(p) {
  openSheet(false);
  map.flyTo({ center: [p.lon, p.lat], zoom: p.cat === 'see' ? 15 : 16, padding: { bottom: 130, top: 60, left: 0, right: 0 }, duration: calm ? 0 : 2200 });
}
$('#body').onclick = async e => {
  const row = e.target.closest('.row');
  if (row) show(places[row.dataset.id]);
  else if (e.target.closest('.back')) { current = null; render(); }
  else if (e.target.closest('[data-fly]')) fly(current);
  else if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(current.addr); toast('地址已複製'); } catch { toast('複製失敗，請長按地址'); } }
};
map.on('click', e => {
  const r = 14, hit = map.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ['place-dot', 'place-name', 'dot-more', 'name-more'] })[0];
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
  if (inApp) h = `<h2>先用瀏覽器打開</h2><p>現在是在聊天軟體裡面看，資料存不住。${isLine ? '按下面的按鈕換過去；如果沒反應，' : ''}從選單選「用${isIOS ? ' Safari' : '預設瀏覽器'}開啟」。</p><div class="acts">${isLine ? '<a class="btn main" href="./?openExternalBrowser=1">用瀏覽器打開</a>' : ''}${close}</div>`;
  else if (isIOS && !installed) h = `<h2>先加到主畫面，再下載</h2><p>iPhone 的 Safari 和主畫面圖示各存各的，所以順序不能反。</p><ol><li>用 Safari 打開這一頁，點「分享」</li><li>選「加入主畫面」</li><li>從主畫面的「波登湖地圖」打開</li><li>再按一次左上角的下載</li></ol><div class="acts">${close}</div>`;
  else if (!s) h = `<h2>這個瀏覽器不能存離線資料</h2><p>關掉無痕模式，或改用 ${isIOS ? 'Safari' : 'Chrome'} 打開。</p><div class="acts">${close}</div>`;
  else if (s.ready) h = `<h2>可以離線使用</h2><p>地圖、地形和地點都存在這支手機裡，開飛航模式也能看。</p><p>${isIOS ? 'iPhone 可能會清掉太久沒打開的資料，' : ''}出發前一天再打開一次，確認這裡還是綠燈。</p><p class="src">圖資日期 ${manifest.built}，共 ${mb(s.total)} MB。導航和轉乘查詢仍然需要網路。</p><div class="acts"><button class="btn main" type="button" data-close>好</button></div>`;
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
    <dt>右下按鈕</dt><dd>放大、縮小、左右轉。「傾斜」按開後，上下拉滑桿調角度，下次打開會記得。地圖轉歪時會出現指北針，按一下轉回北方。</dd>
    <dt>找地點</dt><dd>點下面的分類，再點清單。不選分類時，地圖上只標重點地點的名字。</dd>
    <dt>找自己</dt><dd>按右下最底下的圓圈圖示，清單會改成由近到遠。沒網路也能定位。</dd>
    <dt>沒網路</dt><dd>左上角是綠燈就能離線用。導航和查班次還是要網路。</dd>
    <dt>卡片上的標示</dt><dd>「已查證」是在寫的那天對過官方網站。「未能查證」是找不到官方資料，去之前先確認。</dd></dl>
    <h2>壞了怎麼辦</h2>
    <dl class="how"><dt>打不開</dt><dd>連上網路，從主畫面圖示再開一次。</dd>
    <dt>不是綠燈</dt><dd>連 Wi-Fi，按左上角繼續下載，已經存好的不會重抓。</dd>
    <dt>畫面卡住</dt><dd>整個關掉重開；或按「3D」切成平面，會順很多。</dd>
    <dt>找不到我</dt><dd>到手機設定允許定位，走到戶外再試。</dd></dl>
    <p class="src">緊急電話：救護和消防 112，報警 110。</p>
    <div class="acts"><button class="btn main" type="button" data-close>知道了</button></div>`;
  dlg.showModal(); dlg.scrollTop = 0;
};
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
// 從聊天軟體打開、或 iPhone 還沒加到主畫面時，一打開就說該怎麼做
if (inApp || (isIOS && !installed)) offlineDialog();
