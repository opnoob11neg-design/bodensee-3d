// 模擬器的顯示程式一畫 WebGL 就當，所以只把「畫」這一步關掉，其他都是線上那份程式。/demo/ 是只有一塊底色的 MapLibre，用來對照
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json' };
const NODRAW = "<script>for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced'])WebGL2RenderingContext.prototype[k]=()=>{};{const B=m=>fetch('/_log?'+encodeURIComponent(m)).catch(()=>{});for(const t of ['pointerdown','pointercancel','click'])addEventListener(t,e=>B(t+' '+Math.round(e.clientX)+','+Math.round(e.clientY)+' '+(e.target.id||e.target.tagName+'.'+e.target.className)+' '+Math.round(performance.now())),true);onerror=(m,f,l)=>B('ERR '+m+' '+f+':'+l);onunhandledrejection=e=>B('REJ '+(e.reason&&(e.reason.message||e.reason)));B('LOAD standalone='+navigator.standalone+' '+innerWidth+'x'+innerHeight+' vv='+(visualViewport&&visualViewport.offsetTop))}</script>";
const DEMO = '<!doctype html><meta name=viewport content="width=device-width"><h1>demo</h1><div id=m style="height:400px"></div><script type=module>import * as g from "/bodensee-3d/vendor/maplibre-gl.mjs";new g.Map({container:"m",center:[9.6,47.8],zoom:5,style:{version:8,sources:{a:{type:"geojson",data:{type:"Polygon",coordinates:[[[5,45],[15,45],[15,50],[5,50],[5,45]]]}}},layers:[{id:"b",type:"background",paint:{"background-color":"#fdd"}},{id:"f",type:"fill",source:"a",paint:{"fill-color":"#393"}}]}})</script>';
http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); fs.appendFileSync('out/server.txt', `${new Date().toISOString().slice(11, 19)} ${q.url} ${q.headers.range || ''}\n`);
  const send = (b, t) => { r.writeHead(200, { 'Content-Type': t, 'Content-Length': Buffer.byteLength(b) }); r.end(b); };
  if (u === '/_log') { console.log('    頁面', decodeURIComponent(q.url.slice(6))); r.writeHead(204); return r.end(); }
  if (u === '/demo/') return send(DEMO, T['.html']);
  const p = 'site/docs/' + (u.replace(/^\/bodensee-3d\//, '') || 'index.html');
  if (!u.startsWith('/bodensee-3d/') || u.includes('..') || !fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end(); }
  if (p.endsWith('index.html')) return send(fs.readFileSync(p, 'utf8').replace('<head>', '<head>' + NODRAW), T['.html']);
  const n = fs.statSync(p).size, m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), h = { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' };
  if (m) { const a = +m[1], b = Math.min(+m[2], n - 1); r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); fs.createReadStream(p, { start: a, end: b }).pipe(r); } else { r.writeHead(200, { ...h, 'Content-Length': n }); fs.createReadStream(p).pipe(r); }
}).listen(8791, '127.0.0.1');
