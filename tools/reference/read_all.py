"""P8: run the strict readers over every NPC skeleton, clip, mesh and motion table, and group what they reject. Usage: read_all.py [part parts]"""
from collections import Counter, defaultdict
import json
import sys
from pathlib import PureWindowsPath as Win
from catalog import OUT
from verify_models import motion_table, payloads
import mox


def reason(ext, b):
    if ext == '.dds':
        w, h = int.from_bytes(b[16:20], 'little'), int.from_bytes(b[12:16], 'little')
        code = b[84:88]
        return f"{code.decode() if code.isalnum() else 'không nén '+str(int.from_bytes(b[88:92], 'little'))+' bit'} {w}x{h}"
    if ext == '.smd':
        t = motion_table(b)
        return None if t else f"phiên bản {int.from_bytes(b[8:12], 'little')}"
    try:
        got = {'.bon': mox.bon, '.stck': mox.stck, '.ski': mox.ski}[ext](b)
        return f"còn {got['rest']} byte" if got.get('rest') else None
    except ValueError as err:
        return f"phiên bản {int.from_bytes(b[8:12], 'little')}: {err}"


def main():
    part, parts = map(int, sys.argv[1:3]) if len(sys.argv) > 2 else (0, 1)
    shown = json.loads((OUT/'previews.json').read_text('utf8'))
    rows = [r for r in json.loads((OUT/'models.pkx.json').read_text('utf8')) if r[0].lower().startswith('models\\npcs\\')
            and Win(r[0]).suffix.lower() in ('.bon', '.stck', '.ski', '.smd', '.dds') and not (r[0].lower().endswith('.dds') and r[0] in shown)]
    total, bad = Counter(), defaultdict(list)
    for path, block in payloads(rows[part::parts]):
        ext = Win(path).suffix.lower()
        total[ext] += 1
        why = reason(ext, block)
        if why:
            bad[ext+' '+why].append(path)
    (OUT.parent/'study'/f'all-{part}.json').write_text(json.dumps(dict(total=total, bad=bad), ensure_ascii=False), encoding='utf8')


if __name__ == '__main__':
    main()
