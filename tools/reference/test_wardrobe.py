"""Converter checks on made-up data, so they run without the reference folder: python -B -m unittest test_wardrobe"""
import copy
import json
import math
import struct
import tempfile
import unittest
from pathlib import Path
from unittest import mock
import numpy as np
import mox
import wardrobe_glb as w

ONE = [1.0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
PNG = bytes(25) + b'\x02' + bytes(6)


def at(x, y, z):
    return [*ONE[:12], x, y, z, 1]


def bone(name, parent, local):
    return dict(name=name, flag=0, parent=parent, depth=0, local=local, kids=[], bind=ONE)


def skeleton():
    bones = [bone('000', -1, at(0, 0, 0)), bone('Bip01', 0, at(0, 1, 0)), bone('Bip01 Spine', 1, at(0, .2, 0))]
    bones[0]['kids'], bones[1]['kids'] = [1], [2]
    for b, m in zip(bones, mox.world(bones)):
        b['bind'] = w.invert(m)
    return bones


def mesh(kind='skin', **more):
    m = dict(name='áo', kind=kind, tex=0, pos=[(0, 0, 0), (1, 0, 0), (0, 1, 0)], nor=[(0, 0, 1)]*3, uv=[(0, 0), (1, 0), (0, 1)], tri=[0, 1, 2])
    if kind == 'rigid':
        m['bone'] = 1
    else:
        m.update(weight=[(1, 0, 0, 0)]*3, joint=[(0, 0, 0, 0)]*3)
    return {**m, **more}


def part(*meshes, joints=('Bip01 Spine',), textures=('a.dds',), rest=0):
    return dict(version=9, joints=list(joints), textures=list(textures), rest=rest, meshes=list(meshes) or [mesh()])


class Files(unittest.TestCase):
    def setUp(self):
        data = {'m\\Áo男\\áo男.ski': b'', 'm\\Áo男\\textures\\a.dds': b'DDS x', 'm\\Áo男\\textures\\b.dds': b'BM'}
        self.store = w.Store({k: dict(offset=i) for i, k in enumerate(data)}, lambda p, e: data[p])

    def skin(self, s, sex='male'):
        with mock.patch.object(mox, 'ski', return_value=s):
            return w.skin(self.store, 'm\\Áo男\\áo男.ski', skeleton(), sex)

    def test_letter_case(self):
        self.assertEqual(self.store.get('M\\ÁO男\\Textures\\A.DDS'), b'DDS x')
        self.assertEqual(self.store.used, ['m\\Áo男\\textures\\a.dds'])
        with self.assertRaisesRegex(w.Bad, 'chữ hoa'):
            w.Store({'A.ski': {}, 'a.SKI': {}}, None)

    def test_missing_or_wrong_texture(self):
        self.assertEqual(len(self.skin(part())['paths']), 1)
        with self.assertRaisesRegex(w.Bad, 'thiếu file'):
            self.skin(part(textures=['none.dds']))
        with self.assertRaisesRegex(w.Bad, 'không phải DDS'):
            self.skin(part(textures=['b.dds']))

    def test_wrong_sex(self):
        with self.assertRaisesRegex(w.Bad, 'sai giới'):
            self.skin(part(), 'female')


class Checks(unittest.TestCase):
    def bad(self, words, s, bones=None):
        with self.assertRaisesRegex(w.Bad, words):
            w.check(s, bones or skeleton(), 'x')

    def test_parts(self):
        w.check(part(), skeleton(), 'x')
        w.check(part(mesh('rigid')), skeleton(), 'x')
        self.bad('thiếu xương', part(joints=['Bone99']))
        self.bad('không có ảnh', part(mesh(tex=1)))
        self.bad('gắn sai xương', part(mesh('rigid', bone=3)))
        self.bad('trọng số', part(mesh(weight=[(1.5, -.5, 0, 0)]*3)))
        self.bad('chỉ số xương', part(mesh(joint=[(7, 0, 0, 0)]*3)))
        self.bad('chưa hết', part(rest=4))
        twice = skeleton()
        twice[2]['name'] = 'Bip01'
        self.bad('trùng tên xương', part(joints=['Bip01']), twice)

    def test_bind(self):
        bones = skeleton()
        self.assertLess(w.bind_error(bones), 1e-9)
        bones[2]['local'] = at(0, .5, 0)
        self.assertAlmostEqual(w.bind_error(bones), .3)

    def test_weapon_uses_its_own_grip(self):
        """Every model names its grip bone itself; a Box07 elsewhere must not matter."""
        bones = [bone('Box07', -1, at(5, 0, 0)), bone('thân', -1, at(0, 2, 0))]
        hooks = [dict(name='CC_weapon', bone=1, local=at(0, .5, 0)), dict(name='HH_tip', bone=1, local=at(0, 3, 0))]
        store = mock.Mock(get=lambda p: b'')
        with mock.patch.object(mox, 'bon', side_effect=lambda d: copy.deepcopy(dict(bones=bones, hooks=hooks))), \
                mock.patch.object(w, 'skin', return_value=part(mesh('rigid'))):
            bon, s = w.weapon(store, 'm\\kiếm')
        place = dict(zip([b['name'] for b in bon['bones']], mox.world(bon['bones'])))
        self.assertAlmostEqual(s['meshes'][0]['pos'][0][1], -.5)
        self.assertAlmostEqual(place['tip'][13], 2.5)
        with mock.patch.object(mox, 'bon', return_value=dict(bones=bones, hooks=[])), self.assertRaisesRegex(w.Bad, 'CC_weapon'):
            w.weapon(store, 'm\\kiếm')


    def test_mirrored_weapon(self):
        """A node cannot hold a reflection, so it goes into the vertices and the faces turn with it."""
        q = mesh('rigid')
        w.bake(q, np.diag([-1.0, 1, 1, 1]))
        self.assertEqual((q['pos'][1][0], q['tri'], q['bone']), (-1, [0, 2, 1], 0))
        self.assertAlmostEqual(q['nor'][0][2], 1)

    def test_old_skin_without_names(self):
        """Version 8 names no joints; its indices follow the body's bones and the count must agree."""
        store = w.Store({'m\\a.ski': {}, 'm\\textures\\a.dds': {}}, lambda p, e: b'DDS x')
        for count, ok in ((3, True), (9, False)):
            s = dict(part(), version=8, joints=[], fields=[0]*9+[count])
            with mock.patch.object(mox, 'ski', return_value=s):
                if ok:
                    self.assertEqual(w.skin(store, 'm\\a.ski', skeleton())['joints'], ['000', 'Bip01', 'Bip01 Spine'])
                else:
                    with self.assertRaises(w.Bad):
                        w.skin(store, 'm\\a.ski', skeleton())


class Retarget(unittest.TestCase):
    def test_other_body(self):
        a = [bone('000', -1, at(0, 0, 0)), bone('Bip01', 0, at(0, 1, 0)), bone('Bip01 L Thigh', 1, at(0, 0, 0)), bone('Bip01 R Thigh', 1, at(0, 0, 0))]
        b = [bone('000', -1, at(0, 0, 0)), bone('Bip01', 0, at(0, 2, 0)), bone('Bip01 L Thigh', 1, at(.1, 0, 0)), bone('Bip01 R Thigh', 1, at(-.1, 0, 0)), bone('左裙摆03', 1, at(.2, 0, 0))]
        half = math.sqrt(.5)
        span = [(0, 101, 0, 3)]
        still, raised = [(0, 0, 0, 1)]*4, [(-half, 0, 0, half)]*4
        clip = dict(start=0, frames=3, fps=30, tracks=[dict(bone=1, pos=([(0, .5, 0)]*4, span, 30), rot=(still, span, 30)),
                                                    dict(bone=2, pos=([(0, 0, 0)]*4, span, 30), rot=(raised, span, 30))])
        out = w.frames(b, w.retarget(a, clip, b))[0]
        # Twice as tall, so the hips sit twice as high; the leg keeps its angle and its own length.
        self.assertAlmostEqual(out[1][3, 1], 1)
        self.assertAlmostEqual(out[2][3, 0], .1)
        self.assertAlmostEqual(abs(out[2][1, 2]), 1)
        # The skirt panel on that side follows by four fifths.
        self.assertAlmostEqual(math.degrees(math.acos(out[4][1, 1])), 72, places=1)


    def test_every_hook_is_known(self):
        from wardrobe_pair import SECTS
        for spec in SECTS.values():
            self.assertLessEqual(set(spec['hooks']), set(w.HOOKS))
        with self.assertRaises(w.Bad):
            w.hook([bone('000', -1, at(0, 0, 0))], 'lạ', 0, at(0, 0, 0))

    def test_leap_stays_near(self):
        a = [bone('000', -1, at(0, 0, 0)), bone('Bip01', 0, at(0, 1, 0))]
        span = [(0, 101, 0, 1)]
        c = dict(start=0, frames=1, fps=30, tracks=[dict(bone=1, pos=([(0, 1, 0), (0, .5, 3)], span, 30), rot=([(0, 0, 0, 1)]*2, span, 30))])
        self.assertEqual([[round(x, 6) for x in p] for p in w.settle(a, c)['tracks'][0]['pos'][0]], [[0, 1, 0], [0, .5, .5]])


class Output(unittest.TestCase):
    def test_no_broken_file(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(w, 'OUT', Path(d)), \
                mock.patch.object(w, 'pictures', side_effect=lambda s, paths: {p: PNG for p in paths}):
            bon = dict(bones=skeleton(), hooks=[])
            good = dict(part(), paths=['a'])
            self.assertGreater(w.write(None, 'áo', bon, [good]), 100)
            old = (Path(d)/'áo.glb').read_bytes()
            size, _ = struct.unpack('<II', old[12:20])
            doc = json.loads(old[20:20+size])
            self.assertEqual(old[:4], b'glTF')
            self.assertEqual([doc['nodes'][j]['name'] for j in doc['skins'][0]['joints']], ['Bip01 Spine'])
            self.assertNotIn('alphaMode', doc['materials'][0])
            with self.assertRaises(ValueError):
                w.write(None, 'áo', bon, [dict(part(mesh('rigid', bone=9)), paths=['a'])])
            self.assertEqual((Path(d)/'áo.glb').read_bytes(), old)
            self.assertEqual([p.name for p in Path(d).iterdir()], ['áo.glb'])


if __name__ == '__main__':
    unittest.main()
