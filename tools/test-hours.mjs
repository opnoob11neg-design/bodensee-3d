// 時間判讀測試。用法: node tools/test-hours.mjs [列出全部]
import fs from 'node:fs'; import { today, closed, holiday, berlin, parse, format, problem } from '../docs/hours.js';
let bad = 0; const eq = (n, a, b) => { const ok = a === b; if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : `得到 ${a}，應為 ${b}`); };
const at = s => new Date(s + 'T12:00:00Z'), h = '週一到週五 09:30–19:00\n週六 09:30–17:30';
eq('平日', today(h, at('2027-01-11')), '09:30–19:00'); eq('週六', today(h, at('2027-01-09')), '09:30–17:30'); eq('週日沒列就是休息', today(h, at('2027-01-10')), '今天休息');
eq('主顯節', today(h, at('2027-01-06')), '假日'); eq('平安夜', today(h, at('2027-12-24')), '假日');
eq('分開的星期', today('週一、週三到週五 09:30–17:00\n週二休息', at('2027-01-13')), '09:30–17:00'); eq('寫明休息', today('週一、週三到週五 09:30–17:00\n週二休息', at('2027-01-12')), '今天休息');
eq('中午休息', today('週一到週五 09:00–12:30、14:00–18:30', at('2027-01-11')), '09:00–12:30、14:00–18:30');
eq('有季節就不猜', today('11 月到 3 月 週三到週日 11:00–18:00', at('2027-01-13')), '看時間'); eq('兩行重疊就不猜', today('週一到週五 09:00–12:00\n週一 10:00–16:00', at('2027-01-11')), '看時間');
eq('上午下午分兩行', today('週一到週五 09:00–12:00、 週一 14:00–16:00', at('2027-01-11')), '09:00–12:00、14:00–16:00'); eq('一行說休息就不猜', today('每天 09:00–12:00\n週一 休息', at('2027-01-11')), '看時間');
const b = '07:00–22:00\n週日、國定假日 休息'; eq('沒寫星期', today(b, at('2027-01-11')), '07:00–22:00'); eq('沒寫星期的週日', today(b, at('2027-01-10')), '今天休息'); eq('單獨一行不猜', today('07:00–22:00', at('2027-01-11')), '看時間');
const hp = '週一到週六 09:00–19:00\n週日、國定假日 休息', c = (n, a, d, v) => eq('篩選 ' + n, closed(a, at(d)), v);
c('平日有開', hp, '2027-01-11', false); c('週日休息', hp, '2027-01-10', true); c('寫明假日休息', hp, '2027-01-06', true); c('假日沒寫就留著', h, '2027-01-06', false); c('平安夜不算國定假日', hp, '2026-12-24', false); c('假日有開', '週一到週六 休息\n週日、國定假日 09:00–12:00', '2027-01-06', false); c('假日剛好是公休日', '週一、週二 09:00–12:00\n週三 休息', '2027-01-06', true); c('沒資料', '', '2027-01-10', false); c('看不懂', '11 月到 3 月 週三到週日 11:00–18:00', '2027-01-11', false); c('全天', '全天', '2027-01-06', false);
eq('全天', today('全天', at('2027-01-06')), '全天'); eq('沒資料', today('', at('2027-01-11')), null);
eq('用德國日期', berlin(new Date('2027-01-10T23:30:00Z')).d, 11); eq('台灣清晨還是德國前一天', berlin(new Date('2027-01-10T20:00:00Z')).d, 10);
for (const [d, v] of [['2027-03-26', true], ['2027-03-29', true], ['2027-05-06', true], ['2027-05-17', true], ['2027-05-27', true], ['2027-05-18', false], ['2027-03-30', false], ['2028-04-17', true]]) eq('假日 ' + d, holiday(berlin(at(d))), v);
// 自己改時間：拆成一週八格（最後一格國定假日），改完再組回文字
const J = JSON.stringify, O = [['09:00', '18:00']], N = [['09:00', '12:30'], ['14:00', '18:00']], w = (...a) => a, U = null;
eq('組成文字', format(w(O, O, O, O, O, [['09:00', '14:00']], [], [])), '週一到週五 09:00–18:00\n週六 09:00–14:00\n週日 休息\n國定假日 休息'); eq('中午休息', format(w(N, N, [], N, N, [], [], U)), '週一、週二 09:00–12:30、14:00–18:00\n週三 休息\n週四、週五 09:00–12:30、14:00–18:00\n週六、週日 休息');
eq('每天一樣', format(w(O, O, O, O, O, O, O, U)), '每天 09:00–18:00'); eq('開到半夜', format(w(...Array(7).fill([['18:00', '00:00']]), U)), '每天 18:00–24:00'); eq('都沒填', format(Array(8).fill(U)), '');
const part = format(w(O, U, U, U, U, U, [], U)); eq('只知道幾天', part, '週一 09:00–18:00\n週二到週六 不確定\n週日 休息'); eq('知道的那天', today(part, at('2027-01-11')), '09:00–18:00'); eq('不確定就留白', today(part, at('2027-01-12')), null); c('不確定不藏', part, '2027-01-12', false); c('週日照樣藏', part, '2027-01-10', true); c('假日碰到不確定也不藏', part, '2027-01-06', false);
eq('填了假日時間就用', today('每天 09:00–18:00\n國定假日 10:00–12:00', at('2027-01-06')), '10:00–12:00'); eq('填了假日休息就用', today('每天 09:00–18:00\n國定假日 休息', at('2027-01-06')), '今天休息'); eq('平安夜還是不猜', today('每天 09:00–18:00\n國定假日 10:00–12:00', at('2027-12-24')), '假日');
eq('讀回來一樣', J(parse('週一到週五 09:00–12:30、14:00–18:00\n週六 09:00–14:00\n週日、國定假日 休息')), J(w(N, N, N, N, N, [['09:00', '14:00']], [], []))); eq('沒寫的那天是休息', J(parse(h)[6]), '[]'); eq('全天', J(parse('全天')[0]), '[["00:00","24:00"]]'); eq('看不懂', parse('11 月到 3 月 週三到週日 11:00–18:00'), null); eq('沒有收店時間也算看不懂', parse('週一 18:00 起'), null); eq('空的', parse(''), null);
eq('沒問題', problem(w(N, O, [], U, O, O, [['18:00', '02:00']], U)), ''); for (const [n, x] of [['少填', [['09:00', '']]], ['一樣', [['09:00', '09:00']]], ['重疊', [['09:00', '15:00'], ['14:00', '18:00']]], ['跨夜後又一段', [['18:00', '02:00'], ['03:00', '04:00']]]]) eq('擋下 ' + n, /週二/.test(problem(w(O, x, U, U, U, U, U, U))), true);
const P = JSON.parse(fs.readFileSync(new URL('../docs/places.json', import.meta.url), 'utf8')).places, H = P.filter(p => p.hours), read = H.filter(p => today(p.hours, at('2027-01-11')) !== '看時間');
// 沒查到可靠來源的時間不能放出去；備註寫明時間出處的例外（verified.json 的 t）
const loose = P.filter(p => /\d:\d\d/.test(p.hours) && (!p.ok || /OpenStreetMap/.test(p.note)) && !/時間.*(來自|收錄)|只列週六的時間/.test(p.note)), osm = P.filter(p => p.hours && /時間.*OpenStreetMap|OpenStreetMap.*時間|週四到週六來自 OpenStreetMap|鐘點是 OpenStreetMap/.test(p.note));
eq('沒查證的卡不放鐘點', [...loose, ...osm].map(p => p.zh).slice(0, 5).join('、'), ''); eq('內部備註不會顯示', P.filter(p => JSON.stringify(p).includes('未對過官網')).length, 0); eq('藏時間的卡有標記', P.some(p => p.nh) && P.every(p => !p.nh || !p.hours), true);
// 看得懂的卡片拆開再組回去，每一天和假日的判斷都不能變
const moved = read.filter(p => { const W = parse(p.hours); return W && ['2027-01-06', ...Array.from({ length: 7 }, (_, i) => `2027-01-${11 + i}`)].some(d => today(format(W), at(d)) !== today(p.hours, at(d)) && !(/^全天|00:00–24:00/.test(p.hours)) || closed(format(W), at(d)) !== closed(p.hours, at(d))); }); eq('拆開再組回去意思不變', moved.map(p => p.zh).slice(0, 5).join('、'), ''); console.log(`${read.filter(p => parse(p.hours)).length} 張能直接改`);
console.log(`${H.length} 張有時間，${read.length} 張看得懂`); if (process.argv[2]) for (const p of H) console.log(read.includes(p) ? 'O' : 'X', p.zh, '|', p.hours.replace(/\n/g, ' / '), '=>', today(p.hours, at('2027-01-11')));
console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exitCode = bad ? 1 : 0;
