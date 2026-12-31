"""Local V2 source cache. Paths from the archive are metadata, never filesystem paths."""
import argparse
import json
import struct
from pathlib import PureWindowsPath
from catalog import OUT, members
from systems import entries
from verify_models import payloads, skin_textures

DEST = OUT.parent / 'wardrobe-v2'
ROOTS = ('models\\players\\', 'models\\weapons\\', 'models\\npcs\\npcs\\',
         'models\\matters\\', 'models\\图标界面\\')


def build():
    DEST.mkdir(exist_ok=True)
    rows = json.loads((OUT/'models.pkx.json').read_text('utf8'))
    index, atlases, headers = {}, {}, {}
    with (DEST/'source.tmp').open('wb') as f:
        def add(path, raw):
            if path in index:
                raise ValueError(path)
            info = index[path] = dict(offset=f.tell(), size=len(raw))
            f.write(raw)
            if path.endswith('.ski'):
                info['textures'] = skin_textures(raw)
            if path.startswith('surfaces\\iconset\\iconlist'):
                key = PureWindowsPath(path).stem
                if path.endswith('.txt'):
                    lines = raw.decode('gb18030','replace').splitlines()
                    if len(lines)>=4 and all(s.strip().isdigit() for s in lines[:4]):
                        atlases[key] = dict(grid=list(map(int,lines[:4])), labels=lines[4:])
                if path.endswith('.dds') and raw.startswith(b'DDS '):
                    h,w = struct.unpack_from('<II',raw,12)
                    headers[key] = [w,h]
        for path, raw in payloads([x for x in rows if x[0].startswith(ROOTS)]):
            add(path,raw)
        for path, raw, _ in entries(members(),'surfaces',('.dds','.tga','.bmp','.png','.jpg','.txt')):
            add(path,raw)
    for key, atlas in atlases.items():
        atlas['image'] = headers.get(key)
    for key, data in [('index',index),('atlases',atlases)]:
        (DEST/(key+'.tmp')).write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
    for key, ext in [('source','bin'),('index','json'),('atlases','json')]:
        (DEST/(key+'.tmp')).replace(DEST/(key+'.'+ext))
    print(len(index),len(atlases),(DEST/'source.bin').stat().st_size)


def read(path, info):
    with (DEST/'source.bin').open('rb') as f:
        f.seek(info['offset'])
        data = f.read(info['size'])
    if len(data) != info['size']:
        raise IOError(path)
    return data


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--find')
    parser.add_argument('--get')
    args = parser.parse_args()
    if not args.find and not args.get:
        build()
    else:
        index = json.loads((DEST/'index.json').read_text('utf8'))
        if args.find:
            for path in index:
                if args.find.casefold() in path.casefold():
                    print(path)
        if args.get:
            path = args.get
            info = index[path]
            suffix = PureWindowsPath(path).suffix
            if suffix not in ('.ski','.smd','.bon','.stck','.dds','.tga','.bmp','.txt','.png','.jpg'):
                parser.error('unsupported export type')
            target = DEST/(str(info['offset'])+suffix)
            target.write_bytes(read(path,info))
            print(target)
