"""住處附近用：從 OSM 做全區的公車站、超市、藥局清單。用法: python -X utf8 tools/near.py <overpass.json>
輸出 docs/near.json：{b:[[站名,lon,lat]…], s:[超市…], p:[藥局…]}
查詢（out center）：nwr[highway=bus_stop]、nwr[shop=supermarket]、nwr[amenity=pharmacy]，範圍 47.53,9.24,47.95,9.87"""
import sys, json, math, pathlib
E = json.load(open(sys.argv[1], encoding='utf-8'))['elements']; out = {'b': [], 's': [], 'p': []}
# 不是一般超市的不列；拉芬斯堡的 St. Georg Apotheke 在藥局名錄查不到（2027-01-01）
SKIP = {'Italmarket', 'Lorenz Bahlsen Snack-World', 'Blumengärtnerei', 'Fondue-Stube', 'Weltladen', 'Finkbeiner Getränke-Fachmarkt', 'St. Georg Apotheke'}
d = lambda a, b: math.hypot((a[1]-b[1]) * 74900, (a[2]-b[2]) * 111200)
for e in sorted(E, key=lambda e: (e['type'], e['id'])):
    t = e.get('tags', {}); c = e if 'lat' in e else e.get('center'); n = t.get('name') or t.get('brand')
    if not c or not n or n.strip() in SKIP or t.get('disused') == 'yes' or t.get('access') == 'private': continue
    k = 'b' if t.get('highway') == 'bus_stop' else 's' if t.get('shop') == 'supermarket' else 'p' if t.get('amenity') == 'pharmacy' else None
    if not k or not (9.24 <= c['lon'] <= 9.87 and 47.53 <= c['lat'] <= 47.95): continue
    x = [n.strip(), round(c['lon'], 5), round(c['lat'], 5)]
    # 同一站兩個方向的站牌只留一個；店家重複標記也一樣
    if any(o[0] == x[0] and d(o, x) < (250 if k == 'b' else 60) for o in out[k]): continue
    out[k].append(x)
f = pathlib.Path(__file__).resolve().parent.parent / 'docs' / 'near.json'
f.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print({k: len(v) for k, v in out.items()}, f.stat().st_size // 1024, 'KB')
