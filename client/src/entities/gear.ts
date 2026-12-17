import {
  SECT_WEAPON_KIND,
  VISUALS,
  VISUAL_SLOTS,
  getVisual,
  visualFor,
  type GearVis,
  type VisualDef,
  type VisualSlot,
} from '../../../shared/data/visuals';
import type { Equipment } from '../../../shared/inventory';

/**
 * Phần thuần của Equipment_Visual (Yêu cầu 2.4, 2.5, 2.8): so `GearVis`, chọn hình cho từng ô.
 * Không import Three.js để kiểm thử bằng vitest.
 */

/** Trường của `GearVis` ứng với từng ô có hình. */
export const GEAR_FIELD: Record<VisualSlot, 'w' | 'h' | 'b' | 'f'> = { weapon: 'w', head: 'h', body: 'b', feet: 'f' };

/** Các ô có id hình khác nhau giữa hai `GearVis` (2.4). `old = null` coi như mọi ô đang trống. */
export function diffGear(old: Readonly<GearVis> | null, next: Readonly<GearVis>): VisualSlot[] {
  return VISUAL_SLOTS.filter((s) => (old?.[GEAR_FIELD[s]] ?? null) !== (next[GEAR_FIELD[s]] ?? null));
}

/** Bậc ghi trong id hình (`..._t3` → 3); không đọc được thì 1. */
export function tierFromVisId(id: string): number {
  const m = /_t(\d+)$/.exec(id);
  return m ? Math.max(1, Number(m[1])) : 1;
}

/** Hình bậc gần nhất (không phải hình riêng) của ô `slot`; vũ khí lấy đúng phái `sectId` (phái lạ dùng Lăng Tiêu). */
export function nearestVisual(slot: VisualSlot, tier: number, sectId: string): VisualDef {
  const sect = slot === 'weapon' && !SECT_WEAPON_KIND[sectId] ? 'lang_tieu' : sectId;
  const pool = VISUALS.filter((v) => v.slot === slot && !v.unique && (slot !== 'weapon' || v.sectId === sect));
  let best = pool[0];
  for (const v of pool) {
    const d = Math.abs(v.tier - tier);
    const bd = Math.abs(best.tier - tier);
    if (d < bd || (d === bd && v.tier < best.tier)) best = v;
  }
  return best;
}

export interface SlotVisual {
  /** null = ô trống, dựng trang phục cơ bản của phái (2.5). */
  vis: VisualDef | null;
  /** Id hình nhận được không có trong Visual_Catalog (hoặc sai ô) nên dùng hình bậc gần nhất (2.8). */
  fallback: boolean;
}

/**
 * Hình dựng cho ô `slot` từ id hình trong `pvis`.
 * - Ô trống: vũ khí dùng hình bậc 1 của phái (cất sau lưng), mũ/áo/giày trả `vis: null` (2.5).
 * - Vũ khí luôn giữ loại vũ khí của phái người mặc (hoạt cảnh và chỗ đeo theo loại): hình của phái khác
 *   đổi sang hình cùng bậc của phái mình.
 * - Id lạ hoặc sai ô: hình bậc gần nhất cùng ô, `fallback: true` (2.8).
 */
export function slotVisual(slot: VisualSlot, id: string | null, sectId: string): SlotVisual {
  if (id === null) return { vis: slot === 'weapon' ? nearestVisual('weapon', 1, sectId) : null, fallback: false };
  const v = getVisual(id);
  if (!v || v.slot !== slot) return { vis: nearestVisual(slot, tierFromVisId(id), sectId), fallback: true };
  if (slot === 'weapon' && SECT_WEAPON_KIND[sectId] && v.weaponKind !== SECT_WEAPON_KIND[sectId])
    return { vis: nearestVisual('weapon', v.tier, sectId), fallback: false };
  return { vis: v, fallback: false };
}

/**
 * Id vật phẩm đang mặc mà Visual_Catalog không có hình (2.8). Client gọi khi nhận túi đồ của mình để ghi
 * cảnh báo kèm id vật phẩm (tin `pvis` chỉ mang id hình đã thay thế).
 */
export function gearFallbackItems(eq: Equipment, sectId: string): string[] {
  const out: string[] = [];
  for (const slot of VISUAL_SLOTS) {
    const item = eq[slot];
    if (item && visualFor(item, slot, sectId).fallback) out.push(item);
  }
  return out;
}
