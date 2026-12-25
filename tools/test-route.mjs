// 算路檢查，不開瀏覽器。用法: node tools/test-route.mjs
// ref 是 2026-12-25 用 routing.openstreetmap.de（OSRM）查的距離（公尺），差超過 15% 就要查原因
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const docs = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs'), { Router, metres } = await import(pathToFileURL(path.join(docs, 'route.js')));
const g = JSON.parse(fs.readFileSync(path.join(docs, 'data/manifest.json'))).files.graph, buf = Buffer.concat(g.parts.map(p => fs.readFileSync(path.join(docs, 'data', p.sha + '.bin'))));
const R = new Router(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)); let fails = 0; const check = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, x); if (!ok) fails++; };
const P = { 校區: [9.6137, 47.7796], 車站: [9.6066, 47.7834], 亞洲超市: [9.6158, 47.7823], 魏恩加滕: [9.6440, 47.8094], 腓特烈港車站: [9.4731, 47.6536], 腓特烈港校區: [9.4478, 47.6655], 南區: [9.6136, 47.7756], 梅肯博伊倫: [9.5614, 47.6997], 港口: [9.4822, 47.6495], 麵粉袋塔: [9.61555, 47.7795], 林道: [9.6835, 47.5470], 梅爾斯堡: [9.2712, 47.6945], 旺根: [9.8340, 47.6890], 奧倫多夫: [9.6390, 47.9480], 巴特瓦爾德塞: [9.7520, 47.9210], 宿舍: [9.60752, 47.7648] };
const sane = (n, r) => { // 每一段都真的能走，線接得起來
  const legal = r.edges.every(([e, f]) => R.cost(e, f, r.mode) > 0), jump = Math.max(...r.line.slice(1).map((c, i) => metres(r.line[i], c))), geo = r.line.slice(1).reduce((s, c, i) => s + metres(r.line[i], c), 0);
  if (!legal || Math.abs(geo / r.m - 1) > .02) check(n + ' 路線完整', false, `合法 ${legal} 線長 ${geo.toFixed(0)} 最長一段 ${jump.toFixed(0)}`);
};
for (const [a, b, ref] of [['車站', '校區', 1006], ['校區', '亞洲超市', 514], ['校區', '魏恩加滕', 4577], ['校區', '南區', 522], ['車站', '麵粉袋塔', 1141], ['腓特烈港車站', '腓特烈港校區', 2834], ['腓特烈港車站', '港口', 995], ['校區', '腓特烈港車站', 20774], ['魏恩加滕', '車站', 4729], ['梅肯博伊倫', '腓特烈港校區', 12429], ['梅肯博伊倫', '校區', 11267], ['校區', '巴特瓦爾德塞', 21552], ['校區', '奧倫多夫', 21909], ['校區', '旺根', 24234], ['校區', '林道', 31263], ['腓特烈港車站', '梅爾斯堡', 18312], ['腓特烈港車站', '林道', 22693], ['宿舍', '校區', 1826]]) {
  const r = R.find(P[a], P[b], 'walk'); sane(a + b, r); check(`步行 ${a}→${b}`, Math.abs(r.m / ref - 1) <= .15, `${r.m.toFixed(0)} m，參考 ${ref}，差 ${((r.m / ref - 1) * 100).toFixed(0)}%，上坡 ${r.up.toFixed(0)}，${r.min} 分`);
}
// 騎車比兩家：OSRM 與 BRouter（trekking）；校區到林道 BRouter 沒回應，第二個數字是 OSRM 步行。麵粉袋塔另計：BRouter 1508 m 的路要扛車走階梯，我們不走階梯
for (const [a, b, osrm, br] of [['車站', '校區', 1029, 1110], ['校區', '亞洲超市', 529, 532], ['校區', '魏恩加滕', 4501, 5125], ['校區', '南區', 1019, 1064], ['腓特烈港車站', '腓特烈港校區', 3186, 2841], ['腓特烈港車站', '港口', 1322, 1231], ['校區', '腓特烈港車站', 25357, 20355], ['魏恩加滕', '車站', 4809, 4563], ['梅肯博伊倫', '腓特烈港校區', 13311, 12853], ['梅肯博伊倫', '校區', 14632, 10744], ['校區', '巴特瓦爾德塞', 21685, 22248], ['校區', '奧倫多夫', 24510, 22590], ['校區', '旺根', 27035, 26436], ['校區', '林道', 43339, 31263], ['腓特烈港車站', '梅爾斯堡', 25533, 18429], ['腓特烈港車站', '林道', 28936, 22933], ['宿舍', '校區', 1831, 1832]]) {
  const r = R.find(P[a], P[b], 'bike'), d = Math.min(...[osrm, br].map(x => Math.abs(r.m / x - 1))); sane(a + b, r); check(`騎車 ${a}→${b}`, d <= .15, `${r.m.toFixed(0)} m（牽車 ${r.pushM.toFixed(0)}），參考 ${osrm}／${br}，${r.min} 分`);
}
const one = (a, b) => R.find(a, b, 'bike').m, E2 = [[9.6100, 47.78330], [9.6113, 47.78304]]; // Eisenbahnstraße 東段：單行但腳踏車可逆向
let tried = 0, wrong = 0; for (let e = 0; e < R.E && tried < 80; e += 7) if (R.bf[e] && !R.bb[e] && R.len[e] > 600) { // 抽單行道，從尾端騎回頭端
  const g = R.shape(e), r = R.find(g.at(-1), g[0], 'bike'); tried++; if (r.error || r.edges.some(([k, f]) => k === e && !f && R.len[e] > 0 && r.m < R.len[e] / 10 * 1.001)) wrong++; else sane('單行' + e, r);
}
check('單行道不會逆向騎', tried >= 5 && !wrong, `抽 ${tried} 條`);
check('oneway:bicycle=no 可以逆向', Math.abs(one(...E2) - one(E2[1], E2[0])) < 5, `${one(...E2).toFixed(0)} / ${one(E2[1], E2[0]).toFixed(0)} m`);
check('範圍外的終點', R.find(P.校區, [9.1780, 47.6589], 'walk').error === 'to'); check('範圍外的起點', R.find([120.2, 22.9], P.校區, 'walk').error === 'from'); check('湖中央', R.find(P.校區, [9.45, 47.625], 'walk').error === 'to');
for (const [mode, zh] of [['walk', '步行'], ['bike', '騎車']]) {
let bad = 0, slow = 0; const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(7); // 隨機起終點，找孤島與斷線
for (let i = 0; i < 60; i++) { const n = () => R.node(Math.floor(rnd() * R.N)), a = n(), b = n(), t = performance.now(), r = R.find(a, b, mode); slow = Math.max(slow, performance.now() - t); if (r.error || r.m < metres(r.from, r.to) * .99) { bad++; console.log(a, b, r.error); } else sane('隨機' + i, r); }
check(`60 組隨機${zh}都算得出來`, !bad, `最慢 ${slow.toFixed(0)} ms`);
}
{ // 冬天走法：路要合法、不繞太遠、階梯只減不增
let bad = 0, slow = 0, w0 = 0, w1 = 0, m0 = 0, m1 = 0; const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(11);
for (let i = 0; i < 60; i++) { // 校區周圍約 2 公里內
  const n = () => [9.6137 + (rnd() - .5) * .045, 47.7796 + (rnd() - .5) * .03], a = n(), b = n(), t = performance.now(), { r, base } = R.cold(a, b); slow = Math.max(slow, performance.now() - t);
  if (base.error) continue; if (r.error || r.m > Math.max(base.m * 1.5, base.m + 400) + 1 || r.m < base.m * .97) { bad++; console.log(a, b, r.error, r.m, base.m); continue; } sane('冬天' + i, r); w0 += base.steps; w1 += r.steps; m0 += base.m; m1 += r.m;
}
check('冬天走法 60 組都合理', !bad, `最慢 ${slow.toFixed(0)} ms`); check('冬天走法階梯明顯變少', w1 < w0 * .5, `${w0.toFixed(0)} → ${w1.toFixed(0)} m，路程多 ${((m1 / m0 - 1) * 100).toFixed(0)}%`);
const c = R.cold(P.校區, [9.6165, 47.7768]); check('校區到法伊茨堡避開階梯', c.base.steps > 100 && c.r.steps < 5, `${c.base.steps.toFixed(0)} → ${c.r.steps.toFixed(0)} m`); check('冬天算完不影響一般步行', Math.abs(R.find(P.校區, [9.6165, 47.7768], 'walk').m - c.base.m) < .01);
}
console.log(fails ? `${fails} 項失敗` : '全部通過'); process.exit(fails ? 1 : 0);
