import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { combatSample } from '../server/balanceCombat';
import { COMBAT_TARGETS, DPS_BALANCE_TOLERANCE } from '../shared/balance';
import { MONSTERS } from '../shared/data/monsters';

const normal = MONSTERS.filter(m=>!m.boss);
const cases = COMBAT_TARGETS.flatMap(t=>normal.map(m=>({t,m})));
const sample = ({t,m}:typeof cases[number],seed:number)=>combatSample(t.level,m,seed,384);

it('Property 44: all ordinary monsters and all sects meet the hit budgets',()=>{
  expect(COMBAT_TARGETS.map(t=>t.level)).toEqual([10,20,30,40,50,60,70]);
  const check = (entry:typeof cases[number],seed:number)=>{
    const {t,m} = entry;
    for (const r of sample(entry,seed)) {
      const label = [t.level,m.id,r.sect.id].join('/');
      const survival = r.sect.role==='tank' ? t.tank : t.survive;
      expect(r.kill,label).toBeGreaterThanOrEqual(t.kill[0]);
      expect(r.kill,label).toBeLessThanOrEqual(t.kill[1]);
      expect(r.survive,label).toBeGreaterThanOrEqual(survival[0]);
      expect(r.survive,label).toBeLessThanOrEqual(survival[1]);
    }
  };
  for (const entry of cases) check(entry,entry.t.level);
  fc.assert(fc.property(fc.constantFrom(...cases),fc.integer(),check),PBT_PARAMS);
});

it('Property 45: sustained basic DPS stays within 25% of the six-sect mean',()=>{
  const check = (entry:typeof cases[number],seed:number)=>{
    const rows = sample(entry,seed);
    expect(rows).toHaveLength(6);
    const mean = rows.reduce((n,r)=>n+r.dps,0)/6;
    for (const r of rows) {
      const label = [entry.t.level,entry.m.id,r.sect.id].join('/');
      expect(Math.abs(r.dps/mean-1),label).toBeLessThanOrEqual(DPS_BALANCE_TOLERANCE);
    }
  };
  for (const entry of cases) check(entry,entry.t.level);
  fc.assert(fc.property(fc.constantFrom(...cases),fc.integer(),check),PBT_PARAMS);
});
