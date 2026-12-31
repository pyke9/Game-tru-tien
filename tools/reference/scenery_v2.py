"""Collect local scenery samples and map metadata without running archive code."""
import json
import re
from pathlib import PureWindowsPath as Win
from collections import defaultdict
from catalog import OUT, members, chunks
from systems import entries

DEST = OUT.parent / 'scenery-v2'
MAPS = {'z1', 'f09', 'd15', 'd21', 'x1'}
IMAGES = ('.dds', '.tga', '.bmp')


def links(raw, prefix):
    pattern = re.escape(prefix.encode()) + rb'[^\0\r\n]{1,235}?\.(?:dds|tga|bmp)'
    return sorted({p.decode('gb18030','replace') for p in re.findall(pattern,raw,re.I)})


def main():
    DEST.mkdir(exist_ok=True)
    rows = members()
    files, refs, zones = {}, {}, {}
    def save(path, data):
        name = str(len(files)) + Win(path).suffix
        (DEST/name).write_bytes(data)
        files[path] = dict(file=name, size=len(data))

    for key in ['grasses','textures','interfaces','building']:
        images = defaultdict(list)
        models = {}
        types = IMAGES+('.mox','.xml')
        for path, raw, _ in entries(rows,key,types):
            if key=='building' and path.endswith(IMAGES):
                images[path.casefold()].append(path)
                continue
            if key=='interfaces':
                if path.endswith('.xml') and Win(path).name.startswith(('character_dungeon','dungeon_ling')):
                    save(path,raw)
                continue
            if path.endswith('.mox'):
                save(path,raw)
                models[path] = links(raw,'Building\\textures\\') if key=='building' else [
                    t.decode('gb18030','replace') for t in re.findall(rb'TEXTURE: ([^\x00]{1,260})\x00',raw)]
                files[path]['moxb'] = raw.startswith(b'MOXB')
            elif path.endswith(IMAGES):
                images[Win(path).name.casefold()].append(path)
                save(path,raw)
        if key=='building':
            wanted = {t.casefold() for ts in models.values() for t in ts}
            for path, raw, _ in entries(rows,key,IMAGES):
                if path.casefold() in wanted:
                    save(path,raw)
        for path, textures in models.items():
            refs[path] = {t: images[(t if key=='building' else Win(t).name).casefold()] for t in textures}
    for name,size in rows:
        w = Win(name)
        if w.parent.name not in MAPS or w.parent.parent.name!='maps' or w.suffix not in ('.clt','.ecwld','.trn2','.cbezier'):
            continue
        raw = b''.join(chunks(name,size))
        save(name,raw)
        zone = zones.setdefault(w.parent.name,{})
        if w.name=='precinct.clt':
            zone['firstLabel'] = re.search(r'"([^"]+)"',raw.decode('utf16'))[1]
        elif w.name=='region.clt':
            text = raw.decode('utf16')
            zone.update(regions=text.count('[region]'),trans=text.count('[trans]'))
        else:
            zone[w.name] = dict(size=size, header=raw[:12].hex())
            if w.suffix=='.trn2':
                zone['terrain'] = links(raw,'Textures\\Maps\\')
    for key,data in [('files',files),('textures',refs),('maps',zones)]:
        (DEST/(key+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
    print(len(files),len(refs),sum(f['size'] for f in files.values()))


if __name__=='__main__':
    main()
