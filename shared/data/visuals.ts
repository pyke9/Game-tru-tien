import { ITEMS, ITEM_TIERS, TIER_LEVELS, getItem, type ItemDef } from './items';
import type { EnhanceMap, Equipment } from '../inventory';

/**
 * Visual_Catalog (Yêu cầu 2.1, 2.2, 2.8): mô tả hình dáng trang bị ô vũ khí, mũ, áo, giày.
 * Chỉ là dữ liệu (kiểu dựng, vật liệu, màu, chi tiết, kích thước); client dựng mesh từ đây
 * (`characterParts.ts`, task 5.11). File này không import client và không ảnh hưởng chỉ số (2.10).
 *
 * Bậc 1 mộc mạc (gỗ, vải, cỏ), bậc 2 có viền và kim loại thường, bậc 3 tinh xảo (khắc, ngọc, tua).
 * Bậc 4–7 dùng bộ màu và phụ kiện theo cảnh giới.
 */

export type VisualSlot = 'weapon' | 'head' | 'body' | 'feet';
export const VISUAL_SLOTS: readonly VisualSlot[] = ['weapon', 'head', 'body', 'feet'];
export type Material = 'cloth' | 'leather' | 'metal' | 'jade' | 'bone' | 'wood' | 'stone';
export type WeaponKind = 'sword' | 'staff' | 'talisman' | 'fan' | 'banner' | 'daggers';
export type VisualTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Chi tiết phụ gắn thêm lên hình gốc; bậc cao có nhiều chi tiết hơn. */
export type VisualDetail =
  | 'trim'       // viền màu phụ
  | 'rivets'     // đinh tán kim loại
  | 'guard'      // chắn tay (kiếm, đao)
  | 'tassel'     // tua treo
  | 'engraving'  // hoa văn khắc màu điểm nhấn
  | 'gem'        // ngọc khảm
  | 'rings'      // vòng kim loại (thiền trượng)
  | 'charms'     // bùa, chuông treo
  | 'orb'        // châu tròn
  | 'fur'        // viền lông
  | 'leaf'       // lá kết
  | 'plates'     // phiến giáp
  | 'shoulder'   // giáp vai
  | 'belt'       // đai lưng
  | 'wraps';     // dây quấn

/** Loại vũ khí của mỗi môn phái (khớp `SECT_LOOKS.weapon` ở client). */
export const SECT_WEAPON_KIND: Record<string, WeaponKind> = {
  lang_tieu: 'sword',
  huyen_nham: 'staff',
  thien_co: 'talisman',
  bich_thuy: 'fan',
  u_minh: 'banner',
  huyet_anh: 'daggers',
};

export interface VisualDef {
  /** Ví dụ 'w_lang_tieu_t2', 'b_t2', 'b_thach_tam'. */
  id: string;
  slot: VisualSlot;
  tier: VisualTier;
  /** Tên kiểu dựng trong `characterParts.ts` (ví dụ 'swordSteel', 'robeLeather'). */
  shape: string;
  baseShape?: string;
  material: Material;
  /** Màu chính, phụ, điểm nhấn. */
  palette: readonly [number, number, number];
  /** Chi tiết phụ. */
  details: readonly VisualDetail[];
  /** Hệ số kích thước so với bản gốc của kiểu dựng (độ dài vũ khí, độ dày giáp...). */
  size: number;
  /** Bắt buộc với vũ khí (2.2). */
  sectId?: string;
  weaponKind?: WeaponKind;
  /** Bán kính trong của mũ, m, từ tâm sọ (1.17); luôn lớn hơn bán kính ngoài tóc `tuck` (0,17 m). */
  hatClear?: number;
  /** Hình riêng của món hiếm có tên; không dùng làm hình thay thế (2.8). */
  unique?: boolean;
}

type Spec = Pick<VisualDef, 'shape' | 'material' | 'palette' | 'details' | 'size'>;

/** Vũ khí theo loại và bậc (bậc 1..3). Màu riêng theo phái ở `WEAPON_PALETTE`. */
const WEAPON_SPECS: Record<WeaponKind, readonly Omit<Spec, 'palette'>[]> = {
  sword: [
    { shape: 'swordWood', material: 'wood', details: ['wraps'], size: 0.95 },
    { shape: 'swordSteel', material: 'metal', details: ['guard', 'wraps', 'trim'], size: 1 },
    { shape: 'swordFlowing', material: 'metal', details: ['guard', 'engraving', 'gem', 'tassel'], size: 1.08 },
  ],
  staff: [
    { shape: 'staffBamboo', material: 'wood', details: ['wraps'], size: 0.95 },
    { shape: 'staffRings', material: 'metal', details: ['rings', 'trim'], size: 1 },
    { shape: 'staffVajra', material: 'metal', details: ['rings', 'engraving', 'gem', 'tassel'], size: 1.08 },
  ],
  talisman: [
    { shape: 'talismanPaper', material: 'cloth', details: [], size: 0.9 },
    { shape: 'talismanCompass', material: 'metal', details: ['trim', 'engraving'], size: 1 },
    { shape: 'talismanBagua', material: 'jade', details: ['engraving', 'gem', 'tassel', 'charms'], size: 1.1 },
  ],
  fan: [
    { shape: 'fanBamboo', material: 'wood', details: [], size: 0.95 },
    { shape: 'fanSilk', material: 'cloth', details: ['trim', 'tassel'], size: 1 },
    { shape: 'fanJade', material: 'jade', details: ['engraving', 'gem', 'tassel', 'trim'], size: 1.08 },
  ],
  banner: [
    { shape: 'bannerCloth', material: 'cloth', details: ['wraps'], size: 0.95 },
    { shape: 'bannerSoulOrb', material: 'bone', details: ['orb', 'trim', 'charms'], size: 1 },
    { shape: 'bannerNether', material: 'bone', details: ['orb', 'engraving', 'tassel', 'charms'], size: 1.1 },
  ],
  daggers: [
    { shape: 'daggersIron', material: 'metal', details: ['wraps'], size: 0.95 },
    { shape: 'daggersHook', material: 'metal', details: ['guard', 'wraps', 'trim'], size: 1 },
    { shape: 'daggersBlood', material: 'metal', details: ['guard', 'engraving', 'gem', 'tassel'], size: 1.08 },
  ],
};

/** Bảng màu vũ khí theo phái và bậc: bậc 1 màu thô, bậc 2 kim loại thường, bậc 3 màu phái đậm. */
const WEAPON_PALETTE: Record<string, readonly (readonly [number, number, number])[]> = {
  lang_tieu: [
    [0x9a7448, 0x5a3e24, 0x8a6a4a],
    [0xb8c4cc, 0x3a3f46, 0x5fa8ff],
    [0xe6f0ff, 0x2a3a5a, 0x8fd0ff],
  ],
  huyen_nham: [
    [0x9c8a4a, 0x6a5a30, 0x7a6a3a],
    [0xb08a4a, 0x5a4020, 0xd8b060],
    [0xf2c84a, 0x8a5a1a, 0xff6a3a],
  ],
  thien_co: [
    [0xe8d27a, 0xb02a20, 0x2a2018],
    [0xa8804a, 0x4a3420, 0xd8b878],
    [0x8ad8c0, 0x2a3a5a, 0xf2e8a8],
  ],
  bich_thuy: [
    [0xb8a070, 0x6a8a5a, 0x4a6a4a],
    [0xeae2d0, 0x3a6a6a, 0x35b3a8],
    [0x7ad8c8, 0xf4f0e8, 0x2a8ac0],
  ],
  u_minh: [
    [0x4a4a52, 0x6a5a48, 0x8a8a7a],
    [0x3a2a4a, 0xd8d0c0, 0x9be36a],
    [0x1a1420, 0xe0dccc, 0x7aff6a],
  ],
  huyet_anh: [
    [0x7a7a80, 0x4a3a2a, 0x6a6a6a],
    [0xb0b4ba, 0x2a2024, 0xa02a2a],
    [0xd8d8e0, 0x3a0a10, 0xff2a3a],
  ],
};

/** Mũ, áo, giày dùng chung mọi phái theo bậc. */
const ARMOR_SPECS: Record<Exclude<VisualSlot, 'weapon'>, readonly (Spec & { hatClear?: number })[]> = {
  head: [
    { shape: 'headCloth', material: 'cloth', palette: [0xd8ccb0, 0xa89878, 0x6a5a40], details: [], size: 1, hatClear: 0.18 },
    { shape: 'headLeatherCap', material: 'leather', palette: [0x7a5432, 0x4a3020, 0xb89858], details: ['trim', 'rivets'], size: 1.03, hatClear: 0.185 },
    { shape: 'headIronCrown', material: 'metal', palette: [0x9aa0a8, 0x3a3e46, 0xd8b060], details: ['plates', 'engraving', 'gem', 'tassel'], size: 1.06, hatClear: 0.19 },
  ],
  body: [
    { shape: 'robePlain', material: 'cloth', palette: [0xc8bca0, 0x8a7a5a, 0x5a4a32], details: ['belt'], size: 1 },
    { shape: 'robeLeather', material: 'leather', palette: [0x7a5432, 0x4a3020, 0xb89858], details: ['belt', 'trim', 'fur', 'rivets'], size: 1.03 },
    { shape: 'armorLamellar', material: 'metal', palette: [0x8a929c, 0x2e3238, 0xd8b060], details: ['plates', 'shoulder', 'belt', 'rivets', 'engraving'], size: 1.06 },
  ],
  feet: [
    { shape: 'sandalStraw', material: 'cloth', palette: [0xc8b078, 0x8a7448, 0x5a4a30], details: ['wraps'], size: 1 },
    { shape: 'bootLeather', material: 'leather', palette: [0x6a4a2c, 0x3a2818, 0xa88850], details: ['trim', 'rivets'], size: 1.03 },
    { shape: 'bootIron', material: 'metal', palette: [0x8a929c, 0x2e3238, 0xd8b060], details: ['plates', 'trim', 'rivets', 'engraving'], size: 1.06 },
  ],
};

const SLOT_PREFIX: Record<Exclude<VisualSlot, 'weapon'>, string> = { head: 'h', body: 'b', feet: 'f' };

/** Hình riêng của món hiếm có tên (id vật phẩm → hình). */
const UNIQUE: readonly (VisualDef & { itemId: string })[] = [
  {
    itemId: 'head_moc_linh', id: 'h_moc_linh', slot: 'head', tier: 1, shape: 'headLeafCrown', material: 'wood',
    palette: [0x6ab84a, 0x3a6a2a, 0xe8f0a0], details: ['leaf', 'trim', 'gem'], size: 1.04, hatClear: 0.185, unique: true,
  },
  {
    itemId: 'body_thach_tam', id: 'b_thach_tam', slot: 'body', tier: 2, shape: 'armorStone', material: 'stone',
    palette: [0x8b8a84, 0x4a4844, 0xff7a3a], details: ['plates', 'shoulder', 'belt', 'gem'], size: 1.1, unique: true,
  },
  {
    itemId: 'feet_phong_lang', id: 'f_phong_lang', slot: 'feet', tier: 1, shape: 'bootWolf', material: 'leather',
    palette: [0x5d7f8a, 0x2a3a40, 0xe8e6e0], details: ['fur', 'wraps', 'trim'], size: 1.04, unique: true,
  },
];

const ADVANCED_COLORS: readonly VisualDef['palette'][] = [
  [0x19404b, 0x75e3d8, 0xe0fff7],
  [0x282854, 0xc2afff, 0xffdc82],
  [0x481935, 0xf1b655, 0xfff0cb],
  [0xdfe9f2, 0x3f9fc4, 0xffe9a8],
];

function advancedVariant(base: VisualDef, tier: VisualTier): VisualDef {
  const palette = ADVANCED_COLORS[tier - 4];
  return {
    ...base, tier, id: base.id.replace(/t3$/, 't' + tier),
    shape: base.shape + 'T' + tier, baseShape: base.shape,
    palette: base.weaponKind ? [base.palette[0], palette[1], palette[2]] : palette,
    size: base.weaponKind ? base.size + (tier - 3) * 0.03 : base.size,
  };
}

function buildVisuals(): { visuals: VisualDef[]; itemVisuals: Record<string, string> } {
  const visuals: VisualDef[] = [];
  const itemVisuals: Record<string, string> = {};
  for (let t = 1; t <= 3; t++) {
    const tier = t as VisualTier;
    for (const [sectId, kind] of Object.entries(SECT_WEAPON_KIND)) {
      const spec = WEAPON_SPECS[kind][t - 1];
      const id = `w_${sectId}_t${t}`;
      visuals.push({ id, slot: 'weapon', tier, ...spec, palette: WEAPON_PALETTE[sectId][t - 1], sectId, weaponKind: kind });
      itemVisuals[`w_${sectId}_${t}`] = id;
    }
    for (const slot of ['head', 'body', 'feet'] as const) {
      const id = `${SLOT_PREFIX[slot]}_t${t}`;
      visuals.push({ id, slot, tier, ...ARMOR_SPECS[slot][t - 1] });
      itemVisuals[`${slot}_${t}`] = id;
    }
  }
  for (const base of visuals.filter(v => v.tier === 3)) {
    for (let t = 4; t <= ITEM_TIERS; t++) {
      const variant = advancedVariant(base, t as VisualTier);
      visuals.push(variant);
      const prefix = base.sectId ? 'w_' + base.sectId : base.slot;
      itemVisuals[prefix + '_' + t] = variant.id;
    }
  }
  for (const { itemId, ...vis } of UNIQUE) {
    visuals.push(vis);
    itemVisuals[itemId] = vis.id;
  }
  return { visuals, itemVisuals };
}

const built = buildVisuals();
export const VISUALS: readonly VisualDef[] = built.visuals;
/** id vật phẩm → id hình. */
export const ITEM_VISUALS: Readonly<Record<string, string>> = built.itemVisuals;

const visById = new Map(VISUALS.map((v) => [v.id, v]));
export function getVisual(id: string): VisualDef | undefined {
  return visById.get(id);
}


/** Bậc của vật phẩm từ `level` (1→1, 6→2, 12→3). */
export function tierOf(item: Pick<ItemDef, 'level'>): number {
  const lv = item.level ?? 1;
  let tier = 1;
  for (let i = 0; i < TIER_LEVELS.length; i++) if (lv >= TIER_LEVELS[i]) tier = i + 1;
  return tier;
}

/**
 * Hình của món `itemId` ở ô `slot` (2.8). Không có mục (hoặc mục sai ô) → hình bậc gần nhất cùng ô
 * (vũ khí: cùng phái `sectId`, phái lạ dùng loại kiếm), kèm `fallback: true` để client ghi cảnh báo.
 */
export function visualFor(itemId: string, slot: VisualSlot, sectId: string): { vis: VisualDef; fallback: boolean } {
  const mapped = ITEM_VISUALS[itemId];
  const direct = mapped ? visById.get(mapped) : undefined;
  if (direct && direct.slot === slot) return { vis: direct, fallback: false };

  const item = getItem(itemId);
  const want = item ? tierOf(item) : 1;
  const weaponSect = slot === 'weapon' ? (item?.sectId && SECT_WEAPON_KIND[item.sectId] ? item.sectId : sectId) : undefined;
  let pool = VISUALS.filter((v) => v.slot === slot && !v.unique && (slot !== 'weapon' || v.sectId === weaponSect));
  if (pool.length === 0) pool = VISUALS.filter((v) => v.slot === slot && !v.unique && (slot !== 'weapon' || v.sectId === 'lang_tieu'));
  let best = pool[0];
  for (const v of pool) {
    const d = Math.abs(v.tier - want);
    const bd = Math.abs(best.tier - want);
    if (d < bd || (d === bd && v.tier < best.tier)) best = v;
  }
  return { vis: best, fallback: true };
}

/**
 * Hình trang bị gửi qua mạng trong tin `pvis` (Yêu cầu 2.3, 3.1): id hình từng ô (null = ô trống),
 * nhẫn `epic` hay không, cấp cường hóa vũ khí. `dao` (Dao_Path) do server gắn theo nhân vật.
 */
export interface GearVis {
  w: string | null;
  h: string | null;
  b: string | null;
  f: string | null;
  ring: 0 | 1;
  e: number;
  dao: string | null;
}

/**
 * Hàm thuần: hình trang bị từ ô đang mặc và cấp cường hóa. `sectId` chỉ dùng khi vũ khí không có mục
 * trong Visual_Catalog (chọn hình thay thế cùng phái, 2.8). Không ảnh hưởng chỉ số (2.10).
 */
export function visOf(equipment: Equipment, enh: EnhanceMap, sectId = 'lang_tieu'): GearVis {
  const pick = (slot: VisualSlot): string | null => {
    const id = equipment[slot];
    return id ? visualFor(id, slot, sectId).vis.id : null;
  };
  const ringId = equipment.ring;
  return {
    w: pick('weapon'),
    h: pick('head'),
    b: pick('body'),
    f: pick('feet'),
    ring: ringId && getItem(ringId)?.rarity === 'epic' ? 1 : 0,
    e: equipment.weapon ? Math.max(0, Math.floor(enh.weapon ?? 0)) : 0,
    dao: null,
  };
}

/** Món trang bị có hình (ô vũ khí, mũ, áo, giày). */
export function hasVisualSlot(item: ItemDef): item is ItemDef & { slot: VisualSlot } {
  return item.kind === 'equip' && item.slot !== undefined && item.slot !== 'ring';
}

/** Danh sách id vật phẩm cần có hình; dùng cho kiểm thử độ phủ. */
export function visualItemIds(): string[] {
  return ITEMS.filter(hasVisualSlot).map((i) => i.id);
}
