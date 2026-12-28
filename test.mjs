// 用 iPhone 模擬器測：裝到主畫面、下載、斷網打開
import fs from 'node:fs'; import { execSync as sh } from 'node:child_process';
const U = process.env.UDID, B = 'http://localhost:4723', URL_ = 'https://opnoob11neg-design.github.io/bodensee-3d/?openExternalBrowser=1';
const wait = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(); let sid, n = 0, bad = 0;
const log = (...a) => console.log(`${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const ok = (name, v, x = '') => { if (!v) bad++; log(v ? 'PASS' : 'FAIL', name, x); return v; };
async function rq(m, p, b) { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b), signal: AbortSignal.timeout(600000) }); const j = await r.json(); if (j.value?.error) throw Error(j.value.message.slice(0, 300)); return j.value; }
const s = (m, p, b) => rq(m, `/session/${sid}${p}`, b), mob = (c, a = {}) => s('POST', '/execute/sync', { script: 'mobile: ' + c, args: [a] });
const shot = async name => { const f = `out/${String(++n).padStart(2, '0')}_${name}`; try { sh(`xcrun simctl io ${U} screenshot ${f}.png`, { stdio: 'ignore' }); } catch {} try { fs.writeFileSync(f + '.xml', await s('GET', '/source')); } catch (e) { log('source', e.message); } };
const find = async q => (await s('POST', '/elements', { using: '-ios predicate string', value: q }).catch(() => [])).map(e => Object.values(e)[0]);
async function until(q, sec) { for (const e = Date.now() + sec * 1000; Date.now() < e; await wait(1000)) { const r = await find(q); if (r.length) return r; } return []; }
async function tap(q, sec = 10) { const [e] = await until(q, sec); if (!e) return false; try { await s('POST', `/element/${e}/click`, {}); return true; } catch (x) { log('tap', q, x.message); return false; } }
const L = t => `label CONTAINS '${t}' AND visible == 1`;

const v = await rq('POST', '/session', { capabilities: { alwaysMatch: { platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': U, 'appium:noReset': true, 'appium:newCommandTimeout': 900, 'appium:wdaLaunchTimeout': 600000, 'appium:simulatorStartupTimeout': 300000, 'appium:autoAcceptAlerts': false } } });
sid = v.sessionId; log('session', v.capabilities.platformVersion, v.capabilities.deviceName);
try {
  sh(`xcrun simctl openurl ${U} "${URL_}"`); await wait(15000); await tap("label IN {'繼續','Continue','好'} AND type == 'XCUIElementTypeButton'", 2);
  ok('Safari 打開地圖', (await until(L('緊急'), 90)).length); await wait(8000); await shot('safari');
  // 分享：iOS 26 先收在「⋯」裡
  let sh1 = await tap("name == 'ShareButton'", 6);
  if (!sh1) { await tap("name == 'MoreMenuButton' OR label IN {'更多','更多選項'}", 6); await wait(1500); await shot('more'); sh1 = await tap("name == 'ShareButton' OR label BEGINSWITH '分享'", 6); }
  ok('按分享', sh1); await wait(2500); await shot('share');
  let add = false;
  for (let i = 0; i < 5 && !add; i++) { add = await tap(L('加入主畫面'), 3); if (!add) { await mob('swipe', { direction: 'up' }).catch(e => log('swipe', e.message)); await wait(1000); if (i === 1) { await shot('share_more'); await tap("label IN {'顯示更多','更多','檢視更多'} AND visible == 1", 1); } } }
  ok('選加入主畫面', add); await wait(2500); await shot('addhome');
  ok('按新增', await tap("label IN {'新增','加入'} AND type == 'XCUIElementTypeButton'", 8)); await wait(4000);
  await mob('pressButton', { name: 'home' }); await wait(2500); await shot('home');
  const icon = "label BEGINSWITH '波登湖' AND type == 'XCUIElementTypeIcon'";
  async function open() { for (let i = 0; i < 4; i++) { if (await tap(icon, 4)) return true; await mob('swipe', { direction: 'left' }).catch(() => {}); await wait(1000); } return false; }
  ok('主畫面有圖示', await open()); ok('從主畫面打開', (await until(L('緊急'), 90)).length); await wait(10000); await shot('app');
  log('前景程式', JSON.stringify(await mob('activeAppInfo').catch(e => e.message)));
  ok('按左上角下載', await tap(L('下載離線地圖'), 20)); await wait(1500); await shot('dl_dialog');
  ok('按開始下載', await tap(L('開始下載'), 8)); await wait(12000); await shot('dl_running');
  const t = Date.now(); ok('下載完成', (await until("label CONTAINS '可以離線使用'", 600)).length, `${Math.round((Date.now() - t) / 1000) + 12} 秒`); await shot('ready');
  await tap("label == '好' AND type == 'XCUIElementTypeButton'", 5);
  // 斷網：Mac 上把網站擋掉，再整個關掉重開
  const app = (await mob('activeAppInfo').catch(() => ({}))).bundleId; await mob('pressButton', { name: 'home' });
  if (app && app !== 'com.apple.springboard') log('關掉', app, JSON.stringify(await mob('terminateApp', { bundleId: app }).catch(e => e.message)));
  sh(`printf '127.0.0.1 opnoob11neg-design.github.io\\n::1 opnoob11neg-design.github.io\\n' | sudo tee -a /etc/hosts; sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`);
  let cut = false; try { sh('curl -sf -m 8 -o /dev/null https://opnoob11neg-design.github.io/bodensee-3d/'); } catch { cut = true; } ok('確定斷網', cut);
  await wait(2000); ok('斷網從主畫面打開', await open()); ok('斷網地圖介面', (await until(L('緊急'), 60)).length); await wait(12000); await shot('offline');
  ok('斷網仍是綠燈', (await until(L('可離線使用'), 20)).length);
  ok('斷網開分類', await tap("label CONTAINS '吃喝' AND visible == 1", 8)); await wait(3000); await shot('offline_list');
} catch (e) { bad++; log('ERROR', e.stack); await shot('error'); }
log(bad ? `${bad} 項失敗` : '全部通過'); await rq('DELETE', `/session/${sid}`).catch(() => {}); process.exit(bad ? 1 : 0);
