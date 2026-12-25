"""五個地標：把簡單形狀一層層疊起來，輸出 docs/landmarks.json（每塊有底高 b、頂高 h、顏色 c）。
輪廓與總高取自 OpenStreetMap，各層比例看照片估的，不是測繪資料。"""
import json, math, pathlib
F = []
class At:
    def __init__(s, lat, lon): s.lat, s.lon = lat, lon
    def ll(s, p): return [round(s.lon + p[0] / (111320 * math.cos(math.radians(s.lat))), 7), round(s.lat + p[1] / 111200, 7)]
    def xy(s, lat, lon): return ((lon - s.lon) * 111320 * math.cos(math.radians(s.lat)), (lat - s.lat) * 111200)
    def add(s, polys, b, h, c):
        # polys: [[外圈, 洞...], ...]；同一層放同一個圖形，貼地高度才會一致
        close = lambda r: [s.ll(p) for p in r] + [s.ll(r[0])]
        F.append({'type': 'Feature', 'geometry': {'type': 'MultiPolygon', 'coordinates': [[close(r) for r in p] for p in polys]}, 'properties': {'b': round(b, 2), 'h': round(h, 2), 'c': c}})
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
a = At(47.779353, 9.615553); W = '#f3efe4'
a.ring(5.75, 0, 12, W); a.ring(5.5, 12, 40.5, W); a.ring(5.75, 40.5, 41.2, '#d9d2c0'); a.ring(6, 41.2, 48.2, W)
a.add([[sector(5.8, 6.08, T * i / 8, .07)] for i in range(8)], 43.8, 45.4, '#5d5a52')
a.ring(6, 48.2, 49.2, W, hole=5.1)
m = [[sector(5.1, 6, T * i / 12, .17)] for i in range(12)]; a.add(m, 49.2, 50.5, W); a.add([[sector(4.95, 6.2, T * i / 12, .2)] for i in range(12)], 50.5, 51, '#b5533a')
a.ring(.18, 48.2, 57, '#8b8f90', 6)

# Blaserturm：方塔、四面鐘、上面疊八角小樓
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
a = At(47.648624, 9.482092); q = [a.xy(*p) for p in [(47.648594, 9.48208), (47.648599, 9.48206), (47.648611, 9.482046), (47.648624, 9.482049), (47.648659, 9.482113), (47.648626, 9.482147)]]; K = '#474f54'
a.add([[[(x + dx, y + dy) for dx, dy in circ(.17, 6)]] for x, y in q], 0, 22, K)
for i in range(1, 10): a.add([[scale(q, 1.08)]], i * 2.3, i * 2.3 + .28, K)
a.add([[scale(q, 1.08), scale(q, 1.0)[::-1]]], 21.7, 22, K)

# 林道新燈塔
a = At(47.542921, 9.683591); W = '#efe6d2'; R = '#97897a'
a.ring(7.2, 0, 2.6, R, 8, T / 16); a.ring(5.6, 2.6, 5.2, R, 8, T / 16)
for i in range(6): a.ring(3.85 - i * .15, 5.2 + i * 3.9, 9.1 + i * 3.9, W)
a.add([[sector(3, 3.4, T * i / 4 + .6, .3)] for i in range(4)], 21.6, 23.6, '#44605a')
a.ring(3.3, 28.6, 29.2, R); a.ring(3.6, 29.2, 30.2, '#a4463a'); a.ring(3.6, 30.2, 30.9, '#d9cdb4', hole=3.2)
a.ring(1.65, 30.2, 33, '#5c6f6c', 8)
for z, r in ((33, 2.1), (33.5, 1.6), (34, 1), (34.5, .5)): a.ring(r, z, z + .55, '#3d5c53', 8)
a.ring(.12, 35, 37.5, '#3d5c53', 6)

out = pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'landmarks.json'
out.write_text(json.dumps({'type': 'FeatureCollection', 'features': F}, separators=(',', ':')), encoding='utf-8'); print(len(F), '塊', out.stat().st_size // 1024, 'KB')
