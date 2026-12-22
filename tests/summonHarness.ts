import { CombatSystem, type CombatWorld } from '../server/combat';
import { SummonManager } from '../server/summons';
import type { Unit } from '../server/units';
import { getHeightfield } from '../shared/terrain';

/** Real combat and summon logic without sockets, persistence or random misses. */
export function summonHarness(units: Unit[] = []) {
  let manager: SummonManager;
  const world: CombatWorld & { tick: number } = {
    tick: 0,
    get summons() { return manager; },
    getUnit: id => units.find(u => u.id === id),
    unitsNear: () => units,
    onKill: () => {},
    notice: () => {},
  };
  const combat = new CombatSystem(world, () => 0.5);
  manager = new SummonManager(getHeightfield(), combat);
  return { world, combat, manager };
}
