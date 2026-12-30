import { describe, expect, it } from 'vitest';
import { beastAt, beastHtml, beastPage } from '../client/src/ui/bestiary';
import { placeAt } from '../client/src/ui/places';
import { getItem } from '../shared/data/items';
import { getMonster, MONSTERS } from '../shared/data/monsters';
import { edge, monsterElement } from '../shared/elements';
import { COUNTERS } from '../shared/field';
import { startTestServer } from './helpers';

// Q5: trang sổ quái phải nói đúng điều máy chủ làm.
describe('Sổ quái Lôi Xà', () => {
  const page = beastPage('loi_xa')!;

  it('tên vùng, số con, cấp khớp bầy rắn máy chủ thả; đứng đó thì dòng tọa độ ghi cùng tên', async () => {
    const env = await startTestServer({ spawnMonsters: true });
    try {
      const pack = [...env.server.world.monsters.monsters.values()].filter((m) => m.def.id === 'loi_xa');
      expect(pack).toHaveLength(page.home.count);
      for (const m of pack) {
        expect(placeAt(m.x, m.z)?.name).toBe(page.home.name);
        expect(m.level).toBeGreaterThanOrEqual(page.levels[0]);
        expect(m.level).toBeLessThanOrEqual(page.levels[1]);
      }
    } finally {
      await env.close();
    }
  });

  it('dấu hiệu né và thời gian báo trước là của chiêu thật, trùng lời nhắc khi bị hạ', () => {
    const sp = getMonster('loi_xa')!.special!;
    expect(page.move).toEqual({ name: sp.name, warn: sp.windup, dodge: COUNTERS[sp.name] });
    expect(page.move!.dodge).toContain('ngửa cổ');
  });

  it('đồ rơi trên sổ gồm đúng những món máy chủ có thể rơi', async () => {
    const env = await startTestServer({ spawnMonsters: false });
    try {
      const { w } = await env.join('ChepSo');
      const p = env.server.world.sessions.get(w.selfId)!;
      const seen = new Set<string>();
      for (let i = 0; i < 900; i++) {
        p.record.bag.fill(null);
        env.server.world.items.dropLoot('loi_xa', p, [p]);
        for (const s of p.record.bag) if (s) seen.add(s.id);
      }
      const names = [...seen].map((id) => (getItem(id)!.slot === 'weapon' ? `Vũ khí bậc ${getItem(id)!.tier} của phái bạn` : getItem(id)!.name));
      expect(new Set(names)).toEqual(new Set(page.drops.map((d) => d.name)));
    } finally {
      await env.close();
    }
  });

  it('hệ khắc ghi trên sổ thật sự khắc nó; loài chưa viết thì không có nút', () => {
    expect(page.element!.weakTo).toBe('Kim');
    expect(edge('kim', monsterElement('loi_xa'))).toBe(1);
    expect(beastAt('khe_loi_xa')).toBe('loi_xa');
    expect(MONSTERS.filter((m) => beastPage(m.id)).map((m) => m.id)).toEqual(['loi_xa']);
    expect(beastAt('nham_ai')).toBeNull();
    expect(beastHtml(page)).not.toMatch(/undefined|null|NaN/);
  });
});
