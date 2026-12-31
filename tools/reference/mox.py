"""Strict readers for the reference skeleton, mesh and clip records. Every byte must be accounted for, otherwise ValueError."""
import math
import struct


class Reader:
    def __init__(self, data, magic):
        if data[:8] != magic:
            raise ValueError('magic')
        self.data, self.pos = data, 8

    def take(self, fmt):
        size = struct.calcsize('<'+fmt)
        if self.pos+size > len(self.data):
            raise ValueError('truncated')
        out = struct.unpack_from('<'+fmt, self.data, self.pos)
        self.pos += size
        return out

    def u32(self):
        return self.take('I')[0]

    def text(self):
        n = self.u32()
        if n > 512 or self.pos+n > len(self.data):
            raise ValueError('text')
        out = self.data[self.pos:self.pos+n]
        self.pos += n
        return out.decode('gb18030', 'replace')

    def finite(self, n):
        out = self.take(f'{n}f')
        if not all(map(math.isfinite, out)):
            raise ValueError('not finite')
        return out

    def end(self):
        if self.pos != len(self.data):
            raise ValueError(f'{len(self.data)-self.pos} bytes left')


def mul(a, b):
    """Row-vector product a then b, both stored as 16 floats with translation at 12..14."""
    return [sum(a[r*4+k]*b[k*4+c] for k in range(4)) for r in range(4) for c in range(4)]


def bon(data):
    r = Reader(data, b'MOXBEKSA')
    version, count, again, hooks, start, end, fps = r.take('7I')
    if version not in (5, 6) or count != again or count > 1024:
        raise ValueError(f'bon v{version}')
    r.pos = 100
    bones = []
    for i in range(count):
        name = r.text()
        flag, parent, depth, kids = r.take('IiII')
        local, bind = r.finite(16), r.finite(16)
        bones.append(dict(name=name, flag=flag, parent=parent, depth=depth, local=local, bind=bind, kids=list(r.take(f'{kids}I'))))
    # Each bone has a sampling rate, then one animation joint naming the bone it drives.
    rates = r.take(f'{count}I')
    tracks = []
    for i in range(count):
        r.text()
        parent, bone, other = r.take('3i')
        if bone != i or parent != bones[i]['parent'] or other != -1:
            raise ValueError(f'animation joint {i}')
        # Version 5 keeps every clip on one frame line inside the skeleton; version 6 moved the keys to STCK files.
        if version == 5:
            tracks.append(dict(bone=i, pos=track(r, 3, fps), rot=track(r, 4, fps)))
    points = []
    for _ in range(hooks):
        name = r.text()
        points.append(dict(name=name, kind=r.u32(), bone=r.u32(), local=r.finite(16)))
    r.end()
    check_tree(bones)
    return dict(version=version, bones=bones, hooks=points, rates=rates, start=start, end=end, fps=fps, tracks=tracks)


def check_tree(bones):
    roots = 0
    for i, b in enumerate(bones):
        seen, at = set(), i
        while at != -1:
            if at in seen or not 0 <= at < len(bones):
                raise ValueError(f'cycle or bad parent at {i}')
            seen.add(at)
            at = bones[at]['parent']
        roots += b['parent'] == -1
        if any(k >= len(bones) or bones[k]['parent'] != i for k in b['kids']):
            raise ValueError(f'child list {i}')
    if sum(len(b['kids']) for b in bones)+roots != len(bones):
        raise ValueError('orphan')


def world(bones, local=None):
    out = [None]*len(bones)

    def at(i):
        if out[i] is None:
            m = (local or [b['local'] for b in bones])[i]
            p = bones[i]['parent']
            out[i] = list(m) if p < 0 else mul(m, at(p))
        return out[i]
    return [at(i) for i in range(len(bones))]


def track(r, width, fps):
    """Keys, then segments of start ms, end ms, first key, last key."""
    keys, segs, rate = r.take('3I')
    if keys > 100000 or segs > 1000 or not rate:
        raise ValueError('track')
    values = [r.finite(width) for _ in range(keys)]
    spans = [r.take('4I') for _ in range(segs)]
    for a, z, k0, k1 in spans:
        if a > z or not k0 <= k1 < keys:
            raise ValueError('span')
    return values, spans, rate


def packed(r, width, fps):
    """Version 2 keeps only the keys it needs: after the values come end ms and the frame number of every key.
    Rotations may drop w, which is then positive. The second header number varies and is not needed to read the keys."""
    keys, _, rate = r.take('3I')
    if not 0 < keys <= 65535 or rate != fps:
        raise ValueError('track')
    short = width == 4 and r.u32()
    if short not in (0, 1):
        raise ValueError(f'rotation mode {short}')
    values = [r.finite(3 if short else width) for _ in range(keys)]
    if short:
        if any(sum(x*x for x in q) > 1.001 for q in values):
            raise ValueError('not a rotation')
        values = [(*q, math.sqrt(max(0, 1-sum(x*x for x in q)))) for q in values]
    end, one = r.take('II')
    at = r.take(f'{keys}H')
    if one != 1 or any(a >= b for a, b in zip(at, at[1:])):
        raise ValueError('key frames')
    # Same shape as version 1: one short span between two neighbouring keys.
    stops = [f*1000/rate for f in at]
    return values, [(a, b, k, k+1) for k, (a, b) in enumerate(zip(stops, stops[1:]))] or [(0, end, 0, 0)], rate


def sample(part, ms):
    """Value at a time in milliseconds, linear between keys; quaternions are normalised on the short arc."""
    values, spans, rate = part
    a, z, k0, k1 = next((s for s in spans if s[0] <= ms < s[1]), spans[-1] if spans else (0, 0, 0, 0))
    # Two keys further apart than one frame come from a reduced clip.
    pace = 1/(z-a) if k1 == k0+1 and z-a > 1500/rate else rate/1000
    at = min(k0+max(0, ms-a)*pace, k1)
    lo = int(at)
    hi, f = min(lo+1, k1), at-lo
    p, q = values[lo], values[hi]
    if len(p) == 4:
        s = 1 if sum(x*y for x, y in zip(p, q)) >= 0 else -1
        out = [x+(y*s-x)*f for x, y in zip(p, q)]
        n = math.sqrt(sum(x*x for x in out)) or 1
        return [x/n for x in out]
    return [x+(y-x)*f for x, y in zip(p, q)]


def matrix(pos, q):
    """Row-vector matrix, translation at 12..14."""
    x, y, z, w = q
    return [1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0, 2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0,
            2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0, *pos, 1]


def pose(bones, tracks, ms):
    local = [None]*len(bones)
    for t in tracks:
        local[t['bone']] = matrix(sample(t['pos'], ms), sample(t['rot'], ms))
    return world(bones, local)


def stck(data):
    """Tracks hold position and rotation keys; segments give start and end in milliseconds plus key range."""
    r = Reader(data, b'MOXBKCTS')
    version, count, start, end, fps = r.take('5I')
    if version not in (1, 2) or count > 1024 or not fps:
        raise ValueError(f'stck v{version}')
    tracks = []
    for _ in range(count):
        bone = r.u32()
        read = track if version == 1 else packed
        part = [read(r, 3, fps), read(r, 4, fps)]
        tracks.append(dict(bone=bone, pos=part[0], rot=part[1]))
    r.end()
    if sorted(t['bone'] for t in tracks) != list(range(count)):
        raise ValueError('bones')
    return dict(version=version, start=start, end=end, fps=fps, tracks=tracks)


def ski(data):
    r = Reader(data, b'MOXBIKSA')
    f = r.take('10I')
    version, skins, rigid, morph, rigid2, textures, materials, used = f[:8]
    if version not in (8, 9) or max(skins, rigid, textures, materials) > 256 or used > 1024:
        raise ValueError(f'ski v{version}')
    r.pos = 108
    # A rigid-only file still counts joints in its header but stores no names.
    # Version 8 skins store no names either: their vertices index the skeleton's own bone list, `fields[9]` bones long.
    joints = [r.text() for _ in range(used)] if skins and version > 8 else []
    pics = [r.text() for _ in range(textures)]
    for _ in range(materials):
        if r.take('11s')[0] != b'MATERIAL: \0':
            raise ValueError('material')
        r.finite(17)
        r.take('B')
    meshes = []
    for kind in ['skin']*skins+['rigid']*rigid:
        name = r.text()
        bone = r.u32() if kind == 'rigid' else None
        tex, mat, verts, idx = r.take('iiII')
        size = 48 if kind == 'skin' else 32
        if idx % 3 or r.pos+verts*size+idx*2 > len(data):
            raise ValueError('mesh size')
        rows = [r.take('6f4B5f' if kind == 'skin' else '8f') for _ in range(verts)]
        tri = r.take(f'{idx}H')
        if idx and max(tri) >= verts:
            raise ValueError('triangle index')
        mesh = dict(name=name, kind=kind, bone=bone, tex=tex, mat=mat, tri=tri)
        if kind == 'skin':
            mesh.update(pos=[v[:3] for v in rows], weight=[(*v[3:6], 1-sum(v[3:6])) for v in rows],
                        joint=[v[6:10] for v in rows], nor=[v[10:13] for v in rows], uv=[v[13:15] for v in rows])
        else:
            mesh.update(pos=[v[:3] for v in rows], nor=[v[3:6] for v in rows], uv=[v[6:8] for v in rows])
        meshes.append(mesh)
    rest = len(data)-r.pos
    return dict(version=version, joints=joints, textures=pics, meshes=meshes, rest=rest, fields=f)
