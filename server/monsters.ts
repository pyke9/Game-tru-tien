import { SIM_HZ } from '../shared/constants';
import { resolveCollisions } from '../shared/structures';
import { moveModifiers } from '../shared/combat';
import { MONSTERS, getMonster, monsterIndex, monsterStats, type MonsterDef, type SpawnZone } from '../shared/data/monsters';
import { groundHeight } from '../shared/movement';
import { FLAG_COMBAT, FLAG_DEAD, FLAG_MOVING, MONSTER_ID_BASE, type MonsterTuple } from '../shared/protocol';
import type { Heightfield } from '../shared/terrain';
import type { CombatSystem } from './combat';
import type { Logger } from './logger';
import { dist2, dist3, hasStatus, inSafeZone, isHostile, secToTicks, type Status, type Unit, type UnitStats, type Vec3 } from './units';

type AiState = 'idle' | 'chase' | 'return';

export interface PendingSpecial {
  atTick: number;
  cx: number;
  cz: number;
  yaw: number;
}

/** Quái vật: một đơn vị chiến đấu có AI đơn giản (đi lang thang, đuổi, đánh, bỏ cuộc quay về). */
export class Monster implements Unit {
  readonly kind = 'monster' as const;
  readonly name: string;
  faction = null;
  stats: UnitStats;
  maxHp: number;
  hp: number;
  mp = 0;
  maxMp = 0;
  statuses: Status[] = [];
  alive = true;
  lastCombatTick = -100000;
  readonly bodyRadius: number;

  x: number;
  y: number;
  z: number;
  private _yaw = 0;
  home: { x: number; z: number };
  state: AiState = 'idle';
  threat = new Map<number, number>();
  attackReadyTick = 0;
  specialReadyTick = 0;
  pendingSpecial: PendingSpecial | null = null;
  charge: { yaw: number; remaining: number; touched: Set<number> } | null = null;
  wander: { x: number; z: number } | null = null;
  nextWanderTick = 0;
  diedTick = 0;
  moving = false;
  unreachableSince = -1;
  readonly typeIndex: number;

  constructor(
    readonly id: number,
    readonly def: MonsterDef,
    public level: number,
    x: number,
    z: number,
    private hf: Heightfield,
    readonly zone: SpawnZone | null,
  ) {
    this.name = def.name;
    this.typeIndex = monsterIndex(def.id);
    this.bodyRadius = 0.6 * def.scale;
    this.x = x;
    this.z = z;
    this.y = groundHeight(hf, x, z);
    this.home = { x, z };
    const s = monsterStats(def, level);
    this.stats = { ...s, level };
    this.maxHp = s.maxHp;
    this.hp = s.maxHp;
  }

  /** Đang chạy về chỗ cũ: miễn sát thương (người chơi thấy "Né tránh"). */
  get evading(): boolean {
    return this.state === 'return';
  }

  pos(): Vec3 {
    return this;
  }
  yaw(): number {
    return this._yaw;
  }
  flying(): boolean {
    return false;
  }
  moveTo(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.y = groundHeight(this.hf, x, z);
  }

  addThreat(id: number, amount: number): void {
    if (this.evading || !this.alive) return;
    this.threat.set(id, (this.threat.get(id) ?? 0) + amount);
  }

  /** Khiêu khích: đẩy người dùng chiêu lên đầu bảng thù hận. */
  taunt(id: number): void {
    if (this.evading || !this.alive) return;
    let max = 0;
    for (const v of this.threat.values()) max = Math.max(max, v);
    this.threat.set(id, max + 100);
  }

  /** Đi về phía (tx, tz) với tốc độ cho trước; dừng cách `stopAt` mét. Trả true nếu đã tới. */
  stepToward(tx: number, tz: number, speed: number, stopAt: number): boolean {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d <= stopAt) return true;
    const step = Math.min(d - stopAt, speed / SIM_HZ);
    const x = this.x + (dx / d) * step;
    const z = this.z + (dz / d) * step;
    const next = this.def.id === 'da_tru' ? resolveCollisions(this.hf, x, z, this.y) : { x, z };
    this.moveTo(next.x, next.z);
    this._yaw = Math.atan2(dx, dz);
    this.moving = true;
    return d - step <= stopAt + 1e-3;
  }

  face(t: Vec3): void {
    this._yaw = Math.atan2(t.x - this.x, t.z - this.z);
  }

  tuple(): MonsterTuple {
    const flags =
      (this.alive ? 0 : FLAG_DEAD) | (this.moving ? FLAG_MOVING : 0) | (this.state === 'chase' ? FLAG_COMBAT : 0);
    return [
      this.id,
      r2(this.x),
      r2(this.y),
      r2(this.z),
      r2(this._yaw),
      flags,
      Math.ceil((this.hp / this.maxHp) * 100),
      this.typeIndex,
      this.level,
    ];
  }
}

export interface MonsterWorld {
  readonly tick: number;
  players(): Iterable<Unit>;
  getUnit(id: number): Unit | undefined;
}

/** Sinh quái theo vùng, chạy AI mỗi tick, hồi sinh sau khi chết. */
export class MonsterManager {
  readonly monsters = new Map<number, Monster>();
  private nextId = MONSTER_ID_BASE;
  /** Quái tạo bằng lệnh dev: không hồi sinh, xóa sau khi chết. */
  private temporary = new Set<number>();

  constructor(
    private world: MonsterWorld,
    private combat: CombatSystem,
    private hf: Heightfield,
    private log: Logger,
    private rng: () => number = Math.random,
  ) {}

  spawnZones(zones: readonly SpawnZone[]): void {
    for (const z of zones) for (let i = 0; i < z.count; i++) this.spawnInZone(z);
    this.log.info(`Đã sinh ${this.monsters.size} quái ở ${zones.length} vùng`);
  }

  private randomPointInZone(z: SpawnZone): { x: number; z: number } {
    const a = this.rng() * Math.PI * 2;
    const r = Math.sqrt(this.rng()) * z.radius;
    return { x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r };
  }

  private spawnInZone(z: SpawnZone): Monster {
    const def = getMonster(z.monsterId)!;
    const level = z.minLevel + Math.floor(this.rng() * (z.maxLevel - z.minLevel + 1));
    const p = this.randomPointInZone(z);
    const m = new Monster(this.nextId++, def, level, p.x, p.z, this.hf, z);
    this.monsters.set(m.id, m);
    return m;
  }

  /** Lệnh dev: sinh một con quái tạm cạnh vị trí cho trước. */
  removeTemporary(m: Monster): void {
    if (!this.temporary.delete(m.id)) return;
    this.onKilled(m);
    m.alive = false;
    this.monsters.delete(m.id);
  }

  returnWorldBoss(m: Monster): void {
    if (m.pendingSpecial) this.combat.cancelMonsterSpecial(m);
    m.x = m.home.x;
    m.z = m.home.z;
    m.y = groundHeight(this.hf, m.x, m.z);
    m.state = 'idle';
    m.threat.clear();
    m.unreachableSince = -1;
    m.wander = null;
    m.moving = false;
  }

  spawnAt(defId: string, level: number, x: number, z: number): Monster | null {
    const def = getMonster(defId);
    if (!def) return null;
    const m = new Monster(this.nextId++, def, level, x, z, this.hf, null);
    this.monsters.set(m.id, m);
    this.temporary.add(m.id);
    return m;
  }

  update(): void {
    const tick = this.world.tick;
    for (const m of [...this.monsters.values()]) {
      const stopped = !m.alive || hasStatus(m, 'stun') || hasStatus(m, 'root') || hasStatus(m, 'bind');
      if (m.charge && stopped) m.charge = null;
      if (m.pendingSpecial) {
        if (!m.alive || hasStatus(m, 'stun') || (m.def.id === 'da_tru' && stopped)) {
          this.combat.cancelMonsterSpecial(m);
          if (!m.alive) {
            this.updateDead(m, tick);
            continue;
          }
        } else if (tick >= m.pendingSpecial.atTick) {
          this.combat.resolveMonsterSpecial(m);
          continue;
        } else {
          // Quái đứng yên và không đánh thường trong thời gian báo trước.
          m.moving = false;
          continue;
        }
      }
      if (!m.alive) {
        this.updateDead(m, tick);
        continue;
      }
      m.moving = false;
      if (hasStatus(m, 'stun')) continue;
      const mods = moveModifiers(m.statuses, false);
      if (m.charge) {
        this.stepCharge(m);
        continue;
      }
      const speed = m.def.moveSpeed * mods.speedMul;
      switch (m.state) {
        case 'idle':
          this.updateIdle(m, tick, speed, mods.rooted);
          break;
        case 'chase':
          this.updateChase(m, tick, speed, mods.rooted);
          break;
        case 'return':
          this.updateReturn(m, speed);
          break;
      }
    }
  }

  private updateDead(m: Monster, tick: number): void {
    if (this.temporary.has(m.id)) {
      if (tick - m.diedTick > secToTicks(5)) {
        this.monsters.delete(m.id);
        this.temporary.delete(m.id);
      }
      return;
    }
    const zone = m.zone!;
    if (tick - m.diedTick < secToTicks(zone.respawnSec)) return;
    // Hồi sinh ở điểm ngẫu nhiên trong vùng, cấp ngẫu nhiên.
    this.monsters.delete(m.id);
    this.spawnInZone(zone);
  }

  private stepCharge(m: Monster): void {
    const c = m.charge!;
    // Quét từng đoạn ngắn để dừng trước đá, tường và cột mảnh.
    let budget = Math.min(18 / SIM_HZ, c.remaining);
    while (budget > 1e-6) {
      const step = Math.min(0.15, budget);
      const x = m.x + Math.sin(c.yaw) * step;
      const z = m.z + Math.cos(c.yaw) * step;
      const pushed = resolveCollisions(this.hf, x, z, groundHeight(this.hf, x, z));
      if (Math.hypot(x - pushed.x, z - pushed.z) > 1e-6 || inSafeZone({ x, z })) {
        this.combat.addStatus(m, m, { id: 'boar_wall', damageType: 'physical' }, 'stun', 2, { name: 'Choáng sau cú húc' });
        this.combat.emit({ k: 'charge', s: m.id, d: null, result: 'stun' }, m.pos());
        m.charge = null;
        m.moving = false;
        return;
      }
      this.combat.sweepCharge(m, step);
      m.moveTo(x, z);
      m.moving = true;
      c.remaining -= step;
      budget -= step;
    }
    if (c.remaining < 1e-6) {
      if (!c.touched.size) this.combat.emit({ k: 'charge', s: m.id, d: null, result: 'miss' }, m.pos());
      m.charge = null;
    }
  }

  private updateIdle(m: Monster, tick: number, speed: number, rooted: boolean): void {
    if (m.threat.size > 0) {
      m.state = 'chase';
      return;
    }
    if (m.def.aggressive) {
      let best: Unit | null = null;
      let bestD = m.def.aggroRange;
      for (const p of this.world.players()) {
        if (!this.canEngage(m, p)) continue;
        const d = dist2(m, p.pos());
        if (d < bestD) {
          best = p;
          bestD = d;
        }
      }
      if (best) {
        m.addThreat(best.id, 1);
        m.state = 'chase';
        return;
      }
    }
    // Đi lang thang quanh chỗ xuất hiện.
    if (rooted) return;
    if (m.wander) {
      if (m.stepToward(m.wander.x, m.wander.z, speed * 0.4, 0.3)) m.wander = null;
    } else if (tick >= m.nextWanderTick) {
      const a = this.rng() * Math.PI * 2;
      const r = 2 + this.rng() * 8;
      m.wander = { x: m.home.x + Math.cos(a) * r, z: m.home.z + Math.sin(a) * r };
      m.nextWanderTick = tick + secToTicks(4 + this.rng() * 6);
    }
  }

  /** Quái có thể nhắm người chơi này không: còn sống, không tàng hình, không ở vùng an toàn. */
  private canEngage(m: Monster, p: Unit): boolean {
    return p.alive && isHostile(m, p) && !hasStatus(p, 'stealth') && !inSafeZone(p.pos());
  }

  private pickTarget(m: Monster): Unit | null {
    let best: Unit | null = null;
    let bestThreat = -1;
    for (const [id, v] of m.threat) {
      const u = this.world.getUnit(id);
      if (!u || !this.canEngage(m, u) || dist2(m, u.pos()) > m.def.leashRange * 1.5) {
        m.threat.delete(id);
        continue;
      }
      if (v > bestThreat) {
        best = u;
        bestThreat = v;
      }
    }
    return best;
  }

  private updateChase(m: Monster, tick: number, speed: number, rooted: boolean): void {
    const t = this.pickTarget(m);
    if (!t || dist2(m, m.home) > m.def.leashRange) {
      this.startReturn(m);
      return;
    }
    const tp = t.pos();
    const reach = m.def.attackRange + m.bodyRadius + t.bodyRadius;
    const d = dist3(m, tp);
    const ranged = m.def.attackRange > 5;
    // Quái cận chiến không với tới người đang ngự kiếm trên cao; quá 6 giây thì bỏ cuộc.
    const tooHigh = !ranged && tp.y - groundHeight(this.hf, tp.x, tp.z) > 3;
    if (tooHigh) {
      if (m.unreachableSince < 0) m.unreachableSince = tick;
      else if (tick - m.unreachableSince > secToTicks(6)) {
        this.startReturn(m);
        return;
      }
    } else {
      m.unreachableSince = -1;
    }

    if (m.def.special && tick >= m.specialReadyTick && d <= m.def.special.radius
        && (m.def.id !== 'da_tru' || (!rooted && !hasStatus(m, 'bind')))) {
      m.specialReadyTick = tick + secToTicks(m.def.special.cooldown);
      m.face(tp);
      this.combat.monsterSpecial(m);
      return;
    }
    if (d > reach) {
      if (!rooted) m.stepToward(tp.x, tp.z, speed, Math.max(0.5, reach * 0.8));
      return;
    }
    m.face(tp);
    if (tick >= m.attackReadyTick) {
      m.attackReadyTick = tick + secToTicks(m.def.attackCooldown);
      m.lastCombatTick = tick;
      this.combat.monsterAttack(m, t);
    }
  }

  private startReturn(m: Monster): void {
    if (m.def.worldBoss) return this.returnWorldBoss(m);
    m.state = 'return';
    m.threat.clear();
    m.unreachableSince = -1;
    m.statuses = m.statuses.filter((s) => s.type !== 'dot');
  }

  private updateReturn(m: Monster, speed: number): void {
    m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * 0.02));
    if (m.stepToward(m.home.x, m.home.z, Math.max(speed, m.def.moveSpeed) * 1.6, 0.5)) {
      m.state = 'idle';
      m.hp = m.maxHp;
      m.statuses = [];
      m.wander = null;
    }
  }

  onKilled(m: Monster): void {
    if (m.pendingSpecial) this.combat.cancelMonsterSpecial(m);
    m.diedTick = this.world.tick;
    m.threat.clear();
    m.state = 'idle';
    m.moving = false;
  }

  /** Quái trong bán kính, cho chiến đấu diện rộng và gửi snapshot. */
  *near(p: Vec3, radius: number): Iterable<Monster> {
    for (const m of this.monsters.values()) if (Math.abs(m.x - p.x) <= radius && Math.abs(m.z - p.z) <= radius && dist2(m, p) <= radius) yield m;
  }

  static types(): readonly MonsterDef[] {
    return MONSTERS;
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;
