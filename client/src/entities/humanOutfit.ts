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
export function hairParts(ap: Appearance): readonly string[] {
  return HAIR_PARTS[HAIRS[ap.gender][ap.hair]?.shape ?? 'topknot'] ?? HAIR_PARTS.topknot;
}
/** Quan vàng chỉ có chỗ cài khi tóc được búi hoặc buộc cao. */
export function hasTopknot(parts: readonly string[]): boolean {
  return parts.includes('Hair_Tail') || parts.includes('Hair_Bun');
}

/** Trọng số bốn dáng mặt; mặt "Kiếm khách" (0,6 / 0,7 / 0,6) là mặt gốc của file. */
export function faceShape(ap: Appearance): { jaw: number; eye: number; brow: number; nose: number } {
  const f = FACES[ap.gender][ap.face] ?? FACES[ap.gender][0];
  return { jaw: (f.jaw - 0.6) * 2.4, eye: (f.eyeShape - 0.6) * 2.2, brow: (f.brow - 0.7) * 2.2, nose: (f.jaw - 0.6) * 1.6 + (f.soft ? -0.5 : 0) };
}

export interface Outfit {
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
