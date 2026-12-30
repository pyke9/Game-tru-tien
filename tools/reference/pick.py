"""Q2/Q3: read a few named files from any pack, stopping after the last one. Nothing is written."""
import json
import re
import sys
import zlib
from catalog import OUT, chunks, members


def pick(pack, wanted, listing=None):
    rows = sorted((r for r in json.loads((OUT/((listing or pack)+'.json')).read_text('utf8')) if wanted(r[0])), key=lambda r: r[1])
    name, size = next((n, s) for n, s in members() if n.endswith('\\'+pack))
    base, data, out = 0, b'', {}
    source = chunks(name, size)
    for path, off, full, packed in rows:
        while base+len(data) < off+packed:
            skip = min(len(data), max(0, off-base))
            data = data[skip:]+next(source)
            base += skip
        block = data[off-base:off-base+packed]
        out[path] = zlib.decompress(block) if packed != full else block
        if len(out[path]) != full:
            raise ValueError(path)
    source.close()
    return out


def strings(b):
    return [m[0].decode('gb18030', 'replace') for m in re.finditer(rb'[^\x00-\x1f]{3,200}\.(?:dds|tga|bmp)', b, re.I)]


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    for path, b in pick(sys.argv[1], lambda p: any(w in p for w in sys.argv[2:])).items():
        print(path, len(b), b[:8], strings(b)[:8])
