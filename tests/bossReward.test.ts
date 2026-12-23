import { expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { bossFixture } from './bossFixture';
import { eligibility, rewardTier } from '../server/boss';
import { LootSystem } from '../server/loot';
import { secToTicks } from '../server/units';
import { dropChance, goldRange } from '../shared/data/loot';
import { SUMMONS } from '../shared/data/summons';
import { realmForLevel } from '../shared/progression';

it('Property 68: rank, level and exact contribution cutoffs', () => {
  fc.assert(fc.property(fc.integer({min:1,max:60}),fc.constantFrom(15,30,45,60),
    fc.integer({min:49,max:51}),fc.integer({min:1,max:25}), (level,boss,points,rank) => {
      expect(rewardTier(rank)).toBe(rank<4 ? 0 : rank<11 ? 1 : 2);
      expect(eligibility(level,boss,points,10000)).toBe(
        points<50 || level<realmForLevel(boss).minLevel ? 'none' : level-boss>10 ? 'gold' : 'full');
    }),PBT_PARAMS);
});

it('Property 69: private drops use shared rates and expire even for the owner', async () => {
  const {env,p,world,def} = await bossFixture();
  try {
    const {w} = await env.join('OtherTest');
    const other = world.sessions.get(w.selfId)!;
    Object.assign(other.state,def.spawn);
    fc.assert(fc.property(fc.integer({min:0,max:999}),fc.integer({min:0,max:2}), (r,tier) => {
      const roll = r/1000;
      const loot = new LootSystem(world.items,()=>roll);
      const table = def.rewardTiers[tier];
      const result = loot.reward(p,table,def.spawn,0,false);
      const [lo,hi] = goldRange(table);
      expect(result.gold).toBe(lo+Math.floor(roll*(hi-lo+1)));
      expect(result.items.length).toBe(table.drops.filter(e => roll<dropChance(e)).length);
      expect(loot.near(other)).toBeUndefined();
      for (const [id] of loot.near(p) ?? []) {
        expect(loot.tryPickup(other,id,secToTicks(100))).toBeTruthy();
      }
      loot.update(secToTicks(120));
      expect(loot.drops.size).toBe(0);
      expect(loot.reward(p,table,def.spawn,0,true).items).toEqual([]);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Property 70: only two awards between daily resets', async () => {
  const {env,p,bosses,spawn,def} = await bossFixture();
  let day = 0;
  try {
    fc.assert(fc.property(fc.integer({min:3,max:6}), n => {
      const reset = Date.UTC(2026,0,++day,22);
      for (let i=0;i<n;i++) {
        const at = reset+i*3600000;
        const {monster} = spawn(at);
        bosses.addContribution(def.id,p.id,'dmg',monster.maxHp);
        const before = p.record.gold;
        bosses.onBossKilled(monster,at+1);
        expect(p.record.gold>before).toBe(i<2);
        expect(p.record.bossRewards?.count).toBe(Math.min(2,i+1));
      }
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('sends schedule, nearby HP, separate awards on summon kill and single-use pickup', async () => {
  const {env,p,bosses,spawn,def,c,world} = await bossFixture();
  try {
    expect((await c.waitFor('bossSchedule')).entries).toHaveLength(4);
    const {w} = await env.join('SecondTest');
    const other = world.sessions.get(w.selfId)!;
    other.level = p.level;
    Object.assign(other.state,def.spawn);
    const {monster} = spawn(Date.now());
    bosses.addContribution(def.id,other.id,'dmg',monster.maxHp/10);
    await c.snap(s => s.boss?.id === def.id);
    const pet = world.summons.spawn(p,SUMMONS[0],30,1,world.tick)!;
    const ordinary = vi.spyOn(world.items, "dropLoot");
    const rewards = vi.spyOn(world.loot, "reward");
    world.combat.applyDamage(pet,monster,{amount:monster.maxHp*2,crit:false,miss:false},false);
    bosses.onBossKilled(monster,Date.now());
    expect(ordinary).not.toHaveBeenCalled();
    expect(rewards).toHaveBeenCalledTimes(2);
    expect(other.record.bossRewards?.count).toBe(1);
    expect(p.record.bossRewards?.count).toBe(1);
    const snap = await c.snap(s => !s.boss && !!s.gd?.length);
    const id = snap.gd![0][0];
    expect(world.loot.tryPickup(other,id,world.tick)).toBeTruthy();
    c.send({t:'pickup',id});
    await c.snap(s => s.tick>snap.tick && !s.gd?.some(d => d[0]===id));
    expect(world.loot.drops.has(id)).toBe(false);
    expect(world.loot.tryPickup(p,id,world.tick)).toBeTruthy();
  } finally { await env.close(); }
});
