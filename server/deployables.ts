import type { EffectDef } from '../shared/combat';
import type { SkillDef } from '../shared/data/skills';
import { DEPLOYABLE_ID_BASE, type DeployableTuple } from '../shared/protocol';
import type { PlayerSession } from './player';
import { isFriendly, isHostile, secToTicks, type Unit } from './units';

export { DEPLOYABLE_ID_BASE };
type Deploy = Extract<EffectDef, {type: 'deploy'}>;
interface Zone {
  id: number;
  owner: PlayerSession;
  x: number;
  z: number;
  def: Deploy;
  skill: SkillDef;
  next: number;
  end: number;
}

export class DeployableManager {
  private nextId = DEPLOYABLE_ID_BASE;
  private zones = new Map<number, Zone>();

  place(owner: PlayerSession, target: {x: number; z: number}, def: Deploy, skill: SkillDef, tick: number): void {
    const cap = owner.sect.resource.maxDeployables;
    if (!owner.alive || cap <= 0 || def.tickSec <= 0 || def.duration <= 0) return;
    const owned = [...this.zones.values()].filter(z => z.owner === owner);
    if (owned.length >= cap) this.zones.delete(owned[0].id);
    const dx = target.x - owner.state.x, dz = target.z - owner.state.z;
    const scale = Math.min(1, skill.range / (Math.hypot(dx, dz) || 1));
    const id = this.nextId++;
    this.zones.set(id, { id, owner, def, skill, next: tick, end: tick + secToTicks(def.duration),
      x: owner.state.x + dx * scale, z: owner.state.z + dz * scale });
  }

  removeAllOf(ownerId: number, filter: (skill: SkillDef) => boolean = () => true): void {
    for (const z of this.zones.values()) if (z.owner.id === ownerId && filter(z.skill)) this.zones.delete(z.id);
  }

  update(tick: number, units: (center: {x: number; y: number; z: number}, radius: number) => Iterable<Unit>,
    apply: (owner: PlayerSession, dst: Unit, effect: EffectDef, skill: SkillDef) => void): void {
    for (const z of this.zones.values()) {
      if (!z.owner.alive || tick >= z.end) {
        this.zones.delete(z.id);
        continue;
      }
      if (tick < z.next) continue;
      z.next += Math.max(1, secToTicks(z.def.tickSec));
      const allowed = z.skill.target === 'ally_area' ? isFriendly : isHostile;
      for (const u of units({x: z.x, y: 0, z: z.z}, z.def.radius)) {
        if (!z.owner.alive) break;
        if (!u.alive) continue;
        const pos = u.pos();
        if (Math.hypot(pos.x - z.x, pos.z - z.z) <= z.def.radius && allowed(z.owner, u)) {
          apply(z.owner, u, z.def.effect, z.skill);
        }
      }
    }
  }

  snapshot(pos: {x: number; z: number}, range: number, tick: number): DeployableTuple[] {
    const result: DeployableTuple[] = [];
    for (const z of this.zones.values()) {
      if (tick < z.end && Math.hypot(pos.x - z.x, pos.z - z.z) <= range)
        result.push([z.id, z.x, z.z, z.def.radius, z.end - tick]);
    }
    return result;
  }
}
