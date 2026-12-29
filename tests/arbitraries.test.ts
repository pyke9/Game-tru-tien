import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { WORLD_SIZE } from '../shared/constants';
import { SECTS } from '../shared/data/sects';
import { validateName } from '../shared/protocol';
import { MAX_LEVEL, expToNext } from '../shared/progression';
import { BAG_SIZE, sanitizeBag } from '../shared/inventory';
import {
  bagArb, characterRecordArb, factionArb, levelArb, PBT_PARAMS, sectIdArb, worldPositionArb,
} from './arbitraries';

describe('shared test arbitraries', () => {
  it('generates positions inside world bounds', () => {
    fc.assert(fc.property(worldPositionArb, ({ x, z }) => {
      expect(x).toBeGreaterThanOrEqual(-WORLD_SIZE / 2 + 6);
      expect(x).toBeLessThanOrEqual(WORLD_SIZE / 2 - 6);
      expect(z).toBeGreaterThanOrEqual(-WORLD_SIZE / 2 + 6);
      expect(z).toBeLessThanOrEqual(WORLD_SIZE / 2 - 6);
    }), PBT_PARAMS);
  });

  it('generates legal levels, factions, and sect ids', () => {
    fc.assert(fc.property(levelArb, (n) => { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(MAX_LEVEL); }), PBT_PARAMS);
    fc.assert(fc.property(factionArb, (f) => { expect(['chinh', 'ta', 'trung_lap']).toContain(f); }), PBT_PARAMS);
    fc.assert(fc.property(sectIdArb, (id) => { expect(SECTS.some((s) => s.id === id)).toBe(true); }), PBT_PARAMS);
  });

  it('generates fixed size bags and minimally valid character records', () => {
    fc.assert(fc.property(bagArb, (bag) => {
      expect(bag).toHaveLength(BAG_SIZE);
      for (const stack of bag) if (stack !== null) {
        expect(stack.id.length).toBeGreaterThan(0);
        expect(stack.n).toBeGreaterThanOrEqual(1);
      }
    }), PBT_PARAMS);
    fc.assert(fc.property(characterRecordArb, (r) => {
      expect(r.id).toBeGreaterThanOrEqual(1);
      expect(validateName(r.name)).toBe(r.name);
      expect(r.exp).toBeLessThan(Math.max(1, expToNext(r.level)));
      expect(sanitizeBag(r.bag)).toEqual(r.bag);
      expect(r.level).toBeGreaterThanOrEqual(1);
      expect(SECTS.some((s) => s.id === r.sectId)).toBe(true);
      expect(r.bag).toHaveLength(BAG_SIZE);
    }), PBT_PARAMS);
  });
});
