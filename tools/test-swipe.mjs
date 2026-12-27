// 下方面板上下滑，由 test.mjs 呼叫（SLOT=1 ONLY=swipe node tools/test.mjs <截圖資料夾>）
export default async ({ js, cdp, check, wait, until, shot, URL_ }) => {
  await js(`localStorage.clear()`); await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); await until('window.__map?.loaded()', 30);
  const touch = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), mid = q => js(`const r=document.querySelector('${q}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}`);
  const now = () => js(`const s=document.querySelector('#sheet');return s.classList.contains('open')?'open':s.classList.contains('mini')?'mini':'mid'`), top = () => js(`return document.querySelector('#sheet').getBoundingClientRect().top`);
  // 慢慢拖：每步停一下，最後停住再放開；快撥：連續送出就放開
  // 手勢的時間自己指定，電腦忙的時候快撥才不會變成慢拖
  const send = (type, x, y, ms) => cdp('Input.dispatchTouchEvent', { type, timestamp: ms / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const slide = async (q, dy, { slow, dx = 0, hold } = {}) => {
    const p = await mid(q), n = slow ? 12 : 4, gap = slow ? 25 : 10; let t = Date.now() - n * gap - 200; await send('touchStart', p.x, p.y, t);
    for (let i = 1; i <= n; i++) await send('touchMove', p.x + dx * i / n, p.y + dy * i / n, t += gap);
    if (slow) await wait(100); const y = await top(); if (hold) await hold(); await send('touchEnd', 0, 0, t + (slow ? 160 : 5)); await wait(450); return y;
  };
  const EAT = '#cats [data-cat=eat]', H = await js('return innerHeight'), t0 = await top();
  check('打開時露出分類', await now() === 'mid' && Math.abs(H - t0 - 142) < 3, [H, t0]);
  await slide(EAT, -120); check('在吃喝按鈕上撥，面板打開', await now() === 'open', await now()); check('滑動不會選到分類', await js(`return !document.querySelector('#cats [aria-pressed=true]')`)); check('打開後有清單', await js(`return document.querySelectorAll('#body .row').length>5`));
  await slide(EAT, 120); check('下撥收回一段', await now() === 'mid', await now()); await slide(EAT, 80); check('再下撥只剩橫槓', await now() === 'mini' && Math.abs(H - await top() - 44) < 3, [await now(), await top()]); await shot('w1_mini');
  check('縮著時按不到分類，右下按鈕跟著往下', await js(`const c=document.querySelector('#ctl').getBoundingClientRect();return getComputedStyle(document.querySelector('#cats')).visibility==='hidden'&&c.bottom>innerHeight-70&&c.bottom<document.querySelector('#sheet').getBoundingClientRect().top`));
  await js(`__map.fire('click',{point:__map.project([9.3,47.2]),lngLat:{lng:9.3,lat:47.2}})`); check('點地圖空白處還是縮著', await now() === 'mini'); await slide('#grip', -60); check('從橫槓上撥回到分類', await now() === 'mid', await now()); await slide('#grip', 60); await js(`document.querySelector('#grip').click()`); await wait(400); check('點橫槓也能回來', await now() === 'mid');
  // 慢慢拖
  const d = await slide(EAT, -200, { slow: true, hold: () => shot('w2_drag') }); check('面板跟著手指走', Math.abs(t0 - d - 200) < 6, [t0, d]); check('拖不到一半會退回', await now() === 'mid', await now()); await slide(EAT, -330, { slow: true }); check('拖超過一半就打開', await now() === 'open', await now());
  await slide('#grip', 550, { slow: true }); check('慢慢拖到底只剩橫槓', await now() === 'mini', await now()); await slide('#grip', -90, { slow: true }); check('慢慢拖回來', await now() === 'mid', await now());
  await slide(EAT, 3, { dx: 60 }); check('橫著滑不會動', await now() === 'mid');
  await js(`window.__n=0;window.__stop=e=>{window.__n++;e.stopImmediatePropagation()};document.querySelector('#cats').addEventListener('click',window.__stop,true)`);
  for (let i = 0; i < 10; i++) { await slide(EAT, 3, { dx: 60 }); const p = await mid(EAT); await Promise.all([touch('touchStart', p.x, p.y), touch('touchEnd')]); await wait(400); } const got = await js(`document.querySelector('#cats').removeEventListener('click',window.__stop,true);return window.__n`); check('橫滑完馬上點，十次都有反應', got === 10, got);
  // 原本的操作不受影響
  const tap = async q => { const p = await mid(q); await Promise.all([touch('touchStart', p.x, p.y), touch('touchEnd')]); await wait(500); }; await js(`window.__t=[];for(const k of ['touchstart','touchmove','touchend','touchcancel','click'])document.addEventListener(k,e=>window.__t.push([k,Math.round(e.timeStamp),e.target.closest?.('button')?.dataset.cat||e.target.id||e.target.tagName]),true)`); await tap(EAT); const tapped = await until(`document.querySelector('#sheet.open')&&document.querySelector('${EAT}').getAttribute('aria-pressed')==='true'`, 3); check('輕點分類照常打開', tapped, tapped ? '' : JSON.stringify([await now(), await js('return window.__t')])); await js(`document.querySelectorAll('#body .row')[2].click()`); const card = await js(`return document.querySelector('#body h2').innerText`);
  await slide(EAT, 120); await slide(EAT, 80); await slide('#grip', -60); await slide('#grip', -120); check('收起再打開還是同一張卡', await now() === 'open' && await js(`return document.querySelector('#body h2')?.innerText`) === card, card);
  const p = { x: 200, y: H - 120 }; await js(`document.querySelector('.back').click()`); await touch('touchStart', p.x, p.y); for (let i = 1; i <= 6; i++) { await touch('touchMove', p.x, p.y + i * 15); await wait(10); } await touch('touchEnd'); await wait(400); check('在清單裡往下滑不會收起面板', await now() === 'open');
  await js(`document.querySelectorAll('#body .row')[0].click()`); await js(`document.querySelector('[data-go=walk]').click()`); await wait(500); await slide(EAT, 80); check('看路線時也能縮到只剩橫槓', await now() === 'mini' && await js(`return !document.querySelector('#route').hidden`)); await shot('w3_route'); await js(`document.querySelector('#route .x').click()`);
  await tap('#find'); await js(`const i=document.querySelector('#q');i.value='Kaufland';i.dispatchEvent(new Event('input'))`); await until(`document.querySelector('#hits [data-p]')`, 5); await js(`document.querySelector('#hits [data-p]').click()`); await wait(400); check('縮著時搜尋點地點會打開卡片', await now() === 'open');
  await js(`document.querySelector('.back').click()`); await slide(EAT, 120); if (await now() !== 'mid') await js(`document.querySelector('#grip').click()`);
};
