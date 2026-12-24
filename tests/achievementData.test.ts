import { it, expect } from 'vitest';
import { ACHIEVEMENTS, GROUP_NAMES, TITLES } from '../shared/data/achievements';
import { getItem } from '../shared/data/items';
import { DAILY_QUESTS } from '../shared/data/dailyQuests';
import { REALMS } from '../shared/progression';

it('at least 30 distinct achievements in seven groups with valid titles and rewards', () => {
  expect(new Set(ACHIEVEMENTS.map(d => d.id)).size).toBe(ACHIEVEMENTS.length);
  expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30);
  expect(new Set(ACHIEVEMENTS.map(d => d.group))).toEqual(new Set(Object.keys(GROUP_NAMES)));
  expect(Object.keys(GROUP_NAMES)).toHaveLength(7);
  for (const d of ACHIEVEMENTS) {
    expect(TITLES.get(d.titleId)).toBeTruthy();
    for (const i of d.reward.items ?? []) expect(getItem(i.id)).toBeDefined();
  }
  for (const r of REALMS) {
    expect(getItem('daily_'+r.id)?.use?.stones).toBeGreaterThan(0);
    expect(new Set(DAILY_QUESTS.filter(q=>q.realmId===r.id).map(q=>q.goal.kind)).size).toBe(4);
  }
});
