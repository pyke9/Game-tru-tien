import unittest
from monster_v2 import listed, wanted

ROW = lambda p: [p, 0, 1, 1]


class MonsterStore(unittest.TestCase):
    def test_only_the_folder_of_the_sample(self):
        rows = [ROW('m\\植物\\树妖\\树妖.bon'), ROW('m\\植物\\树妖冰02\\树妖冰02.bon'), ROW('m\\元素\\树妖\\树妖.bon'),
                ROW('M\\植物\\树妖\\textures\\树妖.DDS'), ROW('m\\植物\\树妖\\树妖.ecm')]
        self.assertEqual([r[0] for r in wanted(rows, ['m\\植物\\树妖\\树妖.smd'])], ['m\\植物\\树妖\\树妖.bon', 'M\\植物\\树妖\\textures\\树妖.DDS'])

    def test_table_has_35_full_paths(self):
        rows = listed()
        self.assertEqual(len(rows), 35)
        self.assertTrue(all(r.lower().endswith('.smd') and '\\' in r for r in rows))


if __name__ == '__main__':
    unittest.main()
