import struct
import unittest
import zlib
from catalog import directory
from verify_models import motion_table, skin_textures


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


if __name__=='__main__':
    unittest.main()
