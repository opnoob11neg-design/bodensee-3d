"""把 raw 圖資切成分段、產生 manifest，並替 service worker 寫入檔案清單與版本。
用法: python pack.py <raw 資料夾>（省略則只更新 service worker）"""
import sys, json, hashlib, pathlib, re, datetime
web = pathlib.Path(__file__).resolve().parent.parent / 'docs'; data = web / 'data'; PART = 4 << 20
if len(sys.argv) > 1:
    raw = pathlib.Path(sys.argv[1]); old = json.loads((data / 'manifest.json').read_text(encoding='utf-8'))['files']; files = {'graph': old['graph']} if 'graph' in old else {}
    keep = {f"{p['sha']}.bin" for f in files.values() for p in f['parts']} # 路網由 graph.py 產生，這裡保留
    for n in [n for n in ('map', 'terrain', 'map2', 'terrain2') if (raw / f'{n}.pmtiles').exists()]:
        b = (raw / f'{n}.pmtiles').read_bytes(); parts = []
        for i in range(0, len(b), PART):
            c = b[i:i+PART]; sha = hashlib.sha256(c).hexdigest()[:16]; keep.add(f'{sha}.bin')
            (data / f'{sha}.bin').write_bytes(c); parts.append({'sha': sha, 'size': len(c)})
        files[n] = {'size': len(b), 'parts': parts}
    for f in data.glob('*.bin'):
        if f.name not in keep and f.name != 'start.bin': f.unlink()
    (data / 'manifest.json').write_text(json.dumps({'built': datetime.date.today().isoformat(), 'partSize': PART, 'files': files}), encoding='utf-8')
shell = sorted(p.relative_to(web).as_posix() for p in web.rglob('*') if p.is_file() and p.suffix != '.bin' and p.name not in ('sw.js', 'share.jpg') and not p.name.startswith(('.', '_')))
ver = hashlib.sha256(b''.join(s.encode() + (web / s).read_bytes() for s in shell)).hexdigest()[:10]
t = (web / 'sw.js').read_text(encoding='utf-8')
t = re.sub(r"const VER = .*", f"const VER = '{ver}';", t); t = re.sub(r"const SHELL = .*", f"const SHELL = {json.dumps(['./'] + shell)};", t)
(web / 'sw.js').write_text(t, encoding='utf-8'); 
man = json.loads((data / 'manifest.json').read_text(encoding='utf-8'))['files']; b = (data / 'start.bin').read_bytes(); head = json.loads(b[4:4 + int.from_bytes(b[:4], 'little')])
if any(s != ','.join(p['sha'] for p in man[n]['parts']) for n, s in head['sha'].items()): sys.exit('圖資換過了，要重跑 node tools/start.mjs')
print('版本', ver, '外殼', len(shell), '檔')
