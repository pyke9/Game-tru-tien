"""Turn V2 wardrobe parts into GLB files inside the git-ignored reference folder. Local study only, never part of a build.

Each file is one part on the shared skeleton of a body type, so the game can change a single slot: base (bones and clips), face,
hair, head, body, feet and weapon. Everything is checked before a file is written; a problem raises Bad and leaves the previous file untouched.
"""
import json
import math
import subprocess
import sys
from pathlib import PureWindowsPath as Win
import numpy as np
import mox
import sample_glb as gl
from verify_models import motion_table
from wardrobe_v2 import DEST, read

OUT = DEST.parent / 'pair-v2'
SEX = dict(male='男', female='女')


class Bad(ValueError):
    pass


class Store:
    """Files of the archive by path, letter case ignored as the original client does."""
    def __init__(self, index=None, fetch=read):
        self.index = index if index is not None else json.loads((DEST/'index.json').read_text('utf8'))
        self.fetch, self.used, self.names = fetch, [], {}
        for p in self.index:
            if self.names.setdefault(p.casefold(), p) != p:
                raise Bad(f'hai đường dẫn chỉ khác chữ hoa: {p}')

    def get(self, path):
        real = self.names.get(str(path).casefold())
        if not real:
            raise Bad(f'thiếu file: {path}')
        self.used.append(real)
        return self.fetch(real, self.index[real])


# Plain names given to the attachment points a sect uses; they become extra nodes of the rig.
HOOKS = ('grip', 'offhand', 'back', 'back2', 'wingAt', 'rideAt')
# Drivers that no skin uses; their stored bind is empty.
ONE = [1.0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
FREE = ('000', 'Bip01', 'Bone_兵器')
# Weapon bones carry no skin either, so their bind matrix is left empty. Body part each one belongs to.
CARRY = {'wuqi_R': 'Bip01 R Hand', 'wuqi_L': 'Bip01 L Hand', 'wuqi_腰': 'Bip01 Pelvis', 'wuqi_背': 'Bip01 Spine2', 'wuqi_R1': 'Bip01 R Hand'}


def free(name):
    return name in FREE or name in CARRY



def invert(m):
    """Inverse of a rotation plus translation."""
    r = [[m[c*4+k] for c in range(3)] for k in range(3)]
    t = [-sum(m[12+k]*r[k][c] for k in range(3)) for c in range(3)]
    return [*r[0], 0, *r[1], 0, *r[2], 0, *t, 1]


def rig(store, body, hooks=None):
    """Skeleton of one body type. `hooks` maps our plain names to the rig's own attachment points."""
    bon = mox.bon(store.get(rf'models\players\形象\{body}\躯干\{body}.bon'))
    bones = bon['bones']
    # Some skirt bones rest folded up while their bind is right: take the rest pose from the bind.
    want = [w if free(b['name']) else invert(b['bind']) for b, w in zip(bones, mox.world(bones))]
    for b, w in zip(bones, want):
        if not free(b['name']):
            b['local'] = mox.mul(w, invert(want[b['parent']]))
    have = {h['name']: h for h in bon['hooks']}
    for name, source in (hooks or {}).items():
        if source not in have:
            raise Bad(f'{body} không có điểm gắn {source}')
        hook(bones, name, have[source]['bone'], have[source]['local'])
    return bon


def hook(bones, name, parent, local):
    if name not in (*HOOKS, 'base', 'tip'):
        # An unlisted point would be taken for a body bone and pushed into every moved clip.
        raise Bad(f'điểm gắn lạ {name}')
    bones[parent]['kids'].append(len(bones))
    bones.append(dict(name=name, flag=0, parent=parent, depth=0, local=list(local), kids=[],
                      bind=invert(mox.mul(local, mox.world(bones)[parent]))))


def weapon(store, path):
    """A held weapon with its own CC_weapon point at the origin. The pieces are moved into that frame for good: some of these
    small skeletons are mirrored, which a node's rotation cannot hold."""
    path = Win(path)
    bon = mox.bon(store.get(path.with_suffix('.bon')))
    grip = next((h for h in bon['hooks'] if h['name'] == 'CC_weapon'), None)
    if not grip:
        raise Bad(f'không có điểm cầm CC_weapon: {path}')
    at = np.array(mox.world(bon['bones'])).reshape(-1, 4, 4)
    back = np.linalg.inv(np.array(grip['local']).reshape(4, 4) @ at[grip['bone']])
    s = skin(store, path, bon['bones'])
    for q in s['meshes']:
        bake(q, at[q['bone']] @ back)
    bones = [bone('gốc', -1, ONE)]
    for h in bon['hooks']:
        if h['name'] in ('HH_base', 'HH_tip'):
            m = np.eye(4)
            m[3] = (np.array(h['local']).reshape(4, 4) @ at[h['bone']] @ back)[3]
            hook(bones, h['name'][3:], 0, list(m.flatten()))
    return dict(bones=bones, hooks=[]), s


def bake(q, m):
    """Move one rigid piece by a matrix, which may mirror it."""
    turn = m[:3, :3]
    q['pos'] = (np.array(q['pos']) @ turn+m[3, :3]).tolist()
    n = np.array(q['nor']) @ np.linalg.inv(turn).T
    q['nor'] = (n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)).tolist()
    if np.linalg.det(turn) < 0:
        t = list(q['tri'])
        t[1::3], t[2::3] = t[2::3], t[1::3]
        q['tri'] = t
    q['bone'] = 0


def solid(store, path):
    """A treasure has no grip and bends with its own bones. Kept still in its bind pose, as one rigid piece."""
    path = Win(path)
    bon = path.with_suffix('.bon')
    if str(bon).casefold() not in store.names:
        bon = path.with_name(path.parent.name+'.bon')
    s = skin(store, path, mox.bon(store.get(bon))['bones'])
    for q in s['meshes']:
        if q['kind'] == 'skin':
            q.update(kind='rigid', bone=0)
    s['joints'] = []
    return dict(bones=[bone('gốc', -1, ONE)], hooks=[]), s


def bone(name, parent, local):
    return dict(name=name, flag=0, parent=parent, depth=0, local=list(local), kids=[], bind=list(ONE))


def join(parts):
    """[(name, matrix, bon, skin)] under one skeleton; each part becomes a node of its own name."""
    bones, skins = [], []
    for name, m, bon, s in parts:
        base = len(bones)+1
        bones.append(bone(name, -1, m))
        for b in bon['bones']:
            up = b['parent']
            if up < 0:
                bones[base-1]['kids'].append(len(bones))
            bones.append(dict(b, name=f"{name}_{b['name']}", parent=base+up if up >= 0 else base-1, kids=[base+k for k in b['kids']]))
        skins.append(dict(s, meshes=[dict(q, bone=base+q['bone']) for q in s['meshes']]))
    return dict(bones=bones, hooks=[]), skins


def skin(store, path, bones, sex=None):
    """Mesh plus exact texture paths. `sex` refuses a part made for the other body."""
    if sex and SEX[sex] not in Win(path).stem:
        raise Bad(f'sai giới: {path}')
    s = mox.ski(store.get(path))
    if s['version'] == 8 and any(q['kind'] == 'skin' for q in s['meshes']):
        own = [b['name'] for b in bones if b['name'] not in HOOKS]
        if len(own) != s['fields'][9]:
            raise Bad(f"lưới theo số thứ tự cần {s['fields'][9]} xương, bộ này có {len(own)}: {path}")
        s['joints'] = own
    check(s, bones, path)
    for q in s['meshes']:
        # A zero normal turns into NaN in the shader and bloom spreads it over the whole picture.
        q['nor'] = [n if sum(x*x for x in n) > 1e-6 else (0.0, 1.0, 0.0) for n in q['nor']]
    s['paths'] = [Win(path).parent/'textures'/t for t in s['textures']]
    for p in s['paths']:
        if not store.get(p).startswith(b'DDS '):
            raise Bad(f'không phải DDS: {p}')
    return s


def check(s, bones, path):
    names = [b['name'] for b in bones]
    if len(set(names)) != len(names):
        raise Bad(f'trùng tên xương: {path}')
    lost = [j for j in s['joints'] if j not in names]
    if lost:
        raise Bad(f'thiếu xương {lost}: {path}')
    if s['rest'] or not s['meshes']:
        raise Bad(f'lưới đọc chưa hết: {path}')
    for q in s['meshes']:
        if not 0 <= q['tex'] < len(s['textures']):
            raise Bad(f"lưới {q['name']} không có ảnh: {path}")
        if q['kind'] == 'rigid':
            if not 0 <= q['bone'] < len(bones):
                raise Bad(f"lưới cứng {q['name']} gắn sai xương: {path}")
            continue
        for w, j in zip(q['weight'], q['joint']):
            if min(w) < -.02 or max(w) > 1.02:
                raise Bad(f"trọng số {w} ở {q['name']}: {path}")
            if any(x > 1e-3 and k >= len(s['joints']) for x, k in zip(w, j)):
                raise Bad(f"chỉ số xương ở {q['name']}: {path}")


def bind_error(bones):
    """Largest distance between the stored bind pose and the skeleton's own rest pose, over bones that skins use."""
    worst = 0
    for b, w in zip(bones, mox.world(bones)):
        m = mox.mul(b['bind'], w)
        if not free(b['name']):
            worst = max(worst, max(abs(x-(k % 5 == 0)) for k, x in enumerate(m)))
    return worst


def clip(store, body, name):
    """One clip of a body type, or None when the archive has none under that name."""
    path = rf'models\players\形象\{body}\躯干\tcks_{body}\{name}.stck'
    if path.casefold() not in store.names:
        return None
    c = mox.stck(store.get(path))
    return dict(start=0, frames=c['end']-c['start'], fps=c['fps'], tracks=c['tracks'])


# Bones whose axes follow the limb in every body type: the pose is copied as it is. The rest of the body turns by the same amount.
LIMB = ('upperarm', 'forearm', 'hand', 'thigh', 'calf', 'foot', 'toe0')


def frames(bones, c):
    """World matrices of every frame, as an array [frame][bone]."""
    out = []
    for k in range(c['frames']+1):
        # Added attachment points have no track and keep their place on the parent.
        local, ms = [b['local'] for b in bones], min(k*1000/c['fps'], c['frames']*1000/c['fps']-.01)
        for t in c['tracks']:
            local[t['bone']] = mox.matrix(mox.sample(t['pos'], ms), mox.sample(t['rot'], ms))
        out.append(mox.world(bones, local))
    return np.array(out).reshape(len(out), len(bones), 4, 4)


def part_turn(r, f):
    """The rotation `r` done by a fraction `f`."""
    q = gl.quat([*r[0], 0, *r[1], 0, *r[2], 0, 0, 0, 0, 1])
    if q[3] < 0:
        q = [-x for x in q]
    half = math.acos(min(1, q[3]))
    k = math.sin(half*f)/math.sin(half) if half > 1e-6 else f
    return np.array(mox.matrix((0, 0, 0), [*(x*k for x in q[:3]), math.cos(half*f)])).reshape(4, 4)[:3, :3]


def retarget(source, c, target):
    """Move a clip to another body type. Bones pair up by name and parent; skirt panels the source lacks follow the thighs."""
    source, target = [[b for b in x if b['name'] not in HOOKS] for x in (source, target)]
    key = lambda bones, b: (b['name'].strip().casefold(), bones[b['parent']]['name'].strip().casefold() if b['parent'] >= 0 else '')
    pair = {key(source, b): i for i, b in enumerate(source)}
    rs, rt = [np.array(mox.world(x)).reshape(-1, 4, 4) for x in (source, target)]
    move = frames(source, c)
    find = lambda bones, n: next(i for i, b in enumerate(bones) if b['name'] == n)
    scale = rt[find(target, 'Bip01')][3, 1]/rs[find(source, 'Bip01')][3, 1]
    thigh = {s: find(source, f'Bip01 {s} Thigh') for s in 'LR'}
    rows = [([], []) for _ in target]
    for now in move:
        turn = lambda i: rs[i][:3, :3].T @ now[i][:3, :3]
        lift = {s: turn(i) for s, i in thigh.items()}
        # A thigh points down at rest, so the raised one sends "down" furthest forward.
        front = max('LR', key=lambda s: (np.array([0, -1, 0]) @ lift[s])[2])
        out = []
        for i, b in enumerate(target):
            up, name = out[b['parent']] if b['parent'] >= 0 else np.eye(4), b['name'].strip().casefold()
            m = np.array(b['local']).reshape(4, 4) @ up
            j = pair.get(key(target, b))
            if name == '000':
                pass
            elif '摆' in name:
                side = 'L' if '左' in name else 'R' if '右' in name else front
                m[:3, :3] = rt[i][:3, :3] @ part_turn(lift[side], .8 if '摆' not in target[b['parent']]['name'] else .35)
            elif j is not None:
                limb = name.split()[-1] in LIMB
                m[:3, :3] = now[j][:3, :3] if limb else rt[i][:3, :3] @ turn(j)
                if name == 'bip01':
                    m[3, :3] = now[j][3, :3]*scale
            out.append(m)
        for i, b in enumerate(target):
            if b['name'] in CARRY:
                # The source body has no such bone: it keeps its place on the hand, hip or back.
                k = find(target, CARRY[b['name']])
                out[i] = rt[i] @ np.linalg.inv(rt[k]) @ out[k]
        for i, b in enumerate(target):
            local = out[i] @ (np.linalg.inv(out[b['parent']]) if b['parent'] >= 0 else np.eye(4))
            rows[i][0].append(tuple(local[3, :3]))
            rows[i][1].append(tuple(gl.quat(list(local.flatten()))))
    span = [(0, c['frames']*1000/c['fps']+1, 0, c['frames'])]
    return dict(c, tracks=[dict(bone=i, pos=(p, span, c['fps']), rot=(q, span, c['fps'])) for i, (p, q) in enumerate(rows)])


def settle(bones, c, reach=.5):
    """Keep the hips within `reach` metres of where the clip starts. The game moves the player; a leap in the clip would
    show the body away from its real place."""
    i = next(i for i, b in enumerate(bones) if b['name'] == 'Bip01')
    if bones[bones[i]['parent']]['parent'] >= 0:
        raise Bad('Bip01 không nằm ngay dưới gốc')
    up = np.array(mox.world(bones)[bones[i]['parent']]).reshape(4, 4)
    out = []
    for t in c['tracks']:
        if t['bone'] == i:
            keys, spans, fps = t['pos']
            p = np.array(keys) @ up[:3, :3]
            flat = (p-p[0])*[1, 0, 1]
            far = np.linalg.norm(flat, axis=1).max()
            if far > reach:
                p -= flat*(1-reach/far)
                t = dict(t, pos=([tuple(v) for v in (p @ np.linalg.inv(up[:3, :3])).tolist()], spans, fps))
        out.append(t)
    return dict(c, tracks=out)


def gait(bones, c):
    """Ground speed in m/s that keeps the planted foot still."""
    w, fast = frames(bones, c), []
    for foot in ('Bip01 L Toe0', 'Bip01 R Toe0'):
        i = next(i for i, b in enumerate(bones) if b['name'] == foot)
        z, y = w[:, i, 3, 2], w[1:, i, 3, 1]
        fast += list(-(np.diff(z)*c['fps'])[y < y.min()+.03])
    # Some runs glide without planting a foot; their step says little about speed.
    return round(min(float(np.median(fast)), 6.5), 2)


def contact(bones, c, at):
    """When the blade moves fastest, as a share of the clip. Looks between a quarter and three quarters."""
    i = next(i for i, b in enumerate(bones) if b['name'] == at)
    w = frames(bones[:i+1], c)
    # A point half a metre out from the hand, along the axis that swings most.
    speed = max((np.linalg.norm(np.diff((np.array([*e, 1.0]) @ w[:, i])[:, :3], axis=0), axis=1) for e in np.vstack([np.eye(3), -np.eye(3)])*.5), key=lambda v: v.max())
    n = len(speed)
    lo = n//4
    return round(float((lo+speed[lo:max(lo+1, n*3//4)].argmax()+.5)/n), 2)


def pictures(store, paths):
    """PNG bytes by path. Decoded once and kept next to the output."""
    tex = OUT/'tex'
    tex.mkdir(parents=True, exist_ok=True)
    todo, at = [], {}
    for p in paths:
        real = store.names[str(p).casefold()]
        dds = tex/f"{store.index[real]['offset']}.dds"
        at[p] = dds.with_suffix('.png')
        if not at[p].exists():
            dds.write_bytes(store.get(p))
            todo.append(str(dds))
    if todo:
        subprocess.run(['node', '--no-warnings', 'tools/reference/dds_png.mjs', *todo], check=True)
    return {p: at[p].read_bytes() for p in at}


def write(store, name, bon, skins, moves=(), extras=None):
    # Textures of two parts may share a file name, so every picture gets its own key.
    pics = pictures(store, [p for s in skins for p in s['paths']])
    model = dict(name=name, lean=True, extras=extras, bon=bon, clips=list(moves), skins=[dict(s, textures=s['paths']) for s in skins])
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT/(name+'.tmp')
    try:
        loose = gl.export(model, tmp, pics)
        if loose:
            raise Bad(f'lưới chưa gắn: {loose}')
        tmp.replace(OUT/(name+'.glb'))
    finally:
        tmp.unlink(missing_ok=True)
    return (OUT/(name+'.glb')).stat().st_size
