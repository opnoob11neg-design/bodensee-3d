// 離線算路。路網格式見 tools/graph.py
const KX = 111320 * Math.cos(47.72 * Math.PI / 180), KY = 111195, PUSH = 255;
export const AREA = [9.24, 47.53, 9.87, 47.95];
export const inArea = ([x, y]) => x >= AREA[0] && x <= AREA[2] && y >= AREA[1] && y <= AREA[3];
export const metres = (p, q) => Math.hypot((p[0] - q[0]) * KX, (p[1] - q[1]) * KY);

// 點到線段最近的位置：{ d 公尺, u 比例, p 座標 }
function near(p, a, b) {
  const ax = (a[0] - p[0]) * KX, ay = (a[1] - p[1]) * KY, dx = (b[0] - a[0]) * KX, dy = (b[1] - a[1]) * KY, L = dx * dx + dy * dy;
  const u = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
  return { d: Math.hypot(ax + u * dx, ay + u * dy), u, p: [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])] };
}
export const offLine = (p, line) => { let m = Infinity; for (let i = 1; i < line.length; i++) m = Math.min(m, near(p, line[i - 1], line[i]).d); return m; };

export class Router {
  constructor(buf) {
    const v = new DataView(buf); if (v.getUint32(0, true) !== 0x32475342) throw new Error('路網格式不符');
    const N = this.N = v.getUint32(4, true), E = this.E = v.getUint32(8, true), S = v.getUint32(12, true); let o = 16;
    const rd = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; };
    this.x = rd(Int32Array, N); this.y = rd(Int32Array, N); this.a = rd(Uint32Array, E); this.b = rd(Uint32Array, E); this.geo = rd(Uint32Array, E + 1);
    this.sx = rd(Int32Array, S); this.sy = rd(Int32Array, S); this.ele = rd(Uint16Array, N); this.len = rd(Uint16Array, E);
    this.walk = rd(Uint8Array, E); this.bf = rd(Uint8Array, E); this.bb = rd(Uint8Array, E); this.snow = rd(Uint8Array, E); this.care = 1;
    // 每個節點接到哪些路段
    const at = this.at = new Uint32Array(N + 1), adj = this.adj = new Uint32Array(2 * E);
    for (let e = 0; e < E; e++) { at[this.a[e] + 1]++; at[this.b[e] + 1]++; }
    for (let i = 0; i < N; i++) at[i + 1] += at[i];
    const p = at.slice(); for (let e = 0; e < E; e++) { adj[p[this.a[e]]++] = e; adj[p[this.b[e]]++] = e; }
  }
  node(i) { return [this.x[i] / 1e6, this.y[i] / 1e6]; }
  shape(e) { const r = [this.node(this.a[e])]; for (let i = this.geo[e]; i < this.geo[e + 1]; i++) r.push([this.sx[i] / 1e6, this.sy[i] / 1e6]); r.push(this.node(this.b[e])); return r; }
  // 走這段的成本；不能走是 0
  cost(e, fwd, mode) {
    const L = this.len[e] / 10;
    if (mode === 'walk') return L * this.walk[e] / 10;
    if (mode === 'winter') { // 超過 6% 的坡，上下都容易滑
      const g = Math.abs(this.ele[this.b[e]] - this.ele[this.a[e]]) / 10 / Math.max(L, 40);
      const s = this.snow[e] / 10 + Math.min(3, Math.max(0, g - .06) * 25);
      return L * this.walk[e] / 10 * (s > 1 ? 1 + (s - 1) * this.care : s);
    }
    const k = fwd ? this.bf[e] : this.bb[e]; if (!k) return 0;
    const up = (this.ele[this.b[e]] - this.ele[this.a[e]]) / 10 * (fwd ? 1 : -1);
    return L * (k === PUSH ? 3.5 : k / 10) + Math.max(0, up) * 6;
  }
  // 冬天走法：繞太遠（多一半又多 400 公尺以上）就放寬，在冷天多走半小時不划算
  cold(from, to) {
    const base = this.find(from, to, 'walk'); if (base.error) return { r: base, base };
    let r, all; for (this.care of [1, .5, .25, .1]) { r = this.find(from, to, 'winter'); all ??= r; if (r.error || r.m <= Math.max(base.m * 1.5, base.m + 400)) break; }
    this.care = 1; return { r, base, all };
  }
  step(e) { return this.snow[e] === 41 || this.snow[e] === 31; }
  // 找最近的可走路段；mode 決定哪些路可用
  snap(p, mode) {
    const { x, y, a, b, geo, sx, sy } = this, px = p[0] * 1e6, py = p[1] * 1e6, kx = KX / 1e6, ky = KY / 1e6; let best = Infinity, be = -1, bi = 0;
    for (let e = 0; e < this.E; e++) {
      if (mode !== 'bike' ? !this.walk[e] : !(this.bf[e] || this.bb[e])) continue;
      let x0 = (x[a[e]] - px) * kx, y0 = (y[a[e]] - py) * ky;
      for (let i = geo[e], n = geo[e + 1], k = 0; i <= n; i++, k++) {
        const x1 = ((i < n ? sx[i] : x[b[e]]) - px) * kx, y1 = ((i < n ? sy[i] : y[b[e]]) - py) * ky, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, -(x0 * dx + y0 * dy) / L)) : 0, X = x0 + u * dx, Y = y0 + u * dy, D = X * X + Y * Y;
        if (D < best) { best = D; be = e; bi = k; } x0 = x1; y0 = y1;
      }
    }
    const g = this.shape(be), n = near(p, g[bi], g[bi + 1]); let s = 0, all = 0;
    for (let i = 1; i < g.length; i++) { const l = metres(g[i - 1], g[i]); if (i <= bi) s += l; else if (i === bi + 1) s += l * n.u; all += l; }
    return { e: be, i: bi, f: all ? s / all : 0, p: n.p, d: n.d };
  }
  // 回傳 { parts:[{push, line}], line, m, up, min, gap:[起點離路, 終點離路] }；算不出來回傳 { error: 'from'|'to'|'none' }
  find(from, to, mode) {
    if (!inArea(from)) return { error: 'from' }; if (!inArea(to)) return { error: 'to' };
    const s = this.snap(from, mode), t = this.snap(to, mode); if (s.d > 400) return { error: 'from' }; if (t.d > 400) return { error: 'to' };
    const { a, b, at, adj, N } = this, g = new Float64Array(N).fill(Infinity), via = new Int32Array(N).fill(-1), done = new Uint8Array(N), low = { walk: .999, winter: .699, bike: .899 }[mode];
    const h = i => Math.hypot((this.x[i] / 1e6 - t.p[0]) * KX, (this.y[i] / 1e6 - t.p[1]) * KY) * low;
    const hk = [], hv = []; // 二元堆積
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const v = hv[0], k = hk.pop(), w = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; } return v; };
    const sF = this.cost(s.e, true, mode), sB = this.cost(s.e, false, mode), tF = this.cost(t.e, true, mode), tB = this.cost(t.e, false, mode);
    let best = Infinity, end = -1, direct = false;
    if (s.e === t.e) { const c = t.f >= s.f ? sF : sB; if (c) { best = Math.abs(t.f - s.f) * c; direct = true; } }
    const relax = (n, c, e) => { if (c < g[n]) { g[n] = c; via[n] = e; push(c + h(n), n); } };
    if (sF) relax(b[s.e], (1 - s.f) * sF, -1); if (sB) relax(a[s.e], s.f * sB, -1);
    while (hk.length && hk[0] < best) {
      const n = pop(); if (done[n]) continue; done[n] = 1;
      if (n === a[t.e] && tF && g[n] + t.f * tF < best) { best = g[n] + t.f * tF; end = n; direct = false; }
      if (n === b[t.e] && tB && g[n] + (1 - t.f) * tB < best) { best = g[n] + (1 - t.f) * tB; end = n; direct = false; }
      for (let i = at[n]; i < at[n + 1]; i++) { const e = adj[i], fwd = a[e] === n, c = this.cost(e, fwd, mode); if (c) relax(fwd ? b[e] : a[e], g[n] + c, e); }
    }
    if (best === Infinity) return { error: 'none' };
    // 還原路線
    const segs = [], eles = [], half = (q, fwd, start) => { // start：從 q 走到端點；否則從端點走到 q
      const G = this.shape(q.e), l = this.len[q.e] / 10; let r;
      if (start) r = fwd ? [q.p, ...G.slice(q.i + 1)] : [q.p, ...G.slice(0, q.i + 1).reverse()]; else r = fwd ? [...G.slice(0, q.i + 1), q.p] : [...G.slice(q.i + 1).reverse(), q.p];
      return { e: q.e, fwd, line: r, m: l * (fwd === start ? 1 - q.f : q.f) };
    };
    if (direct) {
      const G = this.shape(s.e), fwd = t.f >= s.f; segs.push({ e: s.e, fwd, line: fwd ? [s.p, ...G.slice(s.i + 1, t.i + 1), t.p] : [s.p, ...G.slice(t.i + 1, s.i + 1).reverse(), t.p], m: Math.abs(t.f - s.f) * this.len[s.e] / 10 });
    } else {
      let n = end; const mid = []; eles.push(this.ele[n]);
      while (via[n] >= 0) { const e = via[n], fwd = b[e] === n; const G = this.shape(e); mid.push({ e, fwd, line: fwd ? G : G.reverse(), m: this.len[e] / 10 }); n = fwd ? a[e] : b[e]; eles.push(this.ele[n]); }
      eles.reverse(); segs.push(half(s, n === b[s.e] && sF > 0 && Math.abs(g[n] - (1 - s.f) * sF) < 1e-6, true), ...mid.reverse(), half(t, end === a[t.e] && tF > 0 && Math.abs(best - g[end] - t.f * tF) < 1e-6, false));
    }
    // 上坡：起伏不到 3 公尺當成高度資料的雜訊
    let up = 0, ref = eles[0]; for (const v of eles) { if (v < ref) ref = v; else if (v - ref > 30) { up += v - ref; ref = v; } }
    up /= 10; let m = 0, pushM = 0; const parts = [];
    for (const q of segs) {
      const p = mode === 'bike' && (q.fwd ? this.bf[q.e] : this.bb[q.e]) === PUSH, z = parts.at(-1); m += q.m; if (p) pushM += q.m;
      if (z && z.push === p) z.line.push(...q.line.slice(1)); else parts.push({ push: p, line: [...q.line] });
    }
    const min = mode !== 'bike' ? m / 80 + up / 10 : (m - pushM) / 250 + pushM / 75 + up / 12;
    return { mode, parts, line: parts.flatMap(p => p.line), m, pushM, up, min: Math.max(1, Math.round(min)), gap: [s.d, t.d], from: s.p, to: t.p, edges: segs.map(q => [q.e, q.fwd]), ...(mode === 'bike' ? {} : { steps: segs.reduce((a, q) => a + (this.step(q.e) ? q.m : 0), 0) }) };
  }
}
