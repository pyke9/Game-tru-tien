"""Sort the SKI whose pictures were not all found beside them: python -B tools/reference/texture_gaps.py

A link counts only when the path stored in the SKI leads to one real DDS: beside the SKI, relative to it, or from the archive root.
A picture of the same name somewhere else is listed as a hint and never accepted. Writes texture-gaps.json next to matches.json.
"""
import json
import ntpath
import re
import sys
from collections import Counter, defaultdict
import mox
from wardrobe_glb import Store
from wardrobe_v2 import DEST


def places(ski, name):
    """Where the stored name may lead, by rule."""
    name = name.replace('/', '\\').strip('\0 ')
    here = ntpath.dirname(ski)
    yield 'cạnh SKI', ntpath.normpath(ntpath.join(here, 'textures', name))
    yield 'đường dẫn tương đối', ntpath.normpath(ntpath.join(here, name))
    root = re.search(r'(models|litmodels|gfx|building|grasses|textures|surfaces)\\.*', name, re.I)
    if root:
        yield 'từ gốc kho', ntpath.normpath(root[0])


def main():
    store = Store()
    matches = json.loads((DEST/'matches.json').read_text('utf8'))
    todo = [p for p, m in matches.items() if not m['textures'] or None in m['textures']]
    by = defaultdict(list)
    for p in store.index:
        if p.lower().endswith(('.dds', '.tga', '.bmp')):
            by[ntpath.basename(p).casefold()].append(p)
    rows = {}
    for p in todo:
        try:
            s = mox.ski(store.get(p))
        except Exception as e:
            rows[p] = dict(kind='không đọc được SKI', why=str(e)[:120])
            continue
        if not s['textures']:
            rows[p] = dict(kind='không có bảng ảnh', meshes=len(s['meshes']))
            continue
        found, hints, rules = [], {}, set()
        for t in s['textures']:
            hit = next(((rule, store.names[q.casefold()]) for rule, q in places(p, t) if q.casefold() in store.names), None)
            found.append(hit and hit[1])
            if hit:
                rules.add(hit[0])
            else:
                hints[t] = by.get(ntpath.basename(t).casefold(), [])[:6]
        n = [len(v) for v in hints.values()]
        kind = ('đã nối, '+', '.join(sorted(rules)) if not hints else 'tên ảnh trống' if any(not t.strip() for t in hints)
                else 'thiếu ảnh, không còn trong kho' if 0 in n else 'có một ảnh cùng tên nơi khác' if max(n) == 1 else 'nhiều ảnh trùng tên nơi khác')
        rows[p] = dict(kind=kind, textures=found, hints=hints)
    total = Counter(r['kind'] for r in rows.values())
    ok = sum(k.startswith('đã nối')*n for k, n in total.items())
    (DEST/'texture-gaps.json').write_text(json.dumps(dict(total=total, full=len(matches)-len(rows)+ok, rows=rows), ensure_ascii=False, indent=1), encoding='utf8')
    print(len(rows), dict(total), 'đủ ảnh sau khi nối:', len(matches)-len(rows)+ok)
    for k in total:
        print('##', k)
        for p, r in [x for x in rows.items() if x[1]['kind'] == k][:4]:
            print('  ', p, {a: b for a, b in r.items() if a != 'kind'})


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    main()
