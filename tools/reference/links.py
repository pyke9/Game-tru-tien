"""Report co-occurring references in complete zlib streams, not guessed filenames."""
from collections import Counter
import json
import re
import shutil
import subprocess
import zlib
from inventory import ROOT, inventory, sample

def links(buf):
    for hit in re.finditer(rb"x[\x01\x5e\x9c\xda]", buf):
        pos = hit.start()
        try:
            if zlib.decompressobj().decompress(buf[pos:pos+128], 8) != b'MOXBDMSA':
                continue
            stream = zlib.decompressobj()
            block = stream.decompress(buf[pos:pos+262144], 524288)
        except zlib.error:
            continue
        if not stream.eof:
            continue
        refs = {}
        for m in re.finditer(rb'[^\x00-\x1f]{1,200}\.(bon|ski|stck|dds|tga)\b', block, re.I):
            if m.start() < 4 or int.from_bytes(block[m.start()-4:m.start()], 'little') != len(m[0]):
                continue
            refs.setdefault(m[1].decode().lower(), []).append(m[0].decode('gb18030', errors='replace'))
        yield dict(offset=pos, refs=refs)

if __name__ == '__main__':
    archive = ROOT/'TruTienJade15.rar'
    exe = shutil.which('unrar') or r'C:\Program Files\WinRAR\UnRAR.exe'
    listing = subprocess.check_output([exe,'l','-p-','-c-','-scur',str(archive)])
    result = []
    for name, size in inventory(listing.decode('utf-16le' if b'\0' in listing[:50] else 'utf8')):
        if name.split('\\')[-1] not in ('models.pck','models.pkx','gfx.pck'):
            continue
        data = sample([exe,'p','-inul','-p-',str(archive)], name, size)
        rows = list(links(data))
        for row in rows:
            row['both_and_clip'] = {'bon','ski','stck'} <= row['refs'].keys()
        print(name.split('\\')[-1], len(rows), sum(r['both_and_clip'] for r in rows),
              Counter(k for r in rows for k in r['refs']))
        result.append(dict(package=name.split('\\')[-1], bytes_read=len(data), blocks=rows))
    out = ROOT/'reports'/archive.stem
    out.mkdir(parents=True,exist_ok=True)
    (out/'links.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
