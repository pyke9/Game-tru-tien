import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { dailyList, dailyById, dailyReward } from '../shared/data/dailyQuests';
import { realmForLevel, expToNext } from '../shared/progression';
import { startTestServer } from './helpers';

it('Property 73: five unique same-realm objectives from level 10', () => {
  fc.assert(fc.property(fc.integer({min:1,max:60}),fc.nat(),fc.nat(),(level,id,day) => {
    const d = dailyList(level,id,day*60000);
    if (level<10) { expect(d).toBeUndefined(); return; }
    expect(new Set(d!.quests.map(q=>q.id)).size).toBe(5);
    for (const q of d!.quests) {
      expect(dailyById.get(q.id)?.realmId).toBe(realmForLevel(level).id);
      expect(q.progress).toBe(0);
      expect(q.done).toBe(false);
    }
  }),PBT_PARAMS);
});

it('Property 75: repeating an objective cannot pay twice', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const {w} = await env.join('DailyOnce');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    p.level = 60;
    fc.assert(fc.property(fc.integer({min:1,max:50}),fc.nat(),(n,id) => {
      p.record.daily = dailyList(60,id,world.daily.resetAt-86400000);
      const q = p.record.daily!.quests.find(q=>dailyById.get(q.id)!.goal.kind==='kill')!;
      const goal = dailyById.get(q.id)!.goal;
      if (goal.kind !== 'kill') throw new Error();
      for (let i=0;i<goal.count;i++) world.daily.onKill(p,goal.monsterId);
      expect(q.done).toBe(true);
      const before = p.record.gold;
      for (let i=0;i<n;i++) world.daily.onKill(p,goal.monsterId);
      expect(q.progress).toBe(goal.count);
      expect(p.record.gold).toBe(before);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Property 77: rewards use the level before XP is granted', () => {
  fc.assert(fc.property(fc.integer({min:10,max:60}),level => {
    expect(dailyReward(level)).toEqual({exp:Math.round(expToNext(level)*0.08),gold:50*level});
  }),PBT_PARAMS);
});
