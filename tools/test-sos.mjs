// 緊急頁，在斷網狀態下跑（由 test.mjs 呼叫）
const TELS = { '112': '112', '110': '110', '0751 87-0': '+49751870', '07541 96-0': '+497541960', '089 5126790': '+49895126790', '0174 6326739': '+491746326739', '00 800 0885 0885': '0080008850885', '+886 800 085 095': '+886800085095', '116 116': '116116', '116 117': '116117', '22 8 33': '22833', '0800 00 22833': '08000022833', '0761 120 120 00': '+4976112012000', '0761 19240': '+4976119240' };
export default async ({ js, check, cdp, wait, until, shot }) => {
  for (const w of [320, 360, 375, 412]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: 700, deviceScaleFactor: 1.5, mobile: true }); await wait(300);
    const r = await js(`return [...document.querySelectorAll('#top button')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.right,r.width,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b]})`);
    check(`寬 ${w} 上方按鈕不超出不重疊`, r.every((x, i) => x[0] >= 0 && x[1] <= w && x[2] >= 44 && x[3] && (!i || x[0] >= r[i - 1][1])), JSON.stringify(r.map(x => x.slice(0, 2).map(Math.round))));
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1.5, mobile: true }); await wait(300);
  await js(`document.querySelector('#sosBtn').click()`); await wait(300); await shot('s1_sos');
  const t = await js(`return Object.fromEntries([...document.querySelectorAll('#sos .tel')].map(d=>[d.querySelector('b').innerText,d.querySelector('a').getAttribute('href').slice(4)]))`);
  check('緊急頁號碼和撥出一致', JSON.stringify(t) === JSON.stringify({ ...t, ...TELS }) && Object.keys(t).length === Object.keys(TELS).length, Object.keys(t).length);
  check('每個號碼都有出處', await js(`return [...document.querySelectorAll('#sos .tel small')].every(x=>/^\\d{4}-\\d\\d-\\d\\d 對過.+/.test(x.innerText))`));
  check('緊急頁沒有橫向捲動', await js(`return [...document.querySelectorAll('#sos .in,#sos .tel a,#sos nav')].every(x=>x.scrollWidth<=x.clientWidth)`));
  await js(`document.querySelector('#sos [data-here]').click()`); check('斷網也報得出位置', await until(`document.querySelector('#here .pos')`), await js(`return document.querySelector('#here').innerText.replace(/\\n+/g,' ')`)); await shot('s2_here');
  for (const i of [1, 2]) { await js(`document.querySelector('#sos [data-to="${i}"]').click()`); await wait(900); check(`跳到第 ${i + 1} 段`, await js(`const r=document.querySelector('#sos${i}').getBoundingClientRect(),b=document.querySelector('#sos .in').getBoundingClientRect();return r.top<b.top+60||r.bottom<=b.bottom+40`)); await shot('s3_part' + i); }
  await js(`document.querySelector('#sos [data-place]').click()`); await wait(300); check('緊急頁連到醫院卡片', await js(`return document.querySelector('#sos').hidden&&document.querySelector('#body h2').innerText.includes('醫院')`));
  await js(`document.querySelector('.back').click();document.querySelector('#grip').click()`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1.5, mobile: true }); await wait(300);
};
