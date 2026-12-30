"""Incremental survey of model references. No asset files are exported."""
import argparse
import json
import shutil
import subprocess
from inventory import ROOT, SAMPLE, inventory, sample
from links import links

PACKS = ('models.pck', 'models.pkx', 'gfx.pck')


def survey(start, end):
    archive = ROOT / 'TruTienJade15.rar'
    exe = shutil.which('unrar') or r'C:\Program Files\WinRAR\UnRAR.exe'
    raw = subprocess.check_output([exe, 'l', '-p-', '-c-', '-scur', str(archive)])
    members = inventory(raw.decode('utf-16le' if b'\0' in raw[:50] else 'utf8'))
    result = []
    for name, size in members:
        pack = name.split('\\')[-1]
        if pack not in PACKS:
            continue
        # RAR reads from byte zero. Include lookahead for the last zlib stream.
        buf = sample([exe, 'p', '-inul', '-p-', str(archive)], name, size,
                     budget=end + 262144)
        blocks = []
        for b in links(memoryview(buf)[start:]):
            b['offset'] += start
            if b['offset'] >= end:
                break
            blocks.append(b)
        del buf
        result.append(dict(package=pack, start=start, end=min(end, size), blocks=blocks))
        print(pack, len(blocks), 'blocks')
    if sorted(p['package'] for p in result) != sorted(PACKS):
        raise ValueError('Missing or duplicate package')
    out = ROOT / 'reports' / archive.stem
    out.mkdir(parents=True, exist_ok=True)
    (out / f'creatures-{start}-{end}.json').write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--batch', type=int, choices=range(1, 6), default=1)
    args = parser.parse_args()
    start = SAMPLE + (args.batch - 1) * 3 * SAMPLE
    survey(start, start + 3 * SAMPLE)
