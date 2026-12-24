import { EQUIP_SLOTS, getItem, type EquipSlot, type ItemDef, type StatBonus } from './data/items';
import { getSect, type SectDef } from './data/sects';
import { MAX_ENHANCE, enhancedBonus } from './forge';
import { computeStats, type CombatStats } from './progression';

/**
 * Túi đồ và trang bị: hàm thuần, server dùng để thay đổi, client dùng để hiển thị.
 * Túi là mảng ô cố định; ô trống là null.
 */

export const BAG_SIZE = 30;

export interface ItemStack {
  id: string;
  n: number;
  /** Cấp cường hóa (chỉ trang bị; không có = +0). Món đã cường hóa không gộp ô. */
  e?: number;
}
export type Bag = (ItemStack | null)[];
export type Equipment = Partial<Record<EquipSlot, string>>;
/** Cấp cường hóa của món đang mặc ở từng ô. */
export type EnhanceMap = Partial<Record<EquipSlot, number>>;

export function emptyBag(): Bag {
  return Array.from({ length: BAG_SIZE }, () => null);
}

/** Đếm vật phẩm; `plainOnly` thì bỏ qua món đã cường hóa (nguyên liệu chế tạo). */
export function countItem(bag: Bag, id: string, plainOnly = false): number {
  let n = 0;
  for (const s of bag) if (s?.id === id && !(plainOnly && s.e)) n += s.n;
  return n;
}

/** Số lượng còn bỏ vào được (để kiểm tra trước khi thêm). */
export function spaceFor(bag: Bag, id: string): number {
  const def = getItem(id);
  if (!def) return 0;
  let space = 0;
  for (const s of bag) {
    if (!s) space += def.stack;
    else if (s.id === id) space += def.stack - s.n;
  }
  return space;
}

/** Thêm vật phẩm, gộp vào ô cùng loại trước. Trả về số không bỏ vào được (túi đầy). */
export function addItem(bag: Bag, id: string, n: number, e = 0): number {
  const def = getItem(id);
  if (!def || n <= 0) return n;
  for (const s of bag) {
    if (n <= 0 || e > 0) break;
    if (s?.id === id && !s.e && s.n < def.stack) {
      const k = Math.min(n, def.stack - s.n);
      s.n += k;
      n -= k;
    }
  }
  for (let i = 0; i < bag.length && n > 0; i++) {
    if (!bag[i]) {
      const k = Math.min(n, def.stack);
      bag[i] = e > 0 ? { id, n: k, e } : { id, n: k };
      n -= k;
    }
  }
  return n;
}

/**
 * Bỏ n vật phẩm loại id (lấy từ ô cuối trước). Trả về false và không đổi gì nếu không đủ.
 * Không bao giờ lấy món đã cường hóa: chỉ bỏ món +0.
 */
export function removeItem(bag: Bag, id: string, n: number): boolean {
  if (countItem(bag, id, true) < n) return false;
  for (let i = bag.length - 1; i >= 0 && n > 0; i--) {
    const s = bag[i];
    if (s?.id !== id || s.e) continue;
    const k = Math.min(n, s.n);
    s.n -= k;
    n -= k;
    if (s.n === 0) bag[i] = null;
  }
  return true;
}

/** Lý do không mặc được, hoặc null nếu mặc được. */
export function equipError(def: ItemDef | undefined, sect: SectDef, level: number): string | null {
  if (!def || def.kind !== 'equip' || !def.slot) return 'Vật phẩm này không trang bị được.';
  if (def.sectId && def.sectId !== sect.id) return `Chỉ đệ tử ${getSect(def.sectId)?.name ?? def.sectId} dùng được.`;
  if ((def.level ?? 1) > level) return `Cần đạt cấp ${def.level}.`;
  return null;
}

export function equipmentBonus(eq: Equipment, enh: EnhanceMap = {}): StatBonus {
  const total: Required<StatBonus> = {
    maxHp: 0, maxMp: 0, physAtk: 0, magicAtk: 0, physDef: 0, magicDef: 0, accuracy: 0, evasion: 0, critChance: 0, critDamage: 0,
  };
  for (const slot of EQUIP_SLOTS) {
    const id = eq[slot];
    const def = id ? getItem(id) : undefined;
    if (!def?.bonus) continue;
    const b = enhancedBonus(def, enh[slot] ?? 0);
    for (const k of Object.keys(b) as (keyof StatBonus)[]) total[k] += b[k] ?? 0;
  }
  return total;
}

/** Chỉ số cuối cùng = chỉ số theo cấp + trang bị. Client và server dùng chung. */
export function characterStats(sect: SectDef, level: number, eq: Equipment, enh: EnhanceMap = {}, pet?: StatBonus): CombatStats {
  const s = computeStats(sect, level, pet);
  const b = equipmentBonus(eq, enh);
  return {
    ...s,
    maxHp: s.maxHp + (b.maxHp ?? 0),
    maxMp: s.maxMp + (b.maxMp ?? 0),
    physAtk: s.physAtk + (b.physAtk ?? 0),
    magicAtk: s.magicAtk + (b.magicAtk ?? 0),
    physDef: s.physDef + (b.physDef ?? 0),
    magicDef: s.magicDef + (b.magicDef ?? 0),
    accuracy: s.accuracy + (b.accuracy ?? 0),
    evasion: s.evasion + (b.evasion ?? 0),
    critChance: Math.min(75, s.critChance + (b.critChance ?? 0)),
    critDamage: s.critDamage + (b.critDamage ?? 0),
  };
}

/** Làm sạch dữ liệu túi đọc từ file (bỏ vật phẩm không còn tồn tại, sửa số lượng). */
export function sanitizeBag(raw: unknown): Bag {
  const bag = emptyBag();
  if (!Array.isArray(raw)) return bag;
  for (let i = 0; i < Math.min(raw.length, BAG_SIZE); i++) {
    const s = raw[i] as ItemStack | null;
    const def = s && typeof s.id === 'string' ? getItem(s.id) : undefined;
    if (!def || !Number.isInteger(s!.n) || s!.n <= 0) continue;
    const e = def.kind === 'equip' ? cleanEnh(s!.e) : 0;
    bag[i] = e ? { id: def.id, n: 1, e } : { id: def.id, n: Math.min(s!.n, def.stack) };
  }
  return bag;
}

export function sanitizeEquipment(raw: unknown): Equipment {
  const eq: Equipment = {};
  if (!raw || typeof raw !== 'object') return eq;
  for (const slot of EQUIP_SLOTS) {
    const id = (raw as Record<string, unknown>)[slot];
    if (typeof id === 'string' && getItem(id)?.slot === slot) eq[slot] = id;
  }
  return eq;
}

function cleanEnh(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? Math.min(v, MAX_ENHANCE) : 0;
}

/** Chỉ giữ cấp cường hóa cho ô đang có trang bị. */
export function sanitizeEnhance(raw: unknown, eq: Equipment): EnhanceMap {
  const out: EnhanceMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of EQUIP_SLOTS) {
    const e = cleanEnh((raw as Record<string, unknown>)[slot]);
    if (e && eq[slot]) out[slot] = e;
  }
  return out;
}
