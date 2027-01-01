"""從 OSM 匯出檔挑出要放的地點，補上中文名稱與說明，輸出 docs/places.json"""
import json, pathlib, re
here = pathlib.Path(__file__).resolve().parent
osm = [e for f in ('osm_fn', 'osm_rv', 'osm_rv2', 'osm_rv3', 'osm_rv4', 'osm_fn2', 'osm_fn3', 'osm_fn4') for e in json.loads((here / f'{f}.json').read_text(encoding='utf-8'))['elements']]
def find(name, lat, lon):
    best = min(osm, key=lambda e: (e['tags'].get('name') != name, abs(e.get('center', e)['lat'] - lat) + abs(e.get('center', e)['lon'] - lon)))
    c = best.get('center', best); assert best['tags'].get('name') == name and abs(c['lat'] - lat) + abs(c['lon'] - lon) < .002, (name, lat, lon)
    return best
D = {'Mo': '週一', 'Tu': '週二', 'We': '週三', 'Th': '週四', 'Fr': '週五', 'Sa': '週六', 'Su': '週日', 'PH': '國定假日'}
M = {m: f'{i}月' for i, m in enumerate('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(), 1)}
def hours(s):
    if not s: return ''
    if s == '24/7': return '全天'
    s = re.sub(r'\b(off|closed)\b', '休息', s); s = re.sub(r'\b(' + '|'.join(D) + r')\b', lambda m: D[m[1]], s); s = re.sub(r'\b(' + '|'.join(M) + r')\b', lambda m: M[m[1]], s)
    s = re.sub(r'(?<=[週月一二三四五六日])-(?=[週\d])', '到', s); s = re.sub(r'(\d\d:\d\d)-(\d\d:\d\d)', r'\1–\2', s)
    return re.sub(r'\s*;\s*', '\n', s).replace(',', '、')
P = []
def osmp(cat, zh, name, lat, lon, note='', **kw):
    t = find(name, lat, lon); c = t.get('center', t); t = t['tags']
    ad = ' '.join(filter(None, [t.get('addr:street'), t.get('addr:housenumber')])); ct = ' '.join(filter(None, [t.get('addr:postcode'), t.get('addr:city')]))
    p = dict(cat=cat, zh=zh, de=name, lat=round(c['lat'], 5), lon=round(c['lon'], 5), addr=', '.join(filter(None, [ad, ct])) if ad else '', hours=hours(t.get('opening_hours')), tel=(t.get('phone') or t.get('contact:phone') or '').replace(' ', ''), note=note, src='OpenStreetMap')
    P.append({**p, **kw})
def own(cat, zh, de, lat, lon, note='', addr='', hours='', tel='', src='OpenStreetMap', ok=''):
    P.append(dict(cat=cat, zh=zh, de=de, lat=lat, lon=lon, addr=addr, hours=hours, tel=tel, note=note, src=src))

DH = 'DHBW Ravensburg 官網'
osmp('school', 'DHBW 腓特烈港校區（工程）', 'DHBW Ravensburg Campus Friedrichshafen', 47.66546, 9.44743, '工程學院校區，主建築是 Fallenbrunnen 2。', addr='Fallenbrunnen 2, 88045 Friedrichshafen', tel='+49754120770', src=DH)
osmp('school', 'DHBW 拉芬斯堡校區（商學）', 'DHBW Ravensburg', 47.77975, 9.61366, '商學院校區，在老城的主廣場旁。', src=DH)
own('school', 'DHBW 國際處', 'International Office', 47.7815, 9.61478, '交換生報到、住宿、簽證文件有問題就找這裡。學校資料寫，住學生宿舍的人抵達當天，國際處會到拉芬斯堡車站或腓特烈港機場接人，出發前先把班次告訴他們。每年 1 月 6 日是當地國定假日，商店和辦公室大多不開。', 'Marktstraße 13-15, 88212 Ravensburg', tel='+49751189992752', src='DHBW 2026/2027 Fact Sheet')
osmp('eat', '拉芬斯堡校區學生餐廳', 'Mensa Ravensburg - Seezeit', 47.77982, 9.61355, '和商學院主樓同一個地址。午餐時段是平日 11:30–13:30。寒假休到 2027 年 1 月 8 日，1 月 11 日重新開放。', hours='週一到週四 08:00–15:00\n週五 08:00–14:30\n國定假日休息', src='Seezeit 官網')
own('school', '拉芬斯堡校區圖書館', 'DHBW Bibliothek, Klösterle', 47.77865, 9.60910, '門口有還書箱，閉館時也能還書。1 月 6 日國定假日休館。', 'Rudolfstraße 19, 88214 Ravensburg', '週一到週五 09:00–20:00\n週六 10:00–18:00', src=DH)
osmp('school', '拉芬斯堡商學院教學樓', 'DHBW Bank,Industrie,International Business', 47.77975, 9.61554, '地圖上標的是銀行、工業和國際商務科系。學校有好幾棟樓分散在老城，上課前先看課表上的地址。', src='OpenStreetMap')
osmp('shop', '拉芬斯堡影印店', 'Copy Shop', 47.78012, 9.61614, '印報告、印辦居留要的文件。', s='書和生活用品')
osmp('shop', '拉芬斯堡文具店', 'Schaal', 47.78173, 9.61323, s='書和生活用品')
osmp('school', '拉芬斯堡社區大學', 'Volkshochschule Ravensburg', 47.7822, 9.61789, '通常會開德文課，課表和費用要上網查。')
osmp('eat', '魏恩加滕學生餐廳', 'Mensa Weingarten - Seezeit', 47.81175, 9.64951, '另一所大學旁的學生餐廳，跟拉芬斯堡的餐廳是同一個單位經營。寒假休到 2027 年 1 月 6 日，1 月 7 日重新開放。', hours='週一到週五')
osmp('eat', '腓特烈港校區學生餐廳', 'Mensa DHBW Fallenbrunnen', 47.66491, 9.44761, '校區旁的學生餐廳。寒假休到 2027 年 1 月 8 日，1 月 11 日重新開放。', hours='週一到週五 08:00–14:00', src='Seezeit 官網')
osmp('school', '腓特烈港校區圖書館', 'DHBW Bibliothek', 47.665, 9.44793, '寒假休到 2027 年 1 月 10 日。下面是有館員的時間，其他時候只要大樓開著，刷學生證就能進去。', addr='Fallenbrunnen 2, 88045 Friedrichshafen', hours='週一、週三 09:00–14:00\n週二、週四 09:00–17:00\n週五 09:00–12:00\n（到 2027 年 1 月 27 日為止）', src=DH)
osmp('school', '腓特烈港工程學院 13 號樓', 'DHBW - Fakultät Technik', 47.66578, 9.44701, '工程學院的另一棟樓。校區內用 Fallenbrunnen 加門牌號碼認樓，上課前先看課表。')
osmp('school', '齊柏林大學（隔壁學校）', 'Zeppelin Universität - ZF Campus', 47.66561, 9.44914, '跟 DHBW 是不同的學校，就在旁邊，找教室時不要走錯。')
osmp('school', '齊柏林大學圖書館', 'Bibliothek der Zeppelin Universität', 47.66553, 9.44919, '隔壁學校的圖書館，外校生能不能用要先問。')
osmp('shop', '腓特烈港影印文具店', 'GpZ Papierwelt', 47.65351, 9.48248, '印報告、印辦居留要的文件。', s='書和生活用品')
osmp('shop', '腓特烈港文具店', 'Strohmedia', 47.6582, 9.48146, s='書和生活用品')
osmp('school', 'inlingua 語言學校（腓特烈港車站旁）', 'inlingua Sprachcenter', 47.65229, 9.47267, '想補德文可以問這裡，課程和費用要另外查。')
osmp('school', 'KERN 語言學校（腓特烈港）', 'KERN Sprachschule', 47.65069, 9.48077, '想補德文可以問這裡，課程和費用要另外查。')
osmp('school', '拉芬斯堡市立圖書館', 'Stadtbücherei', 47.78123, 9.60942)
osmp('school', '腓特烈港市立圖書館', 'Medienhaus am See', 47.65021, 9.48232, '湖邊的公共圖書館。')

osmp('move', '腓特烈港市區車站', 'Friedrichshafen Stadt', 47.65323, 9.4737, '腓特烈港的主要火車站，往拉芬斯堡、烏爾姆、林道都從這裡搭。旁邊就是公車總站。')
own('move', '腓特烈港校區公車站', 'Hochschulen', 47.66535, 9.44551, '離腓特烈港校區最近的公車站，就在 Fallenbrunnen 旁邊。站名是「Hochschulen」，不是學校的名字。')
own('move', '市區車站公車總站（腓特烈港）', 'Friedrichshafen Stadtbahnhof', 47.65267, 9.47351, '市區公車的主要轉車點，就在火車站前面。')
own('move', '港口車站公車站（腓特烈港）', 'Friedrichshafen Hafenbahnhof (ZOB)', 47.65159, 9.48296, '離渡輪和快船碼頭最近的公車站。')
own('move', '市區車站計程車（腓特烈港）', 'Taxi, Stadtbahnhof', 47.65239, 9.47382, '行李多或太晚沒有公車時用。')
own('move', '港口車站計程車（腓特烈港）', 'Taxi, Hafenbahnhof', 47.65185, 9.48273)
osmp('move', '郡政府車站（離腓特烈港校區最近）', 'Friedrichshafen Landratsamt', 47.65716, 9.452, '走到腓特烈港校區約 1 公里。小站，不是每班火車都停。')
osmp('move', '曼策爾車站（腓特烈港西邊）', 'Friedrichshafen-Manzell', 47.66434, 9.42913, '離 Kaufland 近，走到腓特烈港校區約 1.5 公里。小站，不是每班火車都停。')
osmp('move', '腓特烈港東站', 'Friedrichshafen Ost', 47.65141, 9.50209, '往林道方向的小站，不是每班火車都停。')
osmp('move', '菲施巴赫車站（腓特烈港西邊）', 'Friedrichshafen-Fischbach', 47.67221, 9.4177, '小站，不是每班火車都停。')
osmp('move', '腳踏車出租（腓特烈港）', 'Fahrradverleih Friedrichshafen', 47.65466, 9.46609, '湖邊有很長的自行車道，春天以後最適合騎。冬天去之前先打電話問有沒有營業。')
osmp('move', '腓特烈港港口車站', 'Friedrichshafen Hafen', 47.65148, 9.4824, '離渡輪碼頭和齊柏林博物館最近的車站。')
osmp('move', '腓特烈港機場車站', 'Friedrichshafen Flughafen', 47.67228, 9.52386)
osmp('move', '腓特烈港機場', 'Flughafen Friedrichshafen', 47.67138, 9.5119); P[-1].update(lat=47.67307, lon=9.52438)  # 圖資的點在跑道中間，改用航廈的位置
osmp('move', '拉芬斯堡車站', 'Ravensburg', 47.78469, 9.60624, '往腓特烈港、烏爾姆的火車都在這裡搭。走到主廣場約 10 分鐘。')
own('move', '拉芬斯堡車站公車站', 'Ravensburg Bahnhof (ZOB)', 47.78547, 9.60699, '市區公車和往魏恩加滕、泰特南的公車都從這裡發車。月台很多，上車前對一下站牌上的月台號碼（Bussteig）。')
own('move', '主廣場公車站（拉芬斯堡）', 'Ravensburg, Marienplatz', 47.78309, 9.61376, '離老城和商學院校區最方便的公車站。')
own('move', 'Frauentor 公車站（拉芬斯堡）', 'Ravensburg, Frauentor', 47.78443, 9.61596, '老城北端，往魏恩加滕方向的公車會停。')
own('move', '車站計程車（拉芬斯堡）', 'Taxi, Bahnhof', 47.78393, 9.60628, '行李多或太晚沒有公車時用。')
own('move', '主廣場計程車（拉芬斯堡）', 'Taxi, Marienplatz', 47.78245, 9.61338)
own('move', '魏恩加滕公車總站', 'Weingarten, Charlottenplatz', 47.80896, 9.63749, '魏恩加滕市中心，拉芬斯堡過來的公車會停這裡。')
osmp('move', '魏恩加滕車站', 'Weingarten/Berg', 47.8168, 9.6169, '離魏恩加滕市中心約 2 公里，去市區搭公車比較方便。')
osmp('move', '白瑟瑙車站（拉芬斯堡南邊）', 'Weißenau', 47.7659, 9.59435, '往腓特烈港方向的小站，不是每班火車都停。')
osmp('move', '上采爾車站（拉芬斯堡南邊）', 'Oberzell', 47.75168, 9.5745, '往腓特烈港方向的小站，不是每班火車都停。')
osmp('move', '梅肯博伊倫車站', 'Meckenbeuren', 47.70031, 9.55867, '在拉芬斯堡和腓特烈港中間。')
osmp('move', '林道島車站', 'Lindau-Insel', 47.5442, 9.68083, '出站就是林道老城和港口。')
osmp('move', '林道羅伊廷車站', 'Lindau-Reutin', 47.55246, 9.70311, '林道在陸地上的車站，跟島上的車站是兩站，買票時看清楚站名。')
osmp('move', '康士坦茲車站', 'Konstanz', 47.65887, 9.17722)
osmp('move', '羅曼斯霍恩車站（瑞士）', 'Romanshorn', 47.56553, 9.37929, '搭渡輪到瑞士後從這裡轉瑞士火車。瑞士用法郎，也不是歐盟國家，手機漫遊可能另外計費。')
osmp('move', '往瑞士的汽車渡輪', 'Friedrichshafen Fähre', 47.651, 9.48423, '開往瑞士羅曼斯霍恩。帶護照和居留文件。')
osmp('move', '往康士坦茲的雙體快船', 'Anlegestelle-Katamaran-Friedrichshafen', 47.64978, 9.48283, '直接橫越湖面到康士坦茲，不用繞湖。冬季班次到 2027 年 3 月 19 日為止，風浪大時可能停開。', hours='週一到週六約每小時一班，末班 18:00\n週日、國定假日每 2 小時一班，10:00–16:00', src='腓特烈港與康士坦茲市政府公告')
osmp('move', '梅爾斯堡汽車渡輪', 'Autofähre Meersburg - Staad', 47.69486, 9.26446, '往康士坦茲的施塔德碼頭。')

SUN = '德國的超市和商店週日幾乎都不開，週六要先買好。'
osmp('shop', 'Kaufland（腓特烈港校區附近）', 'Kaufland', 47.66327, 9.43354, '大型超市，離腓特烈港校區最近的幾家之一。' + SUN)
osmp('shop', 'REWE（郡政府車站旁）', 'REWE', 47.65772, 9.4551, SUN)
osmp('shop', 'REWE City（車站旁）', 'REWE City', 47.65268, 9.47277, '開到很晚，剛下火車可以先來這裡買東西。')
osmp('shop', 'Aldi Süd（腓特烈港東北邊）', 'Aldi Süd', 47.67011, 9.4924, '平價超市。' + SUN)
osmp('shop', 'Lidl（腓特烈港東邊）', 'Lidl', 47.65954, 9.49639, '平價超市。' + SUN)
osmp('shop', 'Norma（腓特烈港市區）', 'Norma', 47.65551, 9.46666, '平價超市。' + SUN)
osmp('shop', '亞洲食材店 Asien Quach（腓特烈港）', 'Asien Quach asiatische Lebensmittel', 47.6558, 9.48227, '買亞洲食材和調味料。中午會休息。')
osmp('shop', '亞洲食材店 Asian Store（腓特烈港港口旁）', 'Asian store Friedrichshafen', 47.65131, 9.48222, '買亞洲食材，在港口車站附近，開到晚上。')
osmp('shop', 'EDEKA（腓特烈港港口旁）', 'EDEKA', 47.65219, 9.48254, '離港口車站很近的一般超市。' + SUN)
osmp('shop', 'Feneberg（腓特烈港市區）', 'Feneberg', 47.65517, 9.48062, '市區的一般超市。' + SUN)
osmp('shop', 'Kaufland（腓特烈港湖濱購物中心）', 'Kaufland', 47.66496, 9.48483, '大型超市，同一個購物中心裡有藥局。' + SUN, hours='週一到週六 07:00–22:00')
osmp('shop', 'Marktkauf（腓特烈港東北邊）', 'Marktkauf', 47.66961, 9.49156, '大型超市，裡面有藥局，Aldi 就在旁邊。' + SUN)
osmp('shop', 'Lidl（腓特烈港北邊）', 'Lidl', 47.67705, 9.47888, '平價超市，跟另一家 Aldi 很近。' + SUN)
osmp('shop', 'Aldi Süd（腓特烈港北邊）', 'Aldi Süd', 47.67832, 9.48065, '平價超市。' + SUN)
osmp('shop', 'Edeka（菲施巴赫）', 'Edeka City Sulger', 47.67157, 9.41712, '在菲施巴赫車站旁邊。' + SUN)
osmp('shop', 'Denns 有機超市（腓特烈港）', 'Denns BioMarkt', 47.67128, 9.49199, '有機商品為主，價格比平價超市高。' + SUN)
osmp('shop', 'Mix Markt 東歐超市（腓特烈港）', 'Mix Markt', 47.6723, 9.49172, '賣俄羅斯和東歐食品的連鎖超市。' + SUN)
osmp('shop', 'Nar 超市（腓特烈港）', 'Nar Supermarkt', 47.67004, 9.46846, '離腓特烈港校區不到 2 公里。' + SUN)
osmp('shop', 'Aktif Markt（腓特烈港）', 'Aktif Markt', 47.66281, 9.48655, '湖濱購物中心附近的小超市。' + SUN)
osmp('shop', '華菱亞洲超市（拉芬斯堡）', 'Hua Ling Asia Supermarkt', 47.78222, 9.61545, '亞洲食材店。中文店名是照發音寫的，以招牌為準。')
osmp('shop', 'Lidl（拉芬斯堡車站北邊）', 'Lidl', 47.7869, 9.60962, SUN)
osmp('shop', 'Aldi Süd（拉芬斯堡）', 'Aldi Süd', 47.77855, 9.60629, SUN)
osmp('shop', 'Feneberg（拉芬斯堡老城）', 'Feneberg', 47.78032, 9.61711, '老城裡最方便的一般超市。' + SUN, tel='')
osmp('shop', 'Penny（拉芬斯堡老城北端）', 'Penny', 47.78397, 9.61414, '平價超市，在老城裡。' + SUN)
osmp('shop', 'Colombo Market（拉芬斯堡老城）', 'Colombo Market', 47.78187, 9.616, '老城裡的小超市。')
osmp('shop', 'Markthalle（拉芬斯堡老城）', 'Markthalle', 47.78138, 9.61463, '在國際處旁邊，離商學院校區也近。')
osmp('shop', 'Netto（拉芬斯堡市區）', 'Netto Marken-Discount', 47.77931, 9.60526, '平價超市，離 Aldi 很近。' + SUN)
osmp('shop', 'Norma（拉芬斯堡市區）', 'Norma', 47.77704, 9.60407, '平價超市。' + SUN)
osmp('shop', 'Denns 有機超市（拉芬斯堡）', 'Denns BioMarkt', 47.78072, 9.60638, '有機商品為主，價格比平價超市高。' + SUN)
osmp('shop', 'Alnatura 有機超市（拉芬斯堡車站旁）', 'Alnatura Super Natur Markt', 47.78421, 9.60723, '有機商品為主，離火車站很近。' + SUN, addr='Eisenbahnstraße 42, 88212 Ravensburg')
osmp('shop', 'Kaufland（拉芬斯堡南邊）', 'Kaufland', 47.76778, 9.60431, '大型超市，離主廣場約 1.7 公里，適合一次買齊。' + SUN)
osmp('shop', 'Kaufland（魏恩加滕）', 'Kaufland', 47.79767, 9.62434, '大型超市，在拉芬斯堡北邊，離主廣場約 2 公里。' + SUN)
osmp('shop', 'Lidl（拉芬斯堡北邊）', 'Lidl', 47.79344, 9.62213, '平價超市，離主廣場約 1.5 公里。' + SUN)
osmp('shop', 'Penny（拉芬斯堡西邊）', 'Penny', 47.78057, 9.58929, '平價超市，在火車站另一側，離主廣場約 1.8 公里。' + SUN)
osmp('shop', 'NAR 超市（拉芬斯堡南邊）', 'NAR-Supermarkt', 47.7722, 9.59931, '離主廣場約 1.5 公里。')

osmp('health', '腓特烈港醫院', 'Klinikum Friedrichshafen', 47.67289, 9.43035, '有生命危險直接打 112。晚上或週末不舒服但不緊急，打 116117 找值班醫師。')
osmp('health', '拉芬斯堡聖伊莉莎白醫院', 'St. Elisabethen-Klinikum', 47.788, 9.62257, '有生命危險直接打 112。晚上或週末不舒服但不緊急，打 116117 找值班醫師。')
APO = '一般感冒藥、止痛藥在藥局買，超市通常沒有。'
osmp('health', '港口藥局', 'Apotheke am Hafen', 47.65047, 9.48179, APO)
osmp('health', '湖濱購物中心藥局', 'Herz-Apotheke im Bodensee-Center', 47.66514, 9.48468, APO)
osmp('health', 'Waldhorn 藥局（腓特烈港校區附近）', 'Waldhornapotheke', 47.66533, 9.42873, '在曼策爾車站附近，離腓特烈港校區約 1.4 公里。中午會休息。' + APO)
osmp('health', '湖邊 Nestle 藥局（腓特烈港車站旁）', 'Nestle- Apotheke am See', 47.65207, 9.4755, '離市區車站最近的藥局。' + APO)
osmp('health', 'Nestle 藥局（腓特烈港市區西邊）', 'Nestle-Apotheke', 47.65487, 9.46648, '中午會休息，週末不開。' + APO)
osmp('health', 'Seehas 藥局（腓特烈港市區）', 'Seehas-Apotheke', 47.65241, 9.47862, '平日開到 19:00，週末不開。' + APO)
osmp('health', 'Bodensee 藥局（腓特烈港）', 'Bodensee-Apotheke', 47.65893, 9.48409, '在警察局附近。' + APO)
osmp('health', 'Marktkauf 藥局（腓特烈港）', 'Apotheke im Marktkauf', 47.66953, 9.49136, '在 Marktkauf 超市裡，週六也開到晚上。' + APO)
osmp('health', 'Nestle 藥局 Linden 店（腓特烈港東邊）', 'Nestle-Apotheke Linden', 47.65745, 9.50124, '中午會休息。' + APO)
osmp('health', '菲施巴赫藥局', 'Apotheke in Fischbach', 47.67049, 9.41257, '中午會休息。' + APO)
osmp('health', '拉芬斯堡 Vetter 藥局', 'Apotheke Vetter', 47.78365, 9.61424, APO, hours='')
osmp('health', '拉芬斯堡 Central 藥局', 'Central-Apotheke', 47.78173, 9.61334, '就在主廣場上。' + APO)
osmp('health', '拉芬斯堡 Marien 藥局', 'Marien-Apotheke', 47.78126, 9.61479, '離國際處幾步路。' + APO)
osmp('health', '拉芬斯堡 Spital 藥局', 'Apotheke im Spital', 47.78106, 9.61, APO, hours='週一、週二、週四 08:00–19:00\n週三、週五 08:00–18:30\n週六 09:30–13:30')
osmp('health', '拉芬斯堡 Frauentor 藥局', 'Apotheke am Frauentor', 47.78451, 9.6145, '中午會休息。' + APO)
osmp('health', '拉芬斯堡 Zeppelin 藥局', 'Zeppelinapotheke', 47.78529, 9.61683, APO)
osmp('health', '拉芬斯堡 Goetheplatz 藥局', 'Apotheke am Goetheplatz', 47.77459, 9.60849, '中午會休息。' + APO)
osmp('health', '聖伊莉莎白醫院旁藥局', 'Apotheke am Elisabethen Krankenhaus', 47.78744, 9.62252, '看完醫生可以直接拿處方來領藥。')
osmp('health', '拉芬斯堡 Kaufland 藥局', 'Apotheke im Kaufland', 47.7682, 9.60406, '在南邊的 Kaufland 裡，買菜可以順便。' + APO)
osmp('health', '腓特烈港警察局', 'Polizeirevier Friedrichshafen', 47.65969, 9.48605, '緊急報警打 110。')
osmp('health', '拉芬斯堡警察局', 'Polizeirevier Ravensburg', 47.77821, 9.6123, '緊急報警打 110。')

REG = '搬進住處後兩週內要登記地址。帶護照、租約，還有房東簽的入住證明（Wohnungsgeberbestätigung）。'
osmp('office', '腓特烈港市政廳：登記地址、辦居留', 'Rathaus', 47.6506, 9.48027, '住在腓特烈港的人，登記地址和辦居留（Ausländeramt）都在這裡。' + REG, hours='週一、週二 08:00–13:00、14:00–16:00\n週三、週五 08:00–13:00\n週四 08:00–13:00、14:00–18:00\n週六 09:00–13:00', tel='+49754120352162', src='腓特烈港市政府官網')
osmp('office', '拉芬斯堡市政廳：登記地址', 'Rathaus Ravensburg', 47.78156, 9.61407, '住在拉芬斯堡的人在這裡的 Bürgeramt 登記地址。' + REG, addr='Marienplatz 26, 88212 Ravensburg', hours='週一、週二 08:00–16:00\n週三、週五 08:00–12:00\n週四 08:00–17:30', tel='+49751821480', src='拉芬斯堡市政府公報')
own('office', '拉芬斯堡外國人事務處：辦居留', 'Ausländerbehörde, Neues Rathaus', 47.77855, 9.61266, '只受理住在拉芬斯堡市區的人，要先預約才能去。', 'Seestraße 9, 88214 Ravensburg', tel='+49751822222', src='拉芬斯堡市政府官網')
own('office', '郡政府移民處：住在拉芬斯堡市區以外的人', 'Landratsamt Ravensburg, Amt für Migration und Integration', 47.7927, 9.61935, '住在附近小鎮的人在這裡辦居留。住拉芬斯堡市區的人去新市政廳，住魏恩加滕的人先問魏恩加滕市府。', 'Schützenstraße 69, 88212 Ravensburg', tel='+49751859830', src='拉芬斯堡市政府官網')
osmp('office', '魏恩加滕市府辦公樓：登記地址', 'Amtshaus', 47.80775, 9.64199, '住在魏恩加滕的人在這裡登記地址，外國人業務也在這棟，週五不受理。先打電話或上網預約。' + REG, hours='', tel='+49751405720', src='魏恩加滕市政府公報、buergerservice.info')
BANK = '開戶通常要先預約，帶護照和登記地址後拿到的證明（Meldebescheinigung）。'
osmp('office', '儲蓄銀行 Sparkasse（拉芬斯堡主廣場）', 'Kreissparkasse Ravensburg', 47.78196, 9.61375, BANK)
osmp('office', '人民銀行 Volksbank（拉芬斯堡主廣場）', 'Volksbank', 47.78259, 9.61374, BANK)
osmp('office', '郵局 DHL（拉芬斯堡 Feneberg 同棟）', 'DHL', 47.78057, 9.61721, '寄包裹、領包裹。領的時候帶護照和通知單。')
own('office', 'DHL 自助包裹櫃（拉芬斯堡車站）', 'DHL Packstation', 47.78481, 9.60667, '要先註冊 DHL 帳號才能用來收包裹。')
osmp('office', '拉芬斯堡海關', 'Zollamt Ravensburg', 47.78658, 9.60866, '從台灣寄來的包裹有可能被海關留下，會寄通知信。看信上寫去哪裡領，帶信和購買證明。')
INS = '在德國讀書註冊需要符合規定的健康保險，先問學校國際處要哪一種。'
osmp('office', '健保 AOK 服務處（拉芬斯堡）', 'AOK-Kundencenter', 47.78471, 9.60731, INS)
osmp('office', '健保 SBK 服務處（拉芬斯堡）', 'SBK - Krankenkasse', 47.78371, 9.60697, INS)
SIM = '可以買預付卡（Prepaid），要帶護照驗證身分。'
osmp('office', '電信 O2 門市（拉芬斯堡）', 'O2', 47.78243, 9.61306, SIM)
osmp('office', '電信 Vodafone 門市（拉芬斯堡）', 'Vodafone', 47.78266, 9.61311, SIM)
own('office', '郡政府外國人事務處：住在腓特烈港以外的人', 'Landratsamt Bodenseekreis, Ausländerbehörde', 47.65725, 9.45381, '住在湖區其他小鎮的人在這裡辦居留。住腓特烈港和 Immenstaad 的人去市政廳。這裡的地址是 2023 年公告上的，去之前先打電話確認。', 'Albrechtstraße 75, 88045 Friedrichshafen', tel='+4975412040', src='波登湖郡政府官網')
osmp('office', '腓特烈港遊客中心（車站旁）', 'Tourist-Information', 47.65219, 9.47403, '可以拿地圖、問渡輪和活動。', hours='每季不同，平日大約 09:00–17:00')
osmp('office', '儲蓄銀行 Sparkasse（腓特烈港總行）', 'Sparkasse Bodensee Hauptstelle', 47.65388, 9.47585, BANK)
osmp('office', '儲蓄銀行 Sparkasse（腓特烈港校區附近）', 'Sparkasse', 47.6646, 9.43275, '開門時間很短，要辦事去總行比較方便。')
osmp('office', '人民銀行 Volksbank（腓特烈港）', 'Volksbank Bodensee-Oberschwaben - HS Friedrichshafen', 47.65688, 9.48251, BANK)
osmp('office', '郵局和 Postbank（腓特烈港車站旁）', 'Deutsche Post', 47.65237, 9.47271, '寄包裹、領包裹。領的時候帶護照和通知單。')
own('office', 'DHL 自助包裹櫃（腓特烈港校區附近）', 'DHL Packstation', 47.66269, 9.43341, '在 Kaufland 旁邊。要先註冊 DHL 帳號才能用來收包裹。', hours='全天')
osmp('office', '健保 TK 服務處（腓特烈港）', 'Techniker Krankenkasse', 47.65184, 9.48036, INS)
osmp('office', '健保 AOK 服務處（腓特烈港）', 'AOK', 47.65451, 9.47745, INS)
osmp('office', '健保 DAK 服務處（腓特烈港）', 'DAK', 47.65226, 9.47243, INS)
osmp('office', '電信 Telekom 門市（腓特烈港市區）', 'Telekom Shop', 47.65023, 9.481, SIM)
osmp('office', '電信 Vodafone 門市（腓特烈港市區）', 'Vodafone Fachhandel - Store', 47.65171, 9.47972, SIM)
osmp('office', '電信 O2 門市（腓特烈港）', 'O2', 47.65767, 9.48167, SIM)

osmp('see', '齊柏林博物館', 'Zeppelin Museum', 47.65079, 9.48315, '看飛船興登堡號的客艙復原。')
osmp('see', '防波堤觀景塔', 'Aussichtsplattform Moleturm', 47.64862, 9.48207, '爬上去看湖和對岸的阿爾卑斯山，天氣好的時候最清楚。')
osmp('see', '多尼爾航空博物館', 'Dornier-Museum', 47.67047, 9.51727, '就在機場旁邊。')
osmp('see', '宮殿教堂', 'Schlosskirche', 47.65003, 9.46496, '兩座洋蔥頂塔樓，是腓特烈港的地標。11 月到 3 月裡面不開放，外面隨時能看。')
own('see', '湖濱步道（腓特烈港）', 'Uferpromenade', 47.65023, 9.47719, '沿著湖邊走，天氣好時對岸就是阿爾卑斯山，隨時都能去。')
osmp('see', '腓特烈港城堡', 'Schloss Friedrichshafen', 47.64982, 9.46491, '在宮殿教堂旁邊。城堡是私人住所，不開放參觀，只能從外面看。')
osmp('see', '市區公園（腓特烈港）', 'Stadtgarten', 47.65109, 9.47385, '車站走到湖邊會經過的公園。')
osmp('see', '聖尼古拉教堂（腓特烈港）', 'St. Nikolaus', 47.65022, 9.47966, '老城中心的教堂，就在市政廳旁邊。')
osmp('see', '每週市集（腓特烈港市政廳前）', 'Wochenmarkt', 47.65001, 9.48, '買蔬菜、麵包、起司的露天市集。遇到國定假日不擺。')
osmp('see', '邁巴赫展示館', 'Maybach Schaudepot', 47.64984, 9.48071, '看邁巴赫的引擎和老車，這個牌子就是從腓特烈港起家的。')
osmp('see', '學校博物館', 'Schulmuseum', 47.65217, 9.46914, '重現以前的教室和上課情形。冬天只開下午。')
osmp('see', '齊柏林村展示屋', 'Schauhaus im Zeppelindorf', 47.66677, 9.47886, '當年蓋給飛船公司員工住的社區。展示屋冬天不開，社區外面隨時能走走。')
own('see', '齊柏林飛船機庫', 'Zeppelin NT', 47.67505, 9.50771, '現在還在飛的飛船從這裡起飛，在機場北邊。飛行有季節性，冬天可能看不到，參觀要先預約。')
osmp('see', '機場觀景露台', 'Besucherterrasse Bodensee-Airport', 47.67308, 9.52339, '看飛機起降，也適合等人接機的時候去。')
osmp('see', '腓特烈港藝術協會', 'Kunstverein', 47.65094, 9.48269, '小型當代藝術展覽，在齊柏林博物館附近。')
osmp('see', '齊柏林伯爵會館', 'Graf-Zeppelin-Haus', 47.65087, 9.46908, '音樂會和表演的場地，就在湖邊，節目要上網查。')
osmp('see', '埃里斯基希濕地', 'Eriskircher Ried', 47.63085, 9.51488, '湖邊的自然保護區，可以賞鳥，5 月底到 6 月有大片野生鳶尾花。只能走在步道上。')
osmp('see', '室內游泳池 Sportbad', 'Sportbad', 47.66432, 9.48006, '冬天也能去的室內泳池。', hours='冬季：週日到週四 09:00–21:00\n週五、週六 09:00–22:00')
osmp('see', '腓特烈港湖邊浴場', 'Strandbad Friedrichshafen', 47.65289, 9.45729, '夏天下湖游泳的地方，冬天不開。', hours='5 月 15 日到 9 月 15 日 09:00–20:00')
osmp('see', '電影院 Cineplex', 'Cineplex Friedrichshafen', 47.66487, 9.48218, '電影多半是德語配音，想聽原音要找標示 OV 的場次。', hours='')
osmp('see', '蒙福特城堡', 'Schloss Montfort', 47.5971, 9.53623, '朗根阿根湖邊的摩爾風格小城堡。')
own('see', '林道港口', 'Hafen Lindau', 47.54442, 9.68351, '港口入口有石獅子和燈塔，旁邊是舊燈塔 Mangturm。')
osmp('see', '梅爾斯堡古堡', 'Burg Meersburg', 47.69386, 9.27067, '湖邊山坡上的中世紀城堡。', hours='11 月到 2 月 10:00–18:00\n3 月到 10 月 09:00–18:30')
osmp('see', '史前湖上木屋博物館', 'Pfahlbaumuseum Unteruhldingen', 47.72611, 9.22825, '蓋在水上的史前木屋，湖區的木樁遺址是世界遺產。冬天開放時間不一樣，去之前先查。', hours='每季不同，12 月到 2 月平日主要接待預約團體')
own('see', '邁瑙島', 'Insel Mainau', 47.70505, 9.19700, '湖上的花島，春天到秋天最漂亮。要買門票。')
osmp('see', '康士坦茲港口女神像', 'Imperia', 47.66075, 9.18111, '會慢慢旋轉的雕像，在康士坦茲港口。')
osmp('see', '麵粉袋塔', 'Mehlsack', 47.77935, 9.61555, '拉芬斯堡的白色高塔，也是這座城市的地標。能上塔的日子很少，想上去先問遊客中心。')
own('see', '主廣場（拉芬斯堡）', 'Marienplatz', 47.78180, 9.61340, '老城中心的長廣場，逛街、吃飯、搭公車都在這一帶。')
osmp('see', '拉芬斯堡遊客中心', 'Tourist Information', 47.78186, 9.61322, '可以拿地圖、問高塔開放時間和市區導覽。')
osmp('see', 'Blaserturm 鐘塔', 'Blaserturm', 47.7821, 9.6137, '主廣場旁 51 公尺高的塔，上去可以看整個老城。冬天不開放。', hours='約 4 月到 9 月 11:00–16:00', src='拉芬斯堡市政府官網、OpenStreetMap')
osmp('see', '法伊茨堡觀景台', 'Aussichtspunkt Veitsburg', 47.77831, 9.61641, '老城旁的小山丘，從上面看得到麵粉袋塔和整片屋頂。從老城走上去，坡有點陡。')
osmp('see', '胡姆皮斯老宅博物館', 'Museum Humpis-Quartier', 47.78048, 9.61574, '保存完整的中世紀商人住宅群，看以前的人怎麼生活。', hours='週二、週三、週五到週日 11:00–18:00\n週四 11:00–20:00')
osmp('see', '拉芬斯堡美術館', 'Kunstmuseum Ravensburg', 47.78016, 9.61496, '現代與當代藝術。')
osmp('see', 'Ravensburger 桌遊拼圖博物館', 'Museum Ravensburger', 47.78027, 9.61538, '桌遊和拼圖品牌 Ravensburger 就是這座城市的公司，館內可以玩遊戲。')
osmp('see', '拉芬斯堡經濟博物館', 'Wirtschaftsmuseum Ravensburg', 47.78044, 9.61529)
osmp('see', '聖母教堂（拉芬斯堡）', 'Liebfrauenkirche', 47.78298, 9.61499, '老城北邊的教堂，旁邊就是 Frauentor 城門。')
osmp('see', '上城門（拉芬斯堡）', 'Obertor', 47.77952, 9.61659, '老城東南角的舊城門，走上法伊茨堡會經過附近。')
osmp('see', '綠塔（拉芬斯堡）', 'Grüner Turm', 47.78385, 9.61463, '屋頂鋪綠色瓦片的舊城塔。')
osmp('see', 'Ravensburger 遊樂園', 'Ravensburger Spieleland', 47.71207, 9.59583, '在拉芬斯堡和腓特烈港中間的主題樂園。季節性開放，冬天多半休園，去之前先查。')
osmp('see', 'Flappach 湖邊浴場', 'Strandbad Flappach', 47.75057, 9.6302, '夏天游泳的小湖，在拉芬斯堡南邊。')
own('see', '福音市教堂（拉芬斯堡）', 'Evangelische Stadtkirche', 47.78045, 9.61298, '綠色尖頂鐘塔的教堂，就在主廣場邊。原本是加爾默羅修道院的教堂，1349 年祝聖。')
own('see', 'Kornhaus 老穀倉（拉芬斯堡）', 'Kornhaus', 47.78079, 9.61392, '主廣場旁的老穀倉，原本是市立圖書館。整修中，圖書館暫時搬到 Bachstraße 57。')
own('see', '林道燈塔', 'Neuer Leuchtturm Lindau', 47.54292, 9.68359, '港口入口的燈塔，1856 年啟用。3 月到 10 月才能上去，冬天只能看外觀。')
osmp('see', '聖馬丁大教堂', 'Basilika St. Martin', 47.8092, 9.64461, '魏恩加滕的大型巴洛克教堂。')
own('see', '普芬德山（奧地利）', 'Pfänder', 47.5075, 9.7797, '在布雷根茨搭纜車上山，能一次看到整座湖。')
own('school', '學生宿舍 Tettnanger Straße（拉芬斯堡）', 'Wohnanlage Tettnanger Straße', 47.76480, 9.60752, '12 棟排屋，在市區南邊。Seezeit 官網寫這一處已經不再由它出租，收到這個地址的話，先問國際處房東是誰、找誰拿鑰匙。國際處會替交換生保留學生宿舍的房間，但不一定是這一處，以國際處給的地址為準。', 'Tettnanger Straße 130–136/2, 88214 Ravensburg', src='DAAD 宿舍資料')
own('school', '學生宿舍 Weingartshof（拉芬斯堡）', 'Wohnanlage Weingartshof', 47.75745, 9.60304, 'Seezeit 經營的學生宿舍，在市區南邊，最近的公車站是 Weinberg。國際處會替交換生保留學生宿舍的房間，但不一定是這一處，以國際處給的地址為準。', 'Saumweg 8+10, 88214 Ravensburg', src='DAAD 宿舍資料')
own('school', '學生宿舍 Lazarettstraße（魏恩加滕）', 'Wohnanlage Lazarettstraße', 47.81046, 9.64884, 'Seezeit 經營的學生宿舍，在魏恩加滕，到拉芬斯堡上課要搭公車。國際處會替交換生保留學生宿舍的房間，但不一定是這一處，以國際處給的地址為準。', 'Lazarettstraße 2–8, 88250 Weingarten', src='Seezeit 官網')
own('school', '學生宿舍 Fallenbrunnen（腓特烈港）', 'Wohnanlage Fallenbrunnen', 47.66726, 9.44359, 'Seezeit 經營的學生宿舍，在腓特烈港的工程校區旁邊，到拉芬斯堡上課要先搭火車。國際處會替交換生保留學生宿舍的房間，但不一定是這一處，以國際處給的地址為準。', 'Fallenbrunnen 19, 88045 Friedrichshafen', src='Seezeit 官網')

# ---------- 2026-12-26 新增：商場、冬衣、咖啡甜點、一小時內景點與車站（都對過官網） ----------
N = '官網'
def add(cat, zh, de, lat, lon, note, addr='', hours='', tel='', ok=N, **kw): own(cat, zh, de, lat, lon, note, addr, hours, tel, ok); P[-1].update(ok=ok, **kw)
add('shop', 'Gänsbühl 購物中心（拉芬斯堡）', 'Gänsbühl Center', 47.78038, 9.61693, '老城旁的三層室內商場，有 H&M、Media Markt（電器）、Rossmann（藥妝）、Feneberg（超市）、Schmid（鞋子和運動用品）和 DHL。週日不開。', 'Gänsbühl 2, 88212 Ravensburg', '多數店 週一到週六 10:00–19:00\nFeneberg 週一到週六 08:00–20:00\nRossmann 週一到週六 09:00–20:00', '+4975135445486')
add('shop', 'Bodensee Center 購物中心（腓特烈港）', 'Bodensee Center', 47.66523, 9.4849, '腓特烈港東北邊的室內商場，裡面有賣冬衣和運動用品的 Intersport Locher。週日不開。', 'Ailinger Straße 109, 88046 Friedrichshafen', '週一到週六 09:00–20:00')
add('shop', 'LAGO 購物中心（康士坦茲）', 'LAGO Shopping-Center', 47.65676, 9.17615, '康士坦茲車站旁的大型室內商場。週日商店不開，部分餐廳照常營業。', 'Bodanstraße 1, 78462 Konstanz', '週一到週五 10:00–20:00\n週六 09:30–20:00\nALDI 和 dm 週一到週六 08:00–20:00')
add('shop', 'Lindaupark 購物中心（林道）', 'Lindaupark', 47.55397, 9.70302, '在林道羅伊廷車站附近的室內商場，不在島上。週日不開。', 'Kemptener Straße 1, 88131 Lindau', '商場 週一到週六 08:30–20:00\n多數店 10:00–19:00', '+498382277560')
add('shop', 'H&M（拉芬斯堡 Gänsbühl 商場內）', 'H&M', 47.78050, 9.61680, '平價外套、毛衣、手套和帽子。', 'Gänsbühl 2, 88212 Ravensburg', '週一到週六 10:00–19:00', ok='Gänsbühl 商場官網', wear=1)
add('shop', 'Schmid 鞋子和運動用品（拉芬斯堡 Gänsbühl 商場內）', 'Schmid Schuhe Mode Sport', 47.78042, 9.61699, '買防水、止滑的冬靴。鞋底要有深紋路，平底球鞋在雪地上很滑。', 'Gänsbühl 2, 88212 Ravensburg', '週一到週六 10:00–19:00', ok='Gänsbühl 商場官網', wear=1)
add('shop', 'Reischmann 運動用品（拉芬斯堡）', 'Sport Reischmann', 47.78136, 9.61025, '當地的大型服飾和運動用品店，有厚外套、滑雪衣和登山鞋。', 'Bachstraße 52, 88214 Ravensburg', '週一到週五 10:00–18:30\n週六 10:00–18:00', wear=1)
add('shop', 'Intersport Locher（腓特烈港 Bodensee Center 內）', 'Intersport Locher', 47.6652, 9.48561, '運動用品店，有防水外套、手套和冬靴。', 'Ailinger Straße 109, 88046 Friedrichshafen', '週一到週六 09:30–19:00', '+4975412899540', wear=1)
add('shop', 'C&A（腓特烈港市區）', 'C&A', 47.65132, 9.48166, '平價外套、毛衣和保暖內衣。', 'Buchhornplatz 10, 88045 Friedrichshafen', '週一到週六 09:30–19:00', '+49754128940', wear=1)
for a in [('Pano 咖啡麵包店（拉芬斯堡）', 'Pano', 47.78145, 9.61213, '早餐、三明治和蛋糕。週日也開。', 'Bachstraße 15, 88214 Ravensburg', '週一到週五 08:00–19:00\n週六 07:30–19:00\n週日 09:00–17:00', '+4975137067829'),
 ('Café Reck 咖啡館（拉芬斯堡）', 'Café Reck', 47.78288, 9.61413, '聖母教堂附近的咖啡館。官網寫 1 月 6 日國定假日也開，09:00–17:00。', 'Kirchstraße 15, 88212 Ravensburg', '週一到週六 09:00–17:00\n週日 10:00–17:00', ''),
 ('Fiete & Frieda 蛋糕店（拉芬斯堡）', 'Fiete & Frieda', 47.78127, 9.61736, '自家烘焙的蛋糕，Gänsbühl 商場附近。週二公休。', 'Herrenstraße 43, 88212 Ravensburg', '週一、週三到週五 09:30–17:00\n週二休息\n週六 09:00–17:00\n週日 10:00–17:00', ''),
 ('Cafésito 咖啡烘焙（拉芬斯堡）', 'Cafésito', 47.78071, 9.61648, '自家烘豆的小咖啡館，可以買咖啡豆。', 'Roßbachstraße 17/1, 88212 Ravensburg', '週一、週二、週四、週五 09:00–17:30\n週三 09:00–14:30\n週六 09:00–16:30', ''),
 ('Charlie’s 咖啡館（拉芬斯堡）', 'Cafe Charlie’s', 47.7817, 9.61449, '離國際處很近，早上 8 點就開。', 'Marktstraße 7, 88212 Ravensburg', '週一到週五 08:00–18:00\n週六 07:30–13:00', ''),
 ('Clamore 冰淇淋咖啡館（拉芬斯堡主廣場）', 'Eiscafé Clamore', 47.78147, 9.61348, '有冰淇淋、咖啡和早餐，開到晚上，週日也開。', '', '每天 09:00–23:00', '+4975135912777'),
 ('Cafe Firenze（拉芬斯堡主廣場）', 'Cafe Firenze', 47.78256, 9.61309, '義式冰淇淋和簡餐，開到晚上，週日也開。', 'Marienplatz 47, 88212 Ravensburg', '週一到週五 08:30–23:00\n週六 08:30–24:00\n週日 10:00–23:00', '+4975195874361'),
 ('Ayọ 咖啡館（拉芬斯堡）', 'Ayọ', 47.78376, 9.61461, '主廣場北端的咖啡館，招牌是鬆餅。官網沒有列平常的營業時間，去之前先看一下。', 'Marienplatz 54–58, 88212 Ravensburg', '', '+4975195222685'),
 ('Weber & Weiss 巧克力和蛋糕（拉芬斯堡）', 'Weber & Weiss Pâtisserie', 47.78149, 9.61447, '波登湖區的老牌甜點店，巧克力適合當伴手禮。', 'Marktstraße 2, 88212 Ravensburg', '', ''),
 ('巧克力工坊（拉芬斯堡車站附近）', 'Schokoladen Manufaktur Ravensburg', 47.78301, 9.61208, '手工巧克力。官網寫 12 月 22 日起冬季休息，沒寫哪天恢復，去之前先打電話。', 'Eisenbahnstraße 12, 88212 Ravensburg', '', '+4975195860349'),
 ('Kambly 餅乾直營店（拉芬斯堡老城）', 'Fabrikverkauf Tekrum Kambly', 47.78115, 9.61121, '瑞士餅乾品牌 Kambly 的工廠直營店，適合買零食和伴手禮。', 'Bachstraße 31, 88214 Ravensburg', '', '+497513760'),
 ('LOFT 早午餐（腓特烈港車站附近）', 'LOFT coffee & more', 47.65274, 9.47941, '早午餐和咖啡，每天都開。', 'Möttelistraße 2, 88045 Friedrichshafen', '每天 09:30–17:00', ''),
 ('Gessler 1862 書店咖啡（腓特烈港車站旁）', 'Café Gessler 1862', 47.65207, 9.4754, '書店裡的咖啡館。2027 年 1 月 11 日前休息。', 'Friedrichstraße 53, 88045 Friedrichshafen', '（2027 年 1 月 11 日前休息）\n週二到週四 10:00–18:00\n週五 10:00–21:00\n週六 10:00–14:00', '+497541700662'),
 ('Weber & Weiss 甜點店（腓特烈港車站旁）', 'Weber & Weiss Konditorei', 47.65426, 9.47695, '蛋糕和手工巧克力，本店就在腓特烈港。', 'Charlottenstraße 11, 88045 Friedrichshafen', '', '+49754121771'),
 ('Italia 冰淇淋咖啡館（腓特烈港湖邊）', 'Eiscafé Italia', 47.64925, 9.47985, '湖邊的冰淇淋咖啡館。', 'Seestraße 10, 88045 Friedrichshafen', '週二到週日 09:30 起\n週一休息', '+49754124451')]: add('eat', *a)
add('see', '巴特瓦爾德塞溫泉', 'Waldsee-Therme', 47.91567, 9.76187, '冬天泡溫泉的好選擇。拉芬斯堡車站搭 S30 公車，每小時一班，約 25 分鐘。帶泳衣和毛巾。', 'Badstraße 16, 88339 Bad Waldsee', '每天 09:00–22:00\n最後入場 21:00', '+497524941221')
add('see', '施瓦本溫泉（奧倫多夫）', 'Schwaben-Therme', 47.95665, 9.63739, '有大泳池和多種三溫暖。拉芬斯堡搭火車到奧倫多夫約 12 分鐘。德國的三溫暖區通常要全裸，不習慣就只買泳池票。', 'Ebisweilerstraße 5, 88326 Aulendorf', '泳池 每天 10:30–21:00', '+4975259350')
add('see', '康士坦茲湖邊溫泉', 'Bodensee-Therme Konstanz', 47.66454, 9.20895, '就在湖邊的溫泉，看得到湖。', 'Zur Therme 2, 78464 Konstanz', '溫泉 每天 09:00–22:00\n三溫暖 每天 10:00–22:00')
add('see', '卡瓦岑博物館（林道）', 'Cavazzen Museum', 47.54718, 9.6866, '林道島上的巴洛克老屋博物館，一樓有咖啡館，可以進去取暖。', 'Marktplatz 6, 88131 Lindau', '週二到週日 11:00–17:00')
add('see', '百水藝術館（林道）', 'Kunstforum Hundertwasser', 47.5457, 9.68115, '展出奧地利藝術家百水的作品。目前的展覽到 2027 年 1 月 10 日為止，之後先查官網。', 'Maximilianstraße 52, 88131 Lindau', '到 2027 年 1 月 10 日 每天 10:00–18:00')
add('see', '沃爾夫埃格汽車博物館', 'Automuseum Wolfegg', 47.8218, 9.79371, '老爺車收藏。冬天平日要先預約。學生票 7.50 歐元。', 'Fritz-B.-Busch-Weg 1, 88364 Wolfegg', '11 月到 3 月 週末、國定假日 11:00–17:00\n4 月起 每天 11:00–18:00')
add('see', '瓦爾德堡城堡', 'Schloss Waldburg', 47.75898, 9.71203, '山丘上的中世紀城堡，看得到阿爾卑斯山。冬天不開，3 月中才開門。拉芬斯堡車站搭 R35 公車約 20 分鐘。', '88289 Waldburg', '3 月中到 11 月初 10:00–18:00\n週一休息')
add('see', '泰特南新城堡', 'Neues Schloss Tettnang', 47.66985, 9.58488, '華麗的巴洛克城堡，要跟導覽才能進去。11 月到 3 月售票處不開，冬天要參觀先查官網的導覽時間。拉芬斯堡車站搭 900 公車約 25 分鐘。', 'Montfortplatz 1, 88069 Tettnang', '4 月到 10 月 週二到週日 11:00–17:00')
add('see', '啤酒花博物館（泰特南）', 'Hopfengut No20', 47.69001, 9.61602, '啤酒花農場，有博物館、餐廳和商店。冬天博物館只有週日 14:00 的導覽，餐廳照常開。', 'Hopfengut 20, 88069 Tettnang', '商店 週二到週日 10:30–17:00\n餐廳 週二到週六 12:00–23:00、週日 12:00–17:00', '+497542952206')
add('see', '屈恩巴赫農村博物館', 'Museumsdorf Kürnbach', 47.9922, 9.6765, '保存老農舍的戶外博物館，冬天不開。', 'Am Museumsdorf 1, 88427 Bad Schussenried', '2027 年 3 月 21 日到 11 月 7 日 每天 10:00–18:00', '+497351526790')
add('see', '比伯拉赫博物館', 'Museum Biberach', 48.09805, 9.79025, '比伯拉赫老城的博物館，有藝術、歷史和自然展區。拉芬斯堡搭火車約 30 分鐘。', 'Museumstraße 6, 88400 Biberach', '週二、週三、週五到週日 11:00–18:00\n週四 11:00–20:00', '+49735151331')
add('see', '烏爾姆大教堂', 'Ulmer Münster', 48.39850, 9.99250, '有世界數一數二高的教堂尖塔。目前可以爬 560 階到 102 公尺高的平台，結冰時關閉。學生可以問優惠票。拉芬斯堡搭火車約 55 分鐘。', 'Münsterplatz, 89073 Ulm', '教堂 10 月中到 3 月 10:00–17:00\n登塔 10 月中到 3 月 10:00–16:00', off=1)
# 校區 800 公尺內學生用得到的店（2026-12-26 從 OpenStreetMap 挑，官網對過的有 ok 和 url）；要改就改 shops.json。La Strada 登記的 pizza-lastrada.de 會轉到別的網站，不要放
for q in json.loads((here / 'shops.json').read_text(encoding='utf-8')):
    q = dict(q); s, _ = q.pop('s'), q.pop('url'); own(**q); P[-1].update(ok=q['ok'], s=s, near=1, d='2026-12-26')
DBT = '德鐵官方車站時刻表'
add('move', 'GINN 旅館（拉芬斯堡車站旁）', 'GINN City & Lounge Ravensburg', 47.7838, 9.60658, '就在火車站旁邊。太晚到、進不去宿舍，或家人來訪時可以住。先打電話問有沒有房間和多晚能入住。', 'Eisenbahnstraße 57, 88212 Ravensburg', '', '+4975176876100', ok='旅館官網')
add('move', '公廁（拉芬斯堡車站第 1 月台）', 'Öffentliche Toilette, Bahnhof Gleis 1', 47.78484, 9.60671, '在車站第 1 月台旁。', 'Bahnhofplatz 7/1, 88214 Ravensburg', '每天 05:00–00:15', '', ok='拉芬斯堡市政府官網')
add('move', '公廁（主廣場地下停車場）', 'Öffentliche Toilette, Marienplatztiefgarage', 47.77991, 9.61342, '在主廣場地下停車場裡，離商學院校區很近。', 'Marienplatz 2/1, 88212 Ravensburg', '每天 06:00–22:00', '', ok='拉芬斯堡市政府官網')
add('move', '奧倫多夫車站', 'Aulendorf', 47.95288, 9.6439, '拉芬斯堡往北的轉車站。往基斯勒格的鐵路停駛到 2027 年 3 月 30 日，要改搭公車。', ok=DBT + '、bodo 官網', go=['往拉芬斯堡：每小時約 3 班，約 12 分鐘'])
add('move', '比伯拉赫車站', 'Biberach (Riß)', 48.10193, 9.79311, '', ok=DBT, go=['往拉芬斯堡：RE 3、RE 5 每小時約 2 班，約 30 分鐘'])
add('move', '巴特瓦爾德塞車站', 'Bad Waldsee', 47.92501, 9.75208, '去溫泉和老城在這裡下車。', ok='bodo 2027 年時刻表', go=['S30 公車往拉芬斯堡（4 號站牌）：每小時一班，約 25 分鐘，週日也有。末班 22:40（2027 年 1 月查到的）'])
add('move', '旺根車站', 'Wangen (Allgäu)', 47.68918, 9.83059, '', ok='bodo 2027 年時刻表', go=['S40 公車往拉芬斯堡（6 號站牌）：每小時一班，約 40 分鐘，週日也有。末班 00:01（2027 年 1 月查到的）'])
T = json.loads((here / 'trips.json').read_text(encoding='utf-8'))
add('move', '烏爾姆中央車站', 'Ulm Hauptbahnhof', 48.39942, 9.9826, '往慕尼黑、斯圖加特和法蘭克福的長途火車在這裡轉。', ok=DBT, off=1, go=['往拉芬斯堡：RE 3、RE 5 每小時約 2 班，約 55 分鐘', '往拉芬斯堡的末班：00:18，01:12 到（2027 年 1 月查到的）'], s='轉車和機場', web=T['web']['db'], sec=[['在這裡轉車', ['在這裡轉往慕尼黑、奧格斯堡、斯圖加特、曼海姆、法蘭克福、科隆、梅明根和肯普滕', '車站有置物櫃和廁所。這張卡的設施是看德國鐵路車站官網（2027 年 1 月）', '錯過車：先打開 DB Navigator 查下一班，或到車站的 DB Information 問。票有綁車次的話，問清楚能不能直接搭下一班再上車']]])
add('move', 'Hirschgraben 公車站（離拉芬斯堡校區最近）', 'Ravensburg, Hirschgraben', 47.77973, 9.61278, '走到商學院校區約 2 分鐘。', ok='bodo 2027 年時刻表', go=['3 號往車站：週一到週六約每 15 分鐘一班，約 5 分鐘；週日每小時一班', '3 號往宿舍：Weingartshof 站約 10 分鐘，再一站 Weinberg（Weingartshof 宿舍）約 11 分鐘。平日上下班和放學時間約每 15 分鐘一班，其他時候約每 30 分鐘；週六約每 15 分鐘；週日每小時一班'])
add('move', 'Weingartshof 公車站（Tettnanger Straße 宿舍旁）', 'Ravensburg, Weingartshof', 47.76265, 9.60568, '離 Tettnanger Straße 宿舍最近的站。站名雖然叫 Weingartshof，住 Weingartshof 宿舍要在下一站 Weinberg 下車。', ok='bodo 2027 年時刻表', go=['3 號往校區 Hirschgraben 站，約 10 分鐘：平日上下班和放學時間約每 15 分鐘一班，其他時候約每 30 分鐘；週六約每 15 分鐘；週日每小時一班', '從車站回來的末班（3 號，6 號站牌）：週一到週四 01:30，週五、週六 03:30，週日 00:30。23:23 之後約每小時一班（2027 年 1 月查到的）', '晚上 8 點後班次變少'])
# 2027-01-01 新增：去其他城市和機場。車程是 Transitous 公開時刻資料查的單日班次，巴士和機場對過官網；不寫票價和鐘點
ABROAD = '出國前先看（證件、上網、錢）'
# 城市景點：[中文, 當地名, 理由, 官網, 1=打開看過 2=網站擋自動檢查 0=打不開或查不到]
SEE = json.loads((here / 'sights.json').read_text(encoding='utf-8'))
sight = lambda z, d, w, u, k: [f'{z}（{d}）：{w}', u, '官網' if k == 1 else '官網（沒能確認內容）'] if k else f'{z}（{d}）：{w}。官網打不開或查不到'
for zh, de, lat, lon, note, how, tick, web, s, ex in T['cities']:
    far = '（' in zh and '（轉車）' not in zh; src = {'bus': 'FlixBus 官網和', 'fmm': '梅明根機場官網和', 'uk': '英國政府官網和'}.get(web, '') + ('德國鐵路車站官網和' if ex and '德國鐵路車站官網' in ''.join(ex) else '') + '公開時刻表'
    add('move', '去' + zh, de, lat, lon, note, ok=src, d='2027-01-01', off=1, s=s, web=T['web'][web], see=[ABROAD] if far else [],
        sec=[['怎麼去', how + ['車程是 ' + T['how'] + '，假日和施工時會不一樣。出發前到官網查班次和票價']], ['車票', tick]] + ([['去看什麼', [sight(*x) for x in SEE[zh]] + ['要不要預約、哪天休館，去之前看官網']]] if zh in SEE else []) + ([['在這裡轉車', ex]] if ex else []))
add('move', ABROAD, 'Reisen ins Ausland', 47.78495, 9.60672, '去其他國家之前看一次。', ok='柏林移民局、瑞士移民署、歐盟和 FlixBus 官網', d='2027-01-01', off=1, info=1, s='鄰國', web=T['web']['bus'], sec=[
 ['證件', ['帶護照正本和德國的長期簽證或居留卡正本，兩樣都要在有效期內。照片或影本不能代替', '拿德國長期簽證或居留卡，可以去其他申根國家，每 180 天最多 90 天。這張地圖寫到的國家除了英國都是申根國家', '英國不是申根國家，入境規定另外查，看「去倫敦」那張卡', '申根國家之間有時也會查證件，火車和巴士上都可能遇到']],
 ['上網', ['歐盟國家和列支敦斯登：德國門號通常可以照國內方案上網，出發前看一下自己方案的漫遊流量', '瑞士和英國不在歐盟的漫遊規定裡，流量可能很貴。先查自己的方案，沒有包含就關掉數據漫遊', '腓特烈港、康士坦茲這些靠湖的地方，手機可能會自己連到瑞士的訊號']],
 ['錢', ['用歐元：法國、奧地利、義大利、荷蘭、比利時、西班牙、斯洛伐克', '不用歐元：瑞士和列支敦斯登（瑞士法郎）、捷克（克朗）、波蘭（茲羅提）、匈牙利（福林）、英國（英鎊）', '刷卡時如果問要用歐元還是當地貨幣，選當地貨幣']],
 ['看病', ['德國法定健保卡背面就是歐洲健保卡（EHIC），在歐盟國家和瑞士看急診用得到', '它不包含私人診所和送回國的費用，不能代替旅遊保險', '歐盟國家和瑞士的緊急電話都可以打 112']],
 ['巴士', ['拉芬斯堡的 FlixBus 站牌在火車站西側的 Escher-Wyss-Straße（地址 Am alten Gaswerk），跟市區公車站不同邊。以車票上寫的為準', 'FlixBus 直達：蘇黎世、布拉格、弗萊堡、慕尼黑、梅明根機場', '半夜到站的班次，先想好怎麼回宿舍']]])
# 2027-01-01 新增：給住 Weingartshof 宿舍的學生。班次照 bodo 3 號 2027 年時刻表（getLinePDF.php?line=bod:05003），路線線條在 way.json（OSM）
WB, WAY = 'Weinberg 公車站（Weingartshof 宿舍旁）', '從 Weingartshof 宿舍去商學院'
add('move', WB, 'Ravensburg, Weinberg', 47.75804, 9.60507, '離 Weingartshof 宿舍最近的站，走路約 3 分鐘。往市區在馬路對面（東側）等車，從市區回來在宿舍這一側（西側）下車。', ok='bodo 2027 年時刻表', see=[WAY], go=[
 '3 號往校區 Hirschgraben 站，約 13 分鐘；到車站約 19 分鐘',
 '平日：05:16 開始，上下班和放學時間每 15 分鐘一班，其他時候每 30 分鐘，末班 20:46',
 '週六：06:16 開始，08:16 到 20:46 每 15 分鐘一班',
 '週日、國定假日：08:31 到 20:31，每小時一班',
 '從車站回來的末班（6 號站牌）：週一到週四 01:30，週五、週六 03:30，週日 00:30（2027 年 1 月查到的）'])
LINE = json.loads((here / 'way.json').read_text(encoding='utf-8'))
def leg(m, k, sum, steps, when=()): return dict(line=LINE[m][k], sum=sum, steps=steps, **({'when': list(when)} if when else {}))
NIGHT = '回宿舍的末班（Hirschgraben 站，都過了午夜）：週一到週四 01:35，週五、週六 03:35，週日 00:35'
way = {
 'bus': {'to': leg('bus', 'to', '3 號公車，全程約 20 分鐘', [
   '沿 Saumweg 走到大路 Tettnanger Straße，過馬路到對面的 Weinberg 站，約 200 公尺。這裡沒查到斑馬線，車速限 50，看清楚再過。',
   '搭 3 號，往 Bahnhof 或 Hegaustraße 方向。',
   '約 13 分鐘，在 Hirschgraben 站下車。',
   '過 Seestraße，走進 Federburgstraße，校區就在前面，約 2 分鐘。'],
   ['平日 05:16 到 20:46：早上 08:46 以前、中午 12:46–14:16、下午 16:16–18:46 每 15 分鐘一班，其他時候每 30 分鐘',
    '週六 06:16 到 20:46：08:16 以後每 15 分鐘一班',
    '週日、國定假日 08:31 到 20:31：每小時一班',
    '更晚要進城：走約 16 分鐘到 Weißenau, Torplatz/ZfP 站。最晚幾班是 22:01、23:01、00:01、01:08']),
  'back': leg('bus', 'back', '3 號公車，全程約 20 分鐘', [
   '出校區走 Federburgstraße，過 Seestraße 到 Hirschgraben 站，約 2 分鐘。',
   '搭 3 號，往 Weißenau、Eschach 方向。有些班次只到 Weißenau，上車先問司機：Fährt der Bus bis Weinberg?（有到 Weinberg 嗎？）',
   '約 11 分鐘，在 Weinberg 站下車。Weingartshof 是前一站，別太早下車。',
   '下車就在宿舍這一側，走 Saumweg 約 3 分鐘到宿舍。'],
   ['平日：早上 08:07 以前、中午 12:07–13:37、下午 15:37–18:07 大約每 15 分鐘一班，其他時候每 30 分鐘',
    '週六 08:07 到 20:07：每 15 分鐘一班', '週日、國定假日：每小時一班',
    '平日和週六晚上：20:28 到 22:28 每 30 分鐘，之後 23:28、00:35', NIGHT])},
 'walk': {'to': leg('walk', 'to', '2.8 公里，約 40 分鐘，緩坡、沒有階梯', [
   '沿 Saumweg 走到大路 Tettnanger Straße，左轉，走靠宿舍這一側的人行道，約 540 公尺。',
   '大路開始往左彎的地方有斑馬線，過馬路，走進直走的小路。路名還是 Tettnanger Straße。',
   '沿 Tettnanger Straße 直走約 1.4 公里。兩側都有人行道，車速限 30，中間都不用轉彎。',
   '到 Goetheplatz（有藥局），直走接 Seestraße，約 640 公尺，中間有一個紅綠燈。',
   '右轉 Federburgstraße，校區就在前面。']),
  'back': leg('walk', 'back', '2.8 公里，約 40 分鐘，緩坡、沒有階梯', [
   '出校區走 Federburgstraße，到 Seestraße 左轉，直走約 640 公尺，中間有一個紅綠燈。',
   '到 Goetheplatz（有藥局），走左邊的 Tettnanger Straße，不要走右邊的 Hindenburgstraße。',
   '沿 Tettnanger Straße 直走約 1.4 公里，中間都不用轉彎。',
   '接上大路的地方有斑馬線，過馬路後左轉，走右側的人行道，約 540 公尺。',
   '右轉 Saumweg 就到宿舍。'])},
 'bike': {'to': leg('bike', 'to', '2.8 公里，約 13 分鐘', [
   '沿 Saumweg 騎到大路 Tettnanger Straße，左轉。前 500 公尺跟汽車同一條路，速限 50。',
   '大路往左彎的地方不要跟著彎，直走右邊的小路。路名還是 Tettnanger Straße，速限 30，約 1.4 公里。',
   '到 Goetheplatz，直走接 Seestraße，約 660 公尺。',
   '右轉 Federburgstraße，校區就在前面。']),
  'back': leg('bike', 'back', '2.8 公里，約 13 分鐘', [
   '出校區走 Federburgstraße，到 Seestraße 左轉，直走約 660 公尺。',
   '到 Goetheplatz，直走接 Tettnanger Straße，速限 30，約 1.4 公里。',
   '接上大路以後繼續往南，速限 50，約 500 公尺。',
   '右轉 Saumweg 就到宿舍。'])},
 'night': {'back': leg('walk', 'back', '末班車之後怎麼回宿舍', [
   NIGHT + '。從火車站上車再早 5 分鐘。',
   '錯過的話，早上第一班：平日 05:22，週六 06:37，週日和國定假日 07:34。',
   '叫計程車最省事，電話在下面的「車站計程車」。地址給司機看：Saumweg 8+10, 88214 Ravensburg。',
   '用走的約 40 分鐘，照地圖上的線走。最後 540 公尺（過了斑馬線以後）沒有登記路燈，開手機的手電筒。'])}}
add('move', WAY, 'Wohnanlage Weingartshof – DHBW Ravensburg', 47.75745, 9.60304, '上學路線：公車、走路、單車三種，斷網也能看。', ok='bodo 2027 年時刻表、OpenStreetMap', way=way, see=[WB, 'Hirschgraben 公車站（離拉芬斯堡校區最近）', '車站計程車（拉芬斯堡）'])
# 現有車站補上往哪裡、站牌、班距
STOP = '以站牌和官網為準。'
GO = {
 '拉芬斯堡車站': (DBT + '、德鐵 2027 施工計畫', ['往腓特烈港（3 號月台）：RE 5、RE 3、RB 91，每小時約 3 班，快車約 15 分鐘', '往奧倫多夫、比伯拉赫、烏爾姆（2 號月台）：RE 5、RE 3 每小時約 2 班，到烏爾姆約 55 分鐘', '往斯圖加特（2 號月台）：RE 5 每小時一班，約 2 小時', '往林道（3 號月台）：RE 3 約每 2 小時一班直達，其他時間到腓特烈港轉車', '注意：2027 年 5 月 14 日到 7 月 9 日，德鐵計畫在烏爾姆到腓特烈港施工，火車停駛。這段時間出門前一定要查']),
 '拉芬斯堡車站公車站': ('bodo 2027 年時刻表', ['3 號往校區 Hirschgraben 站（6 號站牌）：週一到週六約每 15 分鐘一班，週日每小時一班', '3 號往宿舍（6 號站牌）：Weingartshof 宿舍在 Weinberg 站下車，Tettnanger Straße 宿舍在 Weingartshof 站下車。平日上下班和放學時間約每 15 分鐘一班，其他時候約每 30 分鐘；週六約每 15 分鐘；週日每小時一班', '注意：Meersburger 橋預計 2027 年 3 月起再施工，1、4、R70、700、710 號會改道、換時刻表。三月後搭車前先查', '1 號往主廣場、西城（2 號站牌）：週一到週六每 15 分鐘一班，週日每 30 分鐘。末班週一到週四和週日 01:30，週五、週六 03:35', '1 號往魏恩加滕（1 號站牌）：班次相同，約 17 分鐘。末班週一到週四和週日 01:30，週五、週六 02:30', '4 號往白瑟瑙、上采爾（5 號站牌）：平日約每 30 分鐘一班，末班 19:19，週末不開', 'S30 往巴特瓦爾德塞（3 號站牌）：每小時一班，約 25 分鐘。回來的末班 22:40', 'S40 往旺根（7 號站牌）：每小時一班，約 40 分鐘。回來的末班 00:01', '900 往泰特南（9 號站牌）：每小時一班，約 25 分鐘。19:49 是到腓特烈港的最後一班，之後只到泰特南。從泰特南回來的末班 23:40', '700 往梅爾斯堡、康士坦茲（11 號站牌）：每小時一班，到康士坦茲約 1 小時 40 分鐘，中間會搭渡輪。從康士坦茲車站回來的末班：平日 22:43，週六、週日 23:43', 'R35 往瓦爾德堡（13 號站牌）：每小時一班，約 20 分鐘。回來的末班 23:08，週五、週六深夜到 02:09', '以上末班是 2027 年 1 月查到的，國定假日會改', '市區公車 2027 年 1 月 1 日換了公司和路線，網路上的舊時刻表不能用']),
 '主廣場公車站（拉芬斯堡）': ('bodo 2027 年時刻表', ['1 號往車站、魏恩加滕：週一到週六每 15 分鐘一班，週日每 30 分鐘', '1 號往西城：班次相同', '去校區走路就到，去宿舍要到 Hirschgraben 站搭 3 號']),
 'Frauentor 公車站（拉芬斯堡）': ('bodo 2027 年時刻表', ['1 號往車站、主廣場：週一到週六每 15 分鐘一班，週日每 30 分鐘', '1 號往魏恩加滕：班次相同']),
 '魏恩加滕公車總站': ('bodo 2027 年時刻表', ['1 號往拉芬斯堡車站、主廣場：週一到週六每 15 分鐘一班，週日每 30 分鐘，到車站約 17 分鐘。末班週一到週四和週日 01:06，週五、週六 03:21（2027 年 1 月查到的）']),
 '腓特烈港市區車站': (DBT + '、德鐵 2027 施工計畫', ['往拉芬斯堡、烏爾姆：RE 5（這裡的看板寫 RE 20）、RE 3 每小時約 2 班，RB 91 每小時約 1 班，到拉芬斯堡約 15 分鐘', '往拉芬斯堡的末班：00:19，00:41 到（2027 年 1 月查到的）', '往林道島：RB 93 每小時一班，約 35 分鐘', '往拉多夫采爾（康士坦茲轉車）：RB 31 每小時一班', '往布雷根茨：REX 1 約每 2 小時一班', '月台會變，看現場看板', '注意：2027 年 5 月 14 日到 7 月 9 日，德鐵計畫在烏爾姆到腓特烈港施工，火車停駛']),
 '市區車站公車總站（腓特烈港）': ('bodo 2027 年時刻表', ['12 號往校區 Hochschulen 站（3 號站牌）：每天每小時一班，約 11 分鐘，末班 22:33', '10 號往校區（3 號站牌）：平日每小時一班，約 10 分鐘，末班 18:43', '900 往泰特南、拉芬斯堡（6 號站牌）：每小時一班，末班 21:10', 'N4 夜間公車往校區 Hochschulen 站（3 號站牌）：只有週五、週六深夜，23:57、00:57、01:57、02:57', 'N3 夜間公車往拉芬斯堡（6 號站牌）：只有週五、週六深夜，01:00、02:00，約 50 分鐘。03:00 那班只到泰特南']),
 '港口車站公車站（腓特烈港）': ('bodo 2027 年時刻表', ['10 號往校區 Hochschulen 站（4 號站牌）：平日每小時一班，約 17 分鐘', '600 往梅爾斯堡、康士坦茲（8 號站牌）：每 1 到 2 小時一班，約 1 小時 15 分鐘。從康士坦茲車站回來的末班 20:18']),
 '腓特烈港校區公車站': ('bodo 2027 年時刻表', ['12 號往市區車站：每天每小時一班，約 11 分鐘，末班 23:05', '10 號往市區車站、港口車站：平日每小時一班']),
 '林道島車站': (DBT, ['往腓特烈港：RB 93 每小時一班，約 35 分鐘']),
}
# 地圖上優先顯示的地點，其餘放大或選分類才出現
KEY = '''DHBW 拉芬斯堡校區（商學）|DHBW 國際處|拉芬斯堡校區圖書館|DHBW 腓特烈港校區（工程）|拉芬斯堡車站|魏恩加滕車站|腓特烈港市區車站|腓特烈港港口車站|腓特烈港機場|林道島車站|康士坦茲車站|往瑞士的汽車渡輪|往康士坦茲的雙體快船|梅爾斯堡汽車渡輪|腓特烈港醫院|拉芬斯堡聖伊莉莎白醫院|拉芬斯堡市政廳：登記地址|拉芬斯堡外國人事務處：辦居留|腓特烈港市政廳：登記地址、辦居留|主廣場（拉芬斯堡）|麵粉袋塔|Blaserturm 鐘塔|宮殿教堂|防波堤觀景塔|齊柏林博物館|林道港口|梅爾斯堡古堡|邁瑙島|普芬德山（奧地利）|聖馬丁大教堂|華菱亞洲超市（拉芬斯堡）'''.split('|')
assert not (bad := set(KEY) - {p['zh'] for p in P}), bad
# 官網查證結果：有 ok 的才算已查證，其他欄位覆蓋上面的內容
V = json.loads((here / 'verified.json').read_text(encoding='utf-8'))
D = json.loads((here / 'dates.json').read_text(encoding='utf-8'))  # 重新確認過的卡片：名稱→日期；沒列的用 CHECKED
assert not (bad := set(V) - {p['zh'] for p in P}), bad
for p in P:
    v = dict(V.get(p['zh'], {})); p['ok'] = v.pop('ok', p.get('ok', '')); t = v.pop('t', None); p.update(v)
    # 沒查證的卡不放鐘點，只標「沒查到可靠來源」。t：1 是備註寫了時間出處、可以放；0 是卡片查證過但時間不是官方的，要藏
    if re.search(r'\d:\d\d|^未對過官網', p['hours']) and not (p['ok'] if t is None else t): p['hours'], p['nh'] = '', 1
assert not (bad := set(GO) - {p['zh'] for p in P}), bad
# 宿舍卡的分段說明（2027-01-01 對過 Seezeit 官網的 Weingartshof、FAQ、Kontakt 三頁）
DORM = next(p for p in P if p['zh'] == '學生宿舍 Weingartshof（拉芬斯堡）')
DORM.update(tel='+4975319782823', see=[WAY, WB, 'Kaufland（拉芬斯堡南邊）', 'NAR 超市（拉芬斯堡南邊）', 'Edeka Pfleghar 超市（拉芬斯堡 Oberhofen）', 'Norma（拉芬斯堡市區）', 'Action 平價雜貨（拉芬斯堡南邊）', 'Möbel Rundel 家具店（拉芬斯堡南邊）', 'Matratzen Concord 床墊和寢具（拉芬斯堡南邊）'], sec=[
 ['第一天要買', ['官網寫廚房沒有鍋具和餐具：鍋子、平底鍋、碗盤、刀叉、杯子', '官網只寫有床墊（90x220 公分）：枕頭、棉被、床單要自己準備', '衛生紙、洗碗精、洗衣精、垃圾袋', '德國插頭的延長線或轉接頭', '超市 Kaufland 最近，走路約 20 分鐘。週日和國定假日不開，1 月 6 日也是國定假日']],
 ['拿鑰匙', ['入住那天由宿舍管理員（Hausmeister）當場交鑰匙，一起看房間、寫入住紀錄。時間要先跟宿舍辦公室約好', '登記地址要用的入住證明也跟管理員拿', '本人到不了，可以寫委託書請別人代拿']],
 ['房間和設備', ['72 間單人房，2 到 5 人一戶，共用廚房和衛浴。房間 12 到 18.5 平方公尺，有床、衣櫃、書桌、椅子和層架', '網路用 eduroam，以學校帳號登入，出發前先設定好', '洗衣機和烘衣機在共用地下室，通常要付費，用 AppWash', '有腳踏車房和戶外車架']],
 ['東西壞了', ['先到 Seezeit 官網填線上報修（Schaden melden）', '晚上或假日遇到緊急狀況，例如漏水：打 +49 7531 9782888', '鑰匙掉了要馬上跟管理員說，換鎖可能要付錢']],
 ['宿舍辦公室接電話的時間', ['週一到週五 09:00–12:00', '週一到週四 13:00–15:30']]])
next(p for p in P if p['zh'] == 'DHBW 拉芬斯堡校區（商學）')['see'] = [WAY]
for p in P:
    if p['zh'] in GO: p['go'], p['ok'] = GO[p['zh']][1], '、'.join(filter(None, [p['ok'], GO[p['zh']][0]]))
assert len({p['zh'] for p in P}) == len(P)
assert not (bad := {z for p in P for z in p.get('see', [])} - {p['zh'] for p in P}), bad
P.sort(key=lambda p: p['lat'] < 47.74 or p['lat'] > 47.85)  # 朋友在拉芬斯堡上課，拉芬斯堡和魏恩加滕排前面
# 治安提醒（safety.json）：只寫警方、市府或聯邦資料點名過的地點，不用族裔或難民人數判斷
SAFE, SF = '安全提醒（扒手、腳踏車、詐騙、歧視）', json.loads((here / 'safety.json').read_text(encoding='utf-8'))
add('health', SAFE, 'Sicherheit', 47.7785, 9.6125, '出門前看一次。', ok='警方、市府和反歧視局官網', d='2027-01-01', off=1, info=1, r='rv', s='醫院和報警', sec=SF['all'])
for z, L in SF['cards'].items(): p = next(p for p in P if p['zh'] == z); p['sec'] = p.get('sec', []) + [['安全提醒', L]]; p['see'] = p.get('see', []) + [SAFE]
for z in ('拉芬斯堡警察局', '腓特烈港警察局'): next(p for p in P if p['zh'] == z)['see'] = [SAFE]
# 城市切換用：rv 拉芬斯堡和魏恩加滕、fn 腓特烈港、x 其他
for p in P: p['r'] = p.get('r') or ('x' if p.get('off') else 'rv' if 47.74 <= p['lat'] <= 47.83 and 9.55 <= p['lon'] <= 9.68 else 'fn' if 47.63 <= p['lat'] <= 47.70 and 9.38 <= p['lon'] <= 9.55 else 'x')
# 清單裡的小分類，照名稱分；新店家在 shops.json 已經分好
KINDS = {'eat': [('餐廳', '學生餐廳|Bistro'), ('麵包', '麵包店$'), ('咖啡甜點', '')], 'health': [('藥局', '藥局'), ('牙醫', '牙醫|齒列矯正'), ('醫院和報警', '醫院|警察'), ('診所', '')],
  'shop': [('商場', '購物中心|Gänsbühl 商場$'), ('藥妝', '藥妝|dm'), ('衣鞋', 'H&M|C&A|鞋|運動用品|Intersport'), ('超市食品', '')],
  'see': [('電影和表演', '電影|齊柏林伯爵會館'), ('運動', '游泳|浴場'), ('溫泉', '溫泉'), ('博物館', '博物館|美術館|藝術|展示|機庫'), ('景點', '')],
  'office': [('市府和居留', '市政廳|辦居留|市府|移民|外國人|海關'), ('銀行', '銀行'), ('健保', '健保'), ('郵局', '郵局|包裹|DHL|Post'), ('電信', '電信'), ('其他', '')]}
for p in P:
    if 's' not in p and p['cat'] in KINDS: p['s'] = next(k for k, r in KINDS[p['cat']] if re.search(r, p['zh']))
for i, p in enumerate(P): p['id'] = i; p['key'] = int(p['zh'] in KEY)
CHECKED = '2026-12-25'
assert not set(D) - {p['zh'] for p in P}, '日期對不到卡片'
for p in P:
    if p['zh'] in D: p['d'] = D[p['zh']]
LINKS = json.loads((here / 'links.json').read_text(encoding='utf-8'))  # 重開過、確定打得開的官網
assert not set(LINKS) - {p['zh'] for p in P}, '網址對不到卡片'
for p in P:
    if p['zh'] in LINKS: p['web'] = LINKS[p['zh']]
(here.parent / 'docs' / 'places.json').write_text(json.dumps({'checked': CHECKED, 'places': P}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(P)); [print(p['zh'], '|', p['hours'].replace('\n', ' / '), '|', p['tel']) for p in P if p['hours']]
