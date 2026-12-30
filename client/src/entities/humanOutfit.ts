import { FACES, HAIRS } from '../../../shared/data/appearance';
import type { Appearance } from '../../../shared/appearance';
import type { GearVis, VisualDef } from '../../../shared/data/visuals';
import { slotVisual } from './gear';

/** Phần thuần của model người GLB: chọn mảnh tóc, dáng mặt, mảnh giáp và màu từ dữ liệu đã lưu. */

/** Mảnh tóc trong file cho từng kiểu đã lưu; nhiều kiểu cũ dùng chung một dáng. */
const HAIR_PARTS: Record<string, readonly string[]> = {
  topknot: ['Hair_Slick', 'Hair_Tail'],
  ponytail: ['Hair_Slick', 'Hair_Low'],
  braid: ['Hair_Slick', 'Hair_Low'],
  scholar: ['Hair_Slick', 'Hair_Bun'],
  long: ['Hair_Loose'],
  hood: ['Hair_Loose'],
  elder: ['Hair_Loose', 'Hair_Bun'],
  wild: ['Hair_Loose', 'Hair_Tail'],
  crew: ['Hair_Crop'],
  bald: [],
};
/** Mẫu nữ: phần chải sát đầu luôn có, thêm búi, đuôi hoặc tóc dài. */
const FEMALE_HAIR: Record<string, readonly string[]> = {
  topknot: ['Hair_Slick', 'Hair_Tail'],
  ponytail: ['Hair_Slick', 'Hair_Low'],
  scholar: ['Hair_Slick', 'Hair_Bun'],
  bun: ['Hair_Slick', 'Hair_Bun'],
  twinBuns: ['Hair_Slick', 'Hair_Twin'],
  bob: ['Hair_Slick', 'Hair_Bob'],
  halfUp: ['Hair_Slick', 'Hair_Long', 'Hair_Bun'],
  long: ['Hair_Slick', 'Hair_Long'],
  hood: ['Hair_Slick', 'Hair_Long'],
  bald: [],
};
export function hairParts(ap: Appearance): readonly string[] {
  const table = ap.gender === 'female' ? FEMALE_HAIR : HAIR_PARTS;
  const parts = table[HAIRS[ap.gender][ap.hair]?.shape ?? 'topknot'] ?? table.topknot;
  if (!parts.length || parts.includes('Hair_Crop')) return parts;
  // Tóc dài luôn có mái và mai ôm mặt; đuôi buộc cao có dải lụa.
  return [...parts, 'Hair_Front', ...(parts.includes('Hair_Tail') ? ['Hair_Ribbon'] : [])];
}
/** Kiểu tóc học sĩ đội mũ (nếu file có mũ). */
export function wearsHat(ap: Appearance): boolean {
  return HAIRS[ap.gender][ap.hair]?.shape === 'scholar';
}
/** Kiểu trùm mũ: file có mũ trùm thì đội, tóc dài nằm gọn bên trong. */
export function wearsHood(ap: Appearance): boolean {
  return HAIRS[ap.gender][ap.hair]?.shape === 'hood';
}
/** Quan vàng chỉ có chỗ cài khi tóc được búi hoặc buộc cao. */
export function hasTopknot(parts: readonly string[]): boolean {
  return ['Hair_Tail', 'Hair_Bun', 'Hair_Twin'].some((p) => parts.includes(p));
}

/** Trọng số bốn dáng mặt; mặt "Kiếm khách" (0,6 / 0,7 / 0,6) là mặt gốc của file. */
export function faceShape(ap: Appearance): { jaw: number; eye: number; brow: number; nose: number } {
  const f = FACES[ap.gender][ap.face] ?? FACES[ap.gender][0];
  if (ap.gender === 'female') return { jaw: (f.jaw - 0.2) * 2, eye: (f.eyeShape - 0.5) * 1.1, brow: (f.brow - 0.25) * 0.7, nose: (f.jaw - 0.2) * 1.4 }; // mặt gốc của file là khuôn thon nhất
  return { jaw: (f.jaw - 0.6) * 2.4, eye: (f.eyeShape - 0.6) * 2.2, brow: (f.brow - 0.7) * 2.2, nose: (f.jaw - 0.6) * 1.6 + (f.soft ? -0.5 : 0) };
}

/** Hai bộ trang phục nguyên bản; phần nào để null thì dùng món gốc của phái. */
export type OutfitSet = 'Van' | 'Nhac';
export const OUTFIT_SLOTS = ['ao', 'vai', 'dai', 'ta', 'kiem'] as const;
export type OutfitSlot = (typeof OUTFIT_SLOTS)[number];
export type OutfitPick = Readonly<Record<OutfitSlot, OutfitSet | null>>;
export const PLAIN: OutfitPick = { ao: null, vai: null, dai: null, ta: null, kiem: null };
export const wholeOutfit = (s: OutfitSet): OutfitPick => ({ ao: s, vai: s, dai: s, ta: s, kiem: s });
/** Bậc áo nào mặc bộ nào (chỉ phái có file trang phục). */
const OUTFIT_BY_TIER: Readonly<Partial<Record<number, OutfitSet>>> = { 4: 'Van', 5: 'Nhac', 6: 'Nhac', 7: 'Van' };
/** Món gốc phải cất đi khi phần tương ứng đã thay. */
const REPLACES: Readonly<Record<string, readonly OutfitSlot[]>> = {
  Robe: ['ao'], Skirt: ['ao'], Over: ['ao'], Cape: ['ao', 'vai'], Belt: ['dai'], Buckle: ['dai'], Sash: ['dai'], Rope: ['dai'], Armor_Chest: ['ao', 'vai'], Armor_Shoulder: ['vai'],
};
/** Mảnh `name` (không đuôi LOD) có được hiện với lựa chọn `pick` không; null nếu không liên quan. */
export function outfitShows(name: string, pick: OutfitPick): boolean | null {
  const m = /^(Van|Nhac)_(ao|vai|dai|ta)(_|$)/.exec(name);
  if (m) return pick[m[2] as OutfitSlot] === m[1];
  // Áo ngắn có quần riêng; áo dài vẫn dùng quần gốc.
  if (name === 'Pants' && pick.ao === 'Nhac') return false;
  return REPLACES[name]?.some((s) => pick[s]) ? false : null;
}

export interface Outfit {
  set: OutfitSet | null;
  /** Mảnh giáp, băng trán đang hiện. */
  parts: string[];
  robe: { base: number; trim: number; amount: number } | null;
  armor: { base: number; trim: number };
  boots: { base: number; trim: number } | null;
  shin: { base: number; trim: number };
  headband: number;
  crown: number | null;
  sword: { blade: number; grip: number; guard: number; size: number; wood: boolean; tassel: number | null };
}

/** Trang phục theo ô đang mặc. Bậc 1–3 giữ sắc áo của phái, bậc 4 trở lên đổi hẳn màu theo cảnh giới. */
export function outfitOf(v: GearVis | null, sectId: string): Outfit {
  const pick = (slot: 'weapon' | 'head' | 'body' | 'feet', id: string | null): VisualDef | null => slotVisual(slot, id, sectId).vis;
  const body = v && pick('body', v.b);
  const head = v && pick('head', v.h);
  const feet = v && pick('feet', v.f);
  const w = pick('weapon', v?.w ?? null)!;
  const parts: string[] = [];
  const armored = (d: VisualDef | null) => !!d && d.material !== 'cloth';
  if (armored(body)) parts.push('Armor_Chest');
  if (body?.details.includes('shoulder')) parts.push('Armor_Shoulder');
  if (armored(feet)) parts.push('Armor_Shin');
  if (head && head.tier < 3) parts.push('Headband');
  const two = (d: VisualDef | null) => ({ base: d?.palette[0] ?? 0x8a929c, trim: d?.palette[2] ?? 0xd8b060 });
  return {
    set: (body && OUTFIT_BY_TIER[body.tier]) ?? null,
    parts,
    robe: body ? { base: body.palette[0], trim: body.tier >= 4 ? body.palette[1] : body.palette[2], amount: body.tier >= 4 ? 1 : 0.22 } : null,
    armor: body && body.tier >= 4 ? { base: body.palette[1], trim: body.palette[2] } : two(body),
    boots: feet ? two(feet) : null,
    shin: feet && feet.tier >= 4 ? { base: feet.palette[1], trim: feet.palette[2] } : two(feet),
    headband: head?.palette[0] ?? 0x202c50,
    crown: head && head.tier >= 3 ? head.palette[2] : null,
    sword: {
      blade: w.palette[0],
      grip: w.palette[1],
      guard: w.palette[2],
      size: w.size,
      wood: w.material === 'wood',
      tassel: w.details.includes('tassel') ? w.palette[2] : null,
    },
  };
}
