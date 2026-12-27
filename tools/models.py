"""有卡片的建築模型，由 landmarks.py 呼叫。輪廓取自 OpenStreetMap（models.json，鍵是 w＋編號或 r＋編號；hide 是疊在裡面、要一起藏掉的圖資部件）；
樓層數圖資有登記的照登記，沒登記的和屋頂、顏色是看照片或照一般樓高估的，不是測繪資料。"""
import json, math, pathlib, sys
from shapely.geometry import Polygon, MultiPolygon, Point
from shapely.affinity import rotate
_J = json.loads((pathlib.Path(__file__).with_name('models.json')).read_text(encoding='utf-8'))
RINGS, HOLES = _J['rings'], _J['holes']
WHITE, CREAM, RED, GRAY, GLASS = '#f1ede3', '#ebdfc4', '#ad5d44', '#8d8a85', '#8fa3ad'

def build(L):
    L.HIDE.extend((2 << 44) + int(i[1:]) for i in _J['hide'])
    class Site(L.At):  # 一個或多個輪廓，座標換成公尺；polys 是 shapely 圖形
        def __init__(s, ids):
            s.R = [[tuple(p) for p in r] for i in ids.split() for r in RINGS[i]]; q = Polygon(s.R[0]).centroid; super().__init__(q.y, q.x)
            s.polys = [Polygon([s.xy(y, x) for x, y in r]).buffer(0) for r in s.R]; holes = [Polygon([s.xy(y, x) for x, y in r]) for i in ids.split() for r in HOLES.get(i, [])]
            for h in holes: s.polys = [g.difference(h) for g in s.polys]
            L.HIDE.extend(({'w': 2, 'r': 3}[i[0]] << 44) + int(i[1:]) for i in ids.split())
        def put(s, g, b, h, c):  # 放 shapely 圖形，太小的碎片不要
            out = []
            for q in ([g] if g.geom_type == 'Polygon' else getattr(g, 'geoms', [])):
                q = q.simplify(.12) if q.geom_type == 'Polygon' else None
                if q and q.area > .4: out.append([list(q.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in q.interiors])
            if out: s.add(out, b, h, c)
    def axis(g):  # 長邊方向和寬度
        m = list(g.minimum_rotated_rectangle.exterior.coords); a, b = math.dist(m[0], m[1]), math.dist(m[1], m[2]); i = 0 if a >= b else 1
        return math.degrees(math.atan2(m[i + 1][1] - m[i][1], m[i + 1][0] - m[i][0])), max(a, b), min(a, b)
    def gable(s, g, z, h, c, n=5, turn=0, half=0):  # 雙面斜屋頂：一條一條往屋脊收；half 讓兩端上半截也收
        t, ln, w = axis(g); t += turn; o = g.minimum_rotated_rectangle.centroid
        if turn: ln, w = w, ln
        for i in range(n):
            k = 1 - i / n; e = max(0, i / n - .5) * half * w
            band = rotate(Polygon([(o.x + x * (ln / 2 + 1 - e), o.y + y * (w / 2 * k + (.3 if not i else 0))) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), t, origin=o)
            s.put(g.buffer(.3, join_style=2).intersection(band), z + h * i / n, z + h * (i + 1) / n, c)
    def hip(s, g, z, h, c, n=5, run=None):  # 四面斜屋頂
        run = run or axis(g)[2] / 2 * .92
        for i in range(n): s.put(g.buffer(.35 - (run + .35) * i / n, join_style=2), z + h * i / n, z + h * (i + 1) / n, c)
    def house(card, ids, floors, roof='hip', rh=None, wall=WHITE, top=RED, win=GLASS, fh=3.2, base=0, turn=0, band=.5, half=0, run=None):
        L.CARD = card; s = Site(ids); H = base + floors * fh
        for k, g in enumerate(s.polys):
            s.put(g, 0, H, wall)
            if win:
                for f in range(floors): z = base + f * fh + fh * .3; s.put(g.buffer(.08, join_style=2), z, z + fh * band, win)
            w = axis(g)[2]
            if roof == 'flat': s.put(g.buffer(.25, join_style=2), H, H + .5, wall); s.put(g.buffer(-.5, join_style=2), H + .5, H + .75, top)
            elif roof == 'gable': gable(s, g, H, rh or w * .42, top, turn=turn, half=half)
            else: hip(s, g, H, rh or min(w * .36, 6), top, run=run)
        return s, H
    def canopy(card, ids, z=4.2, c='#7b8488'):  # 月台雨棚：薄頂加柱子
        L.CARD = card; s = Site(ids)
        for g in s.polys:
            s.put(g, z, z + .5, c); t, ln, w = axis(g); o = g.centroid; n = max(2, round(ln / 12)); r = math.radians(t)
            pts = [(o.x + math.cos(r) * (i / (n - 1) - .5) * ln * .85, o.y + math.sin(r) * (i / (n - 1) - .5) * ln * .85) for i in range(n)]
            s.add([[[(x + dx, y + dy) for dx, dy in L.circ(.28, 6)]] for x, y in pts], 0, z, '#5d666a')
        return s
    ns = dict(Site=Site, axis=axis, gable=gable, hip=hip, house=house, canopy=canopy, L=L, T=math.tau)
    simple(**ns); special(**ns)
    if '--noffice' not in sys.argv: office(**ns)

def simple(house, canopy, **_):
    # 學校和宿舍
    house('拉芬斯堡商學院教學樓', 'w131604989', 4, rh=4, wall=CREAM)
    house('拉芬斯堡社區大學', 'w131996326', 3, rh=5, wall=CREAM)
    house('學生宿舍 Tettnanger Straße（拉芬斯堡）', 'w289184696 w289184698 w289184703 w289184704 w289184705 w289184706 w289184707 w289184708 w289184709 w289184710 w289184711 w289184712', 2, 'gable')
    house('學生宿舍 Weingartshof（拉芬斯堡）', 'w206172709 w914029939', 3, 'gable')
    house('學生宿舍 Lazarettstraße（魏恩加滕）', 'w305466911 w305466909 w305466910 w305466912', 4, rh=3.5)
    house('學生宿舍 Fallenbrunnen（腓特烈港）', 'w35318091', 3, rh=3.2)
    house('DHBW 腓特烈港校區（工程）', 'w137821692', 3, rh=4.5, fh=3.6)
    house('腓特烈港工程學院 13 號樓', 'w556952972', 2, 'flat', fh=3.8, top=GRAY)
    house('inlingua 語言學校（腓特烈港車站旁）', 'w97318060', 4, 'flat', top=GRAY)
    house('KERN 語言學校（腓特烈港）', 'w208914621', 4, 'gable', wall=CREAM)
    # 車站
    house('奧倫多夫車站', 'w96525546', 2, fh=4, rh=3.5, wall=CREAM)
    house('比伯拉赫車站', 'w105217358', 3, fh=3.8, rh=5, wall=CREAM)
    house('巴特瓦爾德塞車站', 'w131389461', 2, 'gable', fh=3.8, wall=CREAM)
    house('旺根車站', 'w109559530', 2, 'gable', fh=3.8, wall=CREAM)
    house('梅肯博伊倫車站', 'w235798751', 1, 'gable', fh=4.5, rh=4, wall=CREAM)
    house('羅曼斯霍恩車站（瑞士）', 'w193848492', 2, 'gable', fh=4, rh=4, wall=CREAM)
    canopy('林道羅伊廷車站', 'w753438586 w753438585'); canopy('腓特烈港機場車站', 'w245504637', 5)
    canopy('腓特烈港市區車站', 'w268127328 w268127326 w742345198'); canopy('腓特烈港港口車站', 'w1382948519')
    house('GINN 旅館（拉芬斯堡車站旁）', 'w150996118', 5, 'flat', wall='#d8d2c6', top=GRAY)
    # 文化、運動
    house('拉芬斯堡經濟博物館', 'w267199592', 3, 'gable', wall='#e6cf86')
    house('Die Burg 電影院（拉芬斯堡）', 'w267066234', 3, 'flat', wall=CREAM, top=GRAY)
    house('Iconic Fitness & Health 健身房（拉芬斯堡）', 'w267240307', 3, rh=4)
    house('8 Black Fitness 健身房（拉芬斯堡）', 'w107365702', 2, 'flat', fh=4, top=GRAY)
    house('Hallenbad 室內游泳池（拉芬斯堡）', 'w122302232', 2, 'flat', fh=4, top=GRAY, band=.65)
    house('Kinozentrum am Frauentor 電影院（拉芬斯堡）', 'w216813288', 3, 'flat', fh=3.8, wall='#d9d4ca', top=GRAY)
    house('Theater Ravensburg 劇場（拉芬斯堡）', 'w254666487', 2, 'gable', fh=3.6, rh=4)
    house('室內游泳池 Sportbad', 'w582069394 w582069393 w582069392', 2, 'flat', fh=4.5, top=GRAY, band=.65)
    house('電影院 Cineplex', 'w23577410', 3, 'flat', fh=4.2, wall='#cfcac0', top=GRAY, band=.3)
    house('邁巴赫展示館', 'w93784404', 4, rh=4, wall=CREAM); house('腓特烈港藝術協會', 'w97758895', 3, 'flat', top=GRAY)
    house('巴特瓦爾德塞溫泉', 'w131531976', 2, 'flat', fh=4, top=GRAY, band=.6); house('施瓦本溫泉（奧倫多夫）', 'w142243312', 2, 'flat', fh=4.2, top=GRAY, band=.6)
    house('康士坦茲湖邊溫泉', 'w117688979', 2, 'flat', fh=4, top=GRAY, band=.65); house('比伯拉赫博物館', 'w99014010', 3, 'gable', wall=CREAM)
    house('啤酒花博物館（泰特南）', 'w93782087 w93782078', 2, 'gable', fh=3.5); house('沃爾夫埃格汽車博物館', 'w91382749', 1, 'gable', fh=5, wall='#efe8d8', half=.8, win=None)
    house('屈恩巴赫農村博物館', 'w89127566 w89127644 w89127628 w89127604 w89127573 w262855740', 1, 'gable', fh=3.6, wall='#a8825c', top='#8a6b4c', win=None)

def office(house, L, **_):
    # 辦事（2026-12-27）：政府機關和服務處照外形做；銀行、門市只有輪廓、樓層和屋頂，顏色接近一般房子，地標才顯眼
    house('拉芬斯堡外國人事務處：辦居留', 'w500540688', 4, 'flat', fh=3.4, wall='#dcd8cf', top=GRAY)
    house('郡政府移民處：住在拉芬斯堡市區以外的人', 'w121022777', 3, 'flat', fh=3.4, wall='#ddd6c8', top=GRAY)
    house('魏恩加滕市府辦公樓：登記地址', 'w147378993', 3, rh=6, wall='#dedce0')
    house('拉芬斯堡海關', 'w205460597', 2, 'flat', fh=3.6, top=GRAY)
    house('健保 AOK 服務處（拉芬斯堡）', 'w263896145', 3, 'flat', fh=3.5, top=GRAY)
    house('腓特烈港市政廳：登記地址、辦居留', 'w93778909', 5, 'flat', fh=3.3, wall='#dccfae', top=GRAY)
    house('郡政府外國人事務處：住在腓特烈港以外的人', 'w9371981', 6, 'flat', fh=3.4, wall='#d9d9d4', top=GRAY)
    house('健保 TK 服務處（腓特烈港）', 'w1451310275', 4, rh=3.5)
    house('健保 AOK 服務處（腓特烈港）', 'w191407076', 3, 'flat', fh=3.4, top=GRAY)
    def shop(card, ids, floors=3, roof='hip', **k):
        house(card, ids, floors, roof, **{'wall': '#e6dccb', 'win': '#c5c9c4', 'band': .4, 'top': '#a9a49b' if roof == 'flat' else '#c08670', **k})
    shop('儲蓄銀行 Sparkasse（拉芬斯堡主廣場）', 'w143095645', 2, 'gable', fh=4.5, rh=9); shop('人民銀行 Volksbank（拉芬斯堡主廣場）', 'w266536762')
    shop('郵局 DHL（拉芬斯堡 Feneberg 同棟）', 'w132128885', 3, 'flat', fh=3.8); shop('Postbank 銀行（拉芬斯堡）', 'w150996102', 4, 'flat')
    shop('電信 O2 門市（拉芬斯堡）', 'w266884412'); shop('電信 Vodafone 門市（拉芬斯堡）', 'w266884397')
    shop('Sparda-Bank Baden-Württemberg 銀行（拉芬斯堡）', 'w267216127'); shop('BW-Bank 銀行（拉芬斯堡）', 'w256816936')
    shop('Deutsche Bank 銀行（拉芬斯堡）', 'w266887544', 4); shop('Commerzbank 銀行（拉芬斯堡）', 'w202030651')
    shop('GLS Paketshop 包裹站（拉芬斯堡）', 'w266863294'); shop('Targobank 銀行（拉芬斯堡）', 'w267059040')
    shop('腓特烈港遊客中心（車站旁）', 'w97318051', 4, 'flat'); shop('儲蓄銀行 Sparkasse（腓特烈港總行）', 'r4648943', 5, 'flat')
    shop('儲蓄銀行 Sparkasse（腓特烈港校區附近）', 'w892441819', 4, 'gable'); shop('人民銀行 Volksbank（腓特烈港）', 'w131992549', 4, 'flat')
    shop('電信 Telekom 門市（腓特烈港市區）', 'w209000797'); shop('電信 Vodafone 門市（腓特烈港市區）', 'w93784348', 6, 'flat', fh=3); shop('電信 O2 門市（腓特烈港）', 'w207053208')

def special(Site, axis, gable, hip, house, canopy, L, T):
    P = lambda *a: Polygon(a)
    def sub(s, x, y): return L.At(s.lat + y / 111200, s.lon + x / (111320 * math.cos(math.radians(s.lat))))  # 以 (x, y) 為中心的新原點，塔用
    def slits(s, g, b, h, c, gap=5.2, w=1.5):  # 沿外牆一扇一扇的長窗
        e = g.exterior; n = int(e.length / gap); out = []
        for i in range(n):
            p, q = e.interpolate((i + .5) * gap - w / 2), e.interpolate((i + .5) * gap + w / 2); d = math.dist((p.x, p.y), (q.x, q.y))
            if d < w * .97: continue  # 轉角跳過
            nx, ny = (q.y - p.y) / d * .16, (p.x - q.x) / d * .16; out.append([[(p.x - nx, p.y - ny), (p.x + nx, p.y + ny), (q.x + nx, q.y + ny), (q.x - nx, q.y - ny)]])
        s.add(out, b, h, c)
    def rect(g):  # 逆時針四個角，第一邊是長邊
        m = list(g.minimum_rotated_rectangle.exterior.coords)[:-1]; m = m if Polygon(m).exterior.is_ccw else m[::-1]
        return m if math.dist(m[0], m[1]) >= math.dist(m[1], m[2]) else m[1:] + m[:1]
    def centred(q): o = Polygon(q).centroid; return (o.x, o.y), [(x - o.x, y - o.y) for x, y in q]
    def ends(a, q, z, h, c, n=5, stepped=False):  # 兩端山牆；q[0]→q[1] 是屋脊方向
        for p0, p1 in ((q[1], q[2]), (q[3], q[0])):
            if stepped: L.steps(a, p0, p1, z, h, c, n)
            else:
                for i in range(n): a.add([L.wall(p0, p1, .5 * i / n, 1 - .5 * i / n, .5, -.3)], z + h * i / n, z + h * (i + 1) / n, c)
    def strip(g, ln, w, off=0, along=0):  # 沿長軸的一條，寬 w、偏移 off
        t, l0, _ = axis(g); o = g.centroid; return rotate(Polygon([(o.x + along + x * ln / 2, o.y + off + y * w / 2) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), t, origin=o)

    # ---- 拉芬斯堡 ----
    L.CARD = '聖母教堂（拉芬斯堡）'; s = Site('w143095622'); g = s.polys[0].buffer(-1.3, join_style=2).buffer(1.3, join_style=2); W = '#ece8dd'; R = '#777a7c'
    s.put(g, 0, 9, W); slits(s, g, 2.5, 7.5, '#59605f'); hip(s, g, 9, 2.4, R, 2, run=5)
    n = strip(g, 68, 13).intersection(g); s.put(n, 9, 16.5, W); slits(s, n, 12.4, 15.2, '#59605f'); gable(s, n, 16.5, 8.5, R, 6)
    o, q = centred([(20.3, 5.8), (17, -.2), (23.8, -3.9), (27.1, 2.1)]); a = sub(s, *o)
    a.add([[q]], 0, 31, W); a.add(L.faces(q, 3.4, .15), 19, 22, '#55585a'); a.add(L.faces(q, 3.4, .15), 25, 29, '#55585a')
    for z in (17.5, 23.5): a.add([[L.scale(q, 1.05)]], z, z + .5, '#cfc8b8')
    q2 = q[1:] + q[:1]; L.gable(a, q2, 31, 8, '#b5533a', 6); ends(a, q2, 31, 8, W, 6)

    L.CARD = '上城門（拉芬斯堡）'; s = Site('w194026979'); W = '#dfd9cb'; s.put(s.polys[0], 0, 7, '#d8cfb9'); hip(s, s.polys[0], 7, 2, RED, 2, run=2)
    o, q = centred([(-9, 0), (-2, -10), (7, -3), (1, 7)]); a = sub(s, *o); q = L.scale(q, .82)
    a.add([[q]], 0, 35, W)
    for z in (13, 18, 23, 28): a.add(L.faces(q, 1.3, .12), z, z + 1.8, '#6a6458')
    a.add(L.faces(q, 3, .14), 30.5, 33.5, '#e9e4d6'); a.add(L.faces(q, 2.2, .2), 30.9, 33.1, '#4b4f55'); a.add(L.faces(q, 4, .15), 0, 6, '#4b463d')
    L.gable(a, q, 35, 6.5, RED, 6); ends(a, q, 35, 6.5, W, 6, True)

    L.CARD = '綠塔（拉芬斯堡）'; s = Site('w194026964'); K = '#a49b8c'
    s.ring(3.9, 0, 11.5, K, 16); s.ring(4.35, 11.5, 12.1, '#8a8172', 16); s.ring(4.25, 12.1, 17, '#d2c8b4', 16)
    s.add([[L.sector(4.2, 4.4, T * i / 8, .12)] for i in range(8)], 13.6, 15.3, '#5a5349'); L.spire(s, 4.9, 17, 13, '#5f7f63', 16, 9); s.ring(.12, 30, 32.5, '#8a7a50', 6)

    s, H = house('拉芬斯堡遊客中心', 'w150996105', 3, 'gable', rh=9.5, wall='#dcd7cd', win=None, fh=3.7); q = rect(s.polys[0])
    ends(s, q, H, 9.5, '#dcd7cd', 6)
    for f in range(3): s.add([L.wall(q[i], q[(i + 1) % 4], t, t + .06, .14) for i in range(4) for t in ((.1, .3, .5, .7, .88) if i % 2 == 0 else (.14, .38, .62, .84))], f * 3.7 + 1, f * 3.7 + 2.9, '#55606a')
    s.add([L.wall(q[i], q[(i + 1) % 4], 0, 1, .1) for i in range(4)], 7.1, 7.5, '#8b8f94'); s.add([L.wall(q[i], q[(i + 1) % 4], 0, 1, .1) for i in range(4)], 3.5, 3.9, '#8b8f94')

    s, H = house('胡姆皮斯老宅博物館', 'w267214276', 3, 'gable', rh=7, wall='#8d8a86', win='#ddd8cc', band=.4)
    a = sub(s, -7.6, -4.9); a.ring(1.5, 3.4, 9.6, '#a9a59c', 8); a.ring(1.55, 5, 7, '#59605f', 8); L.spire(a, 1.9, 9.6, 5.5, '#667a72', 8, 5)
    L.CARD = '拉芬斯堡美術館'; s = Site('w202030660'); g = s.polys[0]; B = '#b29c83'; s.put(g, 0, 13, B); s.put(g.buffer(.1).difference(g.buffer(-.1)), 0, 1, '#8f7c67')
    t, ln, w = axis(g); o = g.minimum_rotated_rectangle.centroid
    for wd, z in ((1, 13), (.78, 13.6), (.45, 14.1)):  # 六道波浪屋頂
        s.put(MultiPolygon([rotate(Polygon([(o.x + ((i + .5) / 6 - .5) * ln + x * ln / 12 * wd * .97, o.y + y * w / 2) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), t, origin=o) for i in range(6)]).intersection(g), z, z + .6, '#97816a')
    house('Ravensburger 桌遊拼圖博物館', 'w194026958', 4, 'gable', rh=6.5, wall='#b5503f', win='#d9cdbb', band=.38)
    s, H = house('Konzerthaus 音樂廳（拉芬斯堡）', 'w131996324', 2, rh=5.5, wall='#efe7d0', top='#5d6166', fh=5, band=.55, run=7)
    s, H = house('Zehntscheuer 劇場（拉芬斯堡）', 'w477662580', 1, 'gable', rh=8.5, wall='#cfc3aa', top='#a4573c', win=None, fh=4.6, half=.8); q = rect(s.polys[0])
    s.add([L.wall(q[i], q[(i + 1) % 4], k / 7, k / 7 + .025, .14) for i in range(4) for k in range(7)], 0, 4.6, '#5b4636'); s.add([L.wall(q[i], q[(i + 1) % 4], 0, 1, .12) for i in range(4)], 2.6, 3, '#5b4636')
    house('拉芬斯堡市立圖書館', 'w131996329', 2, 'gable', rh=9, fh=4.2)
    L.CARD = 'Kletterturm 戶外攀岩塔（拉芬斯堡）'; s = Site('w287410058'); q = rect(s.polys[0]); s.add([[q]], 0, 13, '#c9b48f'); s.add([L.wall(q[i], q[(i + 1) % 4], .15 + .3 * (i % 2), .4 + .3 * (i % 2), .5) for i in range(4)], 3, 10.5, '#b0855a'); s.put(s.polys[0].buffer(.4), 13, 13.5, GRAY)

    house('法伊茨堡觀景台', 'w143112866', 3, rh=6, wall='#eadfc8'); house('法伊茨堡觀景台', 'w291263539', 2, rh=5, wall='#e9cfa6', fh=3.8)

    # ---- 腓特烈港 ----
    house('齊柏林大學（隔壁學校）', 'w35318089', 3, rh=4.5, wall=CREAM); house('齊柏林大學圖書館', 'r17265589', 2, 'flat', fh=4.5, top=GRAY, band=.65)
    house('腓特烈港市立圖書館', 'w10420075', 3, 'flat', fh=4.4, wall='#dde2e2', top=GRAY, band=.68)
    s, H = house('齊柏林博物館', 'w35929714', 3, 'flat', fh=4.8, top=GRAY, band=.36)
    q = [s.xy(y, x) for x, y in RINGS['w738264366'][0]]; g = Polygon(q); s.put(g, H, H + 7, WHITE); s.put(g.buffer(.1), H + 1.6, H + 3.2, GLASS); s.put(g.buffer(.1), H + 4.6, H + 6, GLASS); s.put(g.buffer(.4, join_style=2), H + 7, H + 7.5, GRAY)
    s, H = house('多尼爾航空博物館', 'w38922544', 2, 'flat', fh=5, wall='#cdd3d6', top='#b3babd', band=.3)
    s, H = house('腓特烈港城堡', 'w210573834', 3, rh=6, wall='#eadfb9', top='#93604c', fh=4, band=.42)
    L.CARD = '聖尼古拉教堂（腓特烈港）'; s = Site('w10420077'); g = s.polys[0].buffer(-1.2, join_style=2).buffer(1.2, join_style=2); W = '#ece6d6'
    s.put(g, 0, 11, W); slits(s, g, 3, 8.8, '#6b6a62'); gable(s, g, 11, 9, RED, 6)
    q = [s.xy(y, x) for x, y in RINGS['w490309998'][0]]; o, q = centred(rect(Polygon(q))); a = sub(s, *o)
    a.add([[q]], 0, 27, W); a.add(L.faces(q, 2.2, .15), 21, 25, '#5d5a50')
    for z in (12, 19.5, 26.6): a.add([[L.scale(q, 1.06)]], z, z + .6, '#d2c7ae')
    L.gable(a, q, 27, 8, '#5c5a4c', 6); ends(a, q, 27, 8, '#6d6a58', 6, True); a.ring(1.2, 33, 36, '#5c5a4c', 8); L.spire(a, 1.3, 36, 9, '#4f5f58', 8, 5)
    L.CARD = '齊柏林伯爵會館'; s = Site('w88963180'); g = s.polys[0]; K = '#59605f'
    s.put(g.buffer(-2), 0, 5.5, '#9fb0b6'); s.put(g, 5.5, 6.6, K); s.put(g.buffer(-16), 6.6, 11, '#7d8583'); s.put(g.buffer(-15), 11, 12, K); s.put(g.buffer(-25), 12, 16, '#7d8583'); s.put(g.buffer(-24.4), 16, 16.8, K)
    house('學校博物館', 'w210573895', 3, rh=4.5, wall=CREAM); house('齊柏林村展示屋', 'w702376470', 1, 'gable', rh=5, fh=3.4, wall=CREAM)
    L.CARD = '齊柏林飛船機庫'; s = Site('w215996085 w215996083 w215996087 w193173675'); M = '#e4e5e4'; L.HIDE.append((2 << 44) + 29403559)
    g = s.polys[0]; s.put(g, 0, 24, M); s.put(s.polys[1], 0, 34, '#d3d6d7'); s.put(s.polys[2], 0, 9, M); s.put(s.polys[3], 0, 7, '#cfd4d6'); s.put(s.polys[3].buffer(.08), 1.5, 5.5, GLASS)
    s.put(g.buffer(.1).difference(g.buffer(-.1)), 8, 9, '#4f7ea0'); t, ln, w = axis(g); o = g.centroid
    for i in range(7): k = math.sqrt(1 - (i / 7) ** 2); s.put(strip(g, ln + 1, w * k).intersection(g), 24 + 8 * i / 7, 24 + 8 * (i + 1) / 7, '#d6d8d7')
    house('腓特烈港機場', 'w50668882', 2, 'flat', fh=5.2, wall='#d9dcdc', top=GRAY, band=.55)

    # ---- 外地 ----
    L.CARD = '瓦爾德堡城堡'; s = Site('w244700234 w816872769 w816872768'); W = '#ddd3bd'; g = s.polys[0]; k = max(getattr(g.buffer(-3.2, join_style=2), 'geoms', [g.buffer(-3.2, join_style=2)]), key=lambda x: x.area).buffer(3.2, join_style=2)
    s.put(g, 0, 5, '#c9bda5'); s.put(k, 0, 18, W)
    for z in (6, 10, 14): q = rect(k); s.add([L.wall(q[i], q[(i + 1) % 4], t, t + .06, .3) for i in range(4) for t in (.18, .47, .76)], z, z + 1.7, '#5d564a')
    gable(s, k, 18, 9, '#b8593f', 7); ends(s, rect(k), 18, 9, W, 7)
    for g in s.polys[1:]: s.put(g, 0, 8, W); hip(s, g, 8, 3.5, '#a9573f', 4)
    L.CARD = '蒙福特城堡'; s = Site('w98437633'); g = s.polys[0]; Y = '#e8cf9c'; B = '#b9694e'; G = '#7fa99b'
    s.put(g, 0, 12, Y)
    for z in (1.2, 4.6, 8, 11): s.put(g.buffer(.1, join_style=2), z, z + .8, B)
    s.put(g.buffer(.07, join_style=2), 5.8, 7.6, '#6f6350'); s.put(g.buffer(.3, join_style=2).difference(g.buffer(-.6, join_style=2)), 12, 13.4, Y); hip(s, g.buffer(-1, join_style=2), 12.2, 3, G, 3, run=8)
    a = sub(s, 2, -4); a.ring(2.6, 0, 25, Y, 8)
    for z in (15, 18, 21): a.ring(2.68, z, z + .8, B, 8)
    a.ring(3.1, 25, 27, Y, 8); a.add([[L.sector(2.5, 3.1, T * i / 8 + .2, .2)] for i in range(8)], 27, 28.2, Y); a.ring(.1, 27, 32, '#8b8f90', 6)
    L.CARD = '梅爾斯堡古堡'; s = Site('w36328000 w36328085 w36328086'); W = '#ded6c4'; g = s.polys[0]
    s.put(g, 0, 13, W); s.put(g.buffer(.08), 8.5, 10, '#6d6355'); hip(s, g, 13, 5.5, '#96604a', 5, run=5.2)
    for g in s.polys[1:]: s.put(g, 0, 6, W); hip(s, g, 6, 2.2, '#96604a', 3)
    q = s.polys[0].bounds; a = sub(s, q[0] + 24, q[3] - 14); q = L.scale([(-1, -1), (1, -1), (1, 1), (-1, 1)], 5.2); a.add([[q]], 0, 27, W); a.add(L.faces(q, 1.4, .12), 21, 23.5, '#5d564a'); L.gable(a, q, 27, 6.5, '#8a5745', 6); ends(a, q, 27, 6.5, W, 5, True)
    c = list(s.polys[0].minimum_rotated_rectangle.exterior.coords)[:-1]; c.sort(key=lambda p: p[0])
    for x, y in c[:2]:
        o = s.polys[0].exterior.interpolate(s.polys[0].exterior.project(Point(x, y))); a = sub(s, o.x, o.y); a.ring(3.6, 0, 15, W, 12); L.spire(a, 4.1, 15, 6, '#8a5745', 12, 5)
    L.CARD = '康士坦茲港口女神像'; s = Site('w536640213'); K = '#cdbb98'
    s.ring(2, 0, 1.6, '#a79f90', 16)
    for r, z, h in ((1.15, 1.6, 3.4), (.95, 3.4, 5.2), (.75, 5.2, 6.2), (.95, 6.2, 7.4), (.35, 7.4, 7.8), (.55, 7.8, 9.2)): s.ring(r, z, h, K, 10)
    s.add([[L.circ(.28, 6, 0, (x, 0))] for x in (-1.35, 1.35)], 6.6, 8.6, K); s.add([[L.circ(.42, 6, 0, (x, 0))] for x in (-1.35, 1.35)], 8.6, 9.5, '#b9a47e')
    L.CARD = '史前湖上木屋博物館'; s = Site('w260964440 w260964446 w260964450 w260964457 w260964458 w260964443 w260964444 w260964445 w260964449 w260964451 w260964452'); M = MultiPolygon(s.polys)
    s.put(M.buffer(1.4, join_style=2), 1.6, 2, '#8f7b60'); s.put(M, 2, 4, '#b49a72')
    for i in range(5):
        k = []
        for g in s.polys: t, ln, w = axis(g); k.append(strip(g, ln + 1.2, (w + 1.6) * (1 - i / 5)))
        s.put(MultiPolygon(k) if MultiPolygon(k).is_valid else MultiPolygon(k).buffer(0), 4 + i * .95, 5 + i * .95, '#6f6350')
    L.CARD = '泰特南新城堡'; s = Site('r179755'); g = s.polys[0]; Y = '#ece2b6'; s.put(g, 0, 17, Y)
    for i in range(4): s.put(g.buffer(.08, join_style=2), 1.4 + i * 4, 3.4 + i * 4, '#93a0a3')
    hip(s, g, 17, 5.6, '#b5533a', 5, run=6)
    c = Polygon(g.exterior).centroid; far = sorted(((math.dist((c.x, c.y), p), p) for p in g.exterior.coords), reverse=True); pick = []
    for d, p in far:
        if all(math.dist(p, u) > 15 for u in pick): pick.append(p)
        if len(pick) == 4: break
    for x, y in pick: k = 1 - 3.2 / math.dist((c.x, c.y), (x, y)); a = sub(s, c.x + (x - c.x) * k, c.y + (y - c.y) * k); a.ring(4.6, 17, 20.5, Y, 8); a.ring(5, 20.5, 21.1, '#cfc395', 8); L.spire(a, 5, 21.1, 3.6, '#b5533a', 8, 3)
    house('卡瓦岑博物館（林道）', 'w54601490', 3, rh=10, wall='#e6c3a8', fh=4.2, band=.42); house('百水藝術館（林道）', 'w54522733', 4, rh=5, wall=CREAM)
    s, H = house('康士坦茲車站', 'w26835519', 2, rh=4.5, wall='#d8c49a', fh=4.6, top='#7c5648'); q = [s.xy(y, x) for x, y in RINGS['w301710962'][0]]; o, q = centred(rect(Polygon(q))); a = sub(s, *o)
    a.add([[q]], 0, 28, '#d8c49a'); a.add(L.faces(q, 2, .15), 22, 24.2, '#f1ede3'); a.add(L.faces(q, 1.2, .15), 14, 19, '#6d6355')
    for z in (12.5, 20.5, 27.6): a.add([[L.scale(q, 1.08)]], z, z + .5, '#b79f74')
    for i in range(6): a.add([[L.scale(q, 1.05 * (1 - i / 6))]], 28 + i * 1.17, 29.17 + i * 1.17, '#7c5648')
    house('林道島車站', 'r1607046', 2, rh=5.5, wall='#e6dcc4', fh=5, run=7)
