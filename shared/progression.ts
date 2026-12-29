import type { AttributeSet, SectDef } from './data/sects';

/** Cảnh giới, cấp, kinh nghiệm và chỉ số. Số liệu là bản khởi điểm, sẽ chỉnh khi cân bằng. */

export const MAX_LEVEL = 75;
/** Cấp mở khóa ngự kiếm (giữa cảnh giới Trúc Cơ). */
export const FLIGHT_MIN_LEVEL = 20;
export const BASE_ATTRIBUTE = 5;

export interface Realm {
  id: string;
  name: string;
  minLevel: number;
  maxLevel: number;
}

export const REALMS: readonly Realm[] = [
  { id: 'luyen_khi', name: 'Luyện Khí', minLevel: 1, maxLevel: 15 },
  { id: 'truc_co', name: 'Trúc Cơ', minLevel: 16, maxLevel: 30 },
  { id: 'kim_dan', name: 'Kim Đan', minLevel: 31, maxLevel: 45 },
  { id: 'nguyen_anh', name: 'Nguyên Anh', minLevel: 46, maxLevel: 60 },
  { id: 'hoa_than', name: 'Hóa Thần', minLevel: 61, maxLevel: 75 },
];

export function realmForLevel(level: number): Realm {
  return REALMS.find((r) => level >= r.minLevel && level <= r.maxLevel) ?? REALMS[REALMS.length - 1];
}

/** Kinh nghiệm cần để lên từ `level` sang `level + 1`. */
export function expToNext(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  return Math.round(100 * Math.pow(level, 1.8));
}

export function canFly(level: number): boolean {
  return level >= FLIGHT_MIN_LEVEL;
}

export interface CombatStats {
  attributes: AttributeSet;
  maxHp: number;
  maxMp: number;
  physAtk: number;
  magicAtk: number;
  physDef: number;
  magicDef: number;
  accuracy: number;
  evasion: number;
  /** Phần trăm. */
  critChance: number;
  /** Phần trăm sát thương bạo kích cộng thêm trên nền 150%. */
  critDamage: number;
  moveSpeed: number;
  attackRange: number;
}

/** Thuộc tính gốc: 5 điểm mỗi loại + tăng tự động theo môn phái mỗi cấp. Điểm tự phân phối chưa làm. */
export function attributesAt(sect: SectDef, level: number): AttributeSet {
  const g = sect.growthPerLevel;
  const l = level - 1;
  return {
    the: BASE_ATTRIBUTE + g.the * l,
    luc: BASE_ATTRIBUTE + g.luc * l,
    linh: BASE_ATTRIBUTE + g.linh * l,
    than: BASE_ATTRIBUTE + g.than * l,
  };
}

export function computeStats(sect: SectDef, level: number, bonus: import('./data/items').StatBonus = {}): CombatStats {
  const a = attributesAt(sect, level);
  const stats = {
    attributes: a,
    maxHp: Math.round((120 + a.the * 12 + level * 10) * sect.hpMultiplier),
    maxMp: Math.round((80 + a.linh * 8 + level * 6) * sect.mpMultiplier),
    physAtk: a.luc * 2 + level * 2,
    magicAtk: a.linh * 2 + level * 2,
    physDef: a.the + level,
    magicDef: a.the + level,
    accuracy: a.than + 10,
    evasion: a.than,
    critChance: Math.min(60, 5 + a.luc * 0.1 + a.than * 0.15),
    critDamage: 0,
    moveSpeed: sect.moveSpeed,
    attackRange: sect.attackRange,
  };
  for (const key of Object.keys(bonus) as (keyof typeof bonus)[]) stats[key] += bonus[key] ?? 0;
  return stats;
}
