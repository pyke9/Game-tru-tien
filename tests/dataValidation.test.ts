import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { GAME_DATA, validateData, type GameData } from '../shared/dataValidation';

it('production catalogs are valid, including signed positions and damage reductions',()=>{
  expect(validateData()).toEqual([]);
});

it('Property 104: every catalog rejects duplicate ids, broken links and invalid numbers',()=>{
  const catalogs = Object.keys(GAME_DATA).filter((key):key is Exclude<keyof GameData,'loot'> => key!=='loot');
  for (const name of catalogs) {
    const rows = GAME_DATA[name];
    expect(validateData({[name]:[...rows,rows[0]]})).toContainEqual(expect.stringContaining(name+' duplicate'));
  }
  const invalid = fc.oneof(fc.integer({min:-10000,max:-1}),fc.constantFrom(NaN,Infinity,-Infinity));
  fc.assert(fc.property(fc.nat(),invalid,(seed,bad)=>{
    const data = structuredClone(GAME_DATA);
    const missing = 'retired_'+seed;
    const boss = data.bosses[seed%data.bosses.length];
    const path = data.sects[seed%data.sects.length].daoPaths[seed%3];
    const goal = data.dailyQuests[seed%data.dailyQuests.length];
    const ach = data.achievements[seed%data.achievements.length];
    const pet = data.pets[seed%data.pets.length];
    const mutate = [
      ()=>{ path.skillIds[0] = missing; },
      ()=>{ boss.zoneId = missing; },
      ()=>{ boss.monsterId = missing; },
      ()=>{ boss.rewardTiers[0].drops[0].item = missing; },
      ()=>{ goal.goal = {kind:'collect',itemId:missing,count:1}; },
      ()=>{ goal.goal = {kind:'kill',monsterId:missing,count:1}; },
      ()=>{ ach.titleId = missing; },
      ()=>{ ach.reward.items = [{id:missing,n:1}]; },
      ()=>{ pet.support.cooldownSec = bad; },
      ()=>{ boss.rewardTiers[1].drops[0].chance = bad; },
      ()=>{ data.mounts[0].speedBonusPct = bad; },
      ()=>{ data.skills[0].mpCost = bad; },
      ()=>{ data.recipes[0].inputs[0].id = missing; },
      ()=>{ data.quests[0].rewards.items = [{id:missing,n:1}]; },
      ()=>{ path.id = data.sects[0].daoPaths.find(d=>d.id!==path.id)!.id; },
      ()=>{ boss.spawn.x = Infinity; },
    ];
    mutate[seed%mutate.length]();
    expect(validateData(data).length).toBeGreaterThan(0);
  }),PBT_PARAMS);
  expect(validateData()).toEqual([]);
});

it('reports multiple independent errors in one pass',()=>{
  const bosses = structuredClone(GAME_DATA.bosses);
  bosses[0].monsterId = 'gone';
  bosses[1].zoneId = 'lost';
  bosses[2].level = -1;
  expect(validateData({bosses})).toEqual(expect.arrayContaining([
    expect.stringContaining('monsters.gone'),expect.stringContaining('zones.lost'),
    expect.stringContaining('bosses.2.level'),
  ]));
});
