import { expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { bossFixture } from './bossFixture';

it('Properties 63, 64, 65: one live boss, restore, timeout and terminal states', async () => {
  const {env,world,bosses,p,def,spawn} = await bossFixture();
  let day = 0;
  try {
    fc.assert(fc.property(fc.integer({min:0,max:1799999}),fc.boolean(),(delay,killed) => {
      const at = Date.UTC(2026,0,++day,5);
      const first = spawn(at);
      expect(spawn(at+1)).toBe(first);
      world.monsters.removeTemporary(first.monster);
      bosses.active.clear();
      bosses.restoreAfterRestart(at+delay);
      const m = bosses.active.get(def.id)!.monster;
      expect(m.alive).toBe(true);
      expect(m.hp).toBe(m.maxHp);
      bosses.update(at+1799999);
      expect(bosses.active.size).toBe(1);
      if (killed) bosses.onBossKilled(m,at+1799999);
      else {
        bosses.addContribution(def.id,p.id,'dmg',m.maxHp);
        bosses.update(at+1800000);
      }
      expect(p.record.bossRewards).toBeUndefined();
      expect(m.alive).toBe(false);
      bosses.restoreAfterRestart(at+delay);
      bosses.restoreAfterRestart(at+1800000);
      expect([...bosses.active.keys()]).toEqual(['liet_diem']);
      bosses.update(at+3600000);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});
