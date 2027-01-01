// 開線上版：確認版本 → 真的下載 → 斷網重開
import { chromium } from 'playwright';
const U = 'https://opnoob11neg-design.github.io/bodensee-3d/', WANT = '0d242d4c32', t0 = Date.now(); let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(`${Math.round((Date.now() - t0) / 1000)}s ${v ? 'PASS' : 'FAIL'} ${n} ${x}`); };
const sw = await (await fetch(U + 'sw.js', { cache: 'no-store' })).text(); ok('線上是新版', sw.includes(WANT));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW' }), p = await c.newPage(); const st = () => p.locator('#offlineText').textContent();
p.on('pageerror', e => console.log('頁面錯誤', e.message)); p.on('requestfailed', r => console.log('抓取失敗', r.url().slice(-60), r.failure()?.errorText));
await p.goto(U); await p.waitForTimeout(15000); console.log('一開始', await st());
await p.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); document.querySelector('#offline').click(); }); await p.waitForTimeout(1500);
console.log('視窗', (await p.locator('#dlgBody').innerText()).slice(0, 160).replace(/\n/g, ' / '));
const g = p.locator('#dlgBody button', { hasText: '下載' }).first(); if (await g.count()) await g.click();
let last = ''; for (let i = 0; i < 600; i++) { const s = await st(); if (s !== last) { last = s; if (i % 5 === 0 || !s.includes('%')) console.log(Math.round((Date.now() - t0) / 1000) + 's', s); } if (s === '可離線使用') break; await p.waitForTimeout(1000); }
ok('線上完整下載', last === '可離線使用', last); await p.screenshot({ path: 'live1.png' });
await c.setOffline(true); await p.close(); const q = await c.newPage(); await q.goto(U).catch(e => console.log(e.message)); await q.waitForTimeout(15000);
ok('斷網重開還是綠燈', (await q.locator('#offlineText').textContent().catch(() => '')) === '可離線使用'); await q.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); });
await q.screenshot({ path: 'live2.png' }); await b.close(); console.log(bad ? `${bad} 項失敗` : '全部通過'); process.exit(bad ? 1 : 0);
