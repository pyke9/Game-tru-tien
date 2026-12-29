import { expect, it } from 'vitest';
import { simulateFates } from '../server/balanceFate';

it('trận trong kỳ ngộ: phái nào cũng thắng được, nhưng không né thì có lúc thua', () => {
  const rows = simulateFates(4);
  const avg = (r: typeof rows) => r.reduce((s, x) => s + x.win, 0) / r.length;
  expect(avg(rows)).toBeGreaterThan(0.75);
  expect(avg(rows)).toBeLessThan(0.99);
  for (const sect of new Set(rows.map((r) => r.sectId))) expect(avg(rows.filter((r) => r.sectId === sect)), sect).toBeGreaterThan(0.6);
  for (const level of new Set(rows.map((r) => r.level))) expect(avg(rows.filter((r) => r.level === level)), 'cấp ' + level).toBeGreaterThan(0.6);
}, 60_000);
