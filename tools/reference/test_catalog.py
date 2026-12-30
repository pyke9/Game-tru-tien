import struct
import unittest
import zlib
from catalog import directory
from verify_models import motion_table, skin_textures
import mox


def word(value):
    return struct.pack('<I',value)


def text(value):
    data=value.encode('gb18030')
    return word(len(data))+data


class ModelTables(unittest.TestCase):
    def test_directory(self):
        raw=struct.pack('<260sIIII',b'models\\test.smd',12,20,18,0)
        footer=bytes(16)+b'Angelica File Package'+bytes(235)+word(1)+bytes(4)
        data=bytes(8)+zlib.compress(raw)+footer
        self.assertEqual(directory(data),[['models\\test.smd',12,20,18]])
        with self.assertRaises(ValueError):
            directory(data[:-8]+word(2)+bytes(4))

    def test_texture_names(self):
        raw=b'MOXBIKSA'+bytes(20)+word(2)+word(0)+word(1)+bytes(68)
        data=raw+text('Bone')+text('A.dds')+text('B.DDS')
        self.assertEqual(skin_textures(data),['A.dds','B.DDS'])
        self.assertIsNone(skin_textures(data[:-1]))

    def test_versions(self):
        for version in (6,8,9):
            data=b'MOXBDMSA'+word(version)+word(1)+word(1)+bytes(68)
            data+=text('A.bon')+text('A.ski')+text('')
            if version>=8:
                data+=text('tcks_A')
            data+=text('Run')+struct.pack('<ff',3,20)
            if version==9:
                data+=word(15)
            if version>=8:
                data+=text('Run.stck')
            self.assertEqual(motion_table(data)['actions'][0][1:3],[3,20])
            self.assertIsNone(motion_table(data[:-1]))
            self.assertIsNone(motion_table(data+b'!'))

    def test_table_exceptions(self):
        # No clip, only a physics file; and a mesh slot left empty.
        for version in (5,8):
            data=b'MOXBDMSA'+word(version)+word(1)+word(0)+bytes(68)+text('A.bon')+text('A.ski')+text('A.phy')+(text('') if version==8 else b'')
            self.assertEqual(motion_table(data)['physics'],'A.phy')
        data=b'MOXBDMSA'+word(6)+word(1)+word(1)+bytes(68)+text('A.bon')+text('')+text('')+text('Run')+struct.pack('<ff',3,20)
        self.assertEqual(motion_table(data)['skins'],[''])

    def test_skeleton(self):
        eye=struct.pack('<16f',1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)
        def file(parent):
            data=b'MOXBEKSA'+struct.pack('<7I',6,2,2,0,0,0,15)+bytes(64)
            data+=text('A')+struct.pack('<IiII',0,-1,0,1)+eye+eye+word(1)
            data+=text('B')+struct.pack('<IiII',0,parent,1,0)+eye+eye+word(15)+word(15)
            for i,p in enumerate((-1,parent)):
                data+=text('J')+struct.pack('<3i',p,i,-1)
            return data
        self.assertEqual([b['name'] for b in mox.bon(file(0))['bones']],['A','B'])
        for bad in (file(1),file(7),file(0)[:-1],file(0)+b'!'):
            with self.assertRaises(ValueError):
                mox.bon(bad)

    def test_clip_versions(self):
        half=.5**.5
        head=lambda v: b'MOXBKCTS'+struct.pack('<5I',v,1,0,4,15)
        one=head(1)+word(0)+struct.pack('<3I3f4I',1,1,15,1,2,3,0,266,0,0)+struct.pack('<3I8f4I',2,1,15,0,0,0,1,0,0,half,half,0,266,0,1)
        two=head(2)+word(0)+struct.pack('<3I3fIIH',1,1,15,1,2,3,266,1,0)+struct.pack('<4I6fII2H',2,1,15,1,0,0,0,0,0,half,266,1,0,4)
        a,b=mox.stck(one),mox.stck(two)
        self.assertEqual(mox.sample(a['tracks'][0]['pos'],100),[1,2,3])
        self.assertAlmostEqual(mox.sample(b['tracks'][0]['rot'],0)[3],1)
        self.assertAlmostEqual(mox.sample(b['tracks'][0]['rot'],4000/15)[2],half,places=5)
        # Reduced clip: half way in time is half way between keys four frames apart.
        self.assertAlmostEqual(mox.sample(b['tracks'][0]['rot'],2000/15)[2],.3827,places=3)
        for bad in (one[:-1],one+b'!',two[:-1],two+b'!'):
            with self.assertRaises(ValueError):
                mox.stck(bad)


if __name__=='__main__':
    unittest.main()
