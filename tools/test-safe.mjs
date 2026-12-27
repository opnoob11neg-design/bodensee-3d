// 斷網時最怕的幾種狀況，由 test.mjs 呼叫（SLOT=1 ONLY=safe node tools/test.mjs <截圖資料夾>）
export default async ({ js, cdp, check, wait, until, shot, URL_ }) => {
  const reload = async () => { await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: URL_ }); return until('window.__map?.loaded()', 30); };
  const press = q => js(`document.querySelector(${JSON.stringify(q)}).click()`), body = () => js(`return document.querySelector('#body').innerText.replace(/\\n+/g,' ')`), stored = k => js(`return JSON.parse(localStorage.getItem('${k}')||'[]')`);
  const tab = k => js(`const b=document.querySelector('[data-cat=${k}]');while(document.querySelector('.back'))document.querySelector('.back').click();if(b.getAttribute('aria-pressed')!=='true')b.click()`);
  // iPhone 從背景回來時，系統可能切斷資料庫連線：要自己重連，不能等使用者重開
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.__dbs=[];{const o=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...a){const r=o.apply(this,a);r.addEventListener('success',()=>window.__dbs.push(r.result));return r}}` });
  await reload(); const n = await js(`const n=__dbs.length;for(const d of __dbs)d.close();return n`);
  await js(`__map.jumpTo({center:[9.4775,47.6530],zoom:16,pitch:40,bearing:0})`); await wait(500); await until('__map.areTilesLoaded()', 15); await wait(500);
  const seen = await js(`return __map.queryRenderedFeatures({layers:['buildings3d']}).length`); check('資料庫連線斷掉後，斷網還是看得到別的城市', n > 0 && seen > 20, `${n} 條連線，${seen} 棟`); await shot('x1_db');
  check('資料庫連線斷掉後還是綠燈', await js(`document.querySelector('#offline').click();await new Promise(r=>setTimeout(r,600));const t=document.querySelector('#dlgBody').innerText;document.querySelector('#dlg').close();return t`).then(t => t.includes('可以離線使用')));
  // 地圖還沒載完就按「平面」：載完不能又把地形打開
  const early = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{const t=setInterval(()=>{const b=document.querySelector('#view3d');if(!window.__map||!b?.onclick)return;clearInterval(t);const go=()=>{b.click();window.__early=!__map.loaded()};__map.isStyleLoaded()||__map.getLayer?.('landmarks')?go():__map.once('style.load',()=>setTimeout(go,0))},1)}` });
  await reload(); await wait(800); const f = await js(`return {early:window.__early,t:document.querySelector('#view3d').textContent,terrain:!!__map.getTerrain(),b:__map.getLayoutProperty('buildings3d','visibility')}`); check('還沒載完就切平面，載完還是平面', f.early && f.t === '平面' && !f.terrain && f.b === 'none', JSON.stringify(f));
  await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: early.result.identifier });
  // 收藏過的店後來下架：筆記看得到、能改、刪得掉
  await js(`localStorage.setItem('fav',JSON.stringify([{z:'以前的店（拉芬斯堡）',x:9.6137,y:47.7796,n:'老店',m:'老闆會說英文'}]))`); await reload(); await tab('fav'); await press('[data-fav="0"]'); const g = await body();
  check('卡片下架後，收藏的名字和筆記還在', g.includes('老店') && g.includes('老闆會說英文') && g.includes('改名字和筆記') | g.includes('修改內容'), g.slice(0, 160)); check('下架的收藏不給填時間（存不住）', !g.includes('營業時間')); await js(`document.querySelector('[data-edit]')?.click()`); await js(`document.querySelector('#form [data-del]')?.click()`); await wait(200); check('下架的收藏刪得掉', !(await stored('fav')).length, JSON.stringify(await stored('fav')));
  await js(`localStorage.removeItem('fav')`);
  // 關掉定位以後走到別處：算路要重新找位置，不能從舊的地方出發
  const at = (latitude, longitude) => cdp('Emulation.setGeolocationOverride', { latitude, longitude, accuracy: 15 }), start = () => js(`const f=__map.getSource('route')._data;const d=f.geojson||f;return (d.features||[]).find(x=>x.properties.k==='from')?.geometry.coordinates||null`);
  await at(47.7815, 9.6137); await reload(); await press('.maplibregl-ctrl-geolocate'); await until(`document.querySelector('.maplibregl-user-location-dot')`, 10); await wait(2500); await press('.maplibregl-ctrl-geolocate'); await wait(400);
  const off = await js(`return !document.querySelector('.maplibregl-user-location-dot')`); await at(47.7575, 9.6030); await js(`const n=Date.now;Date.now=()=>n()+3e5`); await tab('see'); await js(`__row('麵粉袋塔').click()`); await press('[data-go=walk]'); await until(`document.querySelector('#route .sum')`, 20); await wait(300);
  const s = await start(); check('關掉定位再走遠，從新的位置算路', off && !!s && Math.abs(s[1] - 47.7575) < .002, JSON.stringify({ off, s })); await shot('x2_route');
  await js(`document.querySelector('[data-r=end]')?.click()`);
  // 名字用全形符號、日文，斷網時圖示照樣要出來
  await js(`localStorage.setItem('fav',JSON.stringify([{x:9.6137,y:47.7796,n:'小美（室友）！ＡＢ〜ラーメン・ｶﾌｪ',m:'',c:'friend'}]))`); await reload(); await js(`__map.jumpTo({center:[9.6137,47.7796],zoom:17,pitch:0,padding:{top:0,bottom:0,left:0,right:0}})`); check('收藏名字有全形符號，斷網也畫得出來', await until(`__map.queryRenderedFeatures({layers:['fav']}).length`, 8)); await js(`localStorage.removeItem('fav')`); await reload();
};
