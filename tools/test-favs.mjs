// 收藏備份的檢查，不開瀏覽器。用法: node tools/test-favs.mjs
import assert from 'node:assert'; import { pathToFileURL, fileURLToPath } from 'node:url'; import path from 'node:path';
const { pack, unpack, merge, tidy, idOf, tidyTodo, tidyHid, mergeHid, tidyHrs, mergeHrs } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/favs.js')));
const F = [{ x: 9.60752, y: 47.7648, n: '宿舍 🏠', m: '門禁碼問管理員\nTettnanger Straße "3" <b>' }, { z: '麵粉袋塔', x: 9.61555, y: 47.7795, n: '', m: '' }], T = ['anmeld', 'key'], s = pack(F, T);
assert.deepEqual(unpack(s), { f: F, t: T }); console.log('PASS 備份再還原一模一樣');
assert.deepEqual(unpack('朋友說：\n' + s.replace(/(.{40})/g, '$1\n') + '\n謝謝').f, F); console.log('PASS 聊天軟體斷行、前後有字也能還原');
assert.throws(() => unpack(s.slice(0, -30)), /broken/); assert.throws(() => unpack(s.replace(/BSF1:(.{10})./, 'BSF1:$1_')), /broken/); assert.throws(() => unpack('隨便'), /none/); console.log('PASS 少一截、改過、亂貼都會擋下');
const M = merge([{ x: 9.6, y: 47.7, n: '舊的', m: '' }, { ...F[1], n: '手機上的' }], F); assert.equal(M.length, 3); assert.equal(M.find(f => idOf(f) === '麵粉袋塔').n, ''); console.log('PASS 還原是合併，不會刪掉原本的');
assert.deepEqual(tidy([null, 5, { x: 'a', y: 1 }, { x: 121, y: 25 }, { x: 9.6, y: 47.7, n: 9, evil: 1 }]), [{ x: 9.6, y: 47.7, n: '', m: '' }]); assert.equal(tidy([{ x: 9.6, y: 47.7, m: 'a'.repeat(9999) }])[0].m.length, 500); console.log('PASS 怪資料會濾掉');
const big = tidy(Array.from({ length: 300 }, (_, i) => ({ x: 9 + i / 1000, y: 47.7, n: '點' + i, m: '筆記'.repeat(50) }))); assert.equal(unpack(pack(big, [])).f.length, 300); console.log('PASS 300 個收藏也能備份');
// 住處、地址、電話
const H = [{ x: 9.6, y: 47.7, n: '窩', m: '', a: 'Saumweg 8', t: '0751 1', h: 1 }, { x: 9.61, y: 47.7, n: '舊', m: '', h: 1 }]; assert.equal(tidy(H).filter(f => f.h).length, 1); assert.deepEqual(unpack(pack([H[0]], [])).f, [H[0]]); console.log('PASS 住處只有一個，地址電話會備份');
const K = merge([{ x: 9.5, y: 47.7, n: '現在住', m: '', h: 1 }], [H[0]]); assert.equal(K.length, 2); assert.equal(K.find(f => f.h).n, '現在住'); assert.equal(merge([{ ...H[0] }], [{ x: 9.6, y: 47.7, n: '備份', m: '' }]).find(f => f.h).n, '備份'); assert.equal(merge([], [H[0]])[0].h, 1); console.log('PASS 還原不會換掉現在的住處');
// 類別、我的待辦
assert.equal(tidy([{ x: 9.6, y: 47.7, n: '', m: '', c: 'eat' }])[0].c, 'eat'); assert.equal('c' in tidy([{ x: 9.6, y: 47.7, n: '', m: '', c: 'evil' }])[0], false);
const W = [{ i: 'a1', s: '買雪靴', d: 1 }, { i: 'b2', s: '寄信' }]; assert.deepEqual(unpack(pack([], [], W)).w, W); assert.deepEqual(tidyTodo([null, { i: '<', s: 'x' }, { i: 'a', s: '  ' }, { i: 'a', s: 'x'.repeat(500) }, { i: 'a', s: '重複' }]), [{ i: 'a', s: 'x'.repeat(100) }]); console.log('PASS 類別和我的待辦會備份，怪資料會濾掉');
// 分段、收起來和刪掉的
const G = [{ i: 'a1', s: '轉接頭', g: 'before' }], Z = { d: ['key'], f: ['week'], x: ['before'], k: ['before', 'week'] }; assert.deepEqual(unpack(pack([], [], G, Z)), { f: [], t: [], w: G, h: Z }); assert.equal('g' in tidyTodo([{ i: 'a', s: 'x', g: 'evil' }])[0], false); assert.deepEqual(tidyHid({ d: ['<', 'ok', 'ok', 5], f: 'x', x: ['evil', 'leave'] }), { d: ['ok'], f: [], x: ['leave'], k: [] }); assert.deepEqual(mergeHid(tidyHid({ x: ['week'] }), Z).x, ['week', 'before']); assert.equal('h' in unpack(pack([], [], [], tidyHid())), false); console.log('PASS 分段、收起來和刪掉的會備份，舊備份照樣能讀');
// 改過的營業時間
const R = [{ z: 'Lidl（魏恩加滕）', s: '週一到週六 07:00–21:00', d: '2027-01-10' }]; assert.deepEqual(unpack(pack([], [], [], undefined, R)), { f: [], t: [], s: R }); assert.equal('s' in unpack(pack(F, T)), false); console.log('PASS 改過的時間會備份，舊備份照樣能讀');
assert.deepEqual(tidyHrs([null, { z: 'a', s: '<b>亂寫' }, { s: '每天 09:00–18:00' }, { z: 'a', s: '每天 09:00–18:00', d: 'evil', q: 1 }, { z: 'a', s: '每天 休息' }]), [{ z: 'a', s: '每天 09:00–18:00', d: '' }]); console.log('PASS 看不懂的時間會濾掉');
const old = [{ ...R[0], s: '每天 休息', d: '2027-01-01' }]; assert.deepEqual(mergeHrs(R, old), R); assert.deepEqual(mergeHrs(old, R), R); console.log('PASS 還原時留比較新的時間');
const Q = { x: 9.6, y: 47.7, n: '攤子', m: '', s: '週六 08:00–13:00', d: '2027-01-10' }; assert.deepEqual(unpack(pack([Q], [])).f, [Q]); assert.equal('s' in tidy([{ ...Q, s: '亂寫' }])[0], false); assert.equal(merge([Q], [{ x: 9.6, y: 47.7, n: '攤子', m: '' }])[0].s, Q.s); console.log('PASS 自己加的點也能記時間，還原舊備份不會弄丟');
