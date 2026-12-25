// 快速截圖與量測。用法: node tools/shot.mjs <截圖資料夾> <字首> [畫面名稱,...]
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), [dir, pre, only] = process.argv.slice(2), PORT = 8798, DBG = 9339, wait = ms => new Promise(r => setTimeout(r, ms));
const V = {
  home: null,
  mehlsack: { center: [9.61555, 47.7795], zoom: 17.2, pitch: 68, bearing: 160 }, blaser: { center: [9.6137, 47.7823], zoom: 17.3, pitch: 66, bearing: 20 },
  town: { center: [9.6142, 47.7805], zoom: 16.1, pitch: 66, bearing: 200 }, church: { center: [9.4649, 47.6502], zoom: 17.2, pitch: 66, bearing: 60 },
  mole: { center: [9.4821, 47.6488], zoom: 17.5, pitch: 66, bearing: 200 }, light: { center: [9.6836, 47.5432], zoom: 17.2, pitch: 68, bearing: 190 },
  dhbw: { center: [9.6135, 47.7798], zoom: 17.6, pitch: 62, bearing: 60 }, theater: { center: [9.6148, 47.7816], zoom: 17.9, pitch: 62, bearing: 40 }, lib: { center: [9.6097, 47.7785], zoom: 17.5, pitch: 60, bearing: 300 },
  bhf: { center: [9.6065, 47.7844], zoom: 17.6, pitch: 60, bearing: 300 }, rat: { center: [9.614, 47.7815], zoom: 17.9, pitch: 62, bearing: 10 }, ev: { center: [9.6131, 47.7805], zoom: 17.3, pitch: 62, bearing: 310 },
  korn: { center: [9.6139, 47.7808], zoom: 17.8, pitch: 62, bearing: 30 }, basi: { center: [9.6444, 47.8093], zoom: 16.9, pitch: 60, bearing: 60 },
  lake: { center: [9.47, 47.615], zoom: 10.2, pitch: 70, bearing: 155 }, fn: { center: [9.4785, 47.6510], zoom: 15.4, pitch: 60, bearing: 200 }
};
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bodensee-shot-'));
const srv = spawn(process.execPath, [path.join(here, 'serve.mjs'), PORT]), br = spawn(exe, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--no-first-run', '--window-size=412,915', 'about:blank']);
try {
  let tab; for (let i = 0; i < 80 && !tab; i++) { await wait(300); try { tab = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(t => t.type === 'page'); } catch {} }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const W = {}; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) W[m.id]?.(m); else if (m.method === 'Runtime.exceptionThrown') console.log('錯誤', m.params.exceptionDetails.exception?.description); else if (m.method === 'Runtime.consoleAPICalled' && /warning|error/.test(m.params.type)) console.log('警告', m.params.args.map(a => a.value ?? a.description).join(' ')); };
  const cdp = (method, params = {}) => new Promise(r => { W[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const js = async x => (await cdp('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true })).result.result?.value;
  const until = async (x, s) => { for (let i = 0; i < s * 5; i++) { if (await js(`return !!(${x})`)) return true; await wait(200); } console.log('等不到', x); };
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.navigate', { url: `http://localhost:${PORT}/` }); await until('window.__map?.loaded()', 40);
  const X = { help: `document.querySelector('#help').click()`, card: `document.querySelector('[data-cat=see]').click();[...document.querySelectorAll('.row')].find(r=>r.innerText.includes('麵粉袋塔')).click()`, list: `document.querySelector('#dlg').close();document.querySelector('[data-cat=school]').click()` };
  for (const n of only ? only.split(',') : Object.keys(V)) {
    if (X[n]) await js(X[n]); if (n === 'share') { await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false }); await js(`for(const q of ['#top','#sheet','#toast','.maplibregl-control-container'])document.querySelector(q).style.display='none';__map.resize();for(const l of __map.getStyle().layers)if(l.type==='symbol'||l.type==='circle')__map.setLayoutProperty(l.id,'visibility','none');__map.jumpTo({center:[9.6146,47.7806],zoom:16.6,pitch:70,bearing:158})`); }
    if (V[n]) await js(`__map.jumpTo(${JSON.stringify(V[n])})`); await wait(700); await until('__map.areTilesLoaded()', 15); await wait(500);
    fs.writeFileSync(path.join(dir, `${pre}_${n}.png`), Buffer.from((await cdp('Page.captureScreenshot')).result.data, 'base64'));
  }
  if (!only) {
    await js(`__map.jumpTo(${JSON.stringify(V.town)})`); await until('__map.areTilesLoaded()', 15);
    const fr = await js(`const t=[];let b=0;await new Promise(r=>{let p=performance.now(),n=0;const f=()=>{__map.setBearing(b+=2);const q=performance.now();t.push(q-p);p=q;++n<80?requestAnimationFrame(f):r()};requestAnimationFrame(f)});t.sort((a,b)=>a-b);return [t[40],t[76]].map(x=>+x.toFixed(1))`);
    const mem = (n, fr) => { const q = `(Get-CimInstance Win32_Process -Filter "Name='${path.basename(exe)}'" | Where-Object { $_.CommandLine -like '*${path.basename(prof)}*' -and $_.CommandLine -match 'type=(renderer|gpu)' } | ForEach-Object { (Get-Process -Id $_.ProcessId).PrivateMemorySize64 } | Measure-Object -Sum).Sum`;
    console.log(n, '網頁＋繪圖記憶體 MB', Math.round(+execFileSync('powershell', ['-NoProfile', '-Command', q]).toString() / 1048576), '｜每格毫秒（中位數、95%）', fr); };
    mem('地圖', fr);
    await js(`__map.jumpTo({center:[9.6137,47.7796],zoom:16,pitch:40});document.querySelector('[data-cat=see]').click();[...document.querySelectorAll('.row')].find(r=>r.innerText.includes('麵粉袋塔')).click();document.querySelector('[data-go]').click()`); await until(`document.querySelector('[data-r=pick]')`, 5); await js(`document.querySelector('[data-r=pick]').click();__map.fire('click',{lngLat:{lng:9.6066,lat:47.7834},point:{x:9,y:9}})`); await until(`document.querySelector('#route .sum')`, 10); await wait(1500); mem('算過路線後', '');
  }
  await cdp('Browser.close');
} catch (e) { console.log('失敗', e.stack); }
srv.kill(); await wait(1500); br.kill(); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
process.exit(0);
