import { SECTS } from './sects';
import { ITEMS, weaponFor } from './items';

/**
 * Công thức chế tạo. Mỗi NPC có một lò: thợ rèn (luyện đá, nâng bậc trang bị), thảo dược sư (đan dược, bùa).
 * Nguyên liệu là trang bị thì chỉ lấy món chưa cường hóa.
 */

export interface RecipeInput {
  id: string;
  n: number;
}

export interface RecipeDef {
  id: string;
  npc: string;
  out: string;
  outN: number;
  inputs: RecipeInput[];
  gold: number;
  /** Cấp tối thiểu để chế tạo. */
  level: number;
  /** Chỉ hiện với môn phái này (vũ khí). */
  sectId?: string;
}

const SMITH = 'han_thiet';
const HERBAL = 'thanh_y';

function tierUps(): RecipeDef[] {
  const out: RecipeDef[] = [];
  const t2 = (prev: string) => [
    { id: prev, n: 1 },
    { id: 'mat_long_soi', n: 6 },
    { id: 'mat_luyen_thach', n: 2 },
  ];
  const t3 = (prev: string) => [
    { id: prev, n: 1 },
    { id: 'mat_thach_phien', n: 4 },
    { id: 'mat_hac_mao', n: 3 },
    { id: 'mat_luyen_thach', n: 4 },
  ];
  for (const slot of ['head', 'body', 'feet', 'ring']) {
    out.push({ id: `up_${slot}_2`, npc: SMITH, out: `${slot}_2`, outN: 1, inputs: t2(`${slot}_1`), gold: 40, level: 6 });
    out.push({ id: `up_${slot}_3`, npc: SMITH, out: `${slot}_3`, outN: 1, inputs: t3(`${slot}_2`), gold: 120, level: 12 });
  }
  for (const s of SECTS) {
    out.push({ id: `up_w_${s.id}_2`, npc: SMITH, out: weaponFor(s.id, 2), outN: 1, inputs: t2(weaponFor(s.id, 1)), gold: 60, level: 6, sectId: s.id });
    out.push({ id: `up_w_${s.id}_3`, npc: SMITH, out: weaponFor(s.id, 3), outN: 1, inputs: t3(weaponFor(s.id, 2)), gold: 180, level: 12, sectId: s.id });
  }
  for (const item of ITEMS) {
    if (item.kind !== 'equip' || !item.slot || !item.level) continue;
    const tier = item.tier;
    if (!tier || tier < 4) continue;
    const prev = item.sectId ? weaponFor(item.sectId, tier - 1) : item.slot + '_' + (tier - 1);
    out.push({
      id: 'up_' + item.id, npc: SMITH, out: item.id, outN: 1, level: item.level,
      sectId: item.sectId, gold: tier * 80,
      inputs: [{ id: prev, n: 1 }, { id: 'mat_tier_' + tier, n: 5 }, { id: 'mat_luyen_thach', n: tier }],
    });
  }
  return out;
}

export const RECIPES: readonly RecipeDef[] = [
  { id:'yen_ngoc_loc', npc:SMITH, out:'mount_ngoc_loc', outN:1, gold:500, level:10,
    inputs:[{id:'mat_hac_mao',n:10},{id:'mat_luyen_thach',n:5}] },
  { id:'trung_linh_ho', npc:HERBAL, out:'pet_linh_ho', outN:1, gold:600, level:15,
    inputs:[{id:'mat_moc_dich',n:10},{id:'mat_luyen_thach',n:5}] },
  {
    id: 'luyen_thach_da', npc: SMITH, out: 'mat_luyen_thach', outN: 1, gold: 5, level: 1,
    inputs: [{ id: 'mat_da_tru', n: 4 }, { id: 'mat_long_soi', n: 2 }],
  },
  {
    id: 'luyen_thach_thach', npc: SMITH, out: 'mat_luyen_thach', outN: 2, gold: 10, level: 1,
    inputs: [{ id: 'mat_thach_phien', n: 2 }, { id: 'mat_moc_dich', n: 1 }],
  },
  ...tierUps(),
  ...['hp', 'mp'].map(stat => ({
    id: 'pot_' + stat + '_3', npc: HERBAL, out: 'pot_' + stat + '_3', outN: 3, level: 16, gold: 30,
    inputs: [{ id: 'pot_' + stat + '_2', n: 2 }, { id: 'mat_tier_4', n: 1 }],
  })),
  // Đan phá cảnh: nguyên liệu lấy từ quái của chính cảnh giới đang tu.
  { id: 'dan_truc_co', npc: HERBAL, out: 'dan_truc_co', outN: 1, level: 12, gold: 150,
    inputs: [{ id: 'mat_moc_dich', n: 8 }, { id: 'mat_hac_mao', n: 5 }, { id: 'mat_tier_4', n: 2 }] },
  { id: 'dan_ngung_dan', npc: HERBAL, out: 'dan_ngung_dan', outN: 1, level: 28, gold: 800,
    inputs: [{ id: 'mat_moc_dich', n: 10 }, { id: 'mat_tier_4', n: 12 }] },
  { id: 'dan_ket_anh', npc: HERBAL, out: 'dan_ket_anh', outN: 1, level: 43, gold: 2000,
    inputs: [{ id: 'mat_tier_4', n: 6 }, { id: 'mat_tier_5', n: 14 }] },
  { id: 'dan_hoa_than', npc: HERBAL, out: 'dan_hoa_than', outN: 1, level: 58, gold: 4000,
    inputs: [{ id: 'mat_tier_5', n: 8 }, { id: 'mat_tier_6', n: 16 }] },
  { id: 'tay_tuy_dan', npc: HERBAL, out: 'tay_tuy_dan', outN: 1, level: 31, gold: 500,
    inputs: [{ id: 'mat_tier_4', n: 5 }, { id: 'mat_tier_5', n: 5 }] },
  { id: 'dan_vu_lo', npc: HERBAL, out: 'dan_vu_lo', outN: 2, level: 10, gold: 20,
    inputs: [{ id: 'mat_vu_lo', n: 2 }, { id: 'mat_moc_dich', n: 2 }] },
  {
    id: 'dan_hp_2', npc: HERBAL, out: 'pot_hp_2', outN: 1, gold: 2, level: 1,
    inputs: [{ id: 'pot_hp_1', n: 2 }, { id: 'mat_moc_dich', n: 1 }],
  },
  {
    id: 'dan_mp_2', npc: HERBAL, out: 'pot_mp_2', outN: 1, gold: 2, level: 1,
    inputs: [{ id: 'pot_mp_1', n: 2 }, { id: 'mat_moc_dich', n: 1 }],
  },
  {
    id: 'ho_phu', npc: HERBAL, out: 'mat_ho_phu', outN: 1, gold: 30, level: 5,
    inputs: [{ id: 'mat_moc_dich', n: 3 }, { id: 'mat_hac_mao', n: 2 }],
  },
];

const byId = new Map(RECIPES.map((r) => [r.id, r]));
export function getRecipe(id: string): RecipeDef | undefined {
  return byId.get(id);
}

export function recipesOf(npc: string): RecipeDef[] {
  return RECIPES.filter((r) => r.npc === npc);
}
