// 下載離線地圖遇到爛網路，不開瀏覽器：node tools/test-download.mjs
import http from 'node:http'; import { createHash } from 'node:crypto';
let bad = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : d); if (!ok) bad++; }, wait = ms => new Promise(r => setTimeout(r, ms));
// 只做 store.js 用得到的 IndexedDB
const box = new Map(), req = v => ({ result: v });
const store = { getAllKeys: () => req([...box.keys()]), put: (v, k) => (box.set(k, v), req()), delete: k => (box.delete(k), req()), get: k => req(box.get(k)), clear: () => (box.clear(), req()) };
globalThis.indexedDB = { open() { const r = {}; setTimeout(() => { r.result = { transaction() { const t = { objectStore: () => store }; setTimeout(() => t.oncomplete()); return t; } }; r.onsuccess(); }); return r; } };
// 每一塊照劇本回應：ok 正常、mute 連上了不回、half 傳一半不動、drip 一直慢慢傳、junk 內容壞掉
const PARTS = [1, 2, 3, 4].map(n => { const b = Buffer.alloc(60000, n); return { b, sha: createHash('sha256').update(b).digest('hex').slice(0, 16), size: b.length }; }), m = { files: { map: { parts: PARTS.map(({ sha, size }) => ({ sha, size })) } } };
let play = {}, hits = {};
const srv = http.createServer(async (q, s) => {
  const p = PARTS.find(p => q.url.includes(p.sha)), i = PARTS.indexOf(p), n = hits[i] = (hits[i] || 0) + 1, act = play[i]?.[Math.min(n, play[i].length) - 1] || 'ok';
  if (act === 'mute') return; s.writeHead(200, { 'content-length': p.size });
  if (act === 'half') return s.write(p.b.subarray(0, 30000));
  if (act === 'drip') { for (let o = 0; o < p.size; o += 6000) { s.write(p.b.subarray(o, o + 6000)); await wait(100); } return s.end(); }
  s.end(act === 'junk' ? Buffer.alloc(p.size, 9) : p.b);
}); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const real = fetch; globalThis.fetch = (u, o) => real(`http://127.0.0.1:${srv.address().port}/${u}`, o);
const { download } = await import('../docs/store.js');
// 沒收到資料的上限縮成 0.4 秒；LIMIT 內沒結束就是卡住
const run = async (script, { limit = 6000, stop } = {}) => {
  box.clear(); hits = {}; play = script; const c = new AbortController(), t = Date.now(), P = []; if (stop) setTimeout(() => c.abort(), stop);
  const end = await Promise.race([download(m, (d, a) => P.push(d / a), c.signal, 400).then(() => 'done', e => 'error ' + e.name), wait(limit).then(() => '卡住')]); c.abort(); return { end, ms: Date.now() - t, saved: box.size, last: P.at(-1), hits: { ...hits } };
};
const say = JSON.stringify; let r;
r = await run({}); check('網路正常時照常下載', r.end === 'done' && r.saved === 4 && r.last === 1 && Object.values(r.hits).every(n => n === 1), say(r));
r = await run({ 1: ['mute', 'ok'] }); check('連上了但沒回應，會斷開重試', r.end === 'done' && r.saved === 4 && r.hits[1] === 2, say(r));
r = await run({ 2: ['half', 'ok'] }); check('傳到一半不動，會斷開重試', r.end === 'done' && r.saved === 4 && r.hits[2] === 2, say(r));
r = await run({ 0: ['drip'] }); check('很慢但一直有資料，不會被切斷', r.end === 'done' && r.hits[0] === 1 && r.ms > 800, say(r));
r = await run({ 3: ['junk', 'ok'] }); check('內容壞掉還是會重抓', r.end === 'done' && r.hits[3] === 2, say(r));
r = await run({ 1: ['half'] }, { limit: 20000 }); check('一直卡住，試四次就停下來說，不會永遠等', r.end.startsWith('error') && r.hits[1] === 4, say(r)); check('已經存好的留著', r.saved === 3, say(r));
play = {}; hits = {}; await download(m, () => {}, new AbortController().signal, 400); check('再按繼續下載，只抓沒存好的', box.size === 4 && say(hits) === '{"1":1}', say(hits));
r = await run({ 0: ['mute'], 1: ['mute'], 2: ['mute'] }, { stop: 150 }); check('自己中止時馬上停，不重試', r.end.startsWith('error') && r.ms < 350 && Object.values(r.hits).every(n => n === 1), say(r));
console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad ? 1 : 0);
