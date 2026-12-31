"""Rebuild the local store of monster samples listed in monster-v2.tsv: python -B tools/reference/monster_v2.py

Reads models.pck and models.pkx as one stream and keeps the files next to each listed SMD in the git-ignored folder monster-v2.
`--check` skips the archive and only reads the store again. One broken sample is reported and never stops the others.
"""
import csv
import hashlib
import json
import sys
from pathlib import Path, PureWindowsPath as Win
from catalog import OUT
from verify_models import payloads
import sample_glb as gl

DEST = OUT.parent / 'monster-v2'
TABLE = Path('.kiro/specs/asset-reference-study/monster-v2.tsv')
KINDS = {'.smd', '.bon', '.ski', '.stck', '.dds', '.tga'}


def listed(table=TABLE):
    with table.open(encoding='utf-8-sig', newline='') as stream:
        rows = [r['SMD'] for r in csv.DictReader(stream, delimiter='\t')]
    if len({r.casefold() for r in rows}) != len(rows):
        raise ValueError('bảng có đường dẫn lặp')
    return rows


def wanted(rows, smds):
    """Files under the parent folder of each SMD. The folder name ends with a separator, so 树妖 never pulls in 树妖冰02."""
    roots = tuple(str(Win(s).parent).casefold()+'\\' for s in smds)
    return [r for r in rows if Win(r[0]).suffix.lower() in KINDS and r[0].casefold().startswith(roots)]


def fetch(smds):
    rows = json.loads((OUT/'models.pkx.json').read_text('utf8'))
    picked = wanted(rows, smds)
    DEST.mkdir(parents=True, exist_ok=True)
    index = DEST/'files.json'
    names = {f['path']: f['file'] for f in json.loads(index.read_text('utf8'))} if index.exists() else {}
    free = max((int(Path(n).stem) for n in names.values()), default=-1)+1
    out, changed = [], 0
    for path, block in payloads(picked):
        if path not in names:
            names[path] = f'{free}{Win(path).suffix.lower()}'
            free += 1
        file = DEST/names[path]
        if not file.exists() or file.read_bytes() != block:
            file.write_bytes(block)
            changed += 1
        out.append(dict(path=path, file=names[path], size=len(block), sha=hashlib.sha256(block).hexdigest()[:16]))
    index.write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding='utf8')
    return len(out), changed


def read(smd):
    try:
        m = gl.load(smd, study=DEST)
    except (ValueError, KeyError) as e:
        return dict(error=str(e) or type(e).__name__)
    return dict(bones=len(m['bon']['bones']), meshes=[q['kind'] for s in m['skins'] for q in s['meshes']],
                triangles=sum(len(q['tri'])//3 for s in m['skins'] for q in s['meshes']), pics=m['pics'],
                clips={c['name']: dict(frames=c['frames'], fps=c['fps']) for c in m['clips']})


def main():
    smds = listed()
    if '--check' not in sys.argv:
        print('%d tệp, %d tệp mới hoặc khác bản trên đĩa' % fetch(smds))
    report = {s: read(s) for s in smds}
    (DEST/'check.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf8')
    for s, r in report.items():
        short = '\\'.join(Win(s).parts[3:-1])
        print('LỖI' if 'error' in r else 'đạt', short, r.get('error') or f"{r['bones']} xương, {len(r['meshes'])} lưới, {r['triangles']} tam giác, {len(r['clips'])} động tác")
    good = sum('error' not in r for r in report.values())
    print(f'{good}/{len(smds)} mẫu đọc được')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
