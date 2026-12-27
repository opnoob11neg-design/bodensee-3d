// 點立體建築本身要打開它的卡片，由 test.mjs 呼叫（SLOT=1 ONLY=tap node tools/test.mjs <截圖資料夾>）
export default async ({ js, cdp, check, wait, until, shot }) => {
  const only = process.env.TAP?.split('-').map(Number) || [0, 99]; // TAP=0-12 只測前十二個，方便分兩段平行跑
  for (const [n, c] of [['福音市教堂（拉芬斯堡）', [9.6131, 47.78042]], ['Kornhaus 老穀倉（拉芬斯堡）', [9.61392, 47.78079]], ['林道燈塔', [9.68359, 47.54292]], ['麵粉袋塔', [9.61555, 47.77935]], ['Blaserturm 鐘塔', [9.6137, 47.78211]], ['宮殿教堂', [9.46485, 47.65003]], ['防波堤觀景塔', [9.48209, 47.64862]], ['DHBW 拉芬斯堡校區（商學）', [9.61374, 47.77976]], ['DHBW 國際處', [9.61494, 47.78164]], ['拉芬斯堡校區圖書館', [9.60954, 47.77852]], ['拉芬斯堡車站', [9.60647, 47.78438]], ['拉芬斯堡市政廳：登記地址', [9.61405, 47.78156]], ['聖馬丁大教堂', [9.64463, 47.80921]], ['聖母教堂（拉芬斯堡）', [9.61493, 47.78298]], ['上城門（拉芬斯堡）', [9.61658, 47.77953]], ['綠塔（拉芬斯堡）', [9.61463, 47.78385]], ['學生宿舍 Weingartshof（拉芬斯堡）', [9.60304, 47.75754]], ['DHBW 腓特烈港校區（工程）', [9.44724, 47.66512]], ['齊柏林博物館', [9.48317, 47.65079]], ['腓特烈港機場', [9.52385, 47.67307]], ['蒙福特城堡', [9.53622, 47.59712]], ['泰特南新城堡', [9.58488, 47.66986]], ['康士坦茲車站', [9.17710, 47.65878]], ['inlingua 語言學校（腓特烈港車站旁）', [9.47252, 47.65230]], ['郵局 DHL（拉芬斯堡 Feneberg 同棟）', [9.61699, 47.78035]], ['拉芬斯堡外國人事務處：辦居留', [9.61262, 47.77857]], ['腓特烈港市政廳：登記地址、辦居留', [9.48028, 47.65055]], ['儲蓄銀行 Sparkasse（腓特烈港總行）', [9.47620, 47.65358]]].slice(...only)) {
    await js(`document.querySelector('.back')?.click();const g=document.querySelector('#grip');if(document.querySelector('#sheet').getBoundingClientRect().top<innerHeight*.75)g.click()`); await wait(500);
    const aim = async () => { await js(`__map.jumpTo({center:${JSON.stringify(c)},zoom:17.6,pitch:50,bearing:20,padding:{top:0,bottom:0,left:0,right:0}})`); await wait(300); await until('__map.loaded()', 15); await wait(700); };
    await aim();
    // 找一個在建築上、不貼著邊緣、旁邊沒有圓點和名字的位置，像使用者那樣點下去
    const find = `(()=>{const D=['fav','place-dot','place-name','dot-more','name-more','dot-near','name-near'],o=__map.project(${JSON.stringify(c)});for(let r=0;r<=130;r+=10)for(let a=0;a<(r?16:1);a++){const x=o.x+r*Math.cos(a*Math.PI/8),y=o.y+r*Math.sin(a*Math.PI/8);if(x<20||x>340||y<120||y>700)continue;if([[0,0],[-4,0],[4,0],[0,-4],[0,4]].every(([i,j])=>__map.queryRenderedFeatures([x+i,y+j],{layers:['landmarks']}).length)&&!__map.queryRenderedFeatures([[x-16,y-16],[x+16,y+16]],{layers:D}).length&&document.elementFromPoint(x,y)?.classList.contains('maplibregl-canvas'))return {x,y}}return null})()`;
    if (!await until(find, 8)) { console.log('重試', n, '地圖載完了嗎', await js('return __map.loaded()')); await aim(); await until(find, 8); } const p = await js('return ' + find); let t = '';
    if (p) { for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 }); await wait(500); const h2 = () => js(`return document.querySelector('#body h2')?.innerText||''`); t = await h2();
      const many = /^這棟有 (\d+) 個地點$/.exec(t); // 一棟裡有好幾張卡，要先列出來選
      if (many) {
        const L = await js(`return [...document.querySelectorAll('#body .row')].map(r=>r.innerText.split('\\n')[0])`); check('同棟清單張數對 ' + n, L.length === +many[1] && L.length > 1 && await js(`return document.documentElement.scrollWidth<=innerWidth`), L.join('、')); if (n.startsWith('郵局 DHL')) await shot('p2_menu');
        await js(`document.querySelectorAll('#body .row')[1].click()`); const two = await h2(); await js(`document.querySelector('.back').click()`); check('選了能退回同棟清單 ' + n, two !== t && two !== n && await h2() === t, two); await js(`document.querySelectorAll('#body .row')[0].click()`); t = await h2();
      }
    }
    check('點建築打開 ' + n, t === n, p ? t : '找不到可點的位置'); if (n.startsWith('福音')) await shot('p1_church');
    await js(`document.querySelector('.back')?.click()`); await wait(150);
  }
};
