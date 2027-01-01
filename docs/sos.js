// 緊急頁內容。這一頁只放官方頁面查得到的號碼，每一項都要寫出處；查不到就不放。
export const CHECKED = '2026-12-25';
// [顯示的號碼, 撥出的號碼, 誰, 什麼時候打, 出處, 對過的日期（沒寫就用 CHECKED）]
const T = (show, dial, who, when, src, day) => ({ show, dial, who, when, src, day });
const N = '2026-12-26', D = '2027-01-01';
export const SOS = [
  ['救命', '先打電話，再看別的', [
    T('112', '112', '救護車、火警', '昏倒、胸痛、喘不過氣、大量出血、失火。免費。', '德國聯邦網路局'),
    T('110', '110', '警察', '被攻擊、被搶、有人闖入。免費。', '德國聯邦網路局'),
    { me: 1 },
    { p: '接通後說：你在哪裡、發生什麼事、幾個人受傷。對方說可以掛了再掛。' },
    T('0751 87-0', '+49751870', '拉芬斯堡聖伊莉莎白醫院', '急診全天開，從正門進去。這支是醫院總機。', '醫院官網'), { at: '拉芬斯堡聖伊莉莎白醫院' },
    T('07541 96-0', '+497541960', '腓特烈港醫院', '這支是醫院總機，也是急診的電話。', '醫院官網'), { at: '腓特烈港醫院' }
  ]],
  ['迷路了', '沒有受傷、沒有危險時', [
    { p: '先停在亮的地方，不要邊走邊看手機。有人跟著你、很害怕，或下雪天越走越冷，直接打 110 或 112。' },
    { h: '一、讓手機找' },
    { find: 1 },
    { ol: ['按上面這個鈕會回到地圖，藍點就是你。斷網也能用。', '點要去的地方，再按「走過去」，照線走。先把宿舍設為住處，迷路時按「走回住處」就能算路。', '藍點亂跳，就走到離高樓遠一點的空曠處，等半分鐘。'] },
    { h: '二、藍點不準，就看路牌' },
    { ol: ['走到最近的路口找路名牌。依德國規定，路口都應該設，車多的路口一定要有，兩面都有字。可能是深底白字，也可能是淺底黑字；有的立在桿子上，有的釘在房子牆上。', '門牌在房子靠馬路那一面，通常在大門旁邊。', '按放大鏡，輸入牌子上的路名，就看得到那條街在哪裡。ß 可以打 ss，ä 可以打 a。', '不要只靠號碼猜方向。很多街道一邊單號、一邊雙號，但也有例外。'] },
    { p: '路名的字尾：Straße（Str.）是街，Weg 是小路，Platz 是廣場，Gasse 是巷子。Einbahnstraße 是單行道，不是路名。' },
    { h: '三、找得到人或站牌' },
    { ol: ['公車站牌上有站名。有網路就打開 DB Navigator，輸入站名，查怎麼回去。', '進店裡問，把下面的德文給店員看。店都關了，就往車站、加油站或醫院走。', '沒有公車了，叫計程車，把路名和門牌給司機看。'] },
    { to: 'sosSay', t: '看德文句子' }, { at: '拉芬斯堡車站' }, { at: '車站計程車（拉芬斯堡）' },
    { h: '四、手機快沒電' },
    { ol: ['關掉螢幕，開省電模式，留電打電話。', '趁還有電，把目的地的路名和門牌抄在紙卡上。'] },
    { p: '用手機打 112，手機通常會自動把位置傳給救護中心，但不一定成功，還是要唸路名和門牌。' },
    { src: '路名牌：德國道路交通規則施行規定（VwV-StVO）第 437 號標誌。門牌：拉芬斯堡和腓特烈港市政府規定。112 傳位置：德國電信。2026-12-26 對過' }
  ]],
  ['護照或卡片不見', '', [
    { h: '護照不見' },
    { p: '先確定真的找不到。護照一報遺失就會註銷，之後找到也不能用。' },
    { ol: ['到警察局報遺失（Verlustanzeige），拿紙本報案證明。警察不受理或不給，就自己寫一份「遺失護照說明書」。', '上班時間打給慕尼黑辦事處領務組，問清楚要帶什麼。一般是報案證明、護照申請書、照片兩張、身分證件和規費。', '急著回台灣、等不到新護照，就問怎麼申請「入國證明書」，回台灣再補辦護照。'] },
    T('0751 803 3333', '+497518033333', '拉芬斯堡警察局', '報遺失、報失竊，不急的時候打。有危險直接打 110。地址 Seestraße 11。', '巴登-符騰堡邦服務網', N), { at: '拉芬斯堡警察局' }, { at: '腓特烈港警察局' },
    T('089 5126790', '+49895126790', '慕尼黑辦事處領務組', '補護照打這支。週一到週五 09:00–12:30。地址 Leopoldstraße 28a/V, 80802 München。', '外交部領事事務局'),
    { h: '在德國出大事，需要台灣的人幫忙' },
    { p: '車禍、重病、被搶、被捕才打下面三支。補護照、問簽證不要打。' },
    T('0174 6326739', '+491746326739', '慕尼黑辦事處緊急電話', '先打這支。', '外交部領事事務局'),
    T('00 800 0885 0885', '0080008850885', '外交部急難救助專線', '德國門號的手機免費。', '外交部領事事務局'),
    T('+886 800 085 095', '+886800085095', '外交部急難救助專線', '用台灣門號或上面那支打不通時，要付國際電話費。', '外交部領事事務局'),
    { h: '卡片不見' },
    T('116 116', '116116', '停用德國的銀行卡', '全天有人接。只能停用有參加的銀行；打不通改打 030 4050 4050。', 'Sperr-Notruf 官網'),
    { p: '台灣的卡要打給台灣的發卡銀行。號碼先抄在紙上，因為卡片不見時，印在背面的號碼也跟著不見。' }
  ]],
  ['看病', '沒有生命危險時', [
    T('116 117', '116117', '值班醫師', '診所關了，又等不到明天。全天有人接，德國門號免費。', '116117 官網'),
    { p: '拉芬斯堡聖伊莉莎白醫院裡有值班診所，週六、週日和國定假日 09:00–19:00。腓特烈港的時間查不到官方資料，去之前先打 116117 問。' },
    T('22 8 33', '22833', '夜間和假日開的藥局', '手機打，每分鐘最多 0.69 歐元。會告訴你哪一家開著。', '德國藥師公會 aponet'),
    T('0800 00 22833', '08000022833', '夜間和假日開的藥局', '市話打，免費。', '德國藥師公會 aponet'),
    { p: '晚上 8 點到早上 6 點，還有週日和假日整天，藥局可以多收 2.50 歐元。' },
    T('0761 120 120 00', '+4976112012000', '牙醫急診', '巴登-符騰堡邦共用的號碼，牙齒痛到等不到上班日時打。', '拉芬斯堡醫院官網'),
    T('0761 19240', '+4976119240', '中毒諮詢', '誤食東西時打。已經昏倒或抽筋，直接打 112。', '弗萊堡大學醫院'),
    { h: '不急的病' },
    { ol: ['先找家醫科（Hausarzt），感冒、發燒、肚子痛都看這科。地圖上點「就醫報警」，再點「診所」就找得到。', '先打電話約時間，直接問能不能說英文。帶護照和保險證明。', '一直約不到，打 116 117 請他們幫忙找時間，週一到週五 08:00–18:00。這個服務是給德國公立健保的人用的，其他保險先問自己的保險公司。'] },
    { h: '心裡很難受，想找人說話' },
    { p: '有立刻傷害自己的危險，打 112。' },
    T('07531 9782 233', '+4975319782233', '學生心理諮商（Seezeit）', 'DHBW 學生免費，內容保密，可以說英文。電話預約時間是週一 14:30–15:30，也可以寫信到 pbs-dhbw@seezeit.com。地點在拉芬斯堡 Rudolfstraße 19，Klösterle 223 室。2027 年 1 月 5 日起恢復服務。', 'Seezeit 官網', N),
    T('0800 1110111', '08001110111', '傾聽專線（TelefonSeelsorge）', '全天有人接，免費，不用說名字。只說德文。', 'TelefonSeelsorge 官網', N),
    { p: '半夜想說中文，就打給家人或朋友，台灣比德國快 7 小時（3 月底到 10 月底快 6 小時）。' }
  ]],
  ['被歧視時', '被罵、被威脅、被拒絕服務', [
    { p: '有人動手、威脅你，或一直跟著你，先走到店裡或有人的地方，馬上打 110。不用跟對方吵。' },
    { to: 'sosSay', t: '看「請幫我報警」的德文' },
    { h: '離開危險以後' },
    { ol: ['記下時間、地點、對方說的話和長相。受傷就拍照，再去看醫生，請醫生開證明。', '請看到的人留下姓名和電話。', '報案：去警察局，或用<a href="https://portal.onlinewache.polizei.de/" target="_blank" rel="noopener">線上報案</a>（要網路）。說清楚你覺得對方是因為你的外表或國籍才這樣做。', '在學校或宿舍發生，也告訴國際處。'] },
    { at: '拉芬斯堡警察局' }, { at: '腓特烈港警察局' },
    { h: '找人問、找人幫忙' },
    T('0711 123 3990', '+497111233990', '巴登-符騰堡邦反歧視局', '路上、學校、工作都可以問，會幫你找附近的諮詢處。諮詢可以不說名字，也能先約翻譯。也可以寫信到 beratung@lads-bw.de。', '邦社會部官網', D),
    { p: '找工作、購物、上健身房時被差別對待，也可以填<a href="https://www.antidiskriminierungsstelle.gov.de/DE/wir-beraten-sie/jetzt-kontakt-aufnehmen/jetzt-kontakt-aufnehmen-node.html" target="_blank" rel="noopener">聯邦反歧視局的表單</a>（德文，要網路）。路上被罵、犯罪和大學的事他們不處理。' }
  ]]
];
const row = t => `<div class="tel"><a href="tel:${t.dial.replace(/ /g, '')}"><b>${t.show}</b><span>${t.who}</span></a><p>${t.when}</p><small>${t.day || CHECKED} 對過${t.src}</small></div>`;
export const sosHtml = byName => SOS.map(([t, sub, items], i) => `<section id="sos${i}"><h3>${t}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}${items.map(x =>
  x.dial ? row(x) : x.h ? `<h4>${x.h}</h4>` : x.p ? `<p>${x.p}</p>` : x.ol ? `<ol>${x.ol.map(s => `<li>${s}</li>`).join('')}</ol>`
    : x.src ? `<p class="src">${x.src}</p>` : x.to ? `<button class="btn at" type="button" data-to="${x.to}">${x.t}</button>` : x.find ? '<button class="btn at" type="button" data-find>在地圖上找我的位置</button>'
    : x.at ? `<button class="btn at" type="button" data-place="${byName[x.at].id}">在地圖上看${x.at}</button>`
    : '<div class="note" id="here"><button class="btn" type="button" data-here>找出我在哪裡</button></div>').join('')}</section>`).join('');
export const cardHtml = share => `<section id="sosCard"><h3>紙卡</h3><p>手機沒電或不見時用。A4 一張，可以折進皮夾，宿舍地址、聯絡人、過敏和保險自己用筆寫。</p><p><b>在台灣就先印好。</b>用 A4、原尺寸、單面印。</p><div class="acts">${share ? '<button class="btn main" type="button" data-card="share">列印或傳送</button>' : ''}<a class="btn" href="card.pdf" download="緊急紙卡.pdf">下載 PDF</a></div><p class="src">不要在上面寫護照號碼，皮夾掉了會一起外流。</p></section>`;
// [德文, 唸法, 中文, 備註（只在清單顯示，放大時不出現）]
export const SAY = [
  ['Ich brauche einen Krankenwagen. Ich bin hier:', 'ih BRAU-he AI-nen KRANG-ken-va-gen. ih bin HIR', '我需要救護車，我在這裡：（唸路牌和門牌）'],
  ['Bitte rufen Sie einen Krankenwagen.', 'BI-te RU-fen zi AI-nen KRANG-ken-va-gen', '請幫我叫救護車。'],
  ['Bitte rufen Sie die Polizei.', 'BI-te RU-fen zi di po-li-TSAI', '請幫我報警。'],
  ['Ich brauche einen Arzt. Es ist dringend.', 'ih BRAU-he AI-nen ARTST. es ist DRING-ent', '我要看醫生，很急。'],
  ['Ich habe hier starke Schmerzen.', 'ih HA-be hir SHTAR-ke SHMER-tsen', '我這裡很痛。（用手指給對方看）'],
  ['Ich bin allergisch gegen:', 'ih bin a-LER-gish GE-gen', '我對這個過敏：（給對方看藥名或食物）'],
  ['Welche Apotheke hat heute Nacht geöffnet?', 'VEL-he a-po-TE-ke hat HOY-te NAHT ge-ÖF-net', '今天晚上哪家藥局有開？'],
  ['Mein Reisepass wurde gestohlen.', 'main RAI-ze-pas VUR-de ge-SHTO-len', '我的護照被偷了。'],
  ['Ich habe meinen Reisepass verloren. Ich möchte eine Verlustanzeige aufgeben.', 'ih HA-be MAI-nen RAI-ze-pas fer-LO-ren. ih MÖH-te AI-ne fer-LUST-an-tsai-ge AUF-ge-ben', '我的護照不見了，我要報遺失。', 'Verlustanzeige 是遺失報案。辦完要拿一份紙本證明（Bescheinigung）帶走，補護照要用。'],
  ['Sprechen Sie Englisch? Ich spreche kaum Deutsch.', 'SHPRE-hen zi ENG-lish? ih SHPRE-he KAUM DOYTSH', '你會說英文嗎？我幾乎不會德文。'],
  ['Ich habe mich verlaufen. Wie komme ich zu dieser Adresse?', 'ih HA-be mih fer-LAU-fen. vi KO-me ih tsu DI-zer a-DRE-se', '我迷路了，這個地址怎麼走？（給對方看地址）']
];
export const sayHtml = () => `<section id="sosSay"><h3>德文句子</h3><p class="sub">點一句會放大，直接拿給對方看。唸法是大概的音，大寫的地方唸重一點。</p>${SAY.map(([de, how, zh, tip], i) => `<button class="say" type="button" data-say="${i}"><span>${zh}</span><b lang="de">${de}</b><small>${how}</small>${tip ? `<em>備註：${tip}</em>` : ''}</button>`).join('')}</section>`;
