import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { startTestServer } from './helpers';
import { dailyList, dailyById } from '../shared/data/dailyQuests';
import { countItem, emptyBag } from '../shared/inventory';
import { secToTicks } from '../server/units';
import { KarmaSystem } from '../server/karma';
import { lastDailyReset } from '../shared/serverTime';

it('Property 74: daily list survives login and realm changes until 05:00', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const {w} = await env.join('StableDaily');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    const reset = lastDailyReset(Date.now());
    fc.assert(fc.property(fc.integer({min:0,max:86399999}),fc.integer({min:10,max:60}),(dt,lv) => {
      p.level = lv;
      delete p.record.daily;
      world.daily.ensureForPlayer(p,reset);
      const d = structuredClone(p.record.daily!);
      expect(d).toEqual(dailyList(lv,p.record.id,reset));
      d.quests.find(q => dailyById.get(q.id)!.goal.kind === 'kill')!.progress = 1;
      p.record.daily = structuredClone(d);
      p.level = 60;
      world.daily.ensureForPlayer(p,reset+dt);
      expect(p.record.daily).toEqual(d);
      world.daily.onServerReset(reset+86400000);
      expect(p.record.daily).toEqual(dailyList(60,p.record.id,reset+86400000));
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Property 76: ten-minute PvP window per character pair', () => {
  const end = secToTicks(600);
  fc.assert(fc.property(fc.nat(),fc.integer({min:1,max:end-1}),(start,dt) => {
    const k = new KarmaSystem();
    expect(k.record(1,2,start)).toBe(true);
    expect(k.record(1,2,start+dt)).toBe(false);
    expect(k.record(1,3,start+dt)).toBe(true);
    expect(k.record(1,2,start+end)).toBe(true);
  }),PBT_PARAMS);
});

it('Property 78: full stacks overflow only to an owner-visible drop at the player', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const p = world.sessions.get((await env.join('Overflow')).w.selfId)!;
    const other = world.sessions.get((await env.join('Observer')).w.selfId)!;
    Object.assign(other.state,p.state);
    fc.assert(fc.property(fc.integer({min:1,max:5}),fc.integer({min:0,max:4}),(n,free) => {
      world.loot.drops.clear();
      p.record.bag = emptyBag().fill({id:'pot_hp_1',n:20});
      p.record.bag[0] = {id:'mat_luyen_thach',n:50-free};
      world.grantItem(p,'mat_luyen_thach',n);
      const drops = world.loot.near(p) ?? [];
      expect(drops.length).toBe(Number(n>free));
      expect(world.loot.near(other)).toBeUndefined();
      if (n>free) expect(drops[0].slice(1,5)).toEqual([p.state.x,p.state.z,'mat_luyen_thach',n-free]);
      expect(countItem(p.record.bag,'mat_luyen_thach')).toBe(Math.min(50,50-free+n));
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('all four goals, innocent exclusion, war credit, one usable chest', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const {c,w} = await env.join('DailyHero');
    const p = world.sessions.get(w.selfId)!;
    const v = world.sessions.get((await env.join('DailyEnemy')).w.selfId)!;
    await c.dev('level 10');
    await c.snap(s => s.me.daily?.quests.length === 5);
    const d = p.record.daily!;
    d.quests = ['thach_khoi','hac_lang','mat_hac_mao','worldboss','pvp'].map(id =>
      ({id:'luyen_khi_'+id,progress:0,done:false}));
    world.daily.onPvpWin(p,v,world.tick);
    expect(d.quests[4].done).toBe(false);
    p.guild = 1;
    v.guild = 2;
    p.wars = [2];
    world.daily.onPvpWin(p,v,world.tick);
    for (const q of d.quests) {
      const g = dailyById.get(q.id)!.goal;
      if (g.kind==='kill') for (let i=0;i<g.count;i++) world.daily.onKill(p,g.monsterId);
      if (g.kind==='collect') world.daily.onCollect(p,g.itemId,g.count);
    }
    world.daily.onBossReward(p);
    world.daily.onBossReward(p);
    expect(d.chestClaimed).toBe(true);
    const bag = p.record.bag;
    expect(countItem(bag,'daily_luyen_khi')).toBe(1);
    const before = countItem(bag,'mat_luyen_thach');
    world.items.use(p,bag.findIndex(s => s?.id==='daily_luyen_khi'));
    expect(countItem(bag,'mat_luyen_thach')).toBe(before+1);
  } finally { await env.close(); }
});

it('SQLite restart keeps progress, active title and claimed achievements', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'vtl-daily-'));
  let env = await startTestServer({spawnMonsters:false,dataDir:dir,keepData:true});
  try {
    const {c,w} = await env.join('DailySave');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    await c.dev('level 16');
    const d = p.record.daily!;
    const g = d.quests.map(q=>dailyById.get(q.id)!.goal).find(g=>g.kind==='kill')!;
    if (g.kind !== 'kill') throw new Error();
    world.daily.onKill(p,g.monsterId);
    c.send({t:'title',id:'title_level_16'});
    const saved = await c.snap(s=>s.me.achievements?.title==='title_level_16');
    const gold = p.record.gold;
    await env.close();
    env = await startTestServer({spawnMonsters:false,dataDir:dir,keepData:true});
    const login = await env.login('test_1');
    login.c.send({t:'play',id:login.ok.chars[0].id});
    await login.c.waitFor('welcome');
    const loaded = await login.c.snap();
    expect(loaded.me.daily).toEqual(saved.me.daily);
    expect(loaded.me.achievements).toEqual(saved.me.achievements);
    expect((await login.c.waitFor('inv')).gold).toBe(gold);
  } finally {
    await env.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
