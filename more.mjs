// 裝好、下載完之後：版面、鍵盤、定位、備份、紙卡。各項分開，一項出錯不影響其他項
import { execSync as sh } from 'node:child_process';
export default async ({ U, s, mob, find, until, tap, shot, ok, log, wait }) => {
  const B = t => `label == '${t}' AND type IN {'XCUIElementTypeButton','XCUIElementTypeSwitch'} AND visible == 1`, rect = e => s('GET', `/element/${e}/rect`), any = t => `label CONTAINS '${t}' AND visible == 1`;
  const FIELD = "type IN {'XCUIElementTypeTextField','XCUIElementTypeTextView','XCUIElementTypeSearchField'} AND visible == 1";
  const drag = (y1, y2) => mob('dragFromToForDuration', { fromX: 195, fromY: y1, toX: 195, toY: y2, duration: 0.3 }).catch(e => log('drag', e.message));
  async function reveal(q, n = 9) { for (let i = 0; i < n; i++) { const r = await find(q); if (r.length) { const b = await rect(r[0]); if (b.y > 60 && b.y + b.height < 800) return r[0]; } await drag(720, 420); await wait(900); } return null; }
  const press = async (q, sec = 10) => { const r = await tap(q, sec); await wait(1500); return r; };
  // 收鍵盤：按鍵盤上面那排的「完成」；關表單：再按右上角的「完成」
  async function hideKb() { for (const b of await find("label == '完成' AND type == 'XCUIElementTypeButton' AND visible == 1")) if ((await rect(b)).y > 300) { await s('POST', `/element/${b}/click`, {}); await wait(2000); return true; } return false; }
  async function closeForm() { await hideKb(); for (let i = 0; i < 3 && (await find(FIELD)).length; i++) { await mob('tap', { x: 354, y: 81 }); await wait(2000); } return !(await find(FIELD)).length; }
  // 畫面上的按鈕有沒有伸進瀏海、底部橫條或螢幕外
  async function safe(name) {
    const x = await s('GET', '/source'), bad = [];
    for (const m of x.matchAll(/<XCUIElementType(Button|TextField|TextView|Switch|Link)[^>]*label="([^"]*)"[^>]*visible="true"[^>]*x="(-?\d+)" y="(-?\d+)" width="(\d+)" height="(\d+)"/g)) { const [, , l, X, Y, W, H] = m, [a, b, w, h] = [X, Y, W, H].map(Number); if (b < 47 || b + h > 844 - 20 || a < 0 || a + w > 390) bad.push(`${l.slice(0, 20)}@${a},${b},${w}x${h}`); }
    log('   邊界外', name, bad.length ? bad.slice(0, 12).join(' | ') : '無');
  }
  // 每個欄位點下去，欄位要整格露在鍵盤上面
  async function fields(name) {
    const n = (await find(FIELD)).length; log(name, '欄位', n);
    for (let i = 0; i < Math.max(n, 1) + 2; i++) {
      const list = await find(FIELD); if (!list[i]) break; const e = list[i], a = await s('GET', `/element/${e}/attribute/label`).catch(() => '');
      const p0 = await rect(e).catch(() => null), [k0] = await find("type == 'XCUIElementTypeKeyboard'"); if (p0 && k0 && p0.y + 30 > (await rect(k0)).y - 50) { const c = (await find("label == '完成' AND type == 'XCUIElementTypeButton' AND visible == 1")); for (const b of c) if ((await rect(b)).y > 200) { await s('POST', `/element/${b}/click`, {}); break; } await wait(1500); }
      try { const p = await rect(e); await mob('tap', { x: Math.round(p.x + Math.min(p.width / 2, 150)), y: Math.round(p.y + Math.min(p.height / 2, 30)) }); } catch (x) { log('   點不到', a, x.message.slice(0, 100)); continue; } await wait(2500);
      const [k] = await find("type == 'XCUIElementTypeKeyboard'"), f = await rect(e).catch(() => null); if (!k) { log('   沒有鍵盤', a); await shot(`${name}_${i}`); continue; }
      const kb = await rect(k), [bar] = await find("type == 'XCUIElementTypeToolbar' AND visible == 1"), top = Math.min(kb.y, bar ? (await rect(bar)).y : 999);
      ok(`鍵盤不擋「${a || name}」`, f && f.y >= 40 && f.y + Math.min(f.height, 60) <= top + 2, `欄位 ${f?.y}–${f && f.y + f.height}，鍵盤從 ${top}`); await shot(`${name}_${i}`);
    }
  }
  const part = async (n, f) => { log('=====', n); try { await f(); } catch (e) { ok(n + ' 沒有跑完', false, e.message.slice(0, 200)); await shot('err_' + n); } };

  await part('版面', async () => {
    await shot('L_home'); await safe('首頁');
    await press(B('吃喝')); await wait(1500); await shot('L_list'); await safe('清單');
    ok('打開店家卡片', await press("label BEGINSWITH 'Da Giuseppe' AND visible == 1")); await shot('L_card'); await safe('卡片'); await drag(700, 400); await wait(800); await shot('L_card2');
    ok('打開說明', await (async () => { await drag(330, 800); await wait(1500); if (!(await find(B('使用說明'))).length) { await mob('tap', { x: 195, y: 800 }); await wait(1500); } return press(B('使用說明')); })()); await shot('L_help'); await press("label IN {'好','關閉','知道了'} AND type == 'XCUIElementTypeButton' AND visible == 1", 4);
    ok('打開搜尋', await press(B('搜尋地點和街道'))); await fields('K_search'); await s('POST', '/keys', { value: ['R'] }).catch(() => {}); await wait(2000); await shot('L_search'); await safe('搜尋'); await press(B('取消'), 4); await wait(800); if (!(await find(B('放大'))).length) { await mob('tap', { x: 195, y: 800 }); await wait(1200); }
    await drag(690, 835); await wait(1500); await shot('L_mini'); await safe('縮到橫槓'); ok('縮小後緊急和定位還在', (await find(B('緊急'))).length && !(await find(B('放大'))).length);
    await mob('tap', { x: 195, y: 800 }); await wait(1500); ok('點橫槓會回來', (await until(B('放大'), 6)).length); await shot('L_back');
  });
  await part('鍵盤', async () => {
    await mob('touchAndHold', { x: 170, y: 330, duration: 1.3 }); await wait(2000); await shot('K_pin');
    ok('長按跳出類別', await press(B('朋友家'))); await shot('K_form'); await safe('收藏表單');
    const [n] = await find(FIELD); if (n) { await s('POST', `/element/${n}/value`, { text: 'Testhaus', value: [...'Testhaus'] }).catch(e => log('打名字', e.message)); await wait(4000);
      const val = async () => { const [x] = await find(FIELD); return x ? String((await s('GET', `/element/${x}/attribute/value`)) ?? '') : '(沒有欄位)'; };
      let v = await val(); ok('表單一打開就打字，名字有進去', v.includes('Testhaus'), v); await shot('K_name1');
      if (!v.includes('Testhaus')) { const q = await rect(n); await mob('tap', { x: Math.round(q.x + 150), y: Math.round(q.y + 25) }); await wait(3000); const [n2] = await find(FIELD); await s('POST', `/element/${n2}/value`, { text: 'Testhaus', value: [...'Testhaus'] }).catch(e => log(e.message)); await wait(4000); v = await val(); ok('點一下欄位再打字，名字有進去', v.includes('Testhaus'), v); await shot('K_name2'); } }
    await fields('K_form'); const ta = await find("type == 'XCUIElementTypeTextView'"); if (ta[0]) await s('POST', `/element/${ta[0]}/value`, { text: 'Memo 1', value: [...'Memo 1'] }).catch(e => log(e.message)); await wait(1000); await shot('K_typed');
    const top = (await find(B('完成'))).length; log('鍵盤開著時看得到的「完成」', top); ok('收鍵盤後按完成會關表單', await closeForm()); await shot('K_saved'); ok('卡片有名字', (await find(any('Testhaus'))).length);
  });
  await part('備份', async () => {
    await press(B('收藏')); await wait(1500); await shot('B_fav'); ok('收藏裡有剛加的點', (await find(any('Testhaus'))).length);
    const b = await reveal(B('複製備份文字')); ok('看得到複製備份', b); if (b) { await s('POST', `/element/${b}/click`, {}); await wait(1500); await shot('B_copy'); }
    let t = ''; for (let i = 0; i < 4 && !t; i++) { try { t = sh(`xcrun simctl pbpaste ${U}`).toString(); } catch { await wait(5000); } } ok('備份文字已複製', t.length > 20, `${t.length} 字`);
    for (let i = 0; i < 6 && !(await find("label CONTAINS 'Testhaus' AND visible == 1")).length; i++) { await drag(500, 760); await wait(800); }
    ok('打開那個點', await press("label CONTAINS 'Testhaus' AND visible == 1")); const m = await reveal(B('修改內容')); if (m) { await s('POST', `/element/${m}/click`, {}); await wait(1500); await hideKb(); }
    const d = await reveal(B('移除收藏')); ok('移除收藏', d); if (d) { await s('POST', `/element/${d}/click`, {}); await wait(2000); } await shot('B_removed'); await wait(6000);
    await press(B('收藏')); await wait(1000); if (!(await find(B('貼上還原'))).length) { await press(B('收藏')); }
    ok('點真的不見了', !(await find("label BEGINSWITH 'Testhaus' AND visible == 1")).length);
    const r = await reveal(B('貼上還原')); ok('看得到貼上還原', r); if (r) { await s('POST', `/element/${r}/click`, {}); await wait(1500); }
    const [f] = await until("type == 'XCUIElementTypeTextView' AND visible == 1", 5), q = await rect(f); await mob('tap', { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + 40) }); await wait(2000); await shot('B_paste_kb'); await hideKb();
    sh(`printf %s "$T" | xcrun simctl pbcopy ${U}`, { env: { ...process.env, T: t } });
    await mob('touchAndHold', { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + 40), duration: 1.2 }); await wait(1500); await shot('B_menu');
    const menu = await tap("label IN {'貼上','Paste'} AND visible == 1", 5); log('用系統選單貼上', menu); if (!menu) await s('POST', `/element/${f}/value`, { text: t, value: [...t] }); await wait(1500);
    await tap("label IN {'允許貼上','Allow Paste'}", 2); await shot('B_pasted'); let g = (await find(B('還原')))[0]; if (!g) { await drag(300, 150); await wait(800); g = (await find(B('還原')))[0]; } ok('鍵盤開著也按得到還原', g); if (g) { await s('POST', `/element/${g}/click`, {}); await wait(2500); } await shot('B_restored');
    if (!(await find(any('Testhaus'))).length) await press(B('收藏'), 3); await wait(1000); ok('還原後點回來了', (await until(any('Testhaus'), 5)).length); await shot('B_back');
  });
  if ((await find(FIELD)).length) { log('表單還開著，先關'); await closeForm(); }
  await part('定位', async () => {
    sh(`xcrun simctl location ${U} set 47.7810,9.6130`); await wait(1000); await press(B('緊急')); await shot('S_sos'); await safe('緊急'); await wait(800);
    ok('按找出我在哪裡', await press("label BEGINSWITH '找出我在哪裡' AND visible == 1")); await shot('G_ask');
    for (let i = 0; i < 4; i++) { if (!await tap("label IN {'使用 App 期間允許','允許一次','允許','使用App期間允許','Allow While Using App'} AND type == 'XCUIElementTypeButton'", 4)) break; await wait(1500); await shot('G_ask' + (i + 2)); }
    ok('算出位置', (await until("label CONTAINS '47.78' AND visible == 1", 20)).length); await shot('G_here'); await press(B('關閉')); await wait(800);
    if (!(await find("label == '我的位置' AND visible == 1")).length) { await drag(332, 640); await wait(1500); } await shot('G_btn'); const loc = (await find("label == '我的位置' AND visible == 1"))[0]; ok('看得到定位按鈕', loc); if (loc) await s('POST', `/element/${loc}/click`, {});
    await wait(3000); await tap("label IN {'使用 App 期間允許','允許一次','允許'} AND type == 'XCUIElementTypeButton'", 2); await wait(5000); await shot('G_dot');
    sh(`xcrun simctl location ${U} set 25.0330,121.5654`); await wait(9000); await shot('G_taiwan'); sh(`xcrun simctl location ${U} set 47.7810,9.6130`);
  });
  await part('紙卡', async () => {
    await press(B('緊急')); await press(B('紙卡')); await wait(1500); await shot('C_card'); await safe('紙卡');
    ok('按列印或傳送', await press(B('列印或傳送'))); await wait(6000); await shot('C_share');
    ok('分享選單是那份 PDF', (await find("label CONTAINS '緊急紙卡'")).length); let save = false; for (let i = 0; i < 4 && !save; i++) { save = await tap("label CONTAINS '儲存到「檔案」' OR label CONTAINS '儲存到檔案' AND visible == 1", 3); if (!save) { await shot('C_more'); await tap("label == '檢視較多' AND visible == 1", 1); await mob('swipe', { direction: 'up' }).catch(() => {}); await wait(1500); } }
    ok('選儲存到檔案', save); await wait(5000); await shot('C_files'); ok('按儲存', await tap("label IN {'儲存','Save'} AND type == 'XCUIElementTypeButton'", 10)); await wait(4000); await shot('C_done'); await press(B('關閉'), 4);
  });
  // 這次新加的卡：搜尋、打開、內容、電話連結、版面
  const look = async (q, name, want) => {
    if (!(await find(B('搜尋地點和街道'))).length) { await press(B('關閉'), 2); await press(B('取消'), 2); }
    ok('打開搜尋 ' + name, await press(B('搜尋地點和街道'))); const [f] = await until(FIELD, 8); await s('POST', `/element/${f}/clear`, {}).catch(() => {}); await s('POST', `/element/${f}/value`, { text: q, value: [...q] }); await wait(2500); await shot('N_s_' + name);
    const hit = (await until(`label BEGINSWITH '${name}' AND visible == 1 AND NOT type IN {'XCUIElementTypeTextField','XCUIElementTypeSearchField'}`, 8))[0]; ok('搜得到 ' + name, hit); if (!hit) return;
    await s('POST', `/element/${hit}/click`, {}); await wait(2500); await shot('N_' + name); await safe(name);
    const x = await s('GET', '/source'); for (const w of want) ok(`「${name}」有「${w}」`, x.includes(w));
  };
  await part('新卡', async () => {
    await look('安全提醒', '安全提醒', ['遇到種族歧視', '711 1233990', '假警察', '待在有燈']);
    ok('安全提醒沒有多餘的導航按鈕', !(await s('GET', '/source')).includes('地圖導航')); for (let i = 0; i < 3; i++) { await drag(780, 420); await wait(900); await shot('N_安全提醒_捲' + i); }
    await look('腓特烈港市區車站', '腓特烈港市區車站', ['安全提醒', 'Uferpark']); await look('烏爾姆中央車站', '烏爾姆中央車站', ['Lederhof']); await look('去巴塞爾', '去巴塞爾', ['Dreirosenanlage']);
    await look('Carnet', 'Carnet Döner', ['Mariatal']); await look('Blöckle', 'Blöckle', ['抱石館']); await look('CHG Arena', 'CHG Arena', ['溜冰場']);
  });
  await part('新功能', async () => {
    await look('Weingartshof', '學生宿舍 Weingartshof', ['Saumweg']); const h = await reveal(B('設為我住的地方')); ok('看得到設為住處', h); if (h) { await s('POST', `/element/${h}/click`, {}); await wait(3000); }
    await until("label CONTAINS '照實際走路的距離排'", 30); const x = await s('GET', '/source'); for (const w of ['Kaufland', 'NAR', 'Edeka Pfleghar', 'Norma', 'Hausarztpraxis Weber', '走路約']) ok(`離住處最近的有「${w}」`, x.includes(w)); await reveal("label CONTAINS 'NAR 超市' AND visible == 1"); await shot('F_near');
    await look('Kaufland', 'Kaufland（拉芬斯堡南邊）', ['07:00']); const g = await reveal(B('走過去')); if (g) await s('POST', `/element/${g}/click`, {}); ok('路線算出來，有收起', (await until(B('收起'), 60)).length); await shot('F_route'); await safe('路線');
    if (!(await find(B('換出發點'))).length) { const st = (await find("label BEGINSWITH '從' AND label ENDSWITH '出發' AND type == 'XCUIElementTypeButton' AND visible == 1"))[0]; if (st) { await s('POST', `/element/${st}/click`, {}); await wait(3000); } }
    await press(B('收起')); ok('收起後出發點不見了', !(await find(B('換出發點'))).length && (await find(B('展開'))).length); await shot('F_route_mini'); await press(B('展開')); ok('展開後又看得到', (await find(B('換出發點'))).length); await press(B('結束路線')); ok('路線框關掉了', !(await find(B('收起'))).length);
    if (!(await find(B('全部地點'))).length) { await drag(330, 800); await wait(1200); } ok('按全部地點', await press(B('全部地點'), 6)); await shot('F_all'); await safe('全部地點'); ok('有顯示全部的提示', (await s('GET', '/source')).includes('顯示全部')); await press(B('全部地點'), 6);
    await press(B('緊急')); ok('按歧視', await press(B('歧視'))); await wait(1500); await shot('F_bias'); await safe('被歧視時'); const y = await s('GET', '/source'); for (const w of ['被歧視時', '0711 123 3990', '線上報案']) ok(`緊急頁有「${w}」`, y.includes(w)); await press(B('關閉'));
  });
};
