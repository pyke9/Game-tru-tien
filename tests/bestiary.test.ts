import { describe, expect, it } from 'vitest';
import { beastAt, beastButton, beastHtml, beastPage, LIVE, LORE, type BeastSource } from '../client/src/ui/bestiary';
import { placeAt, PLACES } from '../client/src/ui/places';
import { getItem } from '../shared/data/items';
import { LOOT } from '../shared/data/loot';
import { getMonster, MONSTERS, SPAWN_ZONES } from '../shared/data/monsters';
import { edge, monsterElement } from '../shared/elements';
import { COUNTERS } from '../shared/field';
import { telegraphWindup } from '../shared/telegraph';
import { startTestServer } from './helpers';

// Q5, T1: trang sổ quái phải nói đúng điều máy chủ làm.
const WRITTEN = Object.keys(LORE);
describe.each(WRITTEN)('Sổ quái %s', (id) => {
  const def = getMonster(id)!, zones = SPAWN_ZONES.filter((z) => z.monsterId === id), page = beastPage(zones[0].id)!;

  it('mọi bãi đều mở được trang từ bản đồ; tên bãi, số con, cấp khớp bầy máy chủ thả', async () => {
    for (const z of zones) {
      expect(PLACES.some((p) => p.id === z.id)).toBe(true);
      expect(beastButton(z.id)).toContain(`Sổ quái: ${def.name}`);
      expect(beastAt(z.id)!.homes[0].id).toBe(z.id);
      expect(beastHtml(beastAt(z.id)!)).not.toMatch(/undefined|null|NaN/);
    }
    const env = await startTestServer({ spawnMonsters: true });
    try {
      const pack = [...env.server.world.monsters.monsters.values()].filter((m) => m.def.id === id);
      expect(pack).toHaveLength(page.homes.reduce((n, h) => n + h.count, 0));
      for (const m of pack) {
        const home = page.homes.find((h) => h.id === m.zone!.id)!;
        expect(placeAt(m.home.x, m.home.z)?.name).toBe(home.name);
        expect(m.level).toBeGreaterThanOrEqual(home.levels[0]);
        expect(m.level).toBeLessThanOrEqual(home.levels[1]);
      }
    } finally {
      await env.close();
    }
  });

  it('dấu hiệu né và thời gian báo trước là của chiêu thật, trùng lời nhắc khi bị hạ', () => {
    const sp = def.special!;
    expect(COUNTERS[sp.name]).toMatch(/^Thấy/);
    expect(page.move).toEqual({ name: sp.name, warn: telegraphWindup(def), dodge: COUNTERS[sp.name] });
  });

  it('đồ rơi trên sổ gồm đúng những món máy chủ có thể rơi', async () => {
    const env = await startTestServer({ spawnMonsters: false });
    try {
      const { w } = await env.join('ChepSo');
      const p = env.server.world.sessions.get(w.selfId)!;
      const seen = new Set<string>();
      for (let i = 0; i < 1500; i++) {
        p.record.bag.fill(null);
        env.server.world.items.dropLoot(id, p, [p]);
        for (const s of p.record.bag) if (s) seen.add(s.id);
      }
      const names = [...seen].map((x) => (getItem(x)!.slot === 'weapon' && LOOT[id].drops.some((d) => d.weaponTier === getItem(x)!.tier) ? `Vũ khí bậc ${getItem(x)!.tier} của phái bạn` : getItem(x)!.name));
      expect(new Set(names)).toEqual(new Set(page.drops.map((d) => d.name)));
    } finally {
      await env.close();
    }
  });
});

describe('Sổ quái Lôi Xà', () => {
  const page = beastPage('khe_loi_xa')!;

  it('hệ khắc ghi trên sổ thật sự khắc nó; loài chưa viết thì không có nút', () => {
    expect(page.element!.weakTo).toBe('Kim');
    expect(edge('kim', monsterElement('loi_xa'))).toBe(1);
    expect(beastAt('khe_loi_xa')).toEqual(page);
    expect(beastAt('khe_loi_xa')).toBe(beastAt('khe_loi_xa'));
    expect(PLACES.filter((p) => beastAt(p.id)).map((p) => p.id)).toEqual(['rung_truc_dong', 'doi_bac', 'nham_ai', 'khe_loi_xa']);
    expect(beastAt('thach_coc')).toBeNull();
    expect(beastHtml(page)).not.toMatch(/undefined|null|NaN/);
  });
});

// FIX2: dữ liệu thiếu hoặc nhiều bãi không được làm hỏng bản đồ hay ghi sai nơi ở.
describe('Sổ quái khi dữ liệu khác thường', () => {
  const words = { lore: 'Lời kể.', tip: 'Mẹo.' };
  const boar: BeastSource = { ...LIVE, lore: { da_tru: words, hac_phong_vuong: words } };

  it.each<[string, Partial<BeastSource>]>([
    ['lời kể', { lore: {} }],
    ['bãi xuất hiện', { zones: [] }],
    ['nơi trên bản đồ', { places: [] }],
    ['bảng rơi đồ', { loot: {} }],
    ['loài quái', { monster: () => undefined }],
    ['tên vật phẩm', { item: () => undefined }],
  ])('thiếu %s thì không có trang và không có nút', (_, gap) => {
    const page = beastPage('khe_loi_xa', { ...LIVE, ...gap });
    expect(page).toBeNull();
    expect(beastButton('khe_loi_xa', page)).toBe('');
  });

  it('mọi nơi trên bản đồ, kể cả nơi không có quái, đều tra được mà không ném lỗi', () => {
    for (const id of [...PLACES.map((p) => p.id), 'khong_co', '']) expect(() => beastButton(id)).not.toThrow();
    expect(beastButton('quang_truong')).toBe('');
    expect(beastButton('khe_loi_xa')).toContain('Sổ quái: Lôi Xà');
  });

  it('Dã Trư có hai bãi: mỗi bãi đúng tên, cấp, số con của nó, bãi đang xem đứng đầu', () => {
    const two = { ...boar, zones: SPAWN_ZONES.map((z) => (z.id === 'doi_bac' ? { ...z, minLevel: 4, maxLevel: 6 } : z)) };
    const east = beastPage('rung_truc_dong', two)!, north = beastPage('doi_bac', two)!;
    const rows = (p: typeof east) => p.homes.map((h) => [h.name, h.levels, h.count]);
    expect(rows(east)).toEqual([['Rừng Trúc', [1, 3], 8], ['Đồi Cỏ', [4, 6], 6]]);
    expect(rows(north)).toEqual([...rows(east)].reverse());
    expect([east.levels, north.levels]).toEqual([[1, 6], [1, 6]]);
    const html = beastHtml(north);
    expect(html).toContain('<b>Đồi Cỏ</b>, cấp 4–6, 6 con.');
    expect(html).toContain('<b>Rừng Trúc</b>, cấp 1–3, 8 con.');
    // Một bãi không có trên bản đồ thì chỉ bỏ bãi đó.
    expect(rows(beastPage('doi_bac', { ...two, places: PLACES.filter((p) => p.id !== 'rung_truc_dong') })!)).toEqual([['Đồi Cỏ', [4, 6], 6]]);
  });

  it('chiêu không ghi thời gian báo trước thì lấy mức máy chủ dùng, không ghi 0 giây', () => {
    const def = getMonster('hac_phong_vuong')!;
    expect(def.special!.windup).toBeUndefined();
    const page = beastPage('lang_vuong', { ...boar, places: [{ id: 'lang_vuong', name: 'Hang', sign: 'Đá đen.' }] })!;
    expect(page.move!.warn).toBe(1.5);
    expect(beastHtml(page)).toContain('báo trước 1,5 giây');
    expect(MONSTERS.filter((m) => m.special).every((m) => telegraphWindup(m) > 0)).toBe(true);
  });
});
