// 用 iPhone 模擬器測：裝到主畫面、下載、斷網打開
import fs from 'node:fs'; import { execSync as sh, spawn } from 'node:child_process';
const U = process.env.UDID, B = 'http://localhost:4723', URL_ = 'http://localhost:8791/bodensee-3d/?openExternalBrowser=1', srv = spawn('node', ['serve.mjs'], { stdio: 'inherit' });
const wait = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(); let sid, n = 0, bad = 0;
const log = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const ok = (name, v, x = '') => { if (!v) bad++; log(v ? 'PASS' : 'FAIL', name, x); return v; }, must = (n, v, x) => { if (!ok(n, v, x)) throw Error('停在：' + n); };
import http from 'node:http';
const rq = (m, p, b) => new Promise((ok, no) => { const d = b ? JSON.stringify(b) : ''; const q = http.request(B + p, { method: m, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(d) }, timeout: 1200000 }, r => { let t = ''; r.setEncoding('utf8').on('data', x => t += x).on('end', () => { try { const j = JSON.parse(t); j.value?.error ? no(Error(j.value.message.slice(0, 300))) : ok(j.value); } catch (e) { no(e); } }); }); q.on('timeout', () => q.destroy(Error('逾時'))).on('error', no); q.end(d); });
const s = (m, p, b) => rq(m, `/session/${sid}${p}`, b), mob = (c, a = {}) => s('POST', '/execute/sync', { script: 'mobile: ' + c, args: [a] });
const shot = async name => { const f = `out/${String(++n).padStart(2, '0')}_${name}`; try { sh(`xcrun simctl io ${U} screenshot ${f}.png`, { stdio: 'ignore' }); } catch {} try { fs.writeFileSync(f + '.xml', await s('GET', '/source')); } catch (e) { log('source', e.message); } };
const find = async q => (await s('POST', '/elements', { using: '-ios predicate string', value: q }).catch(() => [])).map(e => Object.values(e)[0]);
async function until(q, sec) { for (const e = Date.now() + sec * 1000; Date.now() < e; await wait(1000)) { const r = await find(q); if (r.length) return r; } return []; }
async function tap(q, sec = 10) { const [e] = await until(q, sec); if (!e) return false; try { await s('POST', `/element/${e}/click`, {}); return true; } catch (x) { log('tap', q, x.message); return false; } }
const L = t => `label CONTAINS '${t}' AND visible == 1`;

const caps = { capabilities: { alwaysMatch: { platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': U, 'appium:noReset': true, 'appium:newCommandTimeout': 900, 'appium:wdaLaunchTimeout': 480000, 'appium:wdaStartupRetries': 1, 'appium:simulatorStartupTimeout': 300000, 'appium:autoAcceptAlerts': false } } };
let v; for (let i = 0; i < 4 && !v; i++) { try { v = await rq('POST', '/session', caps); } catch (e) { log('開測試連線失敗，再試', e.message); await wait(8000); } } if (!v) { log('測試工具連不上模擬器'); process.exit(2); }
sid = v.sessionId; log('session', v.capabilities.platformVersion, v.capabilities.deviceName);
try {
  for (let i = 0; ; i++) { try { sh(`xcrun simctl openurl ${U} "${URL_}"`, { timeout: 150000 }); break; } catch (e) { log("Safari 叫不開，再試"); if (i > 4) throw e; await wait(15000); } } await wait(12000); await tap("label IN {'繼續','Continue'} AND type == 'XCUIElementTypeButton'", 2); await shot('safari_first');
  must('Safari 打開地圖，跳出安裝說明', (await until("label == '先看地圖' AND type == 'XCUIElementTypeButton'", 180)).length); await shot('safari_dialog');
  for (let i = 0; i < 4 && (await find("label == '先看地圖' AND type == 'XCUIElementTypeButton'")).length; i++) { await tap("name == 'xmark.circle.fill'", 2); await wait(1000); await tap("label == '先看地圖' AND type == 'XCUIElementTypeButton'", 3); await wait(1500); } must('看得到緊急按鈕', (await until(L('緊急'), 30)).length); await wait(3000); await shot('safari');
  // 分享：iOS 26 先收在「⋯」裡
  let sh1 = await tap("name == 'ShareButton'", 6);
  if (!sh1) { await tap("name IN {'MoreMenuButton','更多'} AND type == 'XCUIElementTypeButton'", 6); await wait(1500); await shot('more'); sh1 = await tap("name == 'ShareButton' OR label BEGINSWITH '分享'", 6); }
  must('按分享', sh1); await wait(7000); await shot('share');
  let add = false;
  for (let i = 0; i < 6 && !add; i++) {
    add = await tap(L('加入主畫面'), i ? 8 : 3); if (add) break;
    if (i === 0 && await tap("label IN {'檢視較多','顯示更多'} AND visible == 1", 2)) { await wait(2500); continue; }
    await mob('swipe', { direction: 'up' }).catch(e => log('swipe', e.message)); await wait(2500); await shot('share_more');
  }
  must('選加入主畫面', add); await until("label IN {'新增','加入'} AND type == 'XCUIElementTypeButton' AND enabled == 1 AND visible == 1", 60); await wait(2000); await shot('addhome');
  must('按新增', await tap("label IN {'新增','加入'} AND type == 'XCUIElementTypeButton' AND enabled == 1 AND visible == 1", 8)); await wait(4000);
  await mob('pressButton', { name: 'home' }); await wait(2500); await shot('home');
  const icon = "label BEGINSWITH '波登湖' AND type == 'XCUIElementTypeIcon' AND visible == 1";
  async function open() { for (let i = 0; i < 4; i++) { if ((await until(icon, 5)).length) { await shot('icon'); if (await tap(icon, 4)) return true; } if (false) return true; await mob('swipe', { direction: 'left' }).catch(() => {}); await wait(1000); } return false; }
  must('主畫面有圖示', await open()); must('從主畫面打開', (await until(L('緊急'), 180)).length); await wait(10000); await shot('app');
  log('前景程式', JSON.stringify(await mob('activeAppInfo').catch(e => e.message)));
  must('看得到下載按鈕', (await until(L('下載離線地圖'), 30)).length); let how = '';
  for (const [n, f] of [['點按鈕', () => tap(L('下載離線地圖'), 5)], ['點座標', () => mob('tap', { x: 76, y: 79 })], ['再點按鈕', () => tap(L('下載離線地圖'), 5)], ['按久一點', () => mob('touchAndHold', { x: 76, y: 79, duration: 0.15 })]]) { log(n); await f().catch?.(e => log(e.message)); if ((await until(L('開始下載'), 8)).length) { how = n; break; } }
  await shot('dl_dialog'); must('跳出下載視窗', how, how);
  must('按開始下載', await tap(L('開始下載'), 8)); await wait(12000); await shot('dl_running');
  const t = Date.now(); must('下載完成', (await until("label CONTAINS '可以離線使用'", 600)).length, `${Math.round((Date.now() - t) / 1000) + 12} 秒`); await shot('ready');
  await tap("label == '好' AND type == 'XCUIElementTypeButton'", 5);
  await wait(1500); await (await import('./more.mjs')).default({ U, s, mob, find, until, tap, shot, ok, log, wait });
  // 斷網：Mac 上把網站擋掉，再整個關掉重開
  const app = (await mob('activeAppInfo').catch(() => ({}))).bundleId; await mob('pressButton', { name: 'home' });
  if (app && app !== 'com.apple.springboard') log('關掉', app, JSON.stringify(await mob('terminateApp', { bundleId: app }).catch(e => e.message)));
  try { log('關掉程序', sh('pkill -fl "[/]Web.app/Web" || true').toString().trim().slice(0, 200)); } catch {}
  srv.kill(); await wait(1500); let cut = false; try { await fetch('http://localhost:8791/bodensee-3d/'); } catch { cut = true; } must('確定斷網', cut);
  await wait(2000); ok('斷網從主畫面打開', await open()); ok('斷網地圖介面', (await until(L('緊急'), 120)).length); await wait(12000); await shot('offline');
  ok('斷網仍是綠燈', (await until(L('可離線使用'), 20)).length);
  ok('斷網開分類', await tap("label CONTAINS '吃喝' AND visible == 1", 8)); await wait(3000); await shot('offline_list'); ok('斷網清單有店', (await find("label CONTAINS '今天有開'")).length);
} catch (e) { bad++; log('ERROR', e.stack); await shot('error'); }
srv.kill();
try { const s2 = spawn('node', ['serve.mjs']); await wait(1500); sh(`xcrun simctl openurl ${U} "http://localhost:8791/demo/"`); await wait(25000); sh(`xcrun simctl io ${U} screenshot out/99_demo.png`, { stdio: 'ignore' }); s2.kill(); } catch (e) { log('demo', e.message); }
log(bad ? `${bad} 項失敗` : '全部通過'); await rq('DELETE', `/session/${sid}`).catch(() => {}); process.exit(bad ? 1 : 0);
