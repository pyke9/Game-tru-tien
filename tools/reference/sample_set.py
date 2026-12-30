"""Pull a few named model folders and the unparsed exceptions into the git-ignored reference folder for local study."""
from pathlib import PureWindowsPath
import hashlib
import json
import sys
from catalog import OUT
from verify_models import payloads

STUDY = OUT.parent / 'study'
# Rắn cát, sâu cát, nhện xanh, nhện đen, rồng băng.
NAMES = ['风沙蛇', '沙虫', '绿蜘蛛', '黑蜘蛛', 'boss冰龙']


def main():
    sys.stdout.reconfigure(encoding='utf8')
    rows = json.loads((OUT/'models.pkx.json').read_text('utf8'))
    seen = json.loads((OUT/'verified.json').read_text('utf8'))
    shown = json.loads((OUT/'previews.json').read_text('utf8'))
    odd = {p for p, m in seen.items() if p.lower().endswith('.smd') and not m.get('motion')
           or p.lower().endswith('.ski') and not m['table'] or p.lower().endswith('.dds') and p not in shown}
    picked = [r for r in rows if r[0] in odd or any(n in PureWindowsPath(r[0]).parts for n in NAMES)]
    print(len(picked), 'files', sum(r[2] for r in picked), 'bytes', len(odd), 'exceptions')
    index = []
    where = {r[0]: r for r in picked}
    for i, (path, block) in enumerate(payloads(picked)):
        file = f'{i:04}{PureWindowsPath(path).suffix.lower()}'
        STUDY.mkdir(parents=True, exist_ok=True)
        (STUDY/file).write_bytes(block)
        index.append(dict(path=path, file=file, offset=where[path][1], size=len(block), packed=where[path][3],
                          odd=path in odd, sha=hashlib.sha256(block).hexdigest()[:16]))
    (STUDY/'files.json').write_text(json.dumps(index, ensure_ascii=False, indent=0), encoding='utf8')


if __name__ == '__main__':
    main()
