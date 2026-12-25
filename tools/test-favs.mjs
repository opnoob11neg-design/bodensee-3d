// 收藏備份的檢查，不開瀏覽器。用法: node tools/test-favs.mjs
import assert from 'node:assert'; import { pathToFileURL, fileURLToPath } from 'node:url'; import path from 'node:path';
const { pack, unpack, merge, tidy, idOf } = await import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/favs.js')));
const F = [{ x: 9.60752, y: 47.7648, n: '宿舍 🏠', m: '門禁碼問管理員\nTettnanger Straße "3" <b>' }, { z: '麵粉袋塔', x: 9.61555, y: 47.7795, n: '', m: '' }], T = ['anmeld', 'key'], s = pack(F, T);
assert.deepEqual(unpack(s), { f: F, t: T }); console.log('PASS 備份再還原一模一樣');
assert.deepEqual(unpack('朋友說：\n' + s.replace(/(.{40})/g, '$1\n') + '\n謝謝').f, F); console.log('PASS 聊天軟體斷行、前後有字也能還原');
assert.throws(() => unpack(s.slice(0, -30)), /broken/); assert.throws(() => unpack(s.replace(/BSF1:(.{10})./, 'BSF1:$1_')), /broken/); assert.throws(() => unpack('隨便'), /none/); console.log('PASS 少一截、改過、亂貼都會擋下');
const M = merge([{ x: 9.6, y: 47.7, n: '舊的', m: '' }, { ...F[1], n: '手機上的' }], F); assert.equal(M.length, 3); assert.equal(M.find(f => idOf(f) === '麵粉袋塔').n, ''); console.log('PASS 還原是合併，不會刪掉原本的');
assert.deepEqual(tidy([null, 5, { x: 'a', y: 1 }, { x: 121, y: 25 }, { x: 9.6, y: 47.7, n: 9, evil: 1 }]), [{ x: 9.6, y: 47.7, n: '', m: '' }]); assert.equal(tidy([{ x: 9.6, y: 47.7, m: 'a'.repeat(9999) }])[0].m.length, 500); console.log('PASS 怪資料會濾掉');
const big = tidy(Array.from({ length: 300 }, (_, i) => ({ x: 9 + i / 1000, y: 47.7, n: '點' + i, m: '筆記'.repeat(50) }))); assert.equal(unpack(pack(big, [])).f.length, 300); console.log('PASS 300 個收藏也能備份');
