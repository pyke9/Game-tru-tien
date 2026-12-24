import { expect, it } from 'vitest';
import { balanceReport } from '../server/balanceCli';
import { expToNext } from '../shared/progression';

it('prints 60 ordered level estimates and all 60 enhancement rows',()=>{
  const lines = balanceReport().split('\n');
  const levels = lines.filter(l=>/^\d+\t\d+\t/.test(l));
  expect(levels).toHaveLength(60);
  levels.forEach((line,i)=>{
    const [lv,exp,perKill,kills,seconds] = line.split('\t').map(Number);
    expect([lv,exp]).toEqual([i+1,expToNext(i+1)]);
    expect(perKill).toBeGreaterThan(0);
    expect(kills).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeGreaterThanOrEqual(0);
  });
  expect(lines.some(l=>l.startsWith('rung_truc_dong\t'))).toBe(true);
  expect(lines.filter(l=>/^\d+\t\+\d+\t/.test(l))).toHaveLength(60);
});
