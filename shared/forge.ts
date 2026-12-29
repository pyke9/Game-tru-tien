import { getItem, type BonusStat, type ItemDef, type StatBonus } from './data/items';

/**
 * Cường hóa trang bị (+1 … +10). Hàm thuần dùng chung: server tính kết quả, client hiển thị chỉ số và chi phí.
 */

export const MAX_ENHANCE = 10;
export const ENHANCE_STONE = 'mat_luyen_thach';
export const ENHANCE_CHARM = 'mat_ho_phu';
/** Từ cấp này trở lên, thất bại sẽ tụt một cấp (trừ khi dùng Hộ Mạch Phù). */
export const ENHANCE_RISK_FROM = 5;

/** Phần trăm chỉ số cộng thêm theo cấp cường hóa. */
const BONUS_PCT = [0, 6, 12, 18, 25, 33, 42, 52, 63, 75, 90];
/** Tỉ lệ thành công khi nâng từ cấp e lên e+1. */
const SUCCESS = [1, 1, 1, 0.85, 0.7, 0.55, 0.45, 0.35, 0.25, 0.18];

export function enhanceBonusPct(e: number): number {
  return BONUS_PCT[Math.max(0, Math.min(MAX_ENHANCE, e))];
}

export function enhanceRate(e: number): number {
  return e >= MAX_ENHANCE ? 0 : SUCCESS[Math.max(0, e)];
}

/** Chỉ số của trang bị ở cấp cường hóa e (mỗi chỉ số tăng ít nhất 1 mỗi cấp). */
export function enhancedBonus(def: ItemDef, e = 0): StatBonus {
  const out: StatBonus = {};
  for (const [k, v] of Object.entries(def.bonus ?? {}) as [BonusStat, number][]) {
    out[k] = e > 0 ? Math.max(v + e, Math.round(v * (1 + enhanceBonusPct(e) / 100))) : v;
  }
  return out;
}

export interface EnhanceCost {
  stones: number;
  gold: number;
  rate: number;
  /** Thất bại có tụt cấp không. */
  risky: boolean;
}

/** Chi phí để nâng trang bị từ cấp e lên e+1; null nếu không cường hóa được. */
export function enhanceCost(def: ItemDef | undefined, e: number, goldMul = 1): EnhanceCost | null {
  if (!def || def.kind !== 'equip' || e >= MAX_ENHANCE) return null;
  const rarityMul = { common: 1, fine: 1.3, rare: 1.6, epic: 2 }[def.rarity];
  return {
    stones: 1 + Math.floor(e / 3),
    gold: Math.round(((def.level ?? 1) + 4) * 4 * (e + 1) * rarityMul * goldMul),
    rate: enhanceRate(e),
    risky: e >= ENHANCE_RISK_FROM,
  };
}

/** Tên hiển thị kèm +N. */
export function itemName(id: string, e = 0): string {
  const def = getItem(id);
  return `${def?.name ?? id}${e > 0 ? ` +${e}` : ''}`;
}
