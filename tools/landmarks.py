"""立體地標：把簡單形狀一層層疊起來，輸出 docs/landmarks.json（每塊有底高 b、頂高 h、顏色 c；hide 是要藏掉的原方塊編號）。
輪廓取自 OpenStreetMap；總高有登記的照登記，其餘和各層比例看照片估的，不是測繪資料。
用法: python -X utf8 tools/landmarks.py         全部
      python -X utf8 tools/landmarks.py --noffice 不要辦事類那 29 張卡
      python -X utf8 tools/landmarks.py --13    只留 2026-12-26 以前的 13 個
      python -X utf8 tools/landmarks.py --old   只留最早 5 個（手機太重時的退路），之後要再跑 pack.py
"""
import json, math, pathlib, sys
F = []; CARD = ''  # CARD：點到這個模型時打開哪張卡（places.json 的 zh）
class At:
    def __init__(s, lat, lon): s.lat, s.lon = lat, lon
    def ll(s, p): return [round(s.lon + p[0] / (111320 * math.cos(math.radians(s.lat))), 7), round(s.lat + p[1] / 111200, 7)]
    def xy(s, lat, lon): return ((lon - s.lon) * 111320 * math.cos(math.radians(s.lat)), (lat - s.lat) * 111200)
    def add(s, polys, b, h, c):
        # polys: [[外圈, 洞...], ...]；同一層放同一個圖形，貼地高度才會一致
        close = lambda r: [s.ll(p) for p in r] + [s.ll(r[0])]
        F.append({'type': 'Feature', 'geometry': {'type': 'MultiPolygon', 'coordinates': [[close(r) for r in p] for p in polys]}, 'properties': {'b': round(b, 2), 'h': round(h, 2), 'c': c, 'p': CARD}})
    def ring(s, r, b, h, c, n=20, rot=0, hole=0):
        s.add([[circ(r, n, rot)] + ([circ(hole, n, rot)[::-1]] if hole else [])], b, h, c)
def circ(r, n=20, rot=0, o=(0, 0)): return [(o[0] + r * math.cos(rot + 2 * math.pi * i / n), o[1] + r * math.sin(rot + 2 * math.pi * i / n)) for i in range(n)]
def sector(r0, r1, a, w): return [(r1 * math.cos(a - w), r1 * math.sin(a - w)), (r1 * math.cos(a + w), r1 * math.sin(a + w)), (r0 * math.cos(a + w), r0 * math.sin(a + w)), (r0 * math.cos(a - w), r0 * math.sin(a - w))]
def scale(p, k): return [(x * k, y * k) for x, y in p]
def faces(sq, w, d):  # 方塔四面各貼一塊寬 w、凸出 d 的板子（鐘面、窗）
    out = []
    for i in range(4):
        (ax, ay), (bx, by) = sq[i], sq[(i + 1) % 4]; L = math.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / L, (by - ay) / L
        mx, my = (ax + bx) / 2, (ay + by) / 2; k = d / math.hypot(mx, my); ox, oy = mx * k, my * k
        out.append([[(mx - ux * w / 2 - ox, my - uy * w / 2 - oy), (mx + ux * w / 2 - ox, my + uy * w / 2 - oy), (mx + ux * w / 2 + ox, my + uy * w / 2 + oy), (mx - ux * w / 2 + ox, my - uy * w / 2 + oy)]])
    return out
T = math.tau

# 麵粉袋塔：白色圓塔，頂部一圈城垛加紅瓦
CARD = '麵粉袋塔'
a = At(47.779353, 9.615553); W = '#f3efe4'
a.ring(5.75, 0, 12, W); a.ring(5.5, 12, 40.5, W); a.ring(5.75, 40.5, 41.2, '#d9d2c0'); a.ring(6, 41.2, 48.2, W)
a.add([[sector(5.8, 6.08, T * i / 8, .07)] for i in range(8)], 43.8, 45.4, '#5d5a52')
a.ring(6, 48.2, 49.2, W, hole=5.1)
m = [[sector(5.1, 6, T * i / 12, .17)] for i in range(12)]; a.add(m, 49.2, 50.5, W); a.add([[sector(4.95, 6.2, T * i / 12, .2)] for i in range(12)], 50.5, 51, '#b5533a')
a.ring(.18, 48.2, 57, '#8b8f90', 6)

# Blaserturm：方塔、四面鐘、上面疊八角小樓
CARD = 'Blaserturm 鐘塔'
a = At(47.782105, 9.6137005); q = [a.xy(*p) for p in [(47.782148, 9.613704), (47.782103, 9.613765), (47.782061, 9.613697), (47.782107, 9.613636)]]; W = '#f1ece0'; G = '#b9ae98'
rot = math.atan2(q[0][1] - q[1][1], q[0][0] - q[1][0])
a.add([[q]], 0, 34, W)
for z in (11, 19, 26.5): a.add([[scale(q, 1.05)]], z, z + .5, G)
a.add(faces(q, 3, .16), 28.6, 31.8, '#2f3b44'); a.add([[scale(q, 1.14)]], 34, 34.7, G); a.add([[scale(q, 1.14), scale(q, .98)[::-1]]], 34.7, 35.7, W)
a.add([[[(x * 1.03 + dx, y * 1.03 + dy) for dx, dy in circ(.55, 6)]] for x, y in q], 35.7, 37.2, '#b5533a')
o = rot + T / 16
a.ring(2.7, 34.7, 40, W, 8, o); a.ring(3.2, 40, 40.6, '#a65a45', 8, o); a.ring(2.3, 40.6, 44, W, 8, o); a.ring(2.75, 44, 44.5, '#a65a45', 8, o)
for z, r in ((44.5, 2.3), (45.3, 2.2), (46.1, 1.85), (46.8, 1.3), (47.4, .75)): a.ring(r, z, z + .85, '#5b6b66', 12)
a.ring(.55, 48.2, 49.3, W, 8); a.ring(.15, 49.3, 51, '#8b8f90', 6)

# 腓特烈港宮殿教堂：石造雙塔洋蔥頂，後面是教堂本體
S = '#cbbd9c'; C = '#b3a583'; D = '#5f766e'
def slab(p, k):  # 長方形往屋脊收
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = p; f = lambda u, v, t: u + (v - u) * t
    return [(f(ax, dx, k), f(ay, dy, k)), (f(bx, cx, k), f(by, cy, k)), (f(cx, bx, k), f(cy, by, k)), (f(dx, ax, k), f(dy, ay, k))]
CARD = '宮殿教堂'
a = At(47.650025, 9.46500); n = [a.xy(*p) for p in [(47.650107, 9.464701), (47.650191, 9.465263), (47.650005, 9.465325), (47.649918, 9.464756)]]
a.add([[n]], 0, 15, '#e8dcb8'); a.add([[slab(n, -.03)]], 15, 15.5, C)
for i in range(9): a.add([[slab(n, i * .052)]], 15.5 + i, 16.5 + i, '#7d5a49')
for pts in ([(47.650125, 9.464695), (47.65011, 9.464592), (47.650038, 9.464615), (47.650053, 9.464718)], [(47.649961, 9.464741), (47.649946, 9.464647), (47.649873, 9.464672), (47.649888, 9.464766)]):
    a = At(sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4); q = scale([a.xy(*p) for p in pts], .92); o = math.atan2(q[0][1] - q[1][1], q[0][0] - q[1][0]) + T / 16
    a.add([[q]], 0, 30, S)
    for z in (14, 29.6): a.add([[scale(q, 1.09)]], z, z + .7, C)
    a.add(faces(q, 2.6, .16), 25, 27.6, '#ece6d2'); a.add(faces(q, 1.6, .14), 17.5, 21.5, '#6a6252')
    a.ring(3.75, 30.3, 42.6, S, 8, o); a.ring(4.25, 42.6, 43.3, C, 8, o)
    a.add([[sector(3.4, 3.6, o + T * (i + .5) / 8, .2)] for i in range(8)], 34, 38.6, '#6a6252')
    for z, r in ((43.3, 3.9), (44, 4.25), (44.8, 4.3), (45.6, 4.05), (46.4, 3.55), (47.2, 2.8), (47.9, 1.9), (48.5, 1.1)): a.ring(r, z, z + .85, D, 16)
    a.ring(.75, 49.3, 51, '#cfc7b0', 8); a.ring(1, 51, 51.5, D, 8); a.ring(.16, 51.5, 55, '#a8975a', 6)

# 碼頭觀景塔：九層鋼架，看得穿
CARD = '防波堤觀景塔'
a = At(47.648624, 9.482092); q = [a.xy(*p) for p in [(47.648594, 9.48208), (47.648599, 9.48206), (47.648611, 9.482046), (47.648624, 9.482049), (47.648659, 9.482113), (47.648626, 9.482147)]]; K = '#474f54'
a.add([[[(x + dx, y + dy) for dx, dy in circ(.17, 6)]] for x, y in q], 0, 22, K)
for i in range(1, 10): a.add([[scale(q, 1.08)]], i * 2.3, i * 2.3 + .28, K)
a.add([[scale(q, 1.08), scale(q, 1.0)[::-1]]], 21.7, 22, K)

# 林道新燈塔
CARD = '林道燈塔'
a = At(47.542921, 9.683591); W = '#efe6d2'; R = '#97897a'
a.ring(7.2, 0, 2.6, R, 8, T / 16); a.ring(5.6, 2.6, 5.2, R, 8, T / 16)
for i in range(6): a.ring(3.85 - i * .15, 5.2 + i * 3.9, 9.1 + i * 3.9, W)
a.add([[sector(3, 3.4, T * i / 4 + .6, .3)] for i in range(4)], 21.6, 23.6, '#44605a')
a.ring(3.3, 28.6, 29.2, R); a.ring(3.6, 29.2, 30.2, '#a4463a'); a.ring(3.6, 30.2, 30.9, '#d9cdb4', hole=3.2)
a.ring(1.65, 30.2, 33, '#5c6f6c', 8)
for z, r in ((33, 2.1), (33.5, 1.6), (34, 1), (34.5, .5)): a.ring(r, z, z + .55, '#3d5c53', 8)
a.ring(.12, 35, 37.5, '#3d5c53', 6)

# ---------- 校區和拉芬斯堡、魏恩加滕的 8 個（2026-12-26） ----------
HIDE = []
# 圖磚裡的編號 = 2^45 + OpenStreetMap 的 way 編號
def hide(*ids): HIDE.extend(2 ** 45 + i for i in ids)
def inset(p, d):  # 輪廓往內縮 d 公尺，做四面斜屋頂
    from shapely.geometry import Polygon
    g = Polygon(p).buffer(-d, join_style=2); g = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    return [[[(x, y) for x, y in q.simplify(.15).exterior.coords[:-1]]] for q in g if q.area > 1.5]
def hip(a, p, z, h, run, c, n=6, over=.4):  # 四面斜屋頂：n 層，總高 h，縮到 run
    for i in range(n):
        q = inset(p, -over + (run + over) * i / n)
        if q: a.add(q, z + h * i / n, z + h * (i + 1) / n, c)
def gable(a, p, z, h, c, n=7, ends=0):  # 雙面斜屋頂，屋脊跟 p[0]→p[1] 平行；ends>0 時上半截兩端也收（半截山牆）
    for i in range(n):
        q = slab(p, -.03 + .5 * i / n); e = max(0, (i / n - .55)) * ends
        if e: q = [tuple(u + (v - u) * k for u, v in zip(q[j], q[j ^ 1])) for j, k in ((0, e), (1, e), (2, e), (3, e))]
        a.add([[q]], z + h * i / n, z + h * (i + 1) / n, c)
def wall(p, q, t0, t1, d=.3, off=0):  # 牆面 p→q 上從 t0 到 t1 的一塊板，往右手邊（外側）凸 d
    L = math.dist(p, q); ux, uy = (q[0] - p[0]) / L, (q[1] - p[1]) / L; nx, ny = uy, -ux; f = lambda t, k: (p[0] + (q[0] - p[0]) * t + nx * k, p[1] + (q[1] - p[1]) * t + ny * k)
    return [[f(t0, off), f(t1, off), f(t1, off + d), f(t0, off + d)]]
def steps(a, p, q, z, h, c, n=6, d=.9):  # 階梯形山牆
    for i in range(n): a.add([wall(p, q, .5 * i / n, 1 - .5 * i / n, d, -d + .15)], z + h * i / n + (0 if i else -.5), z + h * (i + 1) / n + .7, c)
def spire(a, r, z, h, c, n=8, k=6, o=(0, 0), rot=0):
    for i in range(k): a.add([[circ(r * (1 - i / k) + .06, n, rot, o)]], z + h * i / k, z + h * (i + 1) / k, c)

if '--old' not in sys.argv:
    CARD = 'DHBW 拉芬斯堡校區（商學）'
    # DHBW 主樓和學餐：白色平頂四層樓，一整排窗
    hide(618588800, 1446495647); a = At(47.779756, 9.613739)
    p = [(31.8, 2.5), (27.9, -6.7), (26.7, -6.1), (21.6, -17.9), (9.8, -13), (9.4, -14), (-6.4, -7.1), (-18, -2.5), (-20.9, -1.4), (-18.8, 4.1), (-25.5, 7), (-19.3, 20.8), (-12.2, 18.2), (-6.2, 16.1)]
    a.add([[p]], 0, 3.2, '#c4bfb4')
    for i in range(3): z = 3.2 + i * 3.5; a.add([[p]], z, z + 1.4, '#f4f1ea'); a.add(inset(p, .12), z + 1.4, z + 3, '#7f929c'); a.add([[p]], z + 3, z + 3.5, '#f4f1ea')
    a.add(inset(p, -.35), 13.7, 14.3, '#5f5b56')

    # 國際處旁的老劇院（Marktstraße 13）：粉紅山牆、兩個拱門、小尖塔
    CARD = 'DHBW 國際處'
    hide(267216125); a = At(47.781641, 9.614936); q = [(-18.9, -12.4), (-1.1, 8.5), (11.8, -1), (-8.3, -23.3)]; K = '#d98873'; G = '#a39a8c'
    a.add([[q]], 0, 11, K); gable(a, q, 11, 10, '#a9533d')
    L, R = q[0], q[3]
    for i in range(6): a.add([wall(L, R, .5 * i / 6, 1 - .5 * i / 6, .8, -.6)], 11 + i * 1.8, 12.8 + i * 1.8, K)
    a.add([wall(L, R, .08, .43), wall(L, R, .57, .92)], 0, 4.6, G); a.add([wall(L, R, .14, .37, .12, .3), wall(L, R, .63, .86, .12, .3)], 0, 3.9, '#4a4540')
    a.add([wall(L, R, t, t + .1, .15) for t in (.08, .26, .44, .62, .8)], 6.8, 9.4, '#6b5f5a'); a.add([wall(L, R, t, t + .08, .3, .15) for t in (.38, .54)], 13.4, 15.2, '#6b5f5a')
    for t, z in ((.03, 11.5), (.5, 21.6), (.97, 11.5)): a.add([wall(L, R, t - .025, t + .025, .7, -.5)], z, z + 2.6, '#7d857c')

    # 圖書館所在的 Klösterle：米色長樓、灰屋頂、東邊小禮拜堂和綠尖頂
    CARD = '拉芬斯堡校區圖書館'
    hide(131996325); a = At(47.77852, 9.609544); C = '#eee3c6'; R = '#75706c'
    p = [(-33.9, -24.5), (-26.8, 8), (-29.9, 8.8), (-30.4, 6.9), (-33.5, 7.7), (-36, 6.4), (-37.6, 8.8), (-37.3, 10.8), (-42.6, 12.1), (-40, 22.8), (25.8, 8), (23.2, -2.3), (37.3, -1.6), (30.2, -32), (17.2, -29), (23.2, -2.3), (10, .7), (8.8, -4.9), (-16, .7), (-22.4, -27.1)]
    p = p[:11] + [(26.3, 8), (37.3, -1.6)] + p[13:]
    a.add([[p]], 0, 10.5, C)
    for z in (1.6, 4.8, 8): a.add(inset(p, -.06), z, z + 1.5, '#cfc3a4')
    hip(a, p, 10.5, 4.5, 5, R, 5)
    p = [(23.2, -2.3), (26.1, 9.1), (38.1, 6.5), (42, 4.9), (44, 2.3), (43.4, -1), (40.1, -2.3), (37.3, -1.6)]; p = [(p0[0], p0[1]) for p0 in p]
    a.add([[p]], 0, 13, C); hip(a, p, 13, 6, 5, R, 6)
    a.add([[circ(1.1, 8, 0, (29.5, 3))]], 17, 21.5, '#4c5a55'); spire(a, 1.7, 21.5, 7, '#5f9482', o=(29.5, 3))

    # 拉芬斯堡車站：三層樓加四面斜屋頂（沒有清楚的照片，只做外形）
    CARD = '拉芬斯堡車站'
    hide(105342554); a = At(47.784385, 9.606468)
    p = [(-21.3, -25.5), (-3.9, 15.3), (-2.1, 19.6), (-1.1, 22), (7, 40.4), (19, 35.3), (12.5, 20.2), (11.5, 17.9), (12.3, 17.5), (10.9, 14.3), (9.1, 10), (8.1, 7.7), (7.4, 7.9), (4.1, .3), (4.9, -.1), (-.7, -13), (-4.6, -22.1), (-4.5, -22.6), (-8.2, -31.2), (-11.8, -29.6), (-18.2, -26.8)]
    a.add([[p]], 0, 10, '#ece0c8'); a.add(inset(p, -.12), 3.4, 3.8, '#c9b896'); a.add(inset(p, -.12), 6.8, 7.1, '#c9b896'); hip(a, p, 10, 4.2, 5.5, '#b3674e')

    # 市政廳：紅牆、階梯形山牆
    CARD = '拉芬斯堡市政廳：登記地址'
    hide(190180752); a = At(47.781564, 9.614013); K = '#bf4a40'; T1 = '#a65a42'
    p = [(-12.3, 18), (22.2, 14.8), (20.5, 6.1), (15.8, -5.3), (9, -18.4), (-6.2, -13.1), (-6, -6.9), (-9.1, -6.4), (-8.3, .3), (-13, 1.2), (-12.7, 9.7)]
    a.add([[p]], 0, 11.5, K)
    q = [(-6.2, -13.1), (4.5, 16.4), (22.2, 14.8), (9, -18.4)]; gable(a, q, 11.5, 11, T1); w = [(-12.8, 1.2), (3, .5), (6, 16.3), (-12.3, 18)]; gable(a, w, 11.5, 9, T1)
    steps(a, q[0], q[3], 11.5, 11, K); steps(a, q[2], q[1], 11.5, 11, K); steps(a, w[3], w[0], 11.5, 9, K)
    a.add([wall(q[0], q[3], t, t + .11, .18) for t in (.1, .33, .56, .79)], 6.2, 9.4, '#efe6d4'); a.add([wall(q[0], q[3], t, t + .07, .1, .18) for t in (.12, .35, .58, .81)], 6.6, 9, '#59605f')
    a.add([wall(q[0], q[3], .4, .6, .18)], 0, 3.6, '#59423a')

    # 福音市教堂：長屋頂、東面高山牆、綠尖頂鐘塔（各段高度照圖資）
    CARD = '福音市教堂（拉芬斯堡）'
    hide(143090560, 476089819, 476089821, 476089822, 476089823, 476089824, 476089825); C = '#d3bd8c'; R = '#8e5a48'; G = '#5fa58c'
    a = At(47.780603, 9.612789); a.add([[[(-14.5, 1.4), (35.9, -13.1), (38.1, -6), (-12.2, 9.2)]]], 0, 9.5, C); a.add([[[(-13.8, 2.6), (36.3, -11.8), (37.7, -7.2), (-12.6, 7.9)]]], 9.5, 11.5, R)
    a = At(47.780373, 9.612727); q = [(-16.6, 4.7), (23, -1.8 - 4.9), (24.7, 4.3 - 4.9), (-13.4, 15.5 - 4)]
    q = [(-16.6, 4.7), (14.4, .7 - 5), (16, 5), (-14.4, 12)]; a.add([[q]], 0, 9.5, C); a.add([[slab(q, .12)]], 9.5, 11.5, R)
    a = At(47.780518, 9.612699); q = [(-10.8, .5), (26.8, -11.9), (30, 0), (-7.8, 10.8)]; a.add([[q]], 0, 15, C); gable(a, q, 15, 10, R)
    a = At(47.780442, 9.613249); q = [(-14.3, -3.3), (10, -11.2), (13.9, 1.2), (-11.1, 8.5)]; a.add([[q]], 0, 17, C); gable(a, q, 17, 13, R, 8)
    for i in range(7): a.add([wall(q[1], q[2], .5 * i / 7, 1 - .5 * i / 7, .8, -.6)], 17 + i * 1.95, 18.95 + i * 1.95, C)
    a.add([wall(q[1], q[2], t, t + .12, .15, .1) for t in (.18, .44, .7)], 4, 13.5, '#5c5648')
    m = ((q[1][0] + q[2][0]) / 2 - .5, (q[1][1] + q[2][1]) / 2); a.add([[circ(.8, 8, 0, m)]], 30.5, 34, C); spire(a, 1, 34, 5, '#6b7f76', k=4, o=m)
    a = At(47.780368, 9.613076); q = [(3, -4.2), (5, 2.8), (-1.4, 4.9), (-3.4, -2)]; o = (sum(x for x, _ in q) / 4, sum(y for _, y in q) / 4); q = [(x - o[0], y - o[1]) for x, y in q]; a = At(47.780368 + o[1] / 111200, 9.613076 + o[0] / (111320 * math.cos(math.radians(47.78))))
    a.add([[q]], 0, 31, C)
    for z in (9, 17, 24, 30.4): a.add([[scale(q, 1.09)]], z, z + .7, '#b79f6d')
    q = scale(q, .92); a.add([[q]], 31, 43.5, C); a.add(faces(q, 2.3, .16), 32.5, 37.5, '#544c3e'); a.add(faces(q, 2.2, .18), 38.8, 41, '#8a3f36'); a.add([[scale(q, 1.28)]], 43.5, 44.4, G)
    spire(a, 4.3, 44.4, 11.6, G, 8, 9, rot=T / 16); a.ring(.14, 56, 58.5, '#8a7a50', 6)

    # Kornhaus：白牆、大片紅屋頂、兩端山牆上半截斜收
    CARD = 'Kornhaus 老穀倉（拉芬斯堡）'
    hide(143090569); a = At(47.780791, 9.613921); q = [(-10.5, -19.6), (-9.5, 20.3), (11.3, 19.2), (8.7, -19.8)]; W = '#f2eee4'; S = '#a7a672'
    a.add([[q]], 0, 7.5, W); gable(a, q, 7.5, 12, '#b25a3c', 8, .55)
    for p0, p1 in ((q[0], q[3]), (q[2], q[1])):
        for i in range(5): a.add([wall(p0, p1, .5 * i / 8, 1 - .5 * i / 8, .5, -.35)], 7.5 + i * 1.5, 9 + i * 1.5, W)
        a.add([wall(p0, p1, t, t + .07, .12, .12) for t in (.1, .27, .66, .83)], 4.6, 6.4, S); a.add([wall(p0, p1, t, t + .07, .12, .15) for t in (.22, .36, .57, .71)], 8.4, 10, S); a.add([wall(p0, p1, .42, .58, .14, .12)], 0, 4, '#45403a')

    # 魏恩加滕聖馬丁大教堂：弧形正面、雙塔、綠圓頂（圓頂高照圖資，雙塔看照片估）
    CARD = '聖馬丁大教堂'
    hide(24504064, 480845141); a = At(47.809211, 9.644429); C = '#ddd2ba'; F1 = '#c8bfab'; R = '#b85f43'; G = '#84a396'
    p = [(-24.6, 14.6), (10.3, 14.6), (12.4, 17.5), (16.1, 21.1), (21, 21.9), (25.6, 19.8), (28.1, 15.1), (54, 14.4), (54, 10.6), (63.5, 10.8), (66.6, 7.1), (68.5, 1.2), (67.7, -5.4), (63.2, -11.3), (54, -11.4), (54, -14.9), (52.6, -18), (29.7, -18), (27.8, -21.3), (22.3, -24.1), (15, -22), (11.4, -15.4), (-24.4, -15)]
    a.add([[p]], 0, 22, C); a.add(inset(p, -.4), 21.2, 22, F1)
    f = [(-24.6, 15), (-32, 12), (-33, 10), (-36.5, 8.5), (-39, 6), (-40.7, 3), (-40.9, -2), (-39.7, -6), (-36.5, -9), (-32.6, -10.6), (-31.8, -12.8), (-24.4, -15)]
    a.add([[f]], 0, 25, F1); a.add(inset(f, -.4), 24.3, 25.2, '#b3a993')
    for y, z in ((8, 25.2), (6, 27.6), (3.6, 30)): a.add([[[(-38.5, y - .5), (-38.5, -y - .5), (-34.5, -y - .5), (-34.5, y - .5)]]], z, z + 2.4, F1)
    a.add([[[(-38.4 + dx, -.5 + dy) for dx, dy in circ(.45, 6)]]], 32.4, 36, '#c9a94e')
    gable(a, [(-24.4, 14.4), (12, 14.4), (12, -15), (-24.4, -15)], 22, 9, R); gable(a, [(28, 13), (55, 13), (55, -14), (28, -14)], 22, 8, R)
    a.add([[circ(8.6, 16, 0, (20.3, 12.6))], [circ(8.6, 16, 0, (20.3, -14.8))]], 22, 23.5, '#8a6f60'); a.add([[circ(6, 16, 0, (20.3, 12.6))], [circ(6, 16, 0, (20.3, -14.8))]], 23.5, 25, '#8a6f60')
    a.add([[circ(8, 14, 0, (59, -.3))]], 22, 24.5, '#8a6f60')
    d = (20, -1.2); a.add([[circ(10.4, 16, 0, d)]], 22, 41, C); a.add([[circ(10.9, 16, 0, d)]], 40.4, 41.4, F1); a.add([[[(x + d[0], y + d[1]) for x, y in sector(10.2, 10.6, T * i / 8 + .39, .1)]] for i in range(8)], 31, 38, '#5a5a55')
    for z, r in ((41.4, 10.3), (44, 10), (46.6, 9.2), (49, 8), (51.4, 6.4), (53.6, 4.4), (55.4, 2.8)): a.add([[circ(r, 16, 0, d)]], z, z + 2.7, G)
    a.add([[circ(1.9, 8, 0, d)]], 57.5, 62, C); a.add([[circ(2.2, 8, 0, d)]], 62, 63.2, G); a.add([[circ(1.2, 8, 0, d)]], 63.2, 64.6, G); a.add([[circ(.15, 6, 0, d)]], 64.6, 67, '#a8975a')
    for y in (18.4, -18.7):
        t = At(47.809211 + y / 111200, 9.644429 - 29.3 / (111320 * math.cos(math.radians(47.8092)))); q = [(-4.8, -4), (4.8, -4), (4.8, 4), (-4.8, 4)]
        t.add([[q]], 0, 28, F1); t.add([[scale(q, 1.08)]], 27.4, 28.4, '#b3a993'); t.add(faces(q, 2, .15), 8, 13, '#5a5a55'); t.add(faces(q, 2, .15), 17, 22, '#5a5a55')
        t.ring(4.4, 28.4, 42, F1, 8, T / 16); t.add([[sector(4, 4.25, T * i / 4, .24)] for i in range(4)], 34, 40, '#5a5a55'); t.add([[sector(4, 4.3, T * i / 4, .2)] for i in range(4)], 30, 32.2, '#c9a94e'); t.ring(4.8, 42, 42.9, '#b3a993', 8, T / 16)
        for z, r in ((42.9, 4.3), (44, 4), (45.1, 3.2), (46.2, 2.2)): t.ring(r, z, z + 1.2, G, 12)
        t.ring(1.3, 47.4, 50, F1, 8); t.ring(1.7, 50, 51, G, 8); t.ring(1, 51, 52, G, 8); t.ring(.14, 52, 55.5, '#a8975a', 6)

# ---------- 其餘有卡片的建築（2026-12-27）：輪廓在 models.json，做法在 models.py ----------
if not {'--old', '--13'} & set(sys.argv):
    import models; models.build(sys.modules[__name__])

_P = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'places.json').read_text(encoding='utf-8'))['places']; _zh = {p['zh'] for p in _P}
assert not (bad := {f['properties']['p'] for f in F} - _zh), f'模型對不到卡片：{bad}'
# 一棟裡有好幾張卡：點建築時先列出來選。看圓點有沒有落在貼地那層的輪廓裡
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union
_G = {}
for f in F:
    if f['properties']['b'] < 1: _G.setdefault(f['properties']['p'], []).extend(Polygon(p[0], p[1:]).buffer(0) for p in f['geometry']['coordinates'])
ALSO = {k: o for k, g in _G.items() if (u := unary_union(g).buffer(1e-5)) and (o := [p['zh'] for p in _P if p['zh'] != k and u.contains(Point(p['lon'], p['lat']))])}
out = pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'landmarks.json'
out.write_text(json.dumps({'type': 'FeatureCollection', 'hide': HIDE, 'also': ALSO, 'features': F}, separators=(',', ':')), encoding='utf-8'); print(len(F), '塊', out.stat().st_size // 1024, 'KB')
