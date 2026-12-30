"""Validate model files by path and header, without storing model payloads."""
from catalog import OUT, members, chunks, json, zlib, re, Counter
from pathlib import PureWindowsPath
import struct
import base64
import sys
import math

PATTERN = re.compile(rb'[^\x00-\x1f]{1,240}\.(bon|ski|stck|dds|tga)\b',re.I)


def references(block):
    for m in PATTERN.finditer(block):
        if m.start() >= 4 and int.from_bytes(block[m.start()-4:m.start()],'little')==len(m[0]):
            yield m[0].decode('gb18030','replace')


def skin_textures(block):
    if len(block)<108 or block[:8]!=b'MOXBIKSA':
        return None
    count,_,bones=struct.unpack_from('<III',block,28)
    if bones>1024 or count>128:
        return None
    pos=108
    names=[]
    for i in range(bones+count):
        n=int.from_bytes(block[pos:pos+4],'little')
        pos+=4
        if not 0<n<=512 or pos+n>len(block) or b'\0' in block[pos:pos+n]:
            return None
        if i>=bones:
            names.append(block[pos:pos+n].decode('gb18030','replace'))
        pos+=n
    return names if all(x.lower().endswith(('.dds','.tga','.bmp')) for x in names) else None


def motion_table(block):
    """Accept only fully consumed tables with valid text and frame ranges."""
    if len(block)<92 or block[:8]!=b'MOXBDMSA':
        return None
    version,meshes,count=struct.unpack_from('<III',block,8)
    if version not in (5,6,8,9) or meshes>128 or count>1024:
        return None
    pos=88
    def string():
        nonlocal pos
        length,=struct.unpack_from('<I',block,pos)
        pos+=4
        if length>1024 or pos+length>len(block):
            raise ValueError()
        value=block[pos:pos+length].decode('gb18030')
        pos+=length
        if '\0' in value:
            raise ValueError()
        return value
    try:
        rig=string()
        skins=[string() for _ in range(meshes)]
        extra=string()
        folder=string() if version>=8 and pos<len(block) else ''
        # `extra` is a physics file when present; a mesh slot may be left empty.
        if extra and not extra.lower().endswith('.phy') or not rig.lower().endswith('.bon') or not all(not s or s.lower().endswith('.ski') for s in skins):
            return None
        actions=[]
        for _ in range(count):
            name=string()
            start,end=struct.unpack_from('<ff',block,pos)
            pos+=8
            fps=None
            if version==9:
                fps,=struct.unpack_from('<I',block,pos)
                pos+=4
            clip=string() if version>=8 else ''
            if not name or not math.isfinite(start+end) or not 0<=start<=end<=1000000:
                return None
            actions.append([name,start,end,fps,clip])
        if pos==len(block):
            return dict(rig=rig,skins=skins,folder=folder,actions=actions,**({'physics':extra} if extra else {}))
    except (ValueError,struct.error):
        return None


def payloads(records):
    listing = members()
    rows = sorted(records,key=lambda r:r[1])
    base=0
    data=b''
    def stream():
        for pack in ['models.pck','models.pkx']:
            name,size=next((n,s) for n,s in listing if n.split('\\')[-1]==pack)
            yield from chunks(name,size)
    source=stream()
    for path,off,size,length in rows:
        if size>16*1024**2 or length>16*1024**2 or off<base:
            raise ValueError((off,size,length))
        while base+len(data)<off+length:
            skip=min(len(data),off-base)
            data=data[skip:]+next(source)
            base+=skip
        block=data[off-base:off-base+length]
        if length!=size:
            dec=zlib.decompressobj()
            block=dec.decompress(block,size+1)
            if not dec.eof or dec.unused_data:
                raise ValueError(('compressed size',off))
        if len(block)!=size:
            raise ValueError(('size',off))
        yield path,block
    for _ in source:
        pass


if __name__=='__main__':
    rows=json.loads((OUT/'models.pkx.json').read_text('utf8'))
    selected=[r for r in rows if r[0].lower().startswith('models\\npcs\\') and r[0].lower().endswith(('.bon','.ski','.smd','.stck','.dds','.ecm','.tga'))]
    report={}
    counts=Counter()
    for path,b in payloads(selected):
        ext=PureWindowsPath(path).suffix.lower()
        tag=b[:8].hex()
        counts[ext,tag]+=1
        names=skin_textures(b) if ext=='.ski' else None
        record=dict(header=tag,refs=names if names is not None else
                    list(references(b[:16384])) if ext in ('.ski','.smd') else [])
        if ext=='.ski':
            record['table']=names is not None
        if ext=='.smd':
            record['motion']=motion_table(b)
        if ext in ('.bon','.ski','.stck','.smd') and len(b)>=48:
            record['fields']=struct.unpack_from('<10I',b,8)
        if ext=='.dds' and '--thumbs' in sys.argv:
            print(json.dumps([path,base64.b64encode(b).decode()]))
        report[path]=record
    (OUT/'verified.json').write_text(json.dumps(report,ensure_ascii=False),encoding='utf8')
    print(len(report),counts.most_common(13),file=sys.stderr)
