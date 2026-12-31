"""Prepare evidence for the twelve V2 outfits. No client dependency on the archive."""
import json
from pathlib import PureWindowsPath as Win
import re
import mox
from wardrobe_v2 import DEST, read

schools = dict(lang_tieu='青云门', huyen_nham='天音寺', thien_co='画影',
               bich_thuy='元素大师', u_minh='鬼道', huyet_anh='怀光')
index = json.loads((DEST/'index.json').read_text('utf8'))
lookup = {p.casefold():p for p in index}
atlas = json.loads((DEST/'atlases.json').read_text('utf8'))['iconlist_ivtr']
w,h,rows,cols = atlas['grid']
assert cols*w <= atlas['image'][0] and rows*h <= atlas['image'][1]
labels = {Win(p).stem.casefold(): j for j,p in enumerate(atlas['labels'])}
rigs = {}
for p in index:
    parts = Win(p).parts
    if len(parts)==6 and parts[2]=='形象' and parts[4]=='躯干' and parts[5]==parts[3]+'.bon' and not any(x in parts[3] for x in ('宝宝','四足')):
        rigs[p] = {b['name'] for b in mox.bon(read(p,index[p]))['bones']}
outfits, matches = {}, {}
for p,info in index.items():
    if not p.endswith('.ski'):
        continue
    path = Win(p)
    j = labels.get(path.stem.casefold())
    textures = [lookup.get(str(path.parent/'textures'/t).casefold()) for t in info.get('textures') or []]
    item = matches[p] = dict(textures=textures, icon=None if j is None else [j,(j%cols)*w,(j//cols)*h])
    if not p.startswith('models\\players\\装备\\'):
        continue
    for sect,name in schools.items():
        hit = re.fullmatch('100级'+name+'([帽盔甲袍靴鞋])([男女])', path.stem)
        if not hit:
            continue
        slot = 'head' if hit[1] in '帽盔' else 'feet' if hit[1] in '靴鞋' else 'body'
        key = sect + ('-male' if hit[2]=='男' else '-female')
        outfit = outfits.setdefault(key,dict(parts={},rigs=[p for p in rigs if Win(p).stem.endswith(hit[2])]))
        assert slot not in outfit['parts']
        mesh = mox.ski(read(p,info))
        if item['icon'] is None:
            alias = path.stem.replace('画影帽','画影盔').replace('元素大师','青罗')
            if alias in labels:
                k = labels[alias]
                item['candidate'] = [alias, k, (k%cols)*w, (k//cols)*h]
        assert mesh['textures'] and all(textures) and len(mesh['textures']) == len(textures)
        assert all(read(t,index[t]).startswith(b'DDS ') for t in textures)
        joints = set(mesh['joints'])
        outfit['rigs'] = [r for r in outfit['rigs'] if joints <= rigs[r]]
        outfit['parts'][slot] = dict(path=p, joints=len(joints), **item)
assert len(outfits)==12 and all(len(o['parts'])==3 for o in outfits.values())
assert all(o['rigs'] for o in outfits.values())
for key,o in outfits.items():
    print(key,[Win(p).stem for p in o['rigs']],sum(bool(t['icon']) for t in o['parts'].values()),
          [t['path'] for t in o['parts'].values() if not t['textures'] or None in t['textures']])
for name,data in [('outfits',outfits),('matches',matches)]:
    (DEST/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
print(len(matches),sum(bool(t['icon']) for t in matches.values()),
      sum(bool(t['textures']) and None not in t['textures'] for t in matches.values()))
