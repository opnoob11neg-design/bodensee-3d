// 從卡片的時間文字挑出「今天」那一段。看不懂的一律回傳 null，不猜。
const D = '一二三四五六日', T = '\\d\\d:\\d\\d[–-]\\d\\d:\\d\\d', ONE = '(?:每天|國定假日|週[一二三四五六日](?:到(?:週)?[一二三四五六日])?)';
const LINE = new RegExp(`^(${ONE}(?:[、，]\\s*${ONE})*)\\s*(${T}(?:[、，]\\s*${T})*|\\d\\d:\\d\\d 起|休息)$`);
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
// 今天確定休息：平常那天就休息，或國定假日寫明休息。看不懂、沒資料、12/24 和 12/31 可能提早關的都不算
export function closed(hours, now) {
  const L = (hours || '').replace(/(\d\d:\d\d)[、，]\s*(?=週|國定)/g, '$1\n').split('\n').map(s => s.trim()), t = berlin(now);
  if (!holiday(t)) return today(hours, now) === '今天休息';
  const M = L.map(s => s.match(LINE)), sure = !(t.m === 12 && (t.d === 24 || t.d === 31)), ph = M.filter(m => m && m[1].includes('國定假日'));
  if (sure && ph.length) return ph.every(m => m[2] === '休息');
  if (M.some(m => !m)) return false;
  const hit = M.filter(m => covers(m[1], t.w)); return !hit.length || hit.every(m => m[2] === '休息');
}
export function today(hours, now) {
  if (!hours) return null;
  if (hours.trim() === '全天') return '全天';
  const S = hours.replace(/(\d\d:\d\d)[、，]\s*(?=週|國定)/g, '$1\n').split('\n').map(s => s.trim());
  // 第一行沒寫星期、後面另外寫了週日休息：第一行就是其他日子的時間
  const bare = new RegExp(`^${T}([、，]\\s*${T})*$`).test(S[0]) && S.slice(1).some(s => /^週日.*休息$/.test(s)) ? S.shift() : null;
  const L = S.map(s => s.match(LINE)); if (L.some(m => !m)) return '看時間';
  const t = berlin(now); if (holiday(t)) return '假日';
  const hit = [...new Set(L.filter(m => covers(m[1], t.w)).map(m => m[2]))]; if (!hit.length && bare) hit.push(bare);
  if (!hit.length || hit.join() === '休息') return '今天休息';
  // 同一天分兩行寫（上午、下午）就接起來；時間重疊或一行說休息就不猜
  const R = hit.flatMap(s => s.replace(/-/g, '–').split(/[、，]\s*/)).sort();
  if (hit.length > 1 && R.some((r, i) => !/–/.test(r) || (i && r.slice(0, 5) < R[i - 1].slice(6)))) return '看時間';
  return R.join('、');
}
