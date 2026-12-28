// 找出模擬器裡網頁當掉的原因：同一張地圖逐項關掉功能，數它自己重開幾次
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execSync as sh } from 'node:child_process';
const U = process.env.UDID, web = 'site/docs', wait = ms => new Promise(r => setTimeout(r, ms)), T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const hide = types => `style.layers.forEach(l => { if (${types}) l.layout = { ...l.layout, visibility: 'none' }; });`;
const V = { full: ['', ''], noterrain: ['', 'map.setTerrain = () => map;'], no3d: [hide("l.type === 'fill-extrusion'"), 'map.setTerrain = () => map;'], norelief: [hide("['fill-extrusion','hillshade','color-relief'].includes(l.type)"), 'map.setTerrain = () => map;'], empty: [hide('true'), 'map.setTerrain = () => map;'], dpr1: ['', 'map.setPixelRatio(1);'] };
const PRE = `<script>const B=(k,m)=>fetch('/_log',{method:'POST',body:k+' '+String(m).slice(0,300)}).catch(()=>{});B('LOAD',location.pathname);onerror=(m,f,l)=>B('ERR',m+' '+f+':'+l);onunhandledrejection=e=>B('REJ',e.reason&&(e.reason.stack||e.reason));for(const s of [3,8,15,25])setTimeout(()=>B('ALIVE',s+'s '+(window.__map?'loaded='+__map.loaded():'')),s*1000);const c=document.createElement('canvas').getContext('webgl2');if(c){const x=c.getExtension('WEBGL_debug_renderer_info');B('GL',c.getParameter(x?x.UNMASKED_RENDERER_WEBGL:c.RENDERER)+' max='+c.getParameter(c.MAX_TEXTURE_SIZE))}else B('GL','none');</script>`;
const GL = `<!doctype html><meta name=viewport content="width=device-width">${PRE}<h1>GL</h1><canvas id=k width=600 height=600></canvas><script>const g=k.getContext('webgl2');const S=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);return o};const p=g.createProgram();g.attachShader(p,S(g.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));g.attachShader(p,S(g.FRAGMENT_SHADER,'precision mediump float;uniform float t;void main(){gl_FragColor=vec4(t,.5,.2,1);}'));g.linkProgram(p);g.useProgram(p);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([0,1,-1,-1,1,-1]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);(function f(n){g.uniform1f(g.getUniformLocation(p,'t'),n%1000/1000);g.drawArrays(g.TRIANGLES,0,3);requestAnimationFrame(f)})(0)</script>`;
let cur = '', logs = {};
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname;
  if (u === '/_log') { let b = ''; q.on('data', d => b += d).on('end', () => { (logs[cur] ||= []).push(b); r.end(); }); return; }
  const [, v, ...rest] = u.split('/'); let f = rest.join('/') || 'index.html';
  const send = (b, t) => { r.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b) }); r.end(b); };
  if (v === 'plain') return send('<!doctype html>' + PRE + '<h1>plain</h1>', T['.html']); if (v === 'gl') return send(GL, T['.html']);
  const p = path.join(web, f); if (!V[v] || !fs.existsSync(p) || !fs.statSync(p).isFile() || f === 'sw.js') { r.writeHead(404); return r.end(); }
  if (f === 'index.html') return send(fs.readFileSync(p, 'utf8').replace('<head>', '<head>' + PRE).replace(/<meta[^>]*Content-Security[^>]*>/i, ''), T['.html']);
  if (f === 'app.js') { const s = fs.readFileSync(p, 'utf8'), o = s.replace('const map = new maplibregl.Map({', () => V[v][0] + '\nconst map = new maplibregl.Map({').replace('window.__map = map;', () => 'window.__map = map;' + V[v][1]); return send(o, T['.js']); }
  const n = fs.statSync(p).size, m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), h = { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' };
  if (m) { const a = +m[1], b = Math.min(+m[2], n - 1); r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); fs.createReadStream(p, { start: a, end: b }).pipe(r); } else { r.writeHead(200, { ...h, 'Content-Length': n }); fs.createReadStream(p).pipe(r); }
}).listen(8791, '127.0.0.1');
fs.mkdirSync('out', { recursive: true }); console.log('site', sh('git -C site log -1 --format=%h').toString().trim());
for (const v of ['plain', 'gl', 'empty', 'norelief', 'no3d', 'noterrain', 'dpr1', 'full']) {
  cur = v; logs[v] = []; try { sh(`xcrun simctl terminate ${U} com.apple.mobilesafari`, { stdio: 'ignore' }); } catch {} await wait(1500);
  sh(`xcrun simctl openurl ${U} "http://localhost:8791/${v}/"`); await wait(v === 'plain' ? 15000 : 42000);
  sh(`xcrun simctl io ${U} screenshot out/${v}.png`, { stdio: 'ignore' });
  const l = logs[v]; console.log(`== ${v} 載入 ${l.filter(x => x.startsWith('LOAD')).length} 次`); for (const x of [...new Set(l)]) console.log('   ', x);
}
const D = process.env.HOME + '/Library/Logs/DiagnosticReports'; for (const f of fs.existsSync(D) ? fs.readdirSync(D) : []) if (/WebKit|Safari|WebContent|GPU/i.test(f)) fs.copyFileSync(D + '/' + f, 'out/' + f);
console.log(fs.readdirSync('out').join('\n')); process.exit(0);
