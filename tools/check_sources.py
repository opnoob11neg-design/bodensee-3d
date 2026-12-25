"""比對來源網站有沒有變。只讀網站、寫 tools/check/（不提交），不會改卡片。
用法: python -X utf8 tools/check_sources.py week|month          跟基準比，寫 report_*.md
      python -X utf8 tools/check_sources.py week|month --accept 處理完後，把這次抓到的存成新基準"""
import concurrent.futures as cf, difflib, gzip, html, json, pathlib, re, sys, time, urllib.parse, urllib.request, zlib
here = pathlib.Path(__file__).parent; out = here / 'check'; out.mkdir(exist_ok=True)
mode = sys.argv[1]; assert mode in ('week', 'month')
base_f, new_f, rep_f = out / f'base_{mode}.json', out / f'new_{mode}.json', out / f'report_{mode}.md'
load = lambda f: json.loads(f.read_text(encoding='utf-8')) if f.exists() else {}
save = lambda f, d: f.write_text(json.dumps(d, ensure_ascii=False, indent=0), encoding='utf-8')
if '--accept' in sys.argv:
    b = load(base_f); n = load(new_f); assert n, '還沒有抓取結果'
    b.update({u: L for u, L in n.items() if L}); save(base_f, b); print('基準已更新', len(b)); sys.exit()
src = json.loads((here / 'sources.json').read_text(encoding='utf-8'))
who = {}
for n, us in (src['每週'].items() if mode == 'week' else src['卡片'].items()):
    for u in ([us] if isinstance(us, str) else us): who.setdefault(u, []).append(n)
DAY = r'(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|feiertag|täglich|\b(?:mo|di|mi|do|fr|sa|so)\b\.?\s*(?:[-–,&:]|bis|und|\d))'
KEEP = re.compile(DAY + r'|\d{1,2}[:.]\d{2}\s*(?:uhr|[-–]|bis)|\d\s*uhr|öffnungszeit|geschlossen|geöffnet|schließ|ruhetag|umzug|umgezogen|neuer standort|urlaub|betriebsferien|telefon|\btel\b|\+49|\b0\d{3,4}[ /–-]', re.I)
def lines(s, u=''):
    ld = re.findall(r'"(?:openingHours|opens|closes|telephone|dayOfWeek)"\s*:\s*(?:"[^"]*"|\[[^\]]*\])', s)
    s = re.sub(r'(?is)<(script|style|noscript|svg|nav|template)\b.*?</\1>', ' ', s)
    s = re.sub(r'(?i)<(?:br|/?(?:p|div|li|tr|h\d|section|article|dt|dd|table|ul))\b[^>]*>', '\n', s)
    L = [re.sub(r'\s+', ' ', x).strip() for x in html.unescape(re.sub(r'<[^>]+>', ' ', s)).split('\n')]
    # 「現在營業中」、倒數、瀏覽次數每次都不同，不算變動
    L = [x for x in L if x and not re.search(r'(?i)jetzt geöffnet|aktuell ge|derzeit ge|noch \d+ (?:min|std)|heute|點閱|copyright|©|cookie', x)]
    L = [x[:400] for x in L if (len(x) > 14 if mode == 'week' else KEEP.search(x))]
    if 'faehre/fahrplan' in u: L = [x for x in L if not re.fullmatch(r'\d{1,2}[:.]\d{2} Uhr', x)]  # 渡輪頁顯示的是下一班，每次都不同
    return list(dict.fromkeys(L + [re.sub(r'\s+', ' ', x) for x in dict.fromkeys(ld)]))
def get(u):
    p = urllib.parse.urlsplit(u); v = urllib.parse.urlunsplit((p.scheme, p.netloc.encode('idna').decode(), urllib.parse.quote(p.path, safe='/%'), p.query, ''))
    e = ''
    for k in range(2):
        try:
            r = urllib.request.urlopen(urllib.request.Request(v, headers={'User-Agent': 'offline-map-check/1.0', 'Accept-Language': 'de', 'Accept-Encoding': 'gzip, deflate'}), timeout=15)
            b = r.read(4_000_000); c = r.headers.get('Content-Encoding', '')
            b = gzip.decompress(b) if c == 'gzip' else zlib.decompress(b) if c == 'deflate' else b
            m = re.search(rb'charset=["\']?([\w-]+)', b[:3000]); cs = r.headers.get_content_charset() or (m and m[1].decode()) or 'utf-8'
            return u, lines(b.decode(cs, 'replace'), u), ''
        except Exception as x:
            e = str(x)[:80]
            if getattr(x, 'code', 0) in (401, 403, 404, 410, 429): break
            time.sleep(2)
    return u, [], e
with cf.ThreadPoolExecutor(8) as ex: res = list(ex.map(get, who))
base = load(base_f); save(new_f, {u: L for u, L, _ in res})
chg, same, bad, new = [], [], [], []
for u, L, e in res:
    if not L: bad.append((u, e or '頁面上沒有時間或電話文字'))
    elif u not in base: new.append(u)
    else:
        d = [x for x in difflib.ndiff(sorted(base[u]), sorted(L)) if x[0] in '+-']
        (chg.append((u, d)) if d else same.append(u))
nm = lambda u: '、'.join(who[u])
R = [f'# {mode} {time.strftime("%Y-%m-%d %H:%M")}', f'沒變 {len(same)}、有變 {len(chg)}、讀不到 {len(bad)}、第一次看 {len(new)}', '', '## 有變（- 是舊的，+ 是新的）']
for u, d in chg: R += [f'### {nm(u)}', u, *d[:60], '']
# 一張卡片的每個來源都沒變，才算重新確認過；卡片有時間的話，頁面上也要真的有時間
has = {u: any(re.search(r'\d{1,2}[:.]\d{2}|\d\s*uhr', x, re.I) for x in L) for u, L, _ in res}
hrs = {p['zh'] for p in json.loads((here.parent / 'docs' / 'places.json').read_text(encoding='utf-8'))['places'] if p['hours']}
okc = [n for n, us in src['卡片'].items() if all(u in same for u in us) and (n not in hrs or any(has[u] for u in us))] if mode == 'month' else []
R += ['## 讀不到'] + [f'- {nm(u)} {u} {e}' for u, e in bad] + ['', '## 第一次看'] + [f'- {nm(u)} {u}' for u in new]
rep_f.write_text('\n'.join(R), encoding='utf-8'); save(out / 'confirmed.json', okc) if mode == 'month' else None
print(R[1]); print('報告', rep_f); print('CHANGED' if chg else 'NOCHANGE')
