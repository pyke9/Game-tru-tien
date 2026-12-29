import { SIM_HZ } from '../shared/constants';
import {
  DEBUFF_TYPES,
  inSafeZone,
  playersHostile,
  type AttackerStats,
  type BuffStat,
  type DamageType,
  type DefenderStats,
  type StatusType,
} from '../shared/combat';
import type { Faction } from '../shared/data/sects';
import type { ElementId } from '../shared/elements';
import type { StatusView } from '../shared/protocol';

/** Thứ chiến đấu được: người chơi hoặc quái. Hệ thống chiến đấu chỉ làm việc qua interface này. */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Status {
  key: string;
  type: StatusType;
  name: string;
  sourceId: number;
  endTick: number;
  /** Với dot/hot: số tick giữa hai lần tác động, tick tác động kế tiếp, lượng mỗi lần. */
  interval: number;
  nextTick: number;
  amount: number;
  pct: number;
  stat?: BuffStat;
  damageType?: DamageType;
  /** Hệ của sát thương theo thời gian. */
  el?: ElementId | null;
}

export type UnitStats = AttackerStats & DefenderStats;

export interface Unit {
  trialOwner?: number;
  expedition?: { members:Set<number>; locked:boolean; credit:(id:number)=>void };
  readonly ownerId?: number;
  readonly owner?: Unit;
  lastAttacker?: { id: number; tick: number };
  readonly id: number;
  readonly kind: 'player' | 'monster';
  readonly name: string;
  level: number;
  faction: Faction | null;
  /** Hệ của thân thể: linh căn người chơi, hệ của quái. */
  readonly element?: ElementId | null;
  /** Chỉ người chơi: chế độ PK (Trung lập) và tổ đội, dùng để quyết định PvP. */
  pk?: boolean;
  party?: number | null;
  guild?: number | null;
  /** Bang đang bang chiến với bang của đơn vị này. */
  wars?: readonly number[] | null;
  hp: number;
  mp: number;
  maxHp: number;
  maxMp: number;
  stats: UnitStats;
  statuses: Status[];
  alive: boolean;
  lastCombatTick: number;
  /** Bán kính thân, cộng vào tầm đánh. */
  readonly bodyRadius: number;
  pos(): Vec3;
  yaw(): number;
  flying(): boolean;
  /** Dịch chuyển do kỹ năng (lướt, dịch chuyển tức thời). Server quyết định. */
  moveTo(x: number, z: number): void;
}

export const secToTicks = (s: number) => Math.round(s * SIM_HZ);

export function hasStatus(u: Unit, type: StatusType): boolean {
  return u.statuses.some((s) => s.type === type);
}

export function statPct(u: Unit, stat: BuffStat): number {
  let sum = 0;
  for (const s of u.statuses) if (s.type === 'buff' && s.stat === stat) sum += s.pct;
  return sum;
}

export function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function dist2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export { inSafeZone };

/** Quái ⇄ người chơi luôn thù địch; người chơi với nhau theo luật PK dùng chung với client. */
export function effectiveSide(unit: Unit): Unit {
  return unit.owner ?? unit;
}

export function isHostile(a: Unit, b: Unit): boolean {
  if (a.expedition && !a.expedition.members.has(effectiveSide(b).id)) return false;
  if (b.expedition && !b.expedition.members.has(effectiveSide(a).id)) return false;
  if (a.trialOwner !== undefined && a.trialOwner !== effectiveSide(b).id) return false;
  if (b.trialOwner !== undefined && b.trialOwner !== effectiveSide(a).id) return false;
  if (a.owner || b.owner) {
    if (a.owner?.alive === false || b.owner?.alive === false) return false;
    if (inSafeZone(a.pos()) || inSafeZone(b.pos()) ||
        (a.owner && inSafeZone(a.owner.pos())) || (b.owner && inSafeZone(b.owner.pos()))) return false;
  }
  a = effectiveSide(a);
  b = effectiveSide(b);
  if (a === b) return false;
  if (a.kind === 'monster' || b.kind === 'monster') return a.kind !== b.kind;
  const pa = a.pos();
  const pb = b.pos();
  return playersHostile(
    { faction: a.faction, pk: a.pk, party: a.party, guild: a.guild, wars: a.wars, x: pa.x, z: pa.z },
    { faction: b.faction, pk: b.pk, party: b.party, guild: b.guild, wars: b.wars, x: pb.x, z: pb.z },
  );
}

export function isFriendly(a: Unit, b: Unit): boolean {
  return a.kind === 'player' && b.kind === 'player' && !isHostile(a, b);
}

/** a đang đứng sau lưng b (trong nửa sau của b). */
export function isBehind(a: Unit, b: Unit): boolean {
  const ap = a.pos();
  const bp = b.pos();
  const dx = ap.x - bp.x;
  const dz = ap.z - bp.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) return false;
  const fx = Math.sin(b.yaw());
  const fz = Math.cos(b.yaw());
  return (dx * fx + dz * fz) / len < -0.3;
}

export function statusViews(u: Unit): StatusView[] {
  return u.statuses.map((s) => ({
    key: s.key,
    name: s.name,
    type: s.type,
    endTick: s.endTick,
    pct: s.pct,
    stat: s.stat,
    debuff: DEBUFF_TYPES.has(s.type) || (s.type === 'buff' && (s.stat === 'damageTaken' ? s.pct > 0 : s.pct < 0)),
  }));
}
