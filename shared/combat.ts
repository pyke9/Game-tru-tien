import { SPAWN_PLATEAU_RADIUS } from './constants';
import type { Faction } from './data/sects';
import { clamp } from './rng';

/**
 * Công thức chiến đấu dùng chung (theo docs/design/01-mon-phai.md mục 5).
 * Server dùng để tính thật; client chỉ dùng để hiển thị tooltip.
 */

export type DamageType = 'physical' | 'magic';
export type BuffStat = 'damageTaken' | 'damageDealt' | 'moveSpeed';

export type EffectDef =
  | { type: 'silence' | 'confuse' | 'bind'; duration: number }
  | { type: 'guard' | 'mark'; pct: number; duration: number }
  | { type: 'mana' | 'sacrifice'; pct: number }
  | { type: 'revive'; windowSec: number; pct: number }
  | { type: 'resource_gen'; amount: number }
  | { type: 'resource_cost'; amount: number; thenBonus?: EffectDef }
  | { type: 'deploy'; radius: number; tickSec: number; duration: number; effect: EffectDef }
  | { type: 'summon'; summonId: string; count?: number; durationSec: number; maxAlive: number }
  | { type: 'damage'; coef: number; hits?: number }
  | { type: 'heal'; coef: number }
  | { type: 'dot'; coef: number; duration: number; interval?: number }
  | { type: 'hot'; coef: number; duration: number; interval?: number }
  | { type: 'shield'; pctMaxHp: number; duration: number }
  | { type: 'stun'; duration: number }
  | { type: 'root'; duration: number }
  | { type: 'slow'; pct: number; duration: number }
  | { type: 'buff'; stat: BuffStat; pct: number; duration: number; name: string }
  | { type: 'taunt' }
  | { type: 'dash'; mode: 'to_target' | 'forward' | 'backward' | 'behind_target'; distance?: number }
  | { type: 'lifesteal'; pct: number }
  | { type: 'stealth'; duration: number }
  | { type: 'cleanse' };

export type EffectType = EffectDef['type'];
/** Danh sách loại hiệu ứng server đã xử lý. Kiểm thử bắt lỗi nếu dữ liệu dùng loại chưa có. */
export const IMPLEMENTED_EFFECTS: readonly EffectType[] = [
  'silence', 'confuse', 'bind', 'guard', 'mark', 'mana', 'sacrifice', 'revive',
  'resource_gen', 'resource_cost', 'deploy', 'summon',
  'damage', 'heal', 'dot', 'hot', 'shield', 'stun', 'root', 'slow', 'buff', 'taunt', 'dash', 'lifesteal', 'stealth', 'cleanse',
];

/** Trạng thái đang có trên một đơn vị (gửi về client để hiện biểu tượng). */
export type StatusType = 'guard' | 'mark' | 'silence' | 'confuse' | 'bind' | 'dot' | 'hot' | 'shield' | 'stun' | 'root' | 'slow' | 'buff' | 'stealth';
export const STATUS_NAMES: Record<StatusType, string> = {
  guard: 'Hộ Pháp', mark: 'Tử Ấn', silence: 'Câm lặng', confuse: 'Hỗn loạn', bind: 'Khóa lướt',
  dot: 'Sát thương liên tục',
  hot: 'Hồi máu liên tục',
  shield: 'Khiên',
  stun: 'Choáng',
  root: 'Trói chân',
  slow: 'Làm chậm',
  buff: 'Tăng cường',
  stealth: 'Tàng hình',
};
export const DEBUFF_TYPES: ReadonlySet<StatusType> = new Set(['dot', 'stun', 'root', 'slow', 'silence', 'confuse', 'bind', 'mark']);

export interface AttackerStats {
  level: number;
  physAtk: number;
  magicAtk: number;
  accuracy: number;
  critChance: number; // %
  critDamage: number; // % cộng thêm trên nền 150%
}

export interface DefenderStats {
  physDef: number;
  magicDef: number;
  evasion: number;
}

export const PVP_DAMAGE_FACTOR = 0.6;
export const MAX_DAMAGE_REDUCTION = 0.75;
export const GLOBAL_COOLDOWN = 0.8; // giây

export function hitChance(accuracy: number, evasion: number): number {
  return clamp(0.95 + (accuracy - evasion) / (accuracy + evasion + 200), 0.6, 1);
}

export function damageReduction(defense: number, attackerLevel: number): number {
  return Math.min(MAX_DAMAGE_REDUCTION, defense / (defense + 50 * attackerLevel + 300));
}

export interface DamageRoll {
  amount: number;
  crit: boolean;
  miss: boolean;
}

export interface DamageOptions {
  coef: number;
  type: DamageType;
  pvp?: boolean;
  /** Cộng thêm tỉ lệ bạo kích (điểm %), ví dụ đánh sau lưng. */
  bonusCrit?: number;
  /** Hệ số nhân sát thương từ buff người đánh và debuff người nhận. */
  multiplier?: number;
  /** Sát thương theo thời gian không trượt, không bạo kích. */
  periodic?: boolean;
}

/** Tính một đòn đánh. `rng` trả số trong [0, 1); kiểm thử truyền rng cố định. */
export function rollDamage(a: AttackerStats, d: DefenderStats, o: DamageOptions, rng: () => number): DamageRoll {
  if (!o.periodic && rng() >= hitChance(a.accuracy, d.evasion)) return { amount: 0, crit: false, miss: true };
  const atk = o.type === 'physical' ? a.physAtk : a.magicAtk;
  const def = o.type === 'physical' ? d.physDef : d.magicDef;
  const crit = !o.periodic && rng() * 100 < a.critChance + (o.bonusCrit ?? 0);
  let dmg = atk * o.coef * (1 - damageReduction(def, a.level));
  if (crit) dmg *= 1.5 + a.critDamage / 100;
  dmg *= 0.95 + rng() * 0.1;
  if (o.pvp) dmg *= PVP_DAMAGE_FACTOR;
  dmg *= o.multiplier ?? 1;
  return { amount: Math.max(1, Math.round(dmg)), crit, miss: false };
}

export function rollHeal(magicAtk: number, coef: number, critChance: number, rng: () => number): { amount: number; crit: boolean } {
  const crit = rng() * 100 < critChance;
  const amount = Math.max(1, Math.round(magicAtk * coef * (crit ? 1.5 : 1) * (0.95 + rng() * 0.1)));
  return { amount, crit };
}

/** Kinh nghiệm nhận được khi giết quái, giảm mạnh nếu quái thấp hơn người chơi quá 5 cấp. */
export function expForKill(baseExp: number, playerLevel: number, monsterLevel: number): number {
  const gap = playerLevel - monsterLevel;
  const factor = gap <= 5 ? 1 : gap <= 10 ? 0.4 : 0.1;
  return Math.max(1, Math.round(baseExp * factor));
}

export interface StatusLike {
  type: StatusType;
  pct: number;
  stat?: BuffStat;
}

/** Ảnh hưởng của trạng thái lên di chuyển. Client dùng cùng hàm để dự đoán khớp server. */
export function moveModifiers(statuses: readonly StatusLike[], dead: boolean): { speedMul: number; rooted: boolean } {
  let rooted = dead;
  let bonus = 0;
  let slow = 0;
  for (const s of statuses) {
    if (s.type === 'stun' || s.type === 'root') rooted = true;
    else if (s.type === 'slow') slow = Math.max(slow, s.pct);
    else if (s.type === 'buff' && s.stat === 'moveSpeed') bonus += s.pct;
    else if (s.type === 'stealth') slow = Math.max(slow, 30);
  }
  return { speedMul: Math.max(0.2, (1 + bonus / 100) * (1 - slow / 100)), rooted };
}

/** Vùng an toàn quanh quảng trường xuất phát: không PK, quái không tấn công. */
export const SAFE_ZONE_RADIUS = SPAWN_PLATEAU_RADIUS + 5;

export function inSafeZone(p: { x: number; z: number }): boolean {
  return Math.hypot(p.x, p.z) < SAFE_ZONE_RADIUS;
}

/** Thông tin một người chơi đủ để quyết định PvP. */
export interface PvpSide {
  faction: Faction | null;
  /** Chế độ PK của Trung lập. */
  pk?: boolean;
  /** Id tổ đội; cùng tổ đội thì không bao giờ đánh nhau. */
  party?: number | null;
  x: number;
  z: number;
  /** Id bang hội (cùng bang thì không đánh nhau). */
  guild?: number | null;
  /** Id các bang đang bang chiến với bang của người này. */
  wars?: readonly number[] | null;
}

/** Hai người thuộc hai bang đang bang chiến với nhau. */
export function atWar(a: PvpSide, b: PvpSide): boolean {
  return a.guild != null && b.guild != null && a.guild !== b.guild && (!!a.wars?.includes(b.guild) || !!b.wars?.includes(a.guild));
}

/**
 * Hai người chơi có đánh nhau được không (cả hai phải ở ngoài vùng an toàn, không cùng tổ đội, không cùng bang):
 * - Chính ⇄ Tà luôn đánh được.
 * - Trung lập bật PK đánh được mọi người, và mọi người cũng đánh được họ.
 * - Hai bang đang bang chiến đánh được nhau bất kể phe (kể cả cùng phe).
 */
export function playersHostile(a: PvpSide, b: PvpSide): boolean {
  if (a.party != null && a.party === b.party) return false;
  if (a.guild != null && a.guild === b.guild) return false;
  if (inSafeZone(a) || inSafeZone(b)) return false;
  const factions = (a.faction === 'chinh' && b.faction === 'ta') || (a.faction === 'ta' && b.faction === 'chinh');
  const pk = (a.faction === 'trung_lap' && !!a.pk) || (b.faction === 'trung_lap' && !!b.pk);
  return factions || pk || atWar(a, b);
}

/** Tắt PK phải ngoài giao tranh ít nhất chừng này giây. */
export const PK_OFF_DELAY_SEC = 10;
