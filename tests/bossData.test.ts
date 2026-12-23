import { expect, it } from 'vitest';
import { BOSS_SCHEDULE } from '../shared/data/worldBosses';
import { getMonster, HUNTING_GROUNDS } from '../shared/data/monsters';

it('four distinct scheduled world bosses with valid zones and tiers', () => {
  expect(new Set(BOSS_SCHEDULE.map(d => d.id)).size).toBe(4);
  expect(BOSS_SCHEDULE.map(d => [d.level,...d.times])).toEqual([
    [15,'12:00','19:00'],[30,'12:30','19:30'],[45,'13:00','20:00'],[60,'13:30','20:30'],
  ]);
  for (const d of BOSS_SCHEDULE) {
    expect(getMonster(d.monsterId)?.worldBoss).toBe(true);
    expect(HUNTING_GROUNDS.some(g => g.id === d.zoneId)).toBe(true);
    expect(d.rewardTiers).toHaveLength(3);
  }
});
