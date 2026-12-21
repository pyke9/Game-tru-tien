import type { DamageType } from '../combat';
import type { TgShape } from '../telegraph';

/** Quái vật và vùng xuất hiện. Chỉ số tính từ cấp nhân hệ số, để cân bằng bằng cách chỉnh hệ số. */

export type MonsterShape = 'boar' | 'wolf' | 'spirit' | 'golem';

export interface MonsterSpecial {
  name: string;
  cooldown: number;
  radius: number;
  coef: number;
  shape?: TgShape;
  angle?: number;
  width?: number;
  windup?: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  shape: MonsterShape;
  color: number;
  scale: number;
  /** Chủ động tấn công người chơi lại gần. */
  aggressive: boolean;
  damageType: DamageType;
  hpMul: number;
  atkMul: number;
  defMul: number;
  attackRange: number;
  /** Giây giữa hai đòn. */
  attackCooldown: number;
  moveSpeed: number;
  aggroRange: number;
  /** Đuổi quá xa điểm xuất hiện thì bỏ cuộc, quay về hồi đầy máu. */
  leashRange: number;
  /** Kinh nghiệm ở cấp 1; nhân theo cấp. */
  expBase: number;
  boss?: boolean;
  special?: MonsterSpecial;
}

export const MONSTERS: readonly MonsterDef[] = [
  { id: 'da_tru', name: 'Dã Trư', shape: 'boar', color: 0x6b4a32, scale: 1, aggressive: false, damageType: 'physical', hpMul: 1, atkMul: 0.9, defMul: 1, attackRange: 2.2, attackCooldown: 2, moveSpeed: 5, aggroRange: 0, leashRange: 35, expBase: 30 },
  { id: 'thanh_lang', name: 'Thanh Lang', shape: 'wolf', color: 0x5d7f8a, scale: 1, aggressive: true, damageType: 'physical', hpMul: 0.9, atkMul: 1, defMul: 0.9, attackRange: 2.2, attackCooldown: 1.8, moveSpeed: 6.5, aggroRange: 12, leashRange: 40, expBase: 34 },
  { id: 'moc_linh', name: 'Mộc Linh', shape: 'spirit', color: 0x7ed36b, scale: 1, aggressive: true, damageType: 'magic', hpMul: 0.8, atkMul: 1.1, defMul: 0.7, attackRange: 15, attackCooldown: 2.4, moveSpeed: 4.5, aggroRange: 14, leashRange: 40, expBase: 36 },
  { id: 'thach_khoi', name: 'Thạch Khôi', shape: 'golem', color: 0x8b8a84, scale: 1.3, aggressive: true, damageType: 'physical', hpMul: 1.6, atkMul: 1.15, defMul: 1.8, attackRange: 2.8, attackCooldown: 2.6, moveSpeed: 4, aggroRange: 10, leashRange: 40, expBase: 45 },
  { id: 'hac_lang', name: 'Hắc Lang', shape: 'wolf', color: 0x2a2a30, scale: 1.1, aggressive: true, damageType: 'physical', hpMul: 1, atkMul: 1.1, defMul: 1, attackRange: 2.3, attackCooldown: 1.6, moveSpeed: 7, aggroRange: 14, leashRange: 45, expBase: 38 },
  {
    id: 'hac_phong_vuong', name: 'Hắc Phong Lang Vương', shape: 'wolf', color: 0x1a1420, scale: 2.2, aggressive: true, damageType: 'physical',
    hpMul: 8, atkMul: 1.6, defMul: 1.5, attackRange: 3.5, attackCooldown: 2, moveSpeed: 7, aggroRange: 16, leashRange: 55, expBase: 300, boss: true,
    special: { name: 'Phong Lang Hống', cooldown: 10, radius: 9, coef: 1.4 },
  },
];

const byId = new Map(MONSTERS.map((m) => [m.id, m]));
export function getMonster(id: string): MonsterDef | undefined {
  return byId.get(id);
}
export function monsterIndex(id: string): number {
  return MONSTERS.findIndex((m) => m.id === id);
}

export interface MonsterStats {
  maxHp: number;
  physAtk: number;
  magicAtk: number;
  physDef: number;
  magicDef: number;
  accuracy: number;
  evasion: number;
  critChance: number;
  critDamage: number;
}

export function monsterStats(def: MonsterDef, level: number): MonsterStats {
  const atk = Math.round((6 + level * 5) * def.atkMul);
  const defense = Math.round((3 + level * 3) * def.defMul);
  return {
    maxHp: Math.round((60 + level * 40 + level * level * 4) * def.hpMul),
    physAtk: atk,
    magicAtk: atk,
    physDef: defense,
    magicDef: defense,
    accuracy: 10 + level * 2,
    evasion: Math.round(level * 1.5),
    critChance: def.boss ? 10 : 5,
    critDamage: 0,
  };
}

export function monsterExp(def: MonsterDef, level: number): number {
  return Math.round(def.expBase * Math.pow(level, 1.5));
}

export interface SpawnZone {
  id: string;
  monsterId: string;
  minLevel: number;
  maxLevel: number;
  x: number;
  z: number;
  radius: number;
  count: number;
  respawnSec: number;
}

/** Tọa độ chọn bằng cách quét địa hình tìm vùng đất bằng; kiểm thử xác nhận đều nằm trên cạn. */
export const SPAWN_ZONES: readonly SpawnZone[] = [
  { id: 'rung_truc_dong', monsterId: 'da_tru', minLevel: 1, maxLevel: 3, x: -64, z: 64, radius: 20, count: 8, respawnSec: 15 },
  { id: 'doi_bac', monsterId: 'da_tru', minLevel: 1, maxLevel: 3, x: -28, z: 106, radius: 18, count: 6, respawnSec: 15 },
  { id: 'thao_nguyen_lang', monsterId: 'thanh_lang', minLevel: 3, maxLevel: 5, x: -130, z: 0, radius: 22, count: 8, respawnSec: 20 },
  { id: 'moc_linh_lam', monsterId: 'moc_linh', minLevel: 5, maxLevel: 7, x: -173, z: -100, radius: 22, count: 7, respawnSec: 20 },
  { id: 'thach_coc', monsterId: 'thach_khoi', minLevel: 8, maxLevel: 10, x: -222, z: 60, radius: 25, count: 7, respawnSec: 25 },
  { id: 'hac_phong_coc', monsterId: 'hac_lang', minLevel: 9, maxLevel: 11, x: -234, z: -135, radius: 20, count: 5, respawnSec: 25 },
  { id: 'lang_vuong', monsterId: 'hac_phong_vuong', minLevel: 12, maxLevel: 12, x: -234, z: -135, radius: 4, count: 1, respawnSec: 120 },
];
