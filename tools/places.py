"""從 OSM 匯出檔挑出要放的地點，補上中文名稱與說明，輸出 docs/places.json"""
import json, pathlib, re
here = pathlib.Path(__file__).resolve().parent
osm = [e for f in ('osm_fn', 'osm_rv', 'osm_rv2') for e in json.loads((here / f'{f}.json').read_text(encoding='utf-8'))['elements']]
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
def own(cat, zh, de, lat, lon, note='', addr='', hours='', tel='', src='OpenStreetMap'):
    P.append(dict(cat=cat, zh=zh, de=de, lat=lat, lon=lon, addr=addr, hours=hours, tel=tel, note=note, src=src))

DH = 'DHBW Ravensburg 官網'
osmp('school', 'DHBW 腓特烈港校區（工程）', 'DHBW Ravensburg Campus Friedrichshafen', 47.66546, 9.44743, '工程學院校區，主建築是 Fallenbrunnen 2。', addr='Fallenbrunnen 2, 88045 Friedrichshafen', tel='+49754120770', src=DH)
osmp('school', 'DHBW 拉芬斯堡校區（商學）', 'DHBW Ravensburg', 47.77975, 9.61366, '商學院校區，在老城的主廣場旁。', src=DH)
own('school', 'DHBW 國際處', 'International Office', 47.7815, 9.61478, '交換生報到、住宿、簽證文件有問題就找這裡。學校資料寫，住學生宿舍的人抵達當天，國際處會到拉芬斯堡車站或腓特烈港機場接人，出發前先把班次告訴他們。', 'Marktstraße 13-15, 88212 Ravensburg', tel='+49751189992752', src='DHBW 2026/2027 Fact Sheet')
osmp('school', '腓特烈港校區學生餐廳', 'Mensa DHBW Fallenbrunnen', 47.66491, 9.44761, '校區旁的學生餐廳，寒暑假可能縮短時間。')
osmp('school', '腓特烈港校區圖書館', 'DHBW Bibliothek', 47.665, 9.44793)
osmp('school', '拉芬斯堡市立圖書館', 'Stadtbücherei', 47.78123, 9.60942)
osmp('school', '腓特烈港市立圖書館', 'Medienhaus am See', 47.65021, 9.48232, '湖邊的公共圖書館。')

osmp('move', '腓特烈港市區車站', 'Friedrichshafen Stadt', 47.65323, 9.4737, '腓特烈港的主要火車站，往拉芬斯堡、烏爾姆、林道都從這裡搭。旁邊就是公車總站。')
osmp('move', '腓特烈港港口車站', 'Friedrichshafen Hafen', 47.65148, 9.4824, '離渡輪碼頭和齊柏林博物館最近的車站。')
osmp('move', '腓特烈港機場車站', 'Friedrichshafen Flughafen', 47.67228, 9.52386)
osmp('move', '腓特烈港機場', 'Flughafen Friedrichshafen', 47.67138, 9.5119)
osmp('move', '拉芬斯堡車站', 'Ravensburg', 47.78469, 9.60624)
osmp('move', '林道島車站', 'Lindau-Insel', 47.5442, 9.68083, '出站就是林道老城和港口。')
osmp('move', '林道羅伊廷車站', 'Lindau-Reutin', 47.55246, 9.70311, '林道在陸地上的車站，跟島上的車站是兩站，買票時看清楚站名。')
osmp('move', '康士坦茲車站', 'Konstanz', 47.65887, 9.17722)
osmp('move', '羅曼斯霍恩車站（瑞士）', 'Romanshorn', 47.56553, 9.37929, '搭渡輪到瑞士後從這裡轉瑞士火車。瑞士用法郎，也不是歐盟國家，手機漫遊可能另外計費。')
osmp('move', '往瑞士的汽車渡輪', 'Friedrichshafen Fähre', 47.651, 9.48423, '開往瑞士羅曼斯霍恩。帶護照和居留文件。')
osmp('move', '往康士坦茲的雙體快船', 'Anlegestelle-Katamaran-Friedrichshafen', 47.64978, 9.48283, '直接橫越湖面到康士坦茲，不用繞湖。')
osmp('move', '梅爾斯堡汽車渡輪', 'Autofähre Meersburg - Staad', 47.69486, 9.26446, '往康士坦茲的施塔德碼頭。')

SUN = '德國的超市和商店週日幾乎都不開，週六要先買好。'
osmp('shop', 'Kaufland（離校區近）', 'Kaufland', 47.66327, 9.43354, '大型超市，離腓特烈港校區最近的幾家之一。' + SUN)
osmp('shop', 'REWE', 'REWE', 47.65772, 9.4551, SUN)
osmp('shop', 'REWE City（車站旁）', 'REWE City', 47.65268, 9.47277, '開到很晚，剛下火車可以先來這裡買東西。')
osmp('shop', 'Aldi Süd', 'Aldi Süd', 47.67011, 9.4924, '平價超市。' + SUN)
osmp('shop', 'Lidl', 'Lidl', 47.65954, 9.49639, '平價超市。' + SUN)
osmp('shop', 'Norma', 'Norma', 47.65551, 9.46666, '平價超市。' + SUN)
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

osmp('see', '齊柏林博物館', 'Zeppelin Museum', 47.65079, 9.48315, '看飛船興登堡號的客艙復原。')
osmp('see', '防波堤觀景塔', 'Aussichtsplattform Moleturm', 47.64862, 9.48207, '爬上去看湖和對岸的阿爾卑斯山，天氣好的時候最清楚。')
osmp('see', '多尼爾航空博物館', 'Dornier-Museum', 47.67047, 9.51727, '就在機場旁邊。')
osmp('see', '宮殿教堂', 'Schlosskirche', 47.65003, 9.46496, '兩座洋蔥頂塔樓，是腓特烈港的地標。')
osmp('see', '蒙福特城堡', 'Schloss Montfort', 47.5971, 9.53623, '朗根阿根湖邊的摩爾風格小城堡。')
own('see', '林道港口', 'Hafen Lindau', 47.54442, 9.68351, '港口入口有石獅子和燈塔，旁邊是舊燈塔 Mangturm。')
osmp('see', '梅爾斯堡古堡', 'Burg Meersburg', 47.69386, 9.27067, '湖邊山坡上的中世紀城堡。', hours='11 月到 2 月 10:00–18:00\n3 月到 10 月 09:00–18:30')
osmp('see', '史前湖上木屋博物館', 'Pfahlbaumuseum Unteruhldingen', 47.72611, 9.22825, '蓋在水上的史前木屋，湖區的木樁遺址是世界遺產。冬天開放時間不一樣，去之前先查。', hours='每季不同，12 月到 2 月平日主要接待預約團體')
own('see', '邁瑙島', 'Insel Mainau', 47.70505, 9.19700, '湖上的花島，春天到秋天最漂亮。要買門票。')
osmp('see', '康士坦茲港口女神像', 'Imperia', 47.66075, 9.18111, '會慢慢旋轉的雕像，在康士坦茲港口。')
osmp('see', '麵粉袋塔', 'Mehlsack', 47.77935, 9.61555, '拉芬斯堡的白色高塔，可以俯瞰老城。')
osmp('see', '聖馬丁大教堂', 'Basilika St. Martin', 47.8092, 9.64461, '魏恩加滕的大型巴洛克教堂。')
own('see', '普芬德山（奧地利）', 'Pfänder', 47.5075, 9.7797, '在布雷根茨搭纜車上山，能一次看到整座湖。')
for i, p in enumerate(P): p['id'] = i
(here.parent / 'docs' / 'places.json').write_text(json.dumps({'checked': '2026-12-25', 'places': P}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(P)); [print(p['zh'], '|', p['hours'].replace('\n', ' / '), '|', p['tel']) for p in P if p['hours']]
