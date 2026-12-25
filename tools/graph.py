"""把 OSM 道路做成離線路網。用法: python graph.py <ways.json> <barriers.json> [--write]
沒有 --write 只輸出到 <ways.json 同資料夾>/graph.bin；有的話切成分段放進 docs/data 並更新 manifest。
ways.json：Overpass 抓 47.53,9.24,47.95,9.87（分六塊抓再合併） 的 highway（不含高速公路）；barriers.json：同範圍 access=no|private 的 barrier 節點。
格式（小端序）：'BSG2'、節點數 N、路段數 E、形狀點數 S（uint32），接著
  節點 lon[N] lat[N] int32（1e-6 度）；路段 a[E] b[E] geo[E+1] uint32（geo 是形狀點起點，不含兩端）
  形狀點 lon[S] lat[S] int32；ele[N] len[E] uint16（0.1 公尺）
  walk[E] bikeF[E] bikeB[E] uint8（成本倍率×10，0=不能走，255=牽車）
  winter[E] uint8（冬天步行再乘的倍率×10；41=階梯、31=有扶手的階梯）"""
import sys, json, math, struct, io, pathlib, hashlib, collections
import numpy as np
from PIL import Image
from pmtiles.reader import Reader
here = pathlib.Path(__file__).resolve().parent; data = here.parent / 'docs' / 'data'
src = pathlib.Path(sys.argv[1]); man = json.loads((data / 'manifest.json').read_text(encoding='utf-8'))
E = json.loads(src.read_text(encoding='utf-8'))['elements']
XY = {e['id']: (e['lon'], e['lat']) for e in E if e['type'] == 'node'}
ways = [e for e in E if e['type'] == 'way']
YES = {'yes', 'designated', 'permissive', 'official', 'destination', 'customers'}; NO = {'no', 'private', 'permit', 'employees', 'restricted', 'delivery', 'delivery;private', 'military', 'use_sidepath'}
bar = {e['id']: e['tags'] for e in json.loads(pathlib.Path(sys.argv[2]).read_text(encoding='utf-8'))['elements']}
stop_w = {i for i, t in bar.items() if t.get('foot') not in YES}; stop_b = {i for i, t in bar.items() if t.get('bicycle') not in YES}

def speed(t):
    try: return int(t.get('maxspeed', '').split()[0])
    except Exception: return 0
def lane(t): return any(t.get('cycleway' + s) in ('lane', 'track', 'shared_lane', 'opposite_lane') for s in ('', ':both', ':right', ':left'))
def walk(t):
    h, f, a = t['highway'], t.get('foot'), t.get('access')
    if t.get('motorroad') == 'yes' or f in NO or h in ('busway', 'escape', 'corridor', 'elevator', 'platform', 'proposed'): return 0
    if a in NO and f not in YES: return 0
    side = any(t.get('sidewalk' + s) in ('yes', 'both', 'left', 'right', 'separate') for s in ('', ':both', ':left', ':right'))
    if h.startswith('trunk') and not side and f not in YES: return 0
    if h.startswith(('primary', 'secondary', 'tertiary')) and not side and f not in YES and speed(t) >= 70: return 4 # 車快又沒人行道，幾乎不走
    if h == 'cycleway' and f not in YES: return 1.3
    if t.get('sac_scale') in ('mountain_hiking', 'demanding_mountain_hiking'): return 2
    return 1
def winter(t):
    """雪或結冰時走起來的麻煩程度。坡度在算路時另外加"""
    h, s, k = t['highway'], t.get('surface'), t.get('tracktype')
    if h == 'steps': return 3.1 if t.get('handrail') in ('yes', 'both', 'left', 'right') else 4.1
    if t.get('winter_service') == 'no' or t.get('winter_road') == 'no': return 4
    if t.get('covered') in ('yes', 'colonnade', 'arcade') or t.get('indoor') == 'yes' or t.get('tunnel') in ('yes', 'building_passage', 'covered', 'passage'): return .7
    if k in ('grade3', 'grade4', 'grade5') or s in ('grass', 'ground', 'dirt', 'earth', 'mud', 'sand', 'unpaved'): return 3
    if s in ('gravel', 'fine_gravel', 'compacted', 'pebblestone', 'wood') or k == 'grade2' or (h in ('path', 'track', 'bridleway') and not s): return 2
    if s in ('sett', 'cobblestone', 'unhewn_cobblestone', 'metal'): return 1.2
    if h in ('footway', 'path', 'cycleway') and t.get('lit') == 'no': return 1.3
    return 1
PUSH = 25.5
def bike(t):
    h, b, a, v = t['highway'], t.get('bicycle'), t.get('access'), t.get('vehicle')
    if t.get('motorroad') == 'yes' or h in ('steps', 'busway', 'escape', 'corridor', 'elevator', 'platform', 'proposed') or b in ('private',): return 0
    on = b in YES; push = PUSH if walk(t) else 0
    if b == 'use_sidepath': return 0
    if b in ('no', 'dismount'): return push
    if not on and (a in NO or v in NO or (v and set(v.split(';')) <= {'agricultural', 'forestry', 'bus'})): return push
    if h in ('footway', 'pedestrian', 'bridleway') and not on: return push
    if t.get('sac_scale') in ('mountain_hiking', 'demanding_mountain_hiking'): return push
    g = {'cycleway': .9, 'footway': 1.05, 'path': 1.1, 'pedestrian': 1.3, 'living_street': 1, 'residential': 1, 'service': 1.1, 'track': 1.1, 'unclassified': 1.1, 'tertiary': 1.4, 'secondary': 1.9, 'primary': 2.4, 'trunk': 3}.get(h.replace('_link', ''), 1.3)
    if h in ('path', 'footway', 'track') and b == 'designated': g = .95
    if t.get('bicycle_road') == 'yes': g = .9
    if h in ('tertiary', 'secondary', 'primary', 'trunk', 'unclassified') and not lane(t) and speed(t) >= 70: g *= 1.4
    if lane(t) and g > 1.2: g = max(1.15, g * .65)
    s, k, q = t.get('surface'), t.get('tracktype'), t.get('smoothness')
    if s in ('grass', 'ground', 'dirt', 'earth', 'mud', 'sand', 'unpaved', 'pebblestone') or k in ('grade3',): g *= 1.35
    elif s in ('gravel', 'fine_gravel', 'compacted', 'cobblestone', 'sett') or k == 'grade2': g *= 1.12
    elif h in ('path', 'track') and not s and k != 'grade1' and b != 'designated': g *= 1.2
    if k in ('grade4', 'grade5') or q in ('very_bad', 'horrible', 'very_horrible', 'impassable'): g *= 1.7
    return min(g, 8)
def way1(t, c):
    """腳踏車的單行規定，回傳（順向、逆向）"""
    o, ob = t.get('oneway'), t.get('oneway:bicycle'); one = ob if ob in ('yes', 'no', '-1') else ('no' if str(t.get('cycleway', '')).startswith('opposite') else o)
    if one is None and t.get('junction') in ('roundabout', 'circular'): one = 'yes'
    if c == PUSH: return c, c
    return (0, c) if one == '-1' else (c, 0) if one == 'yes' else (c, c)

# --- 高度 ---
def archive(n): b = b''.join((data / f"{p['sha']}.bin").read_bytes() for p in man['files'][n]['parts']); return Reader(lambda o, m: b[o:o+m])
rds = [archive(n) for n in ('terrain', 'terrain2') if n in man['files']]; tiles = {}
def pix(X, Y):
    k = (X // 512, Y // 512)
    if k not in tiles:
        im = np.asarray(Image.open(io.BytesIO(next(t for r in rds if (t := r.get(12, *k))))).convert('RGB')).astype(float); tiles[k] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
    return tiles[k][Y % 512, X % 512]
def ele(lon, lat):
    n = 4096 * 512; x = (lon + 180) / 360 * n - .5; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - .5
    X, Y = int(x), int(y); fx, fy = x - X, y - Y
    return (pix(X, Y) * (1-fx) + pix(X+1, Y) * fx) * (1-fy) + (pix(X, Y+1) * (1-fx) + pix(X+1, Y+1) * fx) * fy

KX = 111320 * math.cos(math.radians(47.72)); KY = 111195
def d(p, q): return math.hypot((p[0]-q[0]) * KX, (p[1]-q[1]) * KY)
def simp(P, tol=1.0):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; ax, ay = a[0]*KX, a[1]*KY; bx, by = b[0]*KX-ax, b[1]*KY-ay; L = bx*bx+by*by; best = (0, 0)
    for i in range(1, len(P)-1):
        px, py = P[i][0]*KX-ax, P[i][1]*KY-ay; u = max(0, min(1, (px*bx+py*by)/L)) if L else 0; best = max(best, (math.hypot(px-u*bx, py-u*by), i))
    return simp(P[:best[1]+1], tol)[:-1] + simp(P[best[1]:], tol) if best[0] > tol else [a, b]

raw = []; use = collections.Counter()
for w in ways:
    t = w['tags']
    if t.get('area') == 'yes' and t['highway'] != 'pedestrian': continue
    c = walk(t), *way1(t, bike(t)), winter(t)
    if not any(c[:3]): continue
    run = []  # 只留範圍內的部分，伸出去的切掉
    for n in w['nodes'] + [None]:
        if n is not None and 9.235 <= XY[n][0] <= 9.875 and 47.525 <= XY[n][1] <= 47.955: run.append(n); continue
        if len(run) > 1: raw.append((run, c)); use.update(run); use.update((run[0], run[-1]))
        run = []
edges = []
for ns, c in raw:
    s = 0
    for i in range(1, len(ns)):
        if use[ns[i]] > 1 or i == len(ns)-1 or ns[i] in bar or sum(d(XY[ns[k-1]], XY[ns[k]]) for k in range(s+1, i+1)) > 3000:
            seg = ns[s:i+1]; s = i
            wk = 0 if stop_w & {seg[0], seg[-1]} else c[0]; bk = (0, 0) if stop_b & {seg[0], seg[-1]} else c[1:3]
            if seg[0] != seg[-1] or len(seg) > 2: edges.append([seg, wk, *bk, c[3]])
# --- 只留互相走得到的最大一塊，附近點才不會落在孤島上 ---
def scc(arcs):
    G, R = collections.defaultdict(list), collections.defaultdict(list)
    for a, b in arcs: G[a].append(b); R[b].append(a)
    def reach(g, s):
        seen = {s}; st = [s]
        while st:
            for y in g[st.pop()]:
                if y not in seen: seen.add(y); st.append(y)
        return seen
    left = sorted(G, key=lambda n: -len(G[n])); best = set()
    for s in left[:400]:
        if s in best: continue
        c = reach(G, s) & reach(R, s)
        if len(c) > len(best): best = c
        if len(best) > len(G) / 2: break
    return best
W = scc([p for e in edges if e[1] for p in ((e[0][0], e[0][-1]), (e[0][-1], e[0][0]))])
B = scc([p for e in edges for p in ([(e[0][0], e[0][-1])] if e[2] else []) + ([(e[0][-1], e[0][0])] if e[3] else [])])
for e in edges:
    if e[0][0] not in W or e[0][-1] not in W: e[1] = 0
    if e[0][0] not in B or e[0][-1] not in B: e[2] = e[3] = 0
n0 = len(edges); edges = [e for e in edges if any(e[1:4])]
ids = {}; [ids.setdefault(n, len(ids)) for e in edges for n in (e[0][0], e[0][-1])]
q = lambda v: round(v * 1e6); nodes = [XY[n] for n in ids]; geo = [0]; shp = []; ln = []
for e in edges:
    P = [XY[n] for n in e[0]]; L = sum(d(P[i-1], P[i]) for i in range(1, len(P))); ln.append(round(L * 10)); assert ln[-1] < 65536, L
    shp += simp(P)[1:-1]; geo.append(len(shp))
u8 = lambda k: np.array([0 if not e[k] else max(1, round(e[k] * 10)) for e in edges], 'u1')
A = lambda x, t: np.array(x, t).tobytes()
out = b'BSG2' + struct.pack('<III', len(nodes), len(edges), len(shp)) + A([q(p[0]) for p in nodes], '<i4') + A([q(p[1]) for p in nodes], '<i4') + A([ids[e[0][0]] for e in edges], '<u4') + A([ids[e[0][-1]] for e in edges], '<u4') + A(geo, '<u4') \
    + A([q(p[0]) for p in shp], '<i4') + A([q(p[1]) for p in shp], '<i4') + A([round(ele(*p) * 10) for p in nodes], '<u2') + A(ln, '<u2') + u8(1).tobytes() + u8(2).tobytes() + u8(3).tobytes() + u8(4).tobytes()
(src.parent / 'graph.bin').write_bytes(out)
print('節點', len(nodes), '路段', len(edges), '/', n0, '形狀點', len(shp), f'{len(out)/1048576:.1f} MB', '步行', sum(e[1] > 0 for e in edges), '騎車', sum(e[2] > 0 for e in edges), '牽車', sum(e[2] == PUSH for e in edges))
if '--write' in sys.argv:
    old = {p['sha'] for p in man['files'].get('graph', {}).get('parts', [])}; parts = []
    for i in range(0, len(out), man['partSize']):
        c = out[i:i+man['partSize']]; s = hashlib.sha256(c).hexdigest()[:16]; (data / f'{s}.bin').write_bytes(c); parts.append({'sha': s, 'size': len(c)})
    for s in old - {p['sha'] for p in parts}: (data / f'{s}.bin').unlink(missing_ok=True)
    man['files']['graph'] = {'size': len(out), 'parts': parts}; (data / 'manifest.json').write_text(json.dumps(man), encoding='utf-8')
