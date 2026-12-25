// 本機測試用伺服器，支援 Range（GitHub Pages 也支援）。用法: node tools/serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
http.createServer((q, r) => {
  const f = path.normalize(path.join(web, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')));
  if (!f.startsWith(path.normalize(web)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { console.log('404', q.url); r.writeHead(404); return r.end(); }
  const n = fs.statSync(f).size, m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), h = { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
  if (m) { const a = +m[1], b = Math.min(+m[2], n - 1); r.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(r); }
  else { r.writeHead(200, { ...h, 'Content-Length': n }); fs.createReadStream(f).pipe(r); }
}).listen(+process.argv[2] || 8791, '127.0.0.1', () => console.log('ready'));
