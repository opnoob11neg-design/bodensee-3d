// 離線圖資：檔案切成 4MB 的分段下載，驗證後以 1MB 一塊存進 IndexedDB。
// 沒下載過的區塊會改從網路讀，所以第一次打開就能先看地圖。
const CHUNK = 1 << 20;
let dbp;
const db = () => dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('bodensee3d', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('chunks');
  r.onsuccess = () => { const d = r.result; d.onclose = () => drop(d); d.me = dbp; ok(d); };
  r.onerror = () => { dbp = null; no(r.error); };
});
// iPhone 從背景回來時，系統可能已經切斷連線：丟掉舊的，重連再試一次，不然斷網時整張地圖會讀不到
const drop = d => { if (dbp === d.me) dbp = null; };
async function tx(mode, fn, again = true) {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction('chunks', mode), req = fn(t.objectStore('chunks'));
      t.oncomplete = () => ok(req?.result);
      t.onabort = t.onerror = e => no(t.error || e.target?.error || new Error('儲存失敗'));
    });
  } catch (e) {
    if (!again || /quota/i.test(e.name)) throw e;
    drop(d); return tx(mode, fn, false);
  }
}
// 開場包：第一次打開需要的小塊都在 start.bin（tools/start.mjs 產生），index.html 先開始抓；沒抓到或圖資換過就照舊一段一段讀
const start = Promise.resolve(globalThis.__start).then(b => {
  if (!b) return null;
  const n = new DataView(b).getUint32(0, true), { sha, r } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = new Map(); let p = 4 + n;
  for (const [name, o, l] of r) { at.set(`${name}/${o}`, [p, l]); p += l; }
  return p === b.byteLength ? { sha, get: (name, o, l) => { const x = at.get(`${name}/${o}`); return x && x[1] >= l ? b.slice(x[0], x[0] + l) : null; } } : null;
}).catch(() => null);
const key = (sha, i) => `${sha}/${i}`;
const count = size => Math.ceil(size / CHUNK);
const partsOf = m => Object.values(m.files).flatMap(f => f.parts);

export async function savedBytes(m) {
  const keys = new Set(await tx('readonly', s => s.getAllKeys()));
  let done = 0; const missing = [];
  for (const p of partsOf(m)) {
    let ok = true;
    for (let i = 0; i < count(p.size); i++) if (!keys.has(key(p.sha, i))) ok = false;
    if (ok) done += p.size; else missing.push(p);
  }
  return { done, missing, total: partsOf(m).reduce((a, p) => a + p.size, 0) };
}

// 連線有時會卡住又不報錯：quiet 毫秒內完全沒收到資料就斷開重試；還有資料進來的，再慢也不切
async function fetchPart(p, signal, quiet) {
  let err;
  for (let t = 0; t < 4; t++) {
    const c = new AbortController(), stop = () => c.abort(); let timer;
    const alive = () => { clearTimeout(timer); timer = setTimeout(stop, quiet); };
    try {
      signal.addEventListener('abort', stop); if (signal.aborted) stop(); alive();
      const r = await fetch(`data/${p.sha}.bin`, { signal: c.signal, cache: 'no-store' });
      if (!r.ok) throw new Error(`伺服器回應 ${r.status}`);
      const L = [], rd = r.body.getReader(); for (let x; !(x = await rd.read()).done;) { L.push(x.value); alive(); }
      clearTimeout(timer); const buf = await new Blob(L).arrayBuffer();
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (!h.startsWith(p.sha)) throw new Error('下載內容不完整');
      return buf;
    } catch (e) {
      if (signal.aborted) throw e;
      err = e; stop(); await new Promise(r => setTimeout(r, 800 * 2 ** t));
    } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
  }
  throw err;
}

export async function download(m, onProgress, signal, quiet = 3e4) {
  const st = await savedBytes(m); let done = st.done; const queue = [...st.missing];
  onProgress(done, st.total);
  const worker = async () => {
    for (let p; (p = queue.shift());) {
      const buf = await fetchPart(p, signal, quiet);
      await tx('readwrite', s => { for (let i = 0; i < count(p.size); i++) s.put(buf.slice(i * CHUNK, (i + 1) * CHUNK), key(p.sha, i)); });
      onProgress(done += p.size, st.total);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // 清掉舊版圖資
  const live = new Set(partsOf(m).map(p => p.sha));
  const keys = await tx('readonly', s => s.getAllKeys());
  await tx('readwrite', s => { for (const k of keys) if (!live.has(k.split('/')[0])) s.delete(k); });
}
export const clearAll = () => tx('readwrite', s => s.clear());

const lru = new Map();
function chunk(sha, i, size) {
  const k = key(sha, i);
  let p = lru.get(k);
  if (p) { lru.delete(k); lru.set(k, p); return p; }
  p = (async () => {
    const saved = await tx('readonly', s => s.get(k)).catch(() => null);
    if (saved) return saved;
    const a = i * CHUNK, b = Math.min(size, a + CHUNK);
    const r = await fetch(`data/${sha}.bin`, { headers: { Range: `bytes=${a}-${b - 1}` } });
    if (!r.ok) throw new Error(`圖資讀取失敗 ${r.status}`);
    const buf = await r.arrayBuffer().catch(() => new ArrayBuffer(0));
    if (r.status === 206 && buf.byteLength === b - a) return buf;
    // 有些伺服器會壓縮片段，長度對不上就改抓整段再切
    const full = r.status === 200 ? buf : await (await fetch(`data/${sha}.bin`)).arrayBuffer();
    if (full.byteLength !== size) throw new Error('圖資長度不符');
    return full.slice(a, b);
  })();
  p.catch(() => lru.delete(k));
  lru.set(k, p);
  if (lru.size > 24) lru.delete(lru.keys().next().value);
  return p;
}

// 給 pmtiles 用的資料來源
export class ChunkSource {
  constructor(name, m) { this.name = name; this.f = m.files[name]; this.part = m.partSize; this.sha = this.f.parts.map(p => p.sha).join(); }
  getKey() { return this.name; }
  async getBytes(offset, length) {
    globalThis.__got?.(this.name, offset, length);
    const end = Math.min(offset + length, this.f.size), s = await start, hit = s?.sha[this.name] === this.sha && s.get(this.name, offset, end - offset);
    if (hit) return { data: hit };
    const out = new Uint8Array(Math.max(0, end - offset));
    const jobs = [];
    for (let pos = offset; pos < end;) {
      const pi = Math.floor(pos / this.part), inPart = pos - pi * this.part, ci = Math.floor(inPart / CHUNK), inChunk = inPart - ci * CHUNK;
      const p = this.f.parts[pi], n = Math.min(end - pos, CHUNK - inChunk, p.size - inPart), at = pos - offset;
      jobs.push(chunk(p.sha, ci, p.size).then(b => out.set(new Uint8Array(b, inChunk, n), at)));
      pos += n;
    }
    await Promise.all(jobs);
    return { data: out.buffer };
  }
}
