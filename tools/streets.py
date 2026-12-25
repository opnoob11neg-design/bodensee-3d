"""從 OSM 道路和市鎮邊界（admin_level=8，out geom）做街道搜尋清單。用法: python streets.py <ways.json> <admin.json>
輸出 docs/streets.json：{towns:[名稱], s:[[街名, 城鎮編號, lon, lat], ...]}"""
import sys, json, math, collections, pathlib
E = json.load(open(sys.argv[1], encoding='utf-8'))['elements']; N = {e['id']: (e['lon'], e['lat']) for e in E if e['type'] == 'node'}
ZH = {'Ravensburg': '拉芬斯堡', 'Weingarten': '魏恩加滕', 'Friedrichshafen': '腓特烈港', 'Meckenbeuren': '梅肯博伊倫'}
# 市鎮邊界：外圈線段，用射線法判斷點在哪個市鎮
T = [(e['tags']['name'], [(a['lon'], a['lat'], b['lon'], b['lat']) for m in e['members'] if m['type'] == 'way' and m.get('role') != 'inner' and m.get('geometry') for a, b in zip(m['geometry'], m['geometry'][1:])]) for e in json.load(open(sys.argv[2], encoding='utf-8'))['elements']]
T = [(n, S, (min(s[0] for s in S), min(s[1] for s in S), max(s[0] for s in S), max(s[1] for s in S))) for n, S in T if S]
d = lambda a, b: math.hypot((a[0]-b[0]) * 74900, (a[1]-b[1]) * 111200)
def town(p):
    x, y = p
    for n, S, (w, u, e, o) in T:
        if not (w <= x <= e and u <= y <= o): continue
        if sum((y1 > y) != (y2 > y) and x < (x2-x1) * (y-y1) / (y2-y1) + x1 for x1, y1, x2, y2 in S) % 2: return ZH.get(n, n)
    return ''
G = collections.defaultdict(list)
for w in E:
    if w['type'] != 'way' or not w['tags'].get('name'): continue
    P = [N[n] for n in w['nodes']]; m = P[len(P)//2]
    if 9.24 <= m[0] <= 9.87 and 47.53 <= m[1] <= 47.95: G[w['tags']['name'], town(m)].append((sum(d(a, b) for a, b in zip(P, P[1:])), m))
towns = sorted({k[1] for k in G}); out = []
for (n, t), S in sorted(G.items()):
    L = sum(s[0] for s in S); c = [sum(s[0] * s[1][i] for s in S) / max(L, 1e-9) for i in (0, 1)]
    p = min(S, key=lambda s: d(s[1], c))[1]; out.append([n, towns.index(t), round(p[0], 5), round(p[1], 5)])
f = pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'streets.json'
f.write_text(json.dumps({'towns': towns, 's': out}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(len(out), '條', len(towns), '個地名', f.stat().st_size // 1024, 'KB', [o for o in out if o[0] in ('Saumweg', 'Tettnanger Straße')], [towns[o[1]] for o in out if o[0] in ('Saumweg', 'Tettnanger Straße')])
