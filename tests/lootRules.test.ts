import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { SIM_HZ } from '../shared/constants';
import { ITEMS } from '../shared/data/items';
import { describe, expect, it } from 'vitest';
import { canPickup, canSee, nextRoundRobin, splitGold, type GroundDrop } from '../shared/loot';

const drop: GroundDrop = {
  id: 1, x: 0, z: 0, item: { id: 'herb', n: 1 }, createdAtTick: 100,
  ownerIds: [7], questOnly: [],
};

describe('shared loot rules', () => {
  // Feature: gameplay-polish-pre-deploy, Property 22: pickup priority
  it('checks ownership and quest access across the priority window', () => {
    fc.assert(fc.property(fc.nat(1000000), fc.nat(120 * SIM_HZ),
      fc.array(fc.nat(5)), fc.array(fc.nat(5)), fc.nat(5),
      (createdAtTick, age, ownerIds, questOnly, player) => {
        const d = { ...drop, createdAtTick, ownerIds, questOnly };
        const visible = !questOnly.length || questOnly.includes(player);
        const priority = !ownerIds.length || ownerIds.includes(player);
        expect(canPickup(d, player, createdAtTick + age)).toBe(visible && (priority || age > 30 * SIM_HZ));
      }), PBT_PARAMS);
  });

  // Feature: gameplay-polish-pre-deploy, Property 26: gold conservation
  it('preserves the total and grants shares differing by at most one', () => {
    fc.assert(fc.property(fc.nat(), fc.integer({ min: 1, max: 100 }), (total, n) => {
      const shares = splitGold(total, n);
      expect(shares).toHaveLength(n);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
    }), PBT_PARAMS);
  });

  // Feature: gameplay-polish-pre-deploy, Property 27: quest drops are only visible and pickable by players in questOnly
  it('restricts quest drops to the players listed in questOnly', () => {
    const questIds = ITEMS.filter((i) => i.kind === 'quest').map((i) => i.id);
    fc.assert(fc.property(
      fc.constantFrom(...questIds),
      fc.uniqueArray(fc.integer({ min: 1, max: 8 }), { minLength: 1, maxLength: 5 }),
      fc.integer({ min: 0, max: 9 }),
      fc.nat(120 * SIM_HZ),
      (itemId, questOnly, player, age) => {
        const questDrop: GroundDrop = {
          ...drop, item: { id: itemId, n: 1 }, ownerIds: [], questOnly, createdAtTick: 100,
        };
        const eligible = questOnly.includes(player);
        expect(canSee(questDrop, player)).toBe(eligible);
        expect(canPickup(questDrop, player, 100 + age, 100)).toBe(eligible);
      }), PBT_PARAMS);
  });

  it('shows ordinary drops to everyone and quest drops only to eligible players', () => {
    expect(canSee(drop, 8)).toBe(true);
    expect(canSee({ ...drop, questOnly: [7, 9] }, 7)).toBe(true);
    expect(canSee({ ...drop, questOnly: [7, 9] }, 8)).toBe(false);
  });

  it('keeps owner priority through 30 seconds and releases it after the boundary', () => {
    expect(canPickup(drop, 7, 100 + 30 * SIM_HZ, 100)).toBe(true);
    expect(canPickup(drop, 8, 100 + 30 * SIM_HZ, 100)).toBe(false);
    expect(canPickup(drop, 8, 100 + 30 * SIM_HZ + 1, 100)).toBe(true);
    expect(canPickup({ ...drop, questOnly: [7] }, 8, 100 + 30 * SIM_HZ + 1, 100)).toBe(false);
  });

  it('splits gold evenly, preserving the total with remainder assigned in member order', () => {
    expect(splitGold(17, 4)).toEqual([5, 4, 4, 4]);
    expect(splitGold(17, 4).reduce((a, b) => a + b, 0)).toBe(17);
    expect(splitGold(0, 3)).toEqual([0, 0, 0]);
  });

  it('advances round robin and wraps around', () => {
    const members = ['a', 'b', 'c'];
    expect(nextRoundRobin(members, 0)).toEqual({ member: 'a', cursor: 1 });
    expect(nextRoundRobin(members, 2)).toEqual({ member: 'c', cursor: 0 });
    expect(nextRoundRobin([], 0)).toBeUndefined();
  });
});
