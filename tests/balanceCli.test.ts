import { expect, it } from 'vitest';
import { balanceReport } from '../server/balanceCli';
import { ITEM_TIERS } from '../shared/data/items';
import { MAX_LEVEL, expToNext } from '../shared/progression';

it('prints every ordered level estimate and all enhancement rows',()=>{
  const lines = balanceReport().split('\n');
  const levels = lines.filter(l=>/^\d+\t\d+\t/.test(l));
  expect(levels).toHaveLength(MAX_LEVEL);
  levels.forEach((line,i)=>{
    const [lv,exp,perKill,kills,seconds] = line.split('\t').map(Number);
    expect([lv,exp]).toEqual([i+1,expToNext(i+1)]);
    expect(perKill).toBeGreaterThan(0);
    expect(kills).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeGreaterThanOrEqual(0);
  });
  expect(lines.some(l=>l.startsWith('rung_truc_dong\t'))).toBe(true);
  expect(lines.filter(l=>/^\d+\t\+\d+\t/.test(l))).toHaveLength(ITEM_TIERS*10);
});
