// 產生 docs/data/start.bin：第一次打開時需要的圖資小塊，包成一個檔。圖資、開場位置或圖層改了就重跑。用法: node tools/start.mjs
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), data = path.join(here, '../docs/data'), PORT = 8897, DBG = 9437, wait = ms => new Promise(r => setTimeout(r, ms));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bodensee-start-'));
const srv = spawn(process.execPath, [path.join(here, 'serve.mjs'), PORT]), br = spawn(exe, ['--headless=new', `--remote-debugging-port=${DBG}`, `--user-data-dir=${prof}`, '--no-first-run', 'about:blank']);
let tab; for (let i = 0; i < 80 && !tab; i++) { await wait(300); try { tab = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const W = {}; ws.onmessage = e => { const m = JSON.parse(e.data); W[m.id]?.(m); };
const cdp = (method, params = {}) => new Promise(r => { W[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), js = async x => (await cdp('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true })).result?.result?.value;
await cdp('Page.enable'); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.__R=[];window.__got=(n,o,l)=>window.__R.push([n,o,l])` });
const need = new Map(); let bad = 0;
// 常見手機畫面，含 Safari 網址列佔掉高度的情況
for (const [w, h] of [[375, 548], [360, 780], [393, 852], [430, 932]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: `http://localhost:${PORT}/` });
  let ok; for (let i = 0; i < 120 && !ok; i++) { await wait(250); ok = await js('return !!window.__map?.loaded()&&!!window.__map.getTerrain()'); } await wait(1500); if (!ok) bad++;
  for (const r of await js('return window.__R')) need.set(r.join('/'), r); console.log(`${w}×${h}`, ok ? '載完' : '逾時', need.size, '塊');
}
await cdp('Browser.close'); srv.kill(); await wait(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
if (bad) { console.log('有畫面沒載完，不寫檔'); process.exit(1); }
const m = JSON.parse(fs.readFileSync(path.join(data, 'manifest.json'))), raw = {}, r = [...need.values()].map(([n, o, l]) => [n, o, Math.min(l, m.files[n].size - o)]), sha = {};
for (const [n] of r) { raw[n] ??= Buffer.concat(m.files[n].parts.map(p => fs.readFileSync(path.join(data, p.sha + '.bin')))); sha[n] = m.files[n].parts.map(p => p.sha).join(); }
const head = Buffer.from(JSON.stringify({ sha, r })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const out = Buffer.concat([len, head, ...r.map(([n, o, l]) => raw[n].subarray(o, o + l))]); fs.writeFileSync(path.join(data, 'start.bin'), out); console.log('start.bin', (out.length / 1024 | 0) + ' KB'); process.exit(0);
