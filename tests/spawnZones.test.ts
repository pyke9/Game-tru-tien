import fc from 'fast-check';
import { expect, it } from 'vitest';
import { WATER_LEVEL } from '../shared/constants';
import { SPAWN_ZONES, type SpawnZone } from '../shared/data/monsters';
import { getHeightfield } from '../shared/terrain';
import { resolveCollisions } from '../shared/structures';
import { PBT_PARAMS } from './arbitraries';

const hf = getHeightfield();

function checkCenter({ id, x, z }: SpawnZone) {
  const y = hf.heightAt(x, z);
  expect(y, id).toBeGreaterThanOrEqual(WATER_LEVEL);
  expect(resolveCollisions(hf, x, z, y), id).toEqual({ x, z });
}

// Feature: gameplay-polish-pre-deploy, Property 2: spawn zones on dry ground outside colliders
it('keeps every spawn center dry and clear for a standing player', () => {
  SPAWN_ZONES.forEach(checkCenter);
  fc.assert(fc.property(fc.constantFrom(...SPAWN_ZONES), checkCenter), PBT_PARAMS);
});
