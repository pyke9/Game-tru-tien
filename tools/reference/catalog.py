"""Read directory metadata only. Keep local reports outside public assets."""
from collections import Counter, deque
import json
import re
import shutil
import struct
import subprocess
import sys
import zlib
from inventory import ROOT, inventory

OUT = ROOT / 'reports' / 'TruTienJade15' / 'catalog'
ARCHIVE = ROOT / 'TruTienJade15.rar'
EXE = shutil.which('unrar') or r'C:\Program Files\WinRAR\UnRAR.exe'
MB = 1024 * 1024


def members():
    listing = subprocess.check_output([EXE,'l','-p-','-c-','-scur',str(ARCHIVE)])
    return inventory(listing.decode('utf-16le' if b'\0' in listing[:50] else 'utf8'))


def chunks(name, size):
    if not re.fullmatch(r'[\w. \\/-]+',name) or name.startswith(('-', '@')):
        raise ValueError(name)
    cmd = [EXE,'p','-inul','-p-',str(ARCHIVE),name]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stdin=subprocess.DEVNULL) as proc:
        total = 0
        while chunk := proc.stdout.read(MB):
            total += len(chunk)
            yield chunk
        if proc.wait() or total != size:
            raise IOError(name)


def directory(data):
    if data[-264:-243] != b'Angelica File Package':
        raise ValueError('unsupported footer')
    count = int.from_bytes(data[-8:-4], 'little')
    if not 0 < count <= 500000:
        raise ValueError('unsupported count')
    # Each standard entry spans at most 276 bytes plus an eight-byte prefix.
    end = len(data)-280
    entries = deque(maxlen=count)
    for m in re.compile(rb'x[\x01\x5e\x9c\xda]').finditer(data,max(0,end-count*284),end):
        i=m.start()
        stream=zlib.decompressobj()
        try:
            block=stream.decompress(data[i:i+276],277)
        except zlib.error:
            continue
        if not stream.eof or len(block)!=276:
            continue
        length=276-len(stream.unused_data)
        raw=block[:260].split(b'\0',1)[0]
        if not raw or b'\\' not in raw:
            continue
        path=raw.decode('gb18030','replace')
        offset,size,packed=struct.unpack_from('<III',block,260)
        entries.append((i,i+length,[path,offset,size,packed]))
    if len(entries)!=count or entries[-1][1]!=end or any(a[1]+8!=b[0] for a,b in zip(entries,list(entries)[1:])):
        raise ValueError(f'directory mismatch {len(entries)}/{count}')
    return [item[2] for item in entries]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows=members()
    order=['models.pkx','gfx.pck','grasses.pck','trees.pck','facedata.pck','configs.pck','textures.pck','loddata.pck','surfaces.pck','litmodels.pck','building.pck','interfaces.pck','shaders.pck']
    for pack in sys.argv[1:] or order:
        name,size=next((n,s) for n,s in rows if n.split('\\')[-1]==pack)
        tail=deque(chunks(name,size),maxlen=48)
        try:
            files=directory(b''.join(tail))
        except ValueError as err:
            print(pack,err,flush=True)
            continue
        (OUT/(pack+'.json')).write_text(json.dumps(files,ensure_ascii=False),encoding='utf8')
        print(pack,len(files),Counter(r[0].lower().split('.')[-1] for r in files).most_common(6),flush=True)


if __name__=='__main__':
    main()
