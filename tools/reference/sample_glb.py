"""Turn one studied model into a GLB inside the git-ignored reference folder, only for looking at it locally."""
import json
import struct
import sys
from pathlib import PureWindowsPath as Win
from catalog import OUT
from verify_models import motion_table
import mox

STUDY = OUT.parent / 'study'


class Missing(ValueError):
    pass


def load(name, skip=None, study=None):
    """Resolve SMD to BON, SKI, STCK and DDS by exact path. `skip` drops one path, to prove that a broken link is reported.
    `name` may be the full SMD path, needed when two folders hold a model of the same name. `study` is the folder with files.json."""
    STUDY = study or globals()['STUDY']
    files = {f['path'].casefold(): f for f in json.loads((STUDY/'files.json').read_text('utf8')) if f['path'] != skip}
    full = '\\' in name
    smd = files.get(name.casefold()) if full else next((f for f in files.values() if Win(f['path']).name == name+'.smd'), None)
    if not smd:
        raise Missing(f'SMD: {name}')
    name = Win(smd['path']).stem
    root = Win(smd['path']).parent
    table = motion_table((STUDY/smd['file']).read_bytes())
    if table is None:
        raise ValueError(f'bảng SMD: {name}')
    if not table['skins'] and full:
        # Some tables leave the mesh to the client; the mesh of the same name lies next to them.
        table['skins'] = [name+'.ski']
    used = [('SMD', smd)]

    def get(kind, path):
        f = files.get(str(path).casefold())
        if not f:
            raise Missing(f'{kind}: {path}')
        used.append((kind, f))
        return (STUDY/f['file']).read_bytes()
    skeleton = mox.bon(get('BON', root/table['rig']))
    skins = [mox.ski(get('SKI', root/s)) for s in table['skins']]
    clips = []
    for label, start, end, fps, clip in table['actions']:
        if clip:
            c = mox.stck(get('STCK', root/table['folder']/clip))
            if (c['start'], c['end']) != (start, end):
                raise ValueError(f'range {label}')
            clips.append(dict(name=label, start=0, frames=end, fps=c['fps'], tracks=c['tracks']))
        else:
            clips.append(dict(name=label.removeprefix(name+'_'), start=start*1000/skeleton['fps'], frames=end-start, fps=skeleton['fps'], tracks=skeleton['tracks']))
    pics = [p for s in skins for p in s['textures']]
    for p in pics:
        get('DDS', root/'textures'/p)
    return dict(name=name, root=root, bon=skeleton, skins=skins, clips=clips, pics=pics, used=used, version=struct.unpack_from('<I', (STUDY/smd['file']).read_bytes(), 8)[0])


def export(m, out, png=None):
    blob, views, acc = bytearray(), [], []

    def put(fmt, kind, rows, comp, target=None, bounds=False):
        flat = [x for r in rows for x in r]
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=struct.calcsize('<'+fmt)*len(flat), **({'target': target} if target else {})))
        blob.extend(struct.pack(f'<{len(flat)}{fmt}', *flat))
        acc.append(dict(bufferView=len(views)-1, componentType=comp, count=len(rows), type=kind,
                        **(dict(min=[min(c) for c in zip(*rows)], max=[max(c) for c in zip(*rows)]) if bounds else {})))
        return len(acc)-1
    bones = m['bon']['bones']
    names = [b['name'] for b in bones]
    # Source is left-handed: the root mirrors x once instead of rewriting every key.
    nodes = [dict(name=b['name'], matrix=list(b['local']), **({'children': b['kids']} if b['kids'] else {})) for b in bones]
    for n in nodes:
        n['translation'] = n['matrix'][12:15]
        n['rotation'] = quat(n.pop('matrix'))
    root = len(nodes)
    nodes.append(dict(name='mirror', scale=[-1, 1, 1], **({'extras': m['extras']} if m.get('extras') else {}), children=[i for i, b in enumerate(bones) if b['parent'] < 0]))
    meshes, images, skins, loose = [], [], [], []
    shown = {} if png else json.loads((OUT/'previews.json').read_text('utf8'))
    for s in m['skins']:
        base = len(images)
        for p in s['textures']:
            path = next((v for k, v in shown.items() if k.casefold() == str(m['root']/'textures'/p).casefold()), None)
            data = png[p] if png else (OUT/path).read_bytes() if path else b''
            while len(blob) % 4:
                blob.append(0)
            views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
            blob.extend(data)
            images.append(dict(bufferView=len(views)-1, mimeType='image/png' if png else 'image/webp'))
        for q in s['meshes']:
            if png and q['kind'] == 'rigid':
                bone = q['bone']
                if not 0 <= bone < len(bones):
                    raise ValueError(f"rigid {q['name']}: bone {bone}")
                at = dict(POSITION=put('f', 'VEC3', q['pos'], 5126, 34962, True),
                          NORMAL=put('f', 'VEC3', q['nor'], 5126, 34962),
                          TEXCOORD_0=put('f', 'VEC2', q['uv'], 5126, 34962))
                if 'mesh' in nodes[bone]:
                    # Two pieces on one bone: a node holds one mesh, so the second gets a child of its own.
                    nodes[bone].setdefault('children', []).append(len(nodes))
                    nodes.append(dict(name=q['name'], mesh=len(meshes)))
                else:
                    nodes[bone]['mesh'] = len(meshes)
                meshes.append(dict(name=q['name'], primitives=[dict(attributes=at,
                    indices=put('H', 'SCALAR', [[i] for i in q['tri']], 5123, 34963), material=base+q['tex'])]))
                continue
            if q['kind'] != 'skin':
                loose.append(q['name'])
                continue
            at = dict(POSITION=put('f', 'VEC3', q['pos'], 5126, 34962, True), NORMAL=put('f', 'VEC3', q['nor'], 5126, 34962),
                      TEXCOORD_0=put('f', 'VEC2', q['uv'], 5126, 34962), JOINTS_0=put('B', 'VEC4', q['joint'], 5121, 34962),
                      WEIGHTS_0=put('f', 'VEC4', [[max(0, x) for x in w] for w in q['weight']], 5126, 34962))
            meshes.append(dict(name=q['name'], primitives=[dict(attributes=at, indices=put('H', 'SCALAR', [[i] for i in q['tri']], 5123, 34963), material=base+max(0, q['tex']))]))
            joints = [names.index(j) for j in s['joints']]
            skins.append(dict(joints=joints, inverseBindMatrices=put('f', 'MAT4', [bones[j]['bind'] for j in joints], 5126)))
            nodes.append(dict(name=q['name'], mesh=len(meshes)-1, skin=len(skins)-1))
            nodes[root]['children'].append(len(nodes)-1)
    anims = []
    for c in m['clips']:
        count = int(c['frames'])+1
        # `marks`: (second in the new clip, millisecond in the source) for every key, when a clip is cut or stretched.
        marks = c.get('marks') or [(i/c['fps'], min(c['start']+i*1000/c['fps'], c['start']+c['frames']*1000/c['fps']-.01)) for i in range(count)]
        times = put('f', 'SCALAR', [[t] for t, _ in marks], 5126, None, True)
        still = put('f', 'SCALAR', [[0.0]], 5126, None, True) if m.get('lean') else None
        ch, sa = [], []
        for t in c['tracks']:
            for key, kind in (('pos', 'translation'), ('rot', 'rotation')):
                rows = [mox.sample(t[key], ms) for _, ms in marks]
                fixed = still is not None and all(abs(x-y) < 1e-5 for r in rows for x, y in zip(r, rows[0]))
                if fixed:
                    # A bone that never leaves the rest pose needs no track at all.
                    rest = nodes[t['bone']][kind]
                    signs = (1, -1) if kind == 'rotation' else (1,)
                    if min(max(abs(s*x-y) for x, y in zip(rows[0], rest)) for s in signs) < 1e-4:
                        continue
                    rows = rows[:1]
                sa.append(dict(input=still if fixed else times, output=put('f', 'VEC3' if key == 'pos' else 'VEC4', rows, 5126), interpolation='LINEAR'))
                ch.append(dict(sampler=len(sa)-1, target=dict(node=t['bone'], path=kind)))
        anims.append(dict(name=c['name'], channels=ch, samplers=sa))
    doc = dict(asset=dict(version='2.0', copyright='Local study only. Not for distribution.'), scene=0, scenes=[dict(nodes=[root])], nodes=nodes, meshes=meshes, skins=skins,
               animations=anims, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))], images=images, textures=[dict(source=i) for i in range(len(images))],
               materials=[dict(doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=i), metallicFactor=0, roughnessFactor=.8)) for i in range(len(images))])
    # `tint`: one linear colour per picture, in the order of the skins' texture lists; the picture itself stays as it was.
    for material, tint in zip(doc['materials'], m.get('tint', ())):
        if tint:
            material['pbrMetallicRoughness']['baseColorFactor'] = [*tint, 1]
    if png:
        for material in doc['materials']:
            image = doc['images'][material['pbrMetallicRoughness']['baseColorTexture']['index']]
            at = views[image['bufferView']]['byteOffset']
            # PNG colour type 2 has no alpha channel at all.
            if blob[at+25] != 2:
                material.update(alphaMode='MASK', alphaCutoff=0.45)
    text = json.dumps(doc, ensure_ascii=False).encode()
    text += b' '*(-len(text) % 4)
    blob.extend(bytes(-len(blob) % 4))
    out.write_bytes(struct.pack('<4sII', b'glTF', 2, 28+len(text)+len(blob))+struct.pack('<I4s', len(text), b'JSON')+text+struct.pack('<I4s', len(blob), b'BIN\0')+bytes(blob))
    return loose


def quat(m):
    a = [m[0], m[5], m[10]]
    t = sum(a)
    if t > 0:
        s = 2*(t+1)**.5
        return [(m[6]-m[9])/s, (m[8]-m[2])/s, (m[1]-m[4])/s, s/4]
    i = a.index(max(a))
    j, k = (i+1) % 3, (i+2) % 3
    s = 2*(1+m[i*5]-m[j*5]-m[k*5])**.5
    q = [0, 0, 0, (m[j*4+k]-m[k*4+j])/s]
    q[i], q[j], q[k] = s/4, (m[i*4+j]+m[j*4+i])/s, (m[i*4+k]+m[k*4+i])/s
    return q


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    for i, name in enumerate(sys.argv[1:]):
        model = load(name)
        print(name, 'v', model['version'], len(model['bon']['bones']), 'xương', [(c['name'], c['frames'], c['fps']) for c in model['clips']], 'lưới rời', export(model, STUDY/f'{name}.glb'))
