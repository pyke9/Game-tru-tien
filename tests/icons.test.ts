import { describe, expect, it } from 'vitest';
import { GLYPH_IDS, SKILL_GLYPHS, ITEM_GLYPHS, glyph, itemGlyph } from '../client/src/ui/icons';
import { ITEMS } from '../shared/data/items';
import { SECTS } from '../shared/data/sects';
import { SKILLS, sectSkills } from '../shared/data/skills';

describe('Biểu tượng', () => {
  it('mọi kỹ năng và vật phẩm đều có hình', () => {
    expect(SKILLS.filter((s) => !SKILL_GLYPHS[s.id]).map((s) => s.id)).toEqual([]);
    expect([...ITEMS].filter((i) => !itemGlyph(i)).map((i) => i.id)).toEqual([]);
  });
  it('bảng hình không trỏ tới thứ đã bị xóa', () => {
    const skills = new Set(SKILLS.map((s) => s.id));
    const items = new Set([...ITEMS].map((i) => i.id));
    expect(Object.keys(SKILL_GLYPHS).filter((id) => !skills.has(id))).toEqual([]);
    expect(Object.keys(ITEM_GLYPHS).filter((id) => !items.has(id))).toEqual([]);
  });
  it('trên một thanh kỹ năng không có hai hình giống nhau', () => {
    for (const sect of SECTS) for (const dao of sect.daoPaths) {
      const used = sectSkills(sect.id, dao.id).map((s) => SKILL_GLYPHS[s.id]);
      expect(new Set(used).size, dao.id).toBe(used.length);
    }
  });
  it('hình là SVG đóng thẻ đầy đủ', () => {
    for (const id of GLYPH_IDS) {
      const svg = glyph(id);
      expect(svg, id).not.toMatch(/NaN|undefined/);
      expect(svg.match(/<[a-z]/g)!.length, id).toBe(svg.match(/\/>|<\/svg>/g)!.length);
    }
  });
});
