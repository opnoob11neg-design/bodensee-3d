// 用真正的 Chrome 跑：下載 → 關掉伺服器 → 重開 → 檢查地圖、卡片與 GPS。用法: node tools/test.mjs <截圖資料夾> [線上網址，只測載入與下載]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), shots = process.argv[2], SLOT = +process.env.SLOT || 0, PORT = 8797 + SLOT * 10, DBG = (process.argv[3] ? 9338 : 9337) + SLOT * 10, LIVE = process.argv[3], URL_ = LIVE || `http://localhost:${PORT}/`;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bodensee-test-')), wait = ms => new Promise(r => setTimeout(r, ms));
let srv = spawn(process.execPath, [path.join(here, 'serve.mjs'), PORT]);
const br = spawn(exe, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--no-first-run', '--window-size=412,915', 'about:blank']);
let fails = 0; const t0 = Date.now(), check = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', `${Math.round((Date.now() - t0) / 1000)}s`, n, x); if (!ok) fails++; };
try {
  let tab; for (let i = 0; i < 80 && !tab; i++) { await wait(300); try { tab = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(t => t.type === 'page'); } catch {} }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait4 = {}, bad = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait4[m.id]?.(m); else if (m.method === 'Runtime.exceptionThrown') bad.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && /warning|error/.test(m.params.type)) bad.push(m.params.args.map(a => a.value ?? a.description).join(' ')); };
  const cdp = (method, params = {}) => new Promise(r => { wait4[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const js = async x => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
  const until = async (x, s = 20) => { for (let i = 0; i < s * 4; i++) { if (await js(`return !!(${x})`).catch(() => false)) return true; await wait(250); } return false; };
  const shot = async n => fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).result.data, 'base64'));
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1.5, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp('Browser.grantPermissions', { origin: new URL(URL_).origin, permissions: ['geolocation'] });
  await cdp('Emulation.setGeolocationOverride', { latitude: 47.6546, longitude: 9.4731, accuracy: 20 });
  // 時間固定在平日週一，清單上的今天時間才驗得準
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{const D=Date;globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super('2027-01-11T10:00:00Z')}}}` });
  // 清單分城市，找卡片時三區都翻
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.__row=t=>{const f=()=>[...document.querySelectorAll('#body .row')].find(r=>typeof t==='string'?r.innerText.includes(t):t(r));let r=f();for(const k of ['rv','fn','x']){if(r)break;document.querySelector('[data-reg='+k+']')?.click();r=f()}return r}` });
  await cdp('Page.navigate', { url: URL_ });
  const hint = `(e=>e&&!e.hidden&&getComputedStyle(e).visibility==='visible'&&e.innerText.includes('地圖載入中'))(document.querySelector('#loading'))`;
  check('地圖出現前有載入提示', await until(hint + `&&!window.__map?.loaded()`, 5)); await shot('0_loading');
  check('地圖載入', await until('window.__map?.loaded()', LIVE ? 60 : 30)); check('地圖出現後提示收起', await until(`document.querySelector('#loading')?.hidden`, 10));
  { // 第一次打開只抓開場包，其他下載等街道出現再開始
    const L = await js(`const at=performance.getEntriesByName('shown')[0]?.startTime??0;return performance.getEntriesByType('resource').map(e=>({n:decodeURI(e.name).split('/').pop(),a:e.startTime,b:e.responseEnd,k:e.encodedBodySize,early:e.startTime<at}))`), bin = L.filter(x => x.n.endsWith('.bin') && x.n !== 'start.bin'), one = L.filter(x => x.n === 'start.bin');
    check('開場只抓一個小包', one.length === 1 && one[0].k > 1e5 && one[0].k < 2.5e6 && !bin.filter(x => x.early).length, `${one[0]?.k} 另抓 ${bin.map(x => x.n + (x.early ? '（開場前）' : '')).join()}`);
    check('紙卡不跟地圖搶網路', !L.some(x => x.n === 'card.pdf' && x.early)); const twice = L.map(x => x.n).filter((n, i, A) => /\.(mjs|js|json|pbf|png)/.test(n) && n !== 'icon-192.png' && !n.startsWith('maplibre-gl-worker') && A.indexOf(n) !== i && !/pbf/.test(n)); check('提早下載的沒有重抓', !twice.length, twice.join());
  }
  { // 背景程式檔要搶先下載，網址得跟地圖引擎自己要的一樣，否則會白抓一次
    const v = fs.readFileSync(path.join(here, '../docs/vendor/maplibre-gl.mjs'), 'utf8').match(/maplibre-gl-js\/blob\/v([\d.]+)\//)[1], r = await js(`return performance.getEntriesByType('resource').map(e=>({n:e.name.split('/').pop(),i:e.initiatorType,a:e.startTime,b:e.responseEnd}))`);
    const w = r.find(e => e.n === 'maplibre-gl-worker.mjs?v=' + v && e.i === 'fetch'), m = r.find(e => e.n === 'maplibre-gl.mjs'); check('背景程式檔提早下載', !!w && w.a < m.b, JSON.stringify({ v, w, m }));
  }
  await until('__map.areTilesLoaded()', 15); await wait(600); await shot('1_home');
  const h = await js(`const p=__map.project([9.61366,47.77975]);return {x:p.x/innerWidth,y:p.y,top:document.querySelector('#grip').getBoundingClientRect().top,label:__map.queryRenderedFeatures({layers:['place-name']}).some(f=>f.properties.name.includes('拉芬斯堡校區（商學）'))}`);
  check('開場對準拉芬斯堡校區', h.x > .25 && h.x < .75 && h.y > 90 && h.y < h.top - 40 && h.label, JSON.stringify(h));
  if (!process.env.ONLY || process.env.ONLY === 'ctl') {
    const st = () => js(`return {z:__map.getZoom(),b:__map.getBearing(),p:__map.getPitch()}`), touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const tap = async q => { const r = await js(`const r=document.querySelector('${q}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('${q}')!=null}`); await touch('touchStart', r.x, r.y); await touch('touchEnd'); return r; };
    const s0 = await st(); check('開場斜 40 度', Math.abs(s0.p - 40) < 1, s0.p);
    let r = await tap('[data-zoom="1"]'); await wait(900); const s1 = await st(); check('放大按鈕', r.hit && r.w >= 44 && Math.abs(s1.z - s0.z - 1) < .05, s1.z);
    await tap('[data-zoom="-1"]'); await wait(900); check('縮小按鈕', Math.abs((await st()).z - s0.z) < .05);
    await tap('[data-turn="45"]'); await wait(80); await tap('[data-turn="45"]'); await wait(900); check('連按左轉兩下轉 90 度', Math.abs((await st()).b - s0.b - 90) < 1, (await st()).b);
    await tap('[data-turn="-45"]'); await wait(900); check('右轉按鈕', Math.abs((await st()).b - s0.b - 45) < 1);
    await tap('#north'); await wait(900); check('指北針回正後消失', Math.abs((await st()).b) < 1 && await js(`return document.querySelector('#north').hidden`));
    await tap('#tiltBtn'); await wait(200); const t = await js(`const r=document.querySelector('#tilt').getBoundingClientRect();return {x:r.x+r.width/2,t:r.top,b:r.bottom}`);
    await touch('touchStart', t.x, t.b - 40); for (let i = 1; i <= 6; i++) { await touch('touchMove', t.x, t.b - 40 - (t.b - t.t - 40) * i / 6); await wait(40); } await touch('touchEnd'); await wait(300);
    check('滑桿拉到最斜 60 度', Math.abs((await st()).p - 60) < 1.5, (await st()).p); await shot('1_tilt');
    await touch('touchStart', t.x, (t.t + t.b) / 2); await touch('touchEnd'); await wait(300); check('滑桿調到 30 度', Math.abs((await st()).p - 30) < 1.5, (await st()).p); await tap('#tiltBtn');
    const z0 = (await st()).z; await touch('touchStart', 180, 400); await wait(30); await touch('touchEnd'); await wait(80); await touch('touchStart', 180, 400); for (let i = 1; i <= 8; i++) { await touch('touchMove', 180, 400 + i * 14); await wait(30); } await touch('touchEnd'); await wait(700);
    check('單指點兩下不放、下滑會放大', (await st()).z > z0 + .4, `${z0.toFixed(2)} → ${(await st()).z.toFixed(2)}`);
    await cdp('Page.reload'); await wait(500); await until('window.__map?.loaded()', 40); check('重開記得角度', Math.abs((await st()).p - 30) < 1.5, (await st()).p); await js(`localStorage.removeItem('tilt')`);
    await js(`document.querySelector('#grip').click()`); await wait(500); check('面板拉開時收起按鈕', await js(`return getComputedStyle(document.querySelector('#ctl')).visibility==='hidden'`)); await js(`document.querySelector('#grip').click()`);
  }
  await js(`document.querySelector('#offline').click()`); await until(`document.querySelector('[data-dl]')`); await js(`document.querySelector('[data-dl]').click()`);
  // GitHub 有時只有幾十 KB/s：線上版只要進度還在走就等，90 秒沒動或超過 25 分鐘才算失敗
  let done = await until(`document.querySelector('#offline.ready')`, 60);
  if (LIVE) for (let last = '', t = Date.now(), t0 = t; !done && Date.now() - t < 9e4 && Date.now() - t0 < 15e5;) { const s = await js(`return document.querySelector('#offlineText').textContent`).catch(() => last); if (s !== last) { last = s; t = Date.now(); } done = await until(`document.querySelector('#offline.ready')`, 5); }
  check('下載完成且程式已存', done, await js(`return document.querySelector('#offlineText').textContent`));
  if (LIVE) {
    for (const m of ['walk', 'bike']) {
      await js(`if(!document.querySelector('#sheet.open'))document.querySelector('#grip').click();document.querySelector('.back')?.click();const b=document.querySelector('[data-cat=see]');if(b.getAttribute('aria-pressed')!=='true')b.click();__row('麵粉袋塔').click();document.querySelector('[data-go=${m}]').click()`);
      if (m === 'walk') { await until(`document.querySelector('[data-r=pick]')`, 10); await js(`document.querySelector('[data-r=pick]').click();__map.fire('click',{lngLat:{lng:9.6066,lat:47.7834},point:{x:9,y:9}})`); }
      check('線上版能算路線 ' + m, await until(`document.querySelector('#route .sum')&&document.querySelector('#route b').innerText.startsWith('${m === 'walk' ? '走' : '騎'}')`, 30), await js(`return document.querySelector('#route').innerText.replace(/\\n+/g,' ')`));
    }
    await wait(1500); await shot('live'); check('線上版沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done';
  }
  srv.kill(); await wait(500); let dead = false; try { await fetch(URL_); } catch { dead = true; } check('伺服器已關', dead);
  bad.length = 0; await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ });
  const up = await until('window.__map?.loaded()', 30); check('斷網重開', up);
  if (!up) console.log('診斷', await js(`const ks=await caches.keys(),o={ctl:!!navigator.serviceWorker.controller,ks};for(const k of ks){const c=await caches.open(k);o[k]=(await c.keys()).length;for(const u of ['./','style.css','app.js','sos.js']){const r=await c.match(u);o[k+u]=r&&[r.status,(await r.blob().catch(e=>({size:String(e)}))).size]}}const g=await navigator.serviceWorker.getRegistration();o.st=[g?.active?.state,g?.waiting?.state,g?.installing?.state];o.res=performance.getEntriesByType('resource').map(r=>[r.name.split('/').pop(),r.responseStatus,r.transferSize]);return JSON.stringify(o)`), bad.slice(0, 5));
   check('斷網仍是綠燈', await until(`document.querySelector('#offline.ready')`));
  if (process.env.ONLY === 'ctl') { check('操作沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; }
  if (process.env.ONLY === 'sos') { await (await import('./test-sos.mjs')).default({ js, check, cdp, wait, until, shot }); check('緊急頁沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; }
  if (!process.env.ONLY || process.env.ONLY === 'home') { await (await import('./test-home.mjs')).default({ js, cdp, check, wait, until, shot, URL_ }); if (process.env.ONLY) { check('住處沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; } }
  if (!process.env.ONLY || process.env.ONLY === 'tap') { await (await import('./test-tap.mjs')).default({ js, cdp, check, wait, until, shot }); if (process.env.ONLY) { check('點建築沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; } }
  if (!process.env.ONLY || process.env.ONLY === 'mine') { await (await import('./test-mine.mjs')).default({ js, cdp, check, wait, until, shot, URL_ }); if (process.env.ONLY) { check('自訂沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; } }
  if (!process.env.ONLY || process.env.ONLY === 'find') {
    const type = async q => { await js(`document.querySelector('#find').click();const i=document.querySelector('#q');i.value=${JSON.stringify(q)};i.dispatchEvent(new Event('input'))`); await wait(350); return js(`return [...document.querySelectorAll('#hits .row')].map(r=>r.innerText.replace(/\\n+/g,'｜'))`); };
    check('放大鏡會打開並可直接打字', await js(`document.querySelector('#find').click();return document.activeElement.id==='q'&&!document.querySelector('#search').hidden`)); await wait(300); await shot('f1_empty');
    for (const [q, want, top = 3] of [['看醫生', '醫院'], ['提款', '銀行'], ['買藥', '藥局'], ['超市', '超市'], ['亞洲', '華菱', 1], ['珍珠奶茶', 'Chicken Bap', 1], ['bubble tea', 'Chicken Bap', 1], ['中餐', '中餐'], ['麥當勞', '麥當勞'], ['漢堡王', '漢堡王', 2], ['decathlon', '迪卡儂', 1], ['宿舍', '學生宿舍'], ['火車', '拉芬斯堡車站', 1], ['登記', '登記地址'], ['麵粉', '麵粉袋塔', 1], ['mehlsack', '麵粉袋塔', 1], ['kaufland 魏恩加滕', 'Kaufland（魏恩加滕）', 1], ['auslanderbehorde', '外國人事務處'], ['hafenbahnhof', '港口'], ['lidl', 'Lidl', 1]]) { const r = await type(q); check('搜尋 ' + q, r.slice(0, top).some(x => x.includes(want)), r.slice(0, 3).join(' / ')); }
    for (const q of ['Tettnanger Straße', 'tettnanger strasse', 'tettnanger str.', 'tettnanger stra', 'Marktstrasse', 'gansbuhl', 'gaensbuehl']) { const r = await type(q); check('街道 ' + q, r.some(x => /拉芬斯堡$/.test(x) && x.toLowerCase().startsWith(q.slice(0, 3).replace('gan', 'gän').replace('gae', 'gän').toLowerCase())), `${r.length} 筆 ${r.slice(0, 3).join(' / ')}`); }
    check('找不到會說明', !(await type('qqzzx')).length && await js(`return document.querySelector('#hits').innerText.includes('找不到')`)); await type('tettnanger'); await shot('f2_street');
    await js(`[...document.querySelectorAll('#hits [data-s]')].find(r=>r.innerText.endsWith('拉芬斯堡')).click()`); await wait(800); await until('__map.areTilesLoaded()', 15); check('點街道會到那裡', await js(`const c=__map.unproject([innerWidth/2,200]);return document.querySelector('#search').hidden&&document.querySelector('#body h2').innerText==='Tettnanger Straße'&&!!document.querySelector('[data-go=walk]')&&Math.abs(__map.getCenter().lat-47.748)<.006`), await js(`return __map.getCenter().lat`)); await shot('f3_card');
    await js(`document.querySelector('[data-cat=todo]').click()`); await wait(400); const td = await js(`return document.querySelector('#body').innerText`); check('待辦清單五段都在，抵達那天在最上面', td.indexOf('抵達那天') < td.indexOf('出發前') && ['抵達那天', '如果 1 月 6 日就到', '出發前', '第一週', '第一個月', '離開前', '兩週內登記地址'].every(x => td.includes(x)), td.slice(0, 12)); await shot('t1_todo');
    const wide = await js(`const D=[...document.querySelectorAll('.todo')];D.forEach(d=>d.open=true);const b=document.querySelector('#body');const r=[b.scrollWidth<=b.clientWidth,new Set(D.map(d=>d.dataset.todo)).size===D.length,D.length];document.querySelector('[data-todo=a_train]').scrollIntoView();return r`); check('待辦全部打開也不會超出畫面，代號沒重複', wide[0] && wide[1], wide.join()); await shot('t1b_train'); await js(`document.querySelectorAll('.todo').forEach(d=>d.open=false)`);
    await js(`const d=document.querySelector('[data-todo=anmeld]');d.querySelector('summary').click();d.querySelector('input').click()`); await wait(300); const t2 = await js(`const d=document.querySelector('[data-todo=anmeld]');d.scrollIntoView();return {done:d.classList.contains('done'),n:document.querySelector('.prog').innerText,open:d.open,y:document.querySelector('#body').scrollTop}`); check('打勾會記數', t2.done && t2.n.includes('1 /') && t2.open, JSON.stringify(t2)); await wait(200); await shot('t2_open');
    await js(`document.querySelector('[data-todo=anmeld] [data-id]').click()`); check('從待辦連到市政廳卡片', await js(`return document.querySelector('#body h2').innerText.includes('市政廳')`)); await js(`document.querySelector('.back').click()`); check('回來時還在原位', await js(`return document.querySelector('[data-todo=anmeld]').open&&Math.abs(document.querySelector('#body').scrollTop-${t2.y})<3`));
    check('待辦不會把地圖標記藏掉', await js(`return __map.getLayoutProperty('dot-more','visibility')!=='none'`));
    await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30); await js(`document.querySelector('[data-cat=todo]').click()`); check('重開後勾選還在', await js(`return document.querySelector('[data-todo=anmeld] input').checked`)); await js(`localStorage.removeItem('todo')`);
    const w = await js(`return document.querySelector('#top').getBoundingClientRect().right`); check('上方按鈕沒有超出畫面', w <= 412, w);
    {
      const open = c => js(`document.querySelector('#qx').click();if(!document.querySelector('#sheet.open'))document.querySelector('#grip').click();document.querySelector('.back')?.click();const b=document.querySelector('[data-cat=${c}]');if(b.getAttribute('aria-pressed')!=='true')b.click()`), tx = () => js(`return document.querySelector('#body').innerText`), row = t => js(`__row('${t}').click()`);
      await open('todo'); await wait(200); check('冬天提醒在待辦裡，平常收合', await js(`const c=document.querySelector('#body .cold');return !!c&&!c.open&&c.innerText.includes('冬天出門前看一下')`)); await shot('n0_todo');
      const chips = await js(`return [...document.querySelectorAll('#cats button')].map(b=>{const r=b.getBoundingClientRect();return [b.innerText,r.left>=0&&r.right<=innerWidth&&r.height>=44&&b.scrollWidth<=b.clientWidth+1]})`); check('九個分類都看得到', chips.length === 9 && chips.every(c => c[1]), JSON.stringify(chips));
      await open('eat'); await wait(300); const eat = await tx(); check('吃喝有咖啡和學生餐廳', eat.includes('Pano') && eat.includes('學生餐廳') && !eat.includes('H&M')); check('先列拉芬斯堡', !eat.includes('（腓特烈港') && await js(`return document.querySelector('[data-reg=rv]').getAttribute('aria-pressed')==='true'`)); check('清單寫今天時間', /Pano[^]{0,60}08:00–19:00/.test(eat) && eat.includes('時間未查到') && !eat.includes('（拉芬斯堡）')); await shot('n1_eat');
      await js(`document.querySelector('[data-reg=fn]').click()`); await open('shop'); await wait(200); const fnShop = await tx(); check('城市選擇會帶到別的分類', fnShop.includes('C&A') && !fnShop.includes('Gänsbühl')); await shot('n2_shop');
      await js(`document.querySelector('[data-reg=x]').click()`); await open('health'); await shot('n2b_health'); check('沒有卡片的城市不顯示，退回拉芬斯堡', await js(`return !document.querySelector('[data-reg=x]')&&document.querySelector('[data-reg=rv]').getAttribute('aria-pressed')==='true'&&document.querySelectorAll('#body .row').length>5`)); await js(`document.querySelector('[data-reg=rv]').click()`);
      await open('see'); const y0 = await js(`const b=document.querySelector('#body');b.scrollTop=300;const y=b.scrollTop;document.querySelectorAll('#body .row')[8].click();document.querySelector('.back').click();return [y,b.scrollTop]`); check('看完卡片回到清單原位', y0[0] > 100 && Math.abs(y0[0] - y0[1]) < 3, y0);
      await open('move'); await row('拉芬斯堡車站公車站'); await wait(300); const bus = await tx(); check('公車站寫往哪裡和班距', bus.includes('往哪裡、多久一班') && bus.includes('宿舍 Weingartshof 站') && bus.includes('6 號站牌') && bus.includes('bodo 官網')); await shot('n3_bus');
      await open('see'); await row('烏爾姆大教堂'); await wait(300); check('範圍外的景點不給離線導航', (await tx()).includes('離線地圖的範圍外') && !await js(`return !!document.querySelector('#body [data-go],#body [data-fly]')`)); await shot('n4_ulm'); await js(`document.querySelector('.back').click()`);
      const pick = k => js(`[...document.querySelectorAll('[data-kind]')].find(b=>b.dataset.kind==='${k}').click()`), rows = () => js(`return document.querySelectorAll('#body .row').length`), feats = () => js(`return new Set(__map.queryRenderedFeatures({layers:['place-dot']}).map(f=>f.properties.s)).size`);
      await open('eat'); await js(`document.querySelector('[data-reg=rv]').click()`); const all = await rows(); await pick('麵包'); await wait(500); check('選中的小分類看得到', await js(`const r=document.querySelector('.kinds [aria-pressed=true]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth`)); const bread = await rows(); check('小分類只列麵包店', all > 100 && bread >= 12 && bread < 30 && await js(`return [...document.querySelectorAll('#body .row')].every(r=>r.innerText.includes('麵包'))&&document.querySelector('[data-kind="麵包"]').getAttribute('aria-pressed')==='true'`), [all, bread]); await shot('n5_kind');
      check('地圖只留選的小分類', await js(`__map.jumpTo({center:[9.6137,47.781],zoom:15.5,pitch:0});return 1`) && await until(`(()=>{const f=__map.queryRenderedFeatures({layers:['place-dot']});return f.length>3&&f.every(x=>x.properties.s==='麵包')})()`, 15), await feats());
      await js(`document.querySelectorAll('#body .row')[3].click();document.querySelector('.back').click()`); check('看完卡片小分類還在', await rows() === bread); await pick(''); check('按全部會回來', await rows() === all);
      await open('shop'); check('換分類時小分類歸零', await js(`return document.querySelector('[data-kind=""]').getAttribute('aria-pressed')==='true'`)); await wait(200); await shot('n6_shop'); await pick('理髮'); await js(`document.querySelector('[data-reg=fn]').click()`); check('另一個城市沒有那一類就列全部', await js(`return document.querySelector('[data-kind=""]').getAttribute('aria-pressed')==='true'`) && await rows() > 10); await js(`document.querySelector('[data-reg=rv]').click()`);
      const kb = await js(`return [...document.querySelectorAll('.kinds button')].map(b=>b.getBoundingClientRect().height)`); check('小分類按鈕夠大', kb.length >= 6 && kb.every(h => h >= 44), kb);
      await open('eat'); await row(await js(`return (await (await fetch('places.json')).json()).places.find(p=>p.cat==='eat'&&!p.ok&&p.s==='餐廳').zh.split('（')[0]`)); await wait(200); const ak = await tx(); check('查不到官網的店標未能查證', ak.includes('未能查證') && ak.includes('2026-12-26') && !ak.includes('已查證') && ak.includes('沒查到可靠來源') && !/\d\d:\d\d/.test(ak), ak); await shot('n7_card'); await js(`document.querySelector('.back').click()`); await row('Humpisstube'); const hu = await tx(); check('對過官網的店標已查證', hu.includes('已查證') && hu.includes('2026-12-26')); await js(`document.querySelector('.back').click()`);
      await js(`document.querySelector('[data-cat=eat]').click();if(document.querySelector('#sheet.open'))document.querySelector('#grip').click();__map.jumpTo({center:[9.6137,47.781],zoom:15.2,pitch:55})`); await wait(1500); check('平常的地圖不會被小店塞滿', await js(`const P=(await (await fetch('places.json')).json()).places.map(p=>({p,q:__map.project([p.lon,p.lat])})),n=P.find(a=>a.p.near&&a.q.x>40&&a.q.x<330&&a.q.y>90&&a.q.y<650&&!P.some(b=>!b.p.near&&Math.hypot(a.q.x-b.q.x,a.q.y-b.q.y)<60));if(!n)return false;__map.fire('click',{point:n.q,lngLat:__map.unproject(n.q)});return __map.getZoom()<__map.getLayer('dot-near').minzoom&&!document.querySelector('#sheet.open')`)); await shot('n8_map'); await js(`__map.jumpTo({zoom:16.6})`); check('放大才出現學校附近的店', await until(`__map.queryRenderedFeatures({layers:['dot-near']}).length>10`, 15)); await shot('n9_near');
      for (const [w, t] of [['剪頭髮', '理髮'], ['牙痛', '牙醫'], ['配眼鏡', '眼鏡行'], ['補胎', '修車站'], ['披薩', '披薩'], ['kebab', '旋轉烤肉'], ['大頭照', '照相館'], ['超市', 'Kaufland'], ['Subway', 'Subway'], ['外套', 'C&A'], ['咖啡', 'Pano'], ['商場', 'Gänsbühl'], ['溫泉', '瓦爾德塞溫泉']]) { await js(`document.querySelector('#find').click();const i=document.querySelector('#q');i.value='${w}';i.dispatchEvent(new Event('input'))`); check('搜尋「' + w + '」', await until(`document.querySelector('#hits').innerText.includes('${t}')`, 5)); }
      await js(`document.querySelector('#qx').click()`);
    }
    if (process.env.ONLY) { check('搜尋和待辦沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; }
    await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30);
  }
  if (!process.env.ONLY || process.env.ONLY === 'fav') {
    const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), body = () => js(`return document.querySelector('#body').innerText.replace(/\\n+/g,' ')`), press = q => js(`document.querySelector('${q}').click()`);
    const tab = () => js(`const b=document.querySelector('[data-cat=fav]');document.querySelector('.back')?.click();if(b.getAttribute('aria-pressed')!=='true')b.click()`), stars = () => js(`return __map.querySourceFeatures('favs').length`);
    const put = (n, m) => js(`const a=document.querySelector('#fn'),b=document.querySelector('#fm');a.value=${JSON.stringify(n)};b.value=${JSON.stringify(m)};a.dispatchEvent(new Event('input',{bubbles:true}))`), stored = () => js(`return JSON.parse(localStorage.getItem('fav')||'[]')`);
    await tab(); check('沒收藏時會教怎麼用', (await body()).includes('還沒有收藏')); await shot('v1_empty');
    await press('[data-home]'); const h0 = Date.now(); check('「找宿舍」直接列出宿舍', await until(`!document.querySelector('#search').hidden&&document.querySelector('#hits').innerText.includes('學生宿舍 Tettnanger')`, 10), `${Date.now() - h0} ms`); await js(`[...document.querySelectorAll('#hits .row')].find(r=>r.innerText.includes('學生宿舍 Tettnanger')).click()`); await wait(300);
    await press('[data-edit]'); await wait(200); check('收藏後可直接打名字', await js(`return document.activeElement.id==='fn'`)); await put('我的宿舍', '洗衣房在地下室 <b>x</b>'); await shot('v2_edit'); await press('[data-ok]'); await wait(200);
    const c = await body(); check('卡片顯示名字和筆記，原名還在', c.includes('🏠 我住的地方：我的宿舍') && c.includes('洗衣房在地下室 <b>x</b>') && c.includes('學生宿舍 Tettnanger'), c.slice(0, 90)); await shot('v3_card');
    await press('#grip'); await js(`__map.jumpTo({center:[9.6150,47.7700],zoom:16,padding:{top:0,bottom:0,left:0,right:0}})`); await wait(800); await touch('touchStart', 200, 420); await wait(800); await touch('touchEnd'); await wait(600);
    await press('[data-edit]'); await put('秘密基地🏠', ''); await press('[data-ok]'); await wait(300); check('長按的點能收藏並命名', (await stored()).length === 2 && await js(`return document.querySelector('#body h2').innerText`) === '秘密基地🏠'); await press('#grip'); await until('__map.areTilesLoaded()', 10); await wait(700); check('地圖上有星星', await stars() > 0); await shot('v4_star');
    const xy = await js(`const f=JSON.parse(localStorage.getItem('fav'))[1],p=__map.project([f.x,f.y]);return {x:p.x,y:p.y}`); await touch('touchStart', xy.x, xy.y); await wait(40); await touch('touchEnd'); await wait(700); check('點星星會打開收藏', (await body()).includes('秘密基地'));
    await tab(); check('收藏清單列出兩個', await js(`return document.querySelectorAll('[data-fav]').length`) === 2, (await body()).slice(0, 80)); await shot('v5_list');
    await js(`document.querySelector('#find').click();const i=document.querySelector('#q');i.value='秘密';i.dispatchEvent(new Event('input'))`); await wait(300); check('搜尋找得到收藏', await js(`return document.querySelector('#hits .row')?.innerText.includes('秘密基地')`)); await press('#qx');
    await js(`navigator.clipboard.writeText=async s=>{window.__c=s}`); await press('[data-bak]'); await wait(200); const bak = await js(`return window.__c`); check('備份文字', bak.includes('2 個收藏') && bak.includes('[BSF1:'), `${bak.length} 字`);
    await js(`document.querySelector('[data-fav="1"]').click()`); await press('[data-edit]'); await press('[data-del]'); await wait(200); check('移除收藏', (await stored()).length === 1); await press('#toast'); await wait(200); check('移除後能復原', (await stored()).length === 2);
    await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30); await tab(); check('重開後收藏還在', (await body()).includes('我的宿舍') && (await body()).includes('秘密基地'));
    await js(`localStorage.removeItem('fav')`); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30); await tab(); await press('[data-res]');
    await js(`document.querySelector('#ft').value=${JSON.stringify(bak.slice(0, -40))}`); await press('[data-go2]'); check('備份少一截會提醒', await js(`return document.querySelector('#fe').innerText.includes('少了一截')&&!document.querySelector('#form').hidden`)); await shot('v6_restore');
    await js(`document.querySelector('#ft').value=${JSON.stringify(bak)}`); await press('[data-go2]'); await wait(300); check('貼上備份全部回來', (await stored()).length === 2 && (await body()).includes('我的宿舍') && (await body()).includes('秘密基地'));
    await js(`localStorage.removeItem('fav')`); if (process.env.ONLY) { check('收藏沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; }
    await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30);
  }
  if (process.env.ONLY !== 'rest') {
    const box = () => js(`const b=document.querySelector('#route');return b.hidden?'':b.innerText.replace(/\\n+/g,' ')`), press = k => js(`document.querySelector('#route [data-r=${k}]').click()`), gps = (lat, lon) => cdp('Emulation.setGeolocationOverride', { latitude: lat, longitude: lon, accuracy: 10 });
    const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const openCard = (c, t) => js(`if(!document.querySelector('#sheet.open'))document.querySelector('#grip').click();document.querySelector('.back')?.click();const b=document.querySelector('[data-cat=${c}]');if(b.getAttribute('aria-pressed')!=='true')b.click();__row('${t}').click()`);
    const goto = async (c, t, m = 'walk') => { await openCard(c, t); await js(`document.querySelector('[data-go=${m}]').click()`); await wait(200); await until(`!document.querySelector('#route').innerText.includes('計算中')`, 15); };
    const lost = () => js(`return document.querySelector('#route').classList.contains('lost')`), dist = s => { const m = s.match(/([\d.]+) (km|m)・約/); return m ? m[1] * (m[2] === 'km' ? 1000 : 1) : 0; };
    await goto('see', '麵粉袋塔'); check('沒定位會問出發點', (await box()).includes('還不知道你從哪裡出發'), await box()); await shot('r1_ask');
    check('沒存宿舍時只列校區', await js(`return [...document.querySelectorAll('[data-start]')].map(b=>b.innerText).join()==='從校區出發'`));
    await js(`document.querySelector('[data-start]').click()`); await until(`document.querySelector('#route .sum')`, 15); const mc = dist(await box()); check('從校區出發能算', mc > 150 && mc < 700, mc);
    await press('end'); await openCard('see', '麵粉袋塔'); await wait(500); const pk = await js(`const p=__map.project([9.61555,47.77935]);return {x:p.x,y:p.y,top:document.querySelector('#sheet').getBoundingClientRect().top,main:document.querySelector('#body .btn.main').innerText}`); check('點卡片地圖就移過去', pk.x > 60 && pk.x < 350 && pk.y > 60 && pk.y < pk.top, JSON.stringify(pk)); check('最醒目的是走過去', pk.main === '走過去'); await shot('r0_card');
    await js(`localStorage.setItem('fav',JSON.stringify([{z:'學生宿舍 Tettnanger Straße（拉芬斯堡）',x:9.60752,y:47.7648,n:'',m:''}]))`); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30);
    await goto('see', '麵粉袋塔'); const hid = await js(`const p=__map.project([9.61555,47.77935]);return [p.y,document.querySelector('#route').getBoundingClientRect().bottom]`); check('目的地沒被路線框蓋住', hid[0] > hid[1] && hid[0] < 760, hid); check('存了宿舍就能從宿舍出發', await js(`return document.querySelector('[data-start]')?.innerText==='從住處出發'`), await box()); await shot('r1_dorm'); await js(`document.querySelector('[data-start]').click()`); await until(`document.querySelector('#route .sum')`, 15); const md = dist(await box()); check('從宿舍出發能算', md > 1500 && md < 3000, md); await wait(1300); const fit = await js(`const f=__map.querySourceFeatures('route').flatMap(f=>f.geometry.type==='Point'?[f.geometry.coordinates]:[]).map(c=>__map.project(c));return {z:__map.getZoom(),in:f.length>=2&&f.every(p=>p.x>0&&p.x<innerWidth&&p.y>0&&p.y<innerHeight)}`); check('看得到整條路線', fit.in && fit.z > 13, JSON.stringify(fit)); await shot('r1_dorm2');
    await press('pick'); check('換出發點也有常用地點', await js(`return document.querySelectorAll('[data-start]').length===2`)); await press('end'); await js(`localStorage.removeItem('fav')`); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30); await goto('see', '麵粉袋塔');
    await press('pick'); await js(`__map.jumpTo({center:[9.6137,47.7796],zoom:16,pitch:0,bearing:0,padding:{top:0,bottom:0,left:0,right:0}})`); await wait(800); await touch('touchStart', 206, 457); await wait(40); await touch('touchEnd');
    check('斷網能算步行路線', await until(`document.querySelector('#route').innerText.includes('約')`, 15), await box()); const m1 = dist(await box()); check('校區到麵粉袋塔距離合理', m1 > 150 && m1 < 700, m1); await wait(1500); await until('__map.areTilesLoaded()', 15); await shot('r2_walk');
    check('畫面上有路線', await js(`return __map.queryRenderedFeatures({layers:['route-line']}).length`) > 0);
    await press('winter'); await wait(400); const cw = await box(); check('冬天走法會比較最短路', cw.includes('比最短路多') && cw.includes('仍可能結冰') && dist(cw) > m1, cw); await shot('w1_winter');
    await press('winter'); await wait(300); check('關掉回到一般走法', !(await box()).includes('結冰'));
    await goto('see', '康士坦茲港口'); check('範圍外會說明', !(await box()) && await js(`return document.querySelector('#toast').innerText.includes('不在離線算路的範圍')`)); await shot('r3_out');
    await gps(47.7796, 9.6137); await goto('move', '拉芬斯堡車站'); await press('gps'); await until(`document.querySelector('#route .sum')`, 15); await until(`document.querySelector('.maplibregl-user-location-dot')`, 10); await wait(1500); const m2 = dist(await box()); check('從我的位置到車站', m2 > 900 && m2 < 1350, await box()); check('路線上不提醒走偏', !(await lost())); await shot('r4_me');
    await gps(47.7790, 9.6190); check('走偏會提醒', await until(`document.querySelector('#route.lost')`, 10)); await shot('r5_lost'); await press('again'); await wait(1500); check('按了才重新算', !(await lost()) && dist(await box()) > m2, await box());
    await goto('move', '腓特烈港市區車站'); check('太遠會建議搭火車', (await box()).includes('建議搭火車'), await box());
    await gps(47.7796, 9.6137); await wait(1500); await goto('see', '主廣場', 'bike'); check('斷網能算騎車路線', (await box()).includes('騎到') && dist(await box()) > 100, await box());
    await goto('school', '商學院教學樓', 'bike'); await wait(2000); await until('__map.areTilesLoaded()', 15); check('牽車段畫虛線並說明', (await box()).includes('下來牽車') && await js(`return __map.queryRenderedFeatures({layers:['route-push']}).length`) > 0, await box()); await shot('r7_bike');
    await gps(47.7847, 9.6062); await wait(2000); await goto('see', '主廣場'); await press('winter'); await wait(500); check('列出取暖點', await js(`const n=document.querySelectorAll('#route [data-warm]').length;return n>0&&n<=5`), await box()); await js(`document.querySelector('.warm summary').click()`); await wait(300); await shot('w2_warm');
    await js(`document.querySelector('[data-warm]').click()`); await wait(400); check('點取暖點會開卡片', await js(`return document.querySelector('#sheet').classList.contains('open')&&document.querySelector('#body h2').innerText.length>1`)); await press('winter'); await wait(300);
    await gps(22.99, 120.22); await press('all'); await wait(2500); await goto('see', '麵粉袋塔'); check('人在台灣會請你選出發點', (await box()).includes('你現在的位置不在'), await box()); await press('end'); check('結束路線', !(await box()) && await until(`!__map.querySourceFeatures('route').length`, 10));
    await js(`__map.jumpTo({center:[9.6137,47.7796],zoom:16})`); await wait(500); await touch('touchStart', 200, 420); await wait(800); const held = await js(`return document.querySelector('#sheet').classList.contains('open')&&document.querySelector('#body').innerText`); await touch('touchEnd'); await wait(500);
    check('長按地圖能選點', String(held).includes('地圖上的點') && await js(`return document.querySelector('#sheet').classList.contains('open')&&document.querySelector('#body').innerText.includes('地圖上的點')`)); await shot('r6_pin');
    await cdp('Browser.setPermission', { origin: new URL(URL_).origin, permission: { name: 'geolocation' }, setting: 'denied' }); await js(`document.querySelector('[data-go=walk]').click()`); await wait(300); await press('gps'); check('沒開定位權限會說明', await until(`document.querySelector('#route').innerText.includes('沒有定位權限')`, 10), await box()); await press('end');
    if (process.env.ONLY === 'route') { check('路線測試沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || ')); await cdp('Browser.close'); throw 'done'; }
    // 後面的測試要乾淨的狀態
    await cdp('Browser.grantPermissions', { origin: new URL(URL_).origin, permissions: ['geolocation'] }); await gps(47.6546, 9.4731); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30);
  }
  if (!process.env.ONLY || process.env.ONLY === 'rest') for (const [n, c] of [['巴特瓦爾德塞', [9.7520, 47.9210]], ['比伯拉赫', [9.7880, 48.0980]], ['旺根', [9.8340, 47.6890]], ['康士坦茲', [9.1760, 47.6630]], ['梅爾斯堡', [9.2712, 47.6945]]]) {
    await js(`__map.jumpTo({center:${JSON.stringify(c)},zoom:16,pitch:40,bearing:0})`); await wait(700); await until('__map.areTilesLoaded()', 15); const n3 = await js(`return __map.queryRenderedFeatures({layers:['buildings3d']}).length`); check('斷網看得到街道建築 ' + n, n3 > 50, n3); if (n === '比伯拉赫') await shot('x_biberach');
  }
  const at = async (n, o, w = 7000) => { await js(`__map.jumpTo(${JSON.stringify(o)})`); await wait(800); await until('__map.areTilesLoaded()', 15); await shot(n); };
  await at('2_campus', { center: [9.4478, 47.6655], zoom: 15.9, pitch: 60, bearing: 160 });
  check('校區有 3D 建築', await js(`return __map.queryRenderedFeatures({layers:['buildings3d']}).length`) > 20);
  for (const [n, c] of [['麵粉袋塔', [9.61555, 47.7795]], ['Blaserturm', [9.6137, 47.7822]], ['宮殿教堂', [9.4649, 47.6501]], ['觀景塔', [9.4821, 47.6487]], ['林道燈塔', [9.6836, 47.5430]]]) {
    await js(`__map.jumpTo({center:${JSON.stringify(c)},zoom:17,pitch:60})`); await wait(600); await until('__map.areTilesLoaded()', 15);
    const k = await until(`__map.queryRenderedFeatures({layers:['landmarks']}).length>=5`, 10), old = await js(`const d=(a,b)=>Math.hypot((a[0]-b[0])*74900,(a[1]-b[1])*111200);return __map.queryRenderedFeatures({layers:['buildings3d']}).filter(f=>[22,36,40,51,55].includes(f.properties.height)&&d([].concat(...[].concat(...f.geometry.coordinates)).slice(0,2),${JSON.stringify(c)})<25).length`);
    check('地標 ' + n, k && old === 0, `原方塊剩 ${old}`);
  }
  for (const [n, c, w] of [['DHBW 主樓', [9.61374, 47.77976], 618588800], ['老劇院', [9.61494, 47.78164], 267216125], ['圖書館', [9.60954, 47.77852], 131996325], ['車站', [9.60647, 47.78438], 105342554], ['市政廳', [9.61405, 47.78156], 190180752], ['福音市教堂', [9.6131, 47.7804], 143090560], ['Kornhaus', [9.61392, 47.78079], 143090569], ['聖馬丁大教堂', [9.64463, 47.80921], 24504064]]) {
    await js(`__map.jumpTo({center:${JSON.stringify(c)},zoom:17,pitch:50})`); await wait(400); await until('__map.areTilesLoaded()', 15);
    const k = await until(`__map.queryRenderedFeatures(__map.project(${JSON.stringify(c)}),{layers:['landmarks']}).length`, 10), old = await js(`return __map.queryRenderedFeatures({layers:['buildings3d','roofs3d']}).filter(f=>f.id===${2 ** 45 + w}).length`), src = await js(`return __map.querySourceFeatures('core',{sourceLayer:'buildings'}).some(f=>f.id===${2 ** 45 + w})`);
    check('立體模型 ' + n, k && src && old === 0, `圖磚裡有 ${src}，原方塊剩 ${old}`);
  }
  const card = (c, t) => js(`document.querySelector('.back')?.click();document.querySelector('[data-cat=${c}]').click();__row('${t}').click();return document.querySelector('#body').innerText`);
  const c1 = await card('health', 'Seehas'), c2 = await card('see', 'Blaserturm'), nov = await js(`return (await (await fetch('places.json')).json()).places.find(p=>p.cat==='health'&&p.r==='rv'&&!p.ok)?.zh.split('（')[0]`), c3 = nov ? await card('health', nov) : '未能查證';
  check('已查證標示', c1.includes('已查證') && c1.includes('09:00–14:00') && c2.includes('整修中'), c2.slice(-60).replace(/\n+/g, ' '));
  const od = await js(`const n=Date.now;Date.now=()=>Date.UTC(2027,3,15);document.querySelector('.back')?.click();__row('Seehas').click();const a=document.querySelector('#body').innerText;Date.now=()=>Date.UTC(2027,0,15);document.querySelector('.back').click();__row('Seehas').click();const b=document.querySelector('#body').innerText;Date.now=n;return [a.includes('太久沒確認'),b.includes('太久沒確認')]`); check('超過三個月會提醒太久沒確認', od[0] && !od[1], od);
  check('未能查證標示', c3.includes('未能查證') && !c3.includes('已查證'));
  check('清單預設拉芬斯堡、重點在前', await js(`document.querySelector('.back').click();document.querySelector('[data-reg=rv]').click();return ['school','eat','shop','move','health','office','see'].every(c=>{const b=document.querySelector('[data-cat='+c+']');if(b.getAttribute('aria-pressed')!=='true')b.click();const t=[...document.querySelectorAll('#body .row')].map(r=>r.innerText);return t.length>4&&!t.some(x=>x.includes('腓特烈港'))})`));
  await js(`const b=document.querySelector('[data-cat=see]');if(b.getAttribute('aria-pressed')==='true')b.click()`);
  await js(`document.querySelector('#help').click()`); check('斷網看得到說明', await js(`return document.querySelector('#dlg').open&&document.querySelector('#dlgBody').innerText.includes('壞了怎麼辦')`)); await js(`document.querySelector('#dlg').close()`);
  await (await import('./test-sos.mjs')).default({ js, check, cdp, wait, until, shot });
  await at('3_alps', { center: [9.70, 47.47], zoom: 11.3, pitch: 60, bearing: 165 });
  const el = await js(`return __map.queryTerrainElevation([9.7802,47.5074])`); check('普芬德山有高度', el !== null && Math.abs(el) > 100, el);
  await at('4_lindau', { center: [9.6835, 47.5455], zoom: 15.3, pitch: 60, bearing: 200 });
  await at('5_ravensburg', { center: [9.6140, 47.7815], zoom: 15.8, pitch: 60, bearing: 20 });
  await js(`document.querySelector('.maplibregl-ctrl-geolocate').click()`); check('GPS 藍點', await until(`document.querySelector('.maplibregl-user-location-dot')`)); await wait(3500); await until('__map.areTilesLoaded()'); await shot('6_gps');
  await js(`document.querySelector('[data-cat=shop]').click()`); await wait(500); await shot('7_list');
  check('清單依距離排序', (await js(`return document.querySelector('.row b').textContent`)).startsWith('REWE City'), await js(`return document.querySelector('.row').innerText.replace(/\\n/g,' ')`));
  await js(`document.querySelector('[data-cat=office]').click();__row('腓特烈港市政廳').click()`); await wait(400); await shot('8_card');
  const over = await js(`return document.documentElement.scrollWidth-innerWidth`); check('沒有橫向溢出', over <= 0, over);
  await js(`document.querySelector('[data-fly]').click()`); await wait(3200); check('飛到地點', Math.abs((await js(`return __map.getCenter().lng`)) - 9.48) < .02);
  await js(`document.querySelector('#view3d').click()`); await wait(1000); check('切到平面', await js(`return __map.getPitch()`) < 1); await shot('9_flat');
  for (const [city, tag, lat, lon, km, cats] of [
    ['拉芬斯堡', 'rv', 47.7815, 9.6137, 2.2, [['shop', 12], ['health', 8], ['move', 7], ['see', 12], ['school', 9], ['office', 12], ['eat', 12]]],
    ['腓特烈港', 'fn', 47.6546, 9.4731, 3.6, [['school', 10], ['eat', 5], ['office', 14], ['move', 13], ['see', 15], ['shop', 17], ['health', 10]]]]) {
    await cdp('Emulation.setGeolocationOverride', { latitude: lat, longitude: lon, accuracy: 20 });
    for (const [c, n] of cats) {
      await js(`document.querySelector('[data-cat=${c}]').click()`);
      const ok = await until(`(()=>{const k=[...document.querySelectorAll('.row .d')].map(x=>x.textContent).map(s=>s?parseFloat(s)*(s.endsWith('km')?1:.001):99);return k.length>=${n}&&k.slice(0,${n}).every(v=>v<=${km})})()`);
      check(`人在${city}先列當地 ${c}`, ok, await js(`return [...document.querySelectorAll('.row')].slice(0,3).map(r=>r.innerText.replace(/\\n+/g,' ')).join(' / ')`)); await wait(300); await shot(tag + '_' + c);
    }
  }
  await js(`document.querySelector('#grip').click()`); await js(`__map.jumpTo({center:[9.4475,47.6652],zoom:16,pitch:50,bearing:0})`); await wait(800); await until('__map.areTilesLoaded()', 15); check('平面模式看得到建築', await js(`return __map.queryRenderedFeatures({layers:['buildings2d']}).length`) > 10); await js(`document.querySelector('[data-cat=school]').click();document.querySelector('#grip').click()`); await wait(1200); await shot('fn_map');
  await cdp('Emulation.setGeolocationOverride', { latitude: 22.99, longitude: 120.22, accuracy: 20 }); await wait(1500);
  for (const [n, ua, w] of [['從 LINE 打開會提醒', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/15.20.0', '先用瀏覽器打開'], ['iPhone 未加主畫面會提醒', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', '先加到主畫面']]) {
    await cdp('Emulation.setUserAgentOverride', { userAgent: ua }); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ });
    const ok = await until(`document.querySelector('#dlg')?.open`); const tx = await js(`return document.querySelector('#dlgBody').innerText`); check(n, ok && tx.includes(w), tx.split('\n')[0]);
  }
  check('斷網後沒有錯誤訊息', !bad.length, [...new Set(bad)].slice(0, 5).join(' || '));
  await cdp('Browser.close');
} catch (e) { if (e !== 'done') check('測試程式', false, e.stack); }
srv.kill(); await wait(2500); br.kill(); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch { console.log('暫存設定檔未刪', prof); }
console.log(fails ? `${fails} 項失敗` : '全部通過'); process.exit(fails ? 1 : 0);
