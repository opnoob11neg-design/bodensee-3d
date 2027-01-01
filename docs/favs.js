// 收藏：{ z 地點名稱（自己加的點沒有）, x 經度, y 緯度, n 自己取的名字, m 筆記, a 地址, t 電話, h 1＝住處（最多一個）, c 類別（沒有就是其他）, s 營業時間, d 哪天改的}，只存在這支手機
import { parse } from './hours.js';
// 改過名字的卡片：收藏、改過的時間和舊備份都自動換成新名字
const RENAMED = { 'Weingartshof 公車站（宿舍旁）': 'Weingartshof 公車站（Tettnanger Straße 宿舍旁）' }, renew = z => Object.hasOwn(RENAMED, z) ? RENAMED[z] : z;
export const idOf = f => f.z || `${(+f.x).toFixed(5)},${(+f.y).toFixed(5)}`;
const cut = (s, n) => typeof s === 'string' ? [...s].slice(0, n).join('') : '';
export const MINE = { friend: ['朋友家', '#b3541e', '友'], eat: ['吃喝', '#a13f6d', '吃'], shop: ['採買', '#a65a00', '買'], school: ['學校', '#7a3e9d', '學'], see: ['景點', '#2c7a51', '景'] };
// 待辦的五段，順序跟 todo.js 一樣
export const SEC = ['arrive', 'before', 'week', 'month', 'leave'];
// 自己加的待辦：{ i 代號, s 文字, d 1＝做完, g 屬於哪一段（沒有就是「我的待辦」）}
export const tidyTodo = a => { const s = new Set(); return (Array.isArray(a) ? a : []).filter(x => x && /^\w{1,20}$/.test(x.i) && cut(x.s, 100).trim() && !s.has(x.i) && s.add(x.i)).slice(0, 100).map(x => ({ i: x.i, s: cut(x.s, 100).trim(), ...(x.d ? { d: 1 } : {}), ...(SEC.includes(x.g) ? { g: x.g } : {}) })); };
// 收起來和刪掉的：{ d 不需要的內建項目, f 收起來的段, x 刪掉的段, k 已經問過的段 }
export const tidyHid = h => { const L = (a, ok) => [...new Set(Array.isArray(a) ? a : [])].filter(ok).slice(0, 100), sec = s => SEC.includes(s); return { d: L(h?.d, s => typeof s === 'string' && /^\w{1,20}$/.test(s)), f: L(h?.f, sec), x: L(h?.x, sec), k: L(h?.k, sec) }; };
export const anyHid = h => Object.values(h).some(a => a.length);
export const mergeHid = (a, b) => tidyHid(Object.fromEntries(['d', 'f', 'x', 'k'].map(k => [k, [...a[k], ...b[k]]])));
// 自己改過的營業時間：{ z 卡片名稱, s 時間, d 哪天改的 }
const fine = s => typeof s === 'string' && s.length <= 400 && !!parse(s), day = d => /^\d{4}-\d\d-\d\d$/.test(d) ? d : '';
export const tidyHrs = a => { const s = new Set(); return (Array.isArray(a) ? a : []).filter(x => x && cut(x.z, 80) && fine(x.s)).map(x => ({ ...x, z: renew(cut(x.z, 80)) })).filter(x => !s.has(x.z) && s.add(x.z)).slice(0, 1000).map(x => ({ z: x.z, s: x.s, d: day(x.d) })); };
export const mergeHrs = (now, add) => tidyHrs([...add, ...now].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
export function clean(f) { // 還原的內容可能被改過，只留認得的欄位
  if (!f || typeof f !== 'object' || !Number.isFinite(f.x) || !Number.isFinite(f.y) || f.x < 8.3 || f.x > 10.7 || f.y < 46.8 || f.y > 48.4) return null;
  const r = { x: f.x, y: f.y, n: cut(f.n, 30), m: cut(f.m, 500) }; const z = renew(cut(f.z, 80)); if (z) r.z = z; const a = cut(f.a, 120), t = cut(f.t, 30); if (a) r.a = a; if (t) r.t = t; if (f.h) r.h = 1; else if (f.o) r.o = 1; if (!z && Object.hasOwn(MINE, f.c)) r.c = f.c; if (!z && fine(f.s)) { r.s = f.s; r.d = day(f.d); } return r;
}
export const tidy = a => { const s = new Set(); let home = false; return (Array.isArray(a) ? a : []).map(clean).filter(f => f && !s.has(idOf(f)) && s.add(idOf(f))).slice(0, 300).map(f => { if (f.h) { if (home) delete f.h; home = true; } return f; }); };
const sum = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
export function pack(favs, todo, mine = [], hid, hrs = []) {
  let b = ''; for (const c of new TextEncoder().encode(JSON.stringify({ f: favs, t: todo, ...(mine.length ? { w: mine } : {}), ...(hid && anyHid(hid) ? { h: hid } : {}), ...(hrs.length ? { s: hrs } : {}) }))) b += String.fromCharCode(c);
  const s = btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `波登湖地圖備份：${favs.length} 個收藏${mine.length ? `、${mine.length} 個待辦` : ''}${hrs.length ? `、${hrs.length} 個改過的時間` : ''}\n整段複製起來存好，還原時整段貼回去。\n[BSF1:${s}:${sum(s)}]`;
}
// 回傳 { f, t }，有的話再加 w（待辦）、h（收起來和刪掉的）和 s（改過的時間）；內容不完整就丟出錯誤。聊天軟體可能插入換行，先去掉空白
export function unpack(text) {
  const m = String(text).replace(/[\s\u200b\ufeff]+/g, '').match(/\[BSF1:([\w-]+):([0-9a-f]{8})\]/); if (!m) throw new Error(/BSF1:/.test(text) ? 'broken' : 'none');
  if (sum(m[1]) !== m[2]) throw new Error('broken');
  const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
  const w = tidyTodo(j.w), h = tidyHid(j.h), s = tidyHrs(j.s); return { f: tidy(j.f), t: (Array.isArray(j.t) ? j.t : []).filter(x => typeof x === 'string' && /^\w{1,20}$/.test(x)), ...(w.length ? { w } : {}), ...(anyHid(h) ? { h } : {}), ...(s.length ? { s } : {}) };
}
// 還原是合併：原本有的留著，同一個地點用備份的內容；這支手機已經設了住處就不換
export function merge(now, add) {
  const L = tidy([...add, ...now]), cur = now.find(f => f.h); if (cur) for (const f of L) { delete f.h; if (idOf(f) === idOf(cur)) f.h = 1; }
  for (const f of L) { const o = now.find(g => idOf(g) === idOf(f)); if (o?.s && !f.z && (!f.s || f.d < o.d)) { f.s = o.s; f.d = o.d; } } return L; // 改過的時間留比較新的
}
