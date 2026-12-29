import { SIM_DT } from '../shared/constants';
import { moveModifiers } from '../shared/combat';
import { monsterIndex } from '../shared/data/monsters';
import type { SummonDef } from '../shared/data/summons';
import { SECT_ELEMENTS, type ElementId } from '../shared/elements';
import { groundHeight } from '../shared/movement';
import { FLAG_COMBAT, FLAG_MOVING, SUMMON_ID_BASE, type MonsterTuple } from '../shared/protocol';
import type { Heightfield } from '../shared/terrain';
import type { CombatSystem } from './combat';
import type { PlayerSession } from './player';
import { dist2, dist3, hasStatus, isHostile, secToTicks, type Status, type Unit, type UnitStats, type Vec3 } from './units';

export class Summon implements Unit {
  readonly kind = 'monster' as const;
  readonly bodyRadius = 0.45;
  readonly ownerId: number;
  readonly name: string;
  readonly level: number;
  readonly stats: UnitStats;
  readonly maxHp: number;
  readonly faction = null;
  readonly element: ElementId;
  maxMp = 0;
  mp = 0;
  hp: number;
  alive = true;
  statuses: Status[] = [];
  lastCombatTick = -100000;
  targetId: number | null = null;
  readyAt = 0;
  moving = false;
  private angle = 0;
  private position: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(readonly id: number, readonly owner: PlayerSession, readonly def: SummonDef,
    readonly expireAt: number, private hf: Heightfield, readonly skillId?: string) {
    this.ownerId = owner.id;
    this.name = def.name + ' của ' + owner.name;
    this.level = owner.level;
    this.element = SECT_ELEMENTS[owner.sect.id];
    const s = owner.stats, m = def.statMul;
    this.hp = this.maxHp = Math.max(1, Math.round(owner.maxHp * m.hp));
    this.stats = { ...s, physAtk: Math.round(s.physAtk * m.atk), magicAtk: Math.round(s.magicAtk * m.atk),
      physDef: Math.round(s.physDef * m.def), magicDef: Math.round(s.magicDef * m.def) };
    this.recall();
  }

  pos(): Vec3 { return this.position; }
  yaw(): number { return this.angle; }
  flying(): boolean { return false; }

  moveTo(x: number, z: number): void {
    this.position = { x, y: groundHeight(this.hf, x, z), z };
  }

  recall(): void {
    const p = this.owner.pos();
    this.moveTo(p.x + 1, p.z);
    this.targetId = null;
    this.moving = false;
  }

  approach(to: Vec3, range: number): void {
    const p = this.pos(), d = dist2(p, to);
    this.angle = Math.atan2(to.x - p.x, to.z - p.z);
    const mods = moveModifiers(this.statuses, !this.alive);
    if (mods.rooted || d <= range) return;
    const step = Math.min(d - range, this.def.moveSpeed * mods.speedMul * SIM_DT) / d;
    this.moveTo(p.x + (to.x - p.x) * step, p.z + (to.z - p.z) * step);
    this.moving = true;
  }

  tuple(observer: PlayerSession): MonsterTuple {
    const {x,y,z} = this.position;
    const flags = (this.moving ? FLAG_MOVING : 0) | (this.targetId !== null ? FLAG_COMBAT : 0);
    return [this.id, x, y, z, this.angle, flags, Math.ceil(100 * this.hp / this.maxHp),
      monsterIndex(this.def.model), this.level, { ownerId: this.ownerId, summonId: this.def.id,
        name: this.name, hostile: isHostile(observer, this) }];
  }
}

export class SummonManager {
  private nextId = SUMMON_ID_BASE;
  readonly units = new Map<number, Summon>();

  constructor(private hf: Heightfield, private combat: CombatSystem) {}

  spawn(owner: PlayerSession, def: SummonDef, durationSec: number, maxAlive: number, tick: number, skillId?: string): Summon | null {
    if (!owner.alive || maxAlive < 1 || durationSec <= 0) return null;
    const active = [...this.units.values()].filter(s => s.ownerId === owner.id);
    while (active.length >= maxAlive) this.remove(active.shift()!);
    const s = new Summon(this.nextId++, owner, def, tick + secToTicks(durationSec), this.hf, skillId);
    this.units.set(s.id, s);
    return s;
  }

  private remove(s: Summon): void {
    this.units.delete(s.id);
    if (s.alive) this.combat.emit({ k: 'vanish', d: s.id }, s.pos());
    s.alive = false;
  }

  removeAllOf(ownerId: number, filter: (s: Summon) => boolean = () => true): void {
    for (const s of this.units.values()) if (s.ownerId === ownerId && filter(s)) this.remove(s);
  }

  *near(pos: Vec3, radius: number): Iterable<Summon> {
    for (const s of this.units.values()) if (s.alive && dist2(pos, s.pos()) <= radius) yield s;
  }

  expire(tick: number): void {
    for (const s of this.units.values()) {
      if (!s.alive || !s.owner.alive || tick >= s.expireAt) this.remove(s);
    }
  }

  update(tick: number, getUnit: (id: number) => Unit | undefined): void {
    for (const s of this.units.values()) {
      const owner = s.owner, home = owner.pos(), limit = s.def.followDistance;
      s.moving = false;
      s.targetId = null;
      if (dist2(home, s.pos()) > limit) { s.recall(); continue; }
      if (hasStatus(s, 'stun')) continue;
      const hit = owner.lastAttacker;
      const attacker = hit && tick - hit.tick < secToTicks(6) ? hit.id : null;
      let target: Unit | undefined;
      for (const id of [owner.auto, attacker]) {
        if (id === null) continue;
        const u = getUnit(id);
        if (u?.alive && !hasStatus(u,'stealth') && isHostile(s,u) && dist2(home,u.pos()) <= limit) {
          target = u;
          break;
        }
      }
      if (!target) { s.approach(home, 1.6); continue; }
      s.targetId = target.id;
      const reach = s.def.attackRange + target.bodyRadius;
      s.approach(target.pos(), reach * 0.9);
      if (tick < s.readyAt || dist3(s.pos(), target.pos()) > reach || !isHostile(s,target)) continue;
      s.readyAt = tick + secToTicks(s.def.attackInterval);
      const sk = s.def.damageType === 'magic' ? 'mon_ranged' : 'mon_melee';
      this.combat.emit({ k:'use', s:s.id, d:target.id, sk }, s.pos());
      this.combat.strike(s, target, 1, s.def.damageType);
    }
  }
}
