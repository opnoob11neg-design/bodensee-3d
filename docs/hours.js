// 從卡片的時間文字挑出「今天」那一段。看不懂的一律回傳 null，不猜。
const D = '一二三四五六日', T = '\\d\\d:\\d\\d[–-]\\d\\d:\\d\\d', ONE = '(?:每天|國定假日|週[一二三四五六日](?:到(?:週)?[一二三四五六日])?)';
const LINE = new RegExp(`^(${ONE}(?:[、，]\\s*${ONE})*)\\s*(${T}(?:[、，]\\s*${T})*|\\d\\d:\\d\\d 起|休息|不確定)$`);
const dayNo = c => D.indexOf(c) + 1;
function covers(days, n) {
  return days.split(/[、，]\s*/).some(d => {
    if (d === '每天') return true; if (d === '國定假日') return false;
    const m = d.match(/^週(.)(?:到週?(.))?$/), a = dayNo(m[1]), b = m[2] ? dayNo(m[2]) : a;
    return a <= b ? n >= a && n <= b : n >= a || n <= b;
  });
}
// 德國當地的年月日和星期（1 到 7），人在台灣看也是德國的今天
export function berlin(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).split('-').map(Number);
  return { y, m, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7 };
}
// 巴登-符騰堡邦的國定假日，加上店家常提早關的 12/24、12/31 和復活節、聖靈降臨節的週日
export function holiday({ y, m, d }) {
  if (['1/1', '1/6', '5/1', '10/3', '11/1', '12/24', '12/25', '12/26', '12/31'].includes(`${m}/${d}`)) return true;
  const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b / 4 | 0) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c / 4 | 0) - h - c % 4) % 7, k = (a + 11 * h + 22 * l) / 451 | 0, s = h + l - 7 * k + 114;
  const off = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, (s / 31 | 0) - 1, s % 31 + 1)) / 864e5);
  return [-2, 0, 1, 39, 49, 50, 60].includes(off);
}
const lines = h => (h || '').replace(/(\d\d:\d\d)[、，]\s*(?=週|國定)/g, '$1\n').split('\n').map(s => s.trim());
// 第一行沒寫星期、後面另外寫了週日休息：第一行就是其他日子的時間
const bareOf = S => new RegExp(`^${T}([、，]\\s*${T})*$`).test(S[0]) && S.slice(1).some(s => /^週日.*休息$/.test(s)) ? S.shift() : null;
// 12/24、12/31 可能提早關，寫了國定假日的時間也不算數
const sureDay = t => !(t.m === 12 && (t.d === 24 || t.d === 31));
// 今天確定休息：平常那天就休息，或國定假日寫明休息。看不懂、沒資料、12/24 和 12/31 可能提早關的都不算
export function closed(hours, now) {
  const L = lines(hours), t = berlin(now);
  if (!holiday(t)) return today(hours, now) === '今天休息';
  const M = L.map(s => s.match(LINE)), sure = sureDay(t), ph = M.filter(m => m && m[1].includes('國定假日'));
  if (sure && ph.length) return ph.every(m => m[2] === '休息');
  if (M.some(m => !m)) return false;
  const hit = M.filter(m => covers(m[1], t.w)); return !hit.length || hit.every(m => m[2] === '休息');
}
export function today(hours, now) {
  if (!hours) return null;
  if (hours.trim() === '全天') return '全天';
  const S = lines(hours), bare = bareOf(S);
  const L = S.map(s => s.match(LINE)); if (L.some(m => !m)) return '看時間';
  const t = berlin(now), ph = holiday(t) && sureDay(t) ? L.filter(m => m[1].includes('國定假日')) : []; if (holiday(t) && !ph.length) return '假日';
  const hit = [...new Set((ph.length ? ph : L.filter(m => covers(m[1], t.w))).map(m => m[2]))]; if (!hit.length && bare) hit.push(bare);
  if (hit.join() === '不確定') return null;
  if (!hit.length || hit.join() === '休息') return '今天休息';
  // 同一天分兩行寫（上午、下午）就接起來；時間重疊或一行說休息就不猜
  const R = hit.flatMap(s => s.replace(/-/g, '–').split(/[、，]\s*/)).sort();
  if (hit.length > 1 && R.some((r, i) => !/–/.test(r) || (i && r.slice(0, 5) < R[i - 1].slice(6)))) return '看時間';
  return R.join('、');
}
// 自己改時間用：一週七格加國定假日，每格 null＝不確定、[]＝休息、[[開, 關], …]＝有開
export const DAYS = [...[...D].map(d => '週' + d), '國定假日'];
const spans = s => s === '休息' ? [] : s === '不確定' ? null : s.replace(/-/g, '–').split(/[、，]\s*/).map(r => r.split('–'));
export function parse(hours) {
  if (!hours) return null; if (hours.trim() === '全天') return [...Array(7).fill([['00:00', '24:00']]), null];
  const S = lines(hours), bare = bareOf(S), L = S.map(s => s.match(LINE)); if (L.some(m => !m || /起$/.test(m[2]))) return null;
  const pick = (M, none) => { const A = M.map(m => spans(m[2])); if (!A.length) return none; if (A.length === 1) return A[0]; const R = A.flat().sort(); return A.some(x => !x?.length) || R.some((r, i) => i && r[0] < R[i - 1][1]) ? undefined : R; };
  const W = Array.from({ length: 8 }, (_, i) => i < 7 ? pick(L.filter(m => covers(m[1], i + 1)), bare ? spans(bare) : []) : pick(L.filter(m => m[1].includes('國定假日')), null));
  return W.includes(undefined) ? null : W;
}
const end = b => b === '00:00' ? '24:00' : b; // 開到半夜
export function format(W) {
  if (W.every(x => !x)) return '';
  const T = W.map(x => !x ? '不確定' : x.length ? x.map(([a, b]) => `${a}–${end(b)}`).join('、') : '休息'), out = [];
  for (let i = 0; i < 7;) { let j = i; while (j < 6 && T[j + 1] === T[i]) j++; out.push(`${i === 0 && j === 6 ? '每天' : i === j ? DAYS[i] : DAYS[i] + (j === i + 1 ? '、' : '到') + DAYS[j]} ${T[i]}`); i = j + 1; }
  if (W[7]) out.push(`國定假日 ${T[7]}`); return out.join('\n');
}
// 回傳哪裡填錯，沒問題就是空字串；最後一段可以跨夜
export function problem(W) {
  for (const [i, x] of W.entries()) for (const [k, [a, b]] of (x || []).entries()) {
    if (!a || !b) return `${DAYS[i]}的時間還沒填完`; if (a === end(b)) return `${DAYS[i]}的開店和關店時間一樣`;
    if (k < x.length - 1 && (end(b) < a || end(b) > x[k + 1][0])) return `${DAYS[i]}的兩段時間重疊了`;
  }
  return '';
}
