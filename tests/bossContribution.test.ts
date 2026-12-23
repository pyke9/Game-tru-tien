import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { bossFixture } from './bossFixture';
import { SUMMONS } from '../shared/data/summons';
import { secToTicks } from '../server/units';

it('Properties 66, 67: damage, tanking, effective healing and summon attribution', async () => {
  const {env,world,bosses,spawn,p,def} = await bossFixture();
  try {
    const enc = spawn(Date.now());
    const m = enc.monster;
    const pet = world.summons.spawn(p,SUMMONS[0],30,1,world.tick)!;
    p.state.x += 200;
    expect(bosses.snapshot(p)?.id).toBe(def.id);
    p.state.x += 1;
    expect(bosses.snapshot(p)).toBeUndefined();
    Object.assign(p.state,def.spawn);
    const amount = fc.integer({min:1,max:50});
    fc.assert(fc.property(amount,amount,amount,amount,(hit,taken,heal,missing) => {
      enc.contrib.clear();
      m.hp = m.maxHp;
      const dealt = world.combat.applyDamage(pet,m,{amount:hit,crit:false,miss:false},false);
      expect(dealt).toBe(hit);
      bosses.damage(m,p,taken);
      p.hp = p.maxHp-missing;
      world.combat.heal(p,p,heal,false,false);
      expect(enc.contrib.size).toBe(1);
      expect(bosses.snapshot(p)?.top).toEqual([[p.id,hit+taken/2+Math.min(missing,heal)]]);
      expect(enc.contrib.get(pet.id)).toBeUndefined();
      expect(bosses.active.has(def.id)).toBe(true);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Properties 71, 72: retain damage and points on leash, prune stale and distant players', async () => {
  const {env,world,bosses,spawn,p,def} = await bossFixture();
  try {
    const at = Date.now();
    const {monster:m,contrib} = spawn(at);
    fc.assert(fc.property(fc.integer({min:41,max:99}),fc.integer({min:0,max:secToTicks(61)}),
      fc.integer({min:99,max:101}), (distance,age,range) => {
        Object.assign(p.state,def.spawn);
        bosses.addContribution(def.id,p.id,'dmg',1);
        m.hp = m.maxHp-1;
        m.x += distance;
        bosses.update(at);
        expect(m.x).toBe(def.spawn.x);
        expect(m.hp).toBe(m.maxHp-1);
        expect(contrib.has(p.id)).toBe(true);
        p.state.x += range;
        contrib.get(p.id)!.lastTick = world.tick-age;
        bosses.update(at);
        expect(contrib.has(p.id)).toBe(range <= 100 && age < secToTicks(60));
        contrib.clear();
      }),PBT_PARAMS);
  } finally { await env.close(); }
});
