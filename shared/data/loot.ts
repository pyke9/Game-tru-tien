import { NEW_BEASTS, NEW_ZONES } from './newBeasts';
import { HUNTING_GROUNDS } from './monsters';
/**
 * Bảng rơi đồ theo loại quái. Mỗi dòng tung xúc xắc độc lập.
 * `quest`: chỉ rơi khi người chơi đang làm nhiệm vụ đó và chưa gom đủ.
 * `weaponTier`: rơi vũ khí bậc đó đúng môn phái người nhận.
 */

export interface LootEntry {
  item?: string;
  weaponTier?: number;
  chance: number;
  min?: number;
  max?: number;
  quest?: string;
}

export interface LootTable {
  gold: [number, number];
  drops: LootEntry[];
}

/** Hệ số rơi chung, chỉnh một chỗ cho cả server. Bảng bên dưới giữ tỉ lệ gốc. */
export const GOLD_DROP_MULT = 2;
/** Trang bị, nguyên liệu, đan dược. */
export const ITEM_DROP_MULT = 2;
/** Vật phẩm nhiệm vụ: tăng nhẹ để đỡ phải cày, không thành rơi chắc chắn. */
export const QUEST_DROP_MULT = 1.3;

/** Tỉ lệ rơi thực tế của một dòng (đã nhân hệ số, tối đa 100%). */
export function dropChance(e: LootEntry): number {
  return Math.min(1, e.chance * (e.quest ? QUEST_DROP_MULT : ITEM_DROP_MULT));
}

/** Khoảng vàng rơi thực tế (đã nhân hệ số). */
export function goldRange(t: LootTable): [number, number] {
  return [Math.round(t.gold[0] * GOLD_DROP_MULT), Math.round(t.gold[1] * GOLD_DROP_MULT)];
}

export const LOOT: Record<string, LootTable> = {
  da_tru: {
    gold: [1, 4],
    drops: [
      { item: 'q_thit_tru', chance: 0.55, quest: 'thit_tru' },
      { item: 'mat_da_tru', chance: 0.45 },
      { item: 'pot_hp_1', chance: 0.06 },
      { item: 'head_1', chance: 0.03 },
      { item: 'feet_1', chance: 0.03 },
    ],
  },
  thanh_lang: {
    gold: [3, 8],
    drops: [
      { item: 'mat_luyen_thach', chance: 0.05 },
      { item: 'mat_long_soi', chance: 0.45 },
      { item: 'pot_hp_1', chance: 0.07 },
      { item: 'feet_phong_lang', chance: 0.03 },
      { item: 'ring_1', chance: 0.03 },
      { item: 'body_1', chance: 0.03 },
    ],
  },
  moc_linh: {
    gold: [5, 12],
    drops: [
      { item: 'mat_luyen_thach', chance: 0.07 },
      { item: 'q_moc_tinh', chance: 0.6, quest: 'moc_linh' },
      { item: 'mat_moc_dich', chance: 0.45 },
      { item: 'pot_mp_1', chance: 0.08 },
      { item: 'head_moc_linh', chance: 0.03 },
      { item: 'head_2', chance: 0.02 },
      { item: 'ring_2', chance: 0.02 },
    ],
  },
  thach_khoi: {
    gold: [8, 18],
    drops: [
      { item: 'mat_luyen_thach', chance: 0.1 },
      { item: 'q_hoa_tam', chance: 0.55, quest: 'thach_tam' },
      { item: 'mat_thach_phien', chance: 0.5 },
      { item: 'pot_hp_2', chance: 0.05 },
      { item: 'body_thach_tam', chance: 0.02 },
      { item: 'body_2', chance: 0.03 },
      { item: 'feet_2', chance: 0.03 },
    ],
  },
  hac_lang: {
    gold: [10, 20],
    drops: [
      { item: 'mat_luyen_thach', chance: 0.1 },
      { item: 'mat_hac_mao', chance: 0.5 },
      { item: 'pot_hp_2', chance: 0.06 },
      { item: 'ring_2', chance: 0.03 },
      { weaponTier: 2, chance: 0.03 },
      { item: 'head_3', chance: 0.015 },
      { item: 'feet_3', chance: 0.015 },
    ],
  },
  hac_phong_vuong: {
    gold: [80, 150],
    drops: [
      { item: 'ring_lang_vuong', chance: 0.35 },
      { weaponTier: 3, chance: 0.5 },
      { item: 'body_3', chance: 0.3 },
      { item: 'pot_hp_2', chance: 1, min: 2, max: 4 },
    ],
  },
  nham_lang: {
    gold: [12, 22],
    drops: [
      { item: 'mat_luyen_thach', chance: 0.14 },
      { item: 'mat_thach_phien', chance: 0.5 },
      { item: 'pot_hp_2', chance: 0.06 },
      { item: 'body_thach_tam', chance: 0.02 },
      { weaponTier: 2, chance: 0.03 },
      { item: 'body_2', chance: 0.02 },
    ],
  },
  loi_xa: {
    gold: [13, 23],
    drops: [
      { item: 'mat_loi_lan', chance: 0.5 },
      { item: 'mat_luyen_thach', chance: 0.14 },
      { item: 'pot_mp_2', chance: 0.06 },
      { weaponTier: 2, chance: 0.03 },
      { item: 'body_2', chance: 0.02 },
    ],
  },
  ngan_ti_chu: {
    gold: [10, 19],
    drops: [
      { item: 'mat_ngan_ti', chance: 0.5 },
      { item: 'mat_luyen_thach', chance: 0.1 },
      { item: 'pot_hp_2', chance: 0.05 },
      { weaponTier: 2, chance: 0.03 },
      { item: 'body_2', chance: 0.02 },
    ],
  },
  xa_vuong: {
    gold: [95, 170],
    drops: [
      { item: 'mat_loi_lan', chance: 1, min: 4, max: 8 },
      { item: 'mat_luyen_thach', chance: 1, min: 3, max: 6 },
      { weaponTier: 3, chance: 0.5 },
      { item: 'head_3', chance: 0.3 },
      { item: 'pot_mp_2', chance: 1, min: 2, max: 4 },
    ],
  },
  nham_giac_vuong: {
    gold: [90, 160],
    drops: [
      { item: 'mat_luyen_thach', chance: 1, min: 3, max: 6 },
      { item: 'body_thach_tam', chance: 0.35 },
      { weaponTier: 3, chance: 0.5 },
      { item: 'head_3', chance: 0.3 },
      { item: 'pot_hp_2', chance: 1, min: 2, max: 4 },
    ],
  },
};

/** Loài mới chỉ rơi đồ đã có, nên bản không thả chúng cũng đọc được mọi file lưu. */
for (const z of NEW_ZONES) {
  const def = NEW_BEASTS.find((m) => m.id === z.monsterId)!, tier = z.minLevel < 31 ? 4 : z.minLevel < 46 ? 5 : z.minLevel < 61 ? 6 : 7;
  const base = z.minLevel * (def.boss ? 8 : 1);
  LOOT[z.monsterId] = {
    gold: [base, base * 2],
    drops: [
      { item: 'mat_tier_' + tier, chance: def.boss ? 1 : 0.4, min: 1, max: def.boss ? 4 : 1 },
      { item: 'mat_luyen_thach', chance: def.boss ? 1 : 0.12, ...(def.boss ? { min: 2, max: 4 } : {}) },
      { item: def.damageType === 'magic' ? 'pot_mp_3' : 'pot_hp_3', chance: 0.08 },
      { weaponTier: tier, chance: def.boss ? 0.25 : 0.015 },
    ],
  };
}

for (const g of HUNTING_GROUNDS) {
  const boss = g.monster.boss;
  const base = g.minLevel * (boss ? 8 : 1);
  LOOT[g.monsterId] = {
    gold: [base, base * 2],
    drops: [
      { item: 'q_' + g.id, quest: g.id + '_relic', chance: boss ? 1 : 0.55 },
      { item: 'mat_tier_' + g.tier, chance: boss ? 1 : 0.4, min: 1, max: boss ? 4 : 1 },
      { item: 'mat_luyen_thach', chance: 0.12 },
      { item: g.monster.damageType === 'magic' ? 'pot_mp_3' : 'pot_hp_3', chance: 0.08 },
      { weaponTier: g.tier, chance: boss ? 0.25 : 0.015 },
    ],
  };
}

/** Raw probabilities. Only dropChance/goldRange apply the global bonuses. */
export function bossLoot(level: number, tier: number): [LootTable, LootTable, LootTable] {
  const table = (mult: number, chance: number): LootTable => ({
    gold: [level * mult, level * (mult + 4)],
    drops: [
      { item: 'mat_tier_' + Math.max(4, tier), chance: 1, min: 2, max: 4 },
      { item: 'mat_luyen_thach', chance: 0.4, min: 1, max: 3 },
      { weaponTier: tier, chance },
      { item: 'ring_' + tier, chance: chance / 2 },
      { item: 'tay_tuy_dan', chance: chance / 3 },
    ],
  });
  return [table(30, 0.25), table(20, 0.15), table(10, 0.08)];
}

export const BOSS_LOOT: Record<string, ReturnType<typeof bossLoot>> = {
  bach_nha: bossLoot(15, 3), liet_diem: bossLoot(30, 4),
  ngan_ha: bossLoot(45, 5), tran_thien: bossLoot(60, 6),
};
for (const [id, tiers] of Object.entries(BOSS_LOOT)) LOOT[id] = tiers[2];
