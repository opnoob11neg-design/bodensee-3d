"""從遠端 PMTiles 只抓指定範圍，合併相鄰區段以減少請求數。
用法: python extract.py <url> <out.pmtiles> "minz-maxz:w,s,e,n" ["minz-maxz:w,s,e,n" ...] [--dry]"""
import sys, math, gzip, json, bisect, time
from concurrent.futures import ThreadPoolExecutor
import requests
from pmtiles.tile import deserialize_header, deserialize_directory, zxy_to_tileid, Compression
from pmtiles.writer import Writer

args = [a for a in sys.argv[1:] if a != '--dry']; dry = '--dry' in sys.argv
url, out, regions = args[0], args[1], args[2:]
S = requests.Session(); S.headers['User-Agent'] = 'bodensee-map-build/1.0'
S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=8))

def get(off, n):
    for t in range(5):
        try:
            r = S.get(url, headers={'Range': f'bytes={off}-{off+n-1}'}, timeout=60)
            if r.status_code == 206 and len(r.content) == n: return r.content
            err = f'HTTP {r.status_code} len {len(r.content)}'
        except requests.RequestException as e: err = str(e)
        time.sleep(2 ** t)
    raise RuntimeError(f'range {off}+{n}: {err}')

def tx(lon, z): return int((lon + 180) / 360 * 2**z)
def ty(lat, z):
    r = math.radians(lat); return int((1 - math.asinh(math.tan(r)) / math.pi) / 2 * 2**z)

want = set()
for reg in regions:
    zs, bb = reg.split(':'); a, b = map(int, zs.split('-')); w, s, e, n = map(float, bb.split(','))
    for z in range(a, b + 1):
        for x in range(tx(w, z), tx(e, z) + 1):
            for y in range(ty(n, z), ty(s, z) + 1): want.add(zxy_to_tileid(z, x, y))
want = sorted(want)

h = deserialize_header(get(0, 127))
root = deserialize_directory(get(h['root_offset'], h['root_length']))
meta = json.loads(gzip.decompress(get(h['metadata_offset'], h['metadata_length'])))

def resolve(dirn, ids):
    """回傳 {tileid: (offset,len)} 與需要再讀的葉目錄"""
    keys = [d.tile_id for d in dirn]; hit, leaves = {}, {}
    for t in ids:
        i = bisect.bisect_right(keys, t) - 1
        if i < 0: continue
        d = dirn[i]
        if d.run_length == 0: leaves.setdefault((d.offset, d.length), []).append(t)
        elif t < d.tile_id + d.run_length: hit[t] = (d.offset, d.length)
    return hit, leaves

found, todo = resolve(root, want)
with ThreadPoolExecutor(6) as ex:
    while todo:
        items = list(todo.items()); todo = {}
        raws = ex.map(lambda it: get(h['leaf_directory_offset'] + it[0][0], it[0][1]), items)
        for (k, ids), raw in zip(items, raws):
            f, l = resolve(deserialize_directory(raw), ids); found.update(f); todo.update(l)
    uniq = sorted(set(found.values()))
    size = sum(n for _, n in uniq)
    print(f'要 {len(want)} 格，找到 {len(found)} 格，{size/1048576:.1f} MB', flush=True)
    if dry: sys.exit()
    runs = []
    for o, n in uniq:
        if runs and o - (runs[-1][0] + runs[-1][1]) < 65536 and runs[-1][1] < 8 << 20:
            runs[-1][1] = max(runs[-1][1], o + n - runs[-1][0]); runs[-1][2].append((o, n))
        else: runs.append([o, n, [(o, n)]])
    print(f'{len(runs)} 次請求', flush=True)
    blob = {}
    def grab(r):
        b = get(h['tile_data_offset'] + r[0], r[1])
        return [((o, n), b[o - r[0]:o - r[0] + n]) for o, n in r[2]]
    for part in ex.map(grab, runs): blob.update(part)

ws = [list(map(float, r.split(':')[1].split(','))) for r in regions]
W, So, E, N = min(b[0] for b in ws), min(b[1] for b in ws), max(b[2] for b in ws), max(b[3] for b in ws)
with open(out, 'wb') as f:
    w = Writer(f)
    for t in sorted(found): w.write_tile(t, blob[found[t]])
    w.finalize({'tile_type': h['tile_type'], 'tile_compression': h['tile_compression'],
        'min_lon_e7': int(W*1e7), 'min_lat_e7': int(So*1e7), 'max_lon_e7': int(E*1e7), 'max_lat_e7': int(N*1e7),
        'center_zoom': 11, 'center_lon_e7': int(9.48*1e7), 'center_lat_e7': int(47.65*1e7)}, meta)
print('完成', out)
