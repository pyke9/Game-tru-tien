import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { ACHIEVEMENTS } from '../shared/data/achievements';
import { startTestServer } from './helpers';
import { emptyBag } from '../shared/inventory';

it('Property 79: achievement rewards and titles are granted exactly once', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const p = world.sessions.get((await env.join('AchOnce')).w.selfId)!;
    const sys = world.achievements;
    fc.assert(fc.property(fc.constantFrom(...ACHIEVEMENTS),fc.integer({min:1,max:5}),(def,n) => {
      delete p.record.achievements;
      p.record.bag = emptyBag();
      sys.check(p,def.group,def.threshold-1);
      expect(sys.view(p).earned).not.toContain(def.id);
      const gold = p.record.gold;
      sys.check(p,def.group,def.threshold);
      expect(p.record.gold).toBe(gold+(def.reward.gold ?? 0));
      sys.setTitle(p,def.titleId);
      expect(sys.view(p).title).toBe(def.titleId);
      const before = structuredClone(p.record);
      for (let i=0;i<n;i++) sys.check(p,def.group,def.threshold);
      expect(p.record).toEqual(before);
      expect(sys.view(p).earned.filter(id => id===def.id)).toHaveLength(1);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Property 80: login reconciliation uses level, worn equipment and guild once', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const p = world.sessions.get((await env.join('AchLoad')).w.selfId)!;
    fc.assert(fc.property(fc.integer({min:1,max:60}),fc.integer({min:0,max:10}),fc.boolean(),(level,enh,guild) => {
      delete p.record.achievements;
      p.level = level;
      p.guild = guild ? 42 : null;
      p.record.eq.head = 'head_1';
      p.record.enh.head = enh;
      p.record.bag = emptyBag();
      world.achievements.reconcileOnLoad(p);
      const expected = ACHIEVEMENTS.filter(d =>
        (d.group==='level' && level>=d.threshold) || (d.group==='guild' && guild) ||
        (d.group==='enhance' && enh>=d.threshold)).map(d=>d.id);
      expect(world.achievements.view(p).earned).toEqual(expected);
      const before = structuredClone(p.record);
      world.achievements.reconcileOnLoad(p);
      expect(p.record).toEqual(before);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('Properties 81, 82: title is cosmetic, unique, removable and requires an unlock', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const {c,w} = await env.join('TitleHero');
    const p = world.sessions.get(w.selfId)!;
    const sys = world.achievements;
    sys.check(p,'kills',5000);
    const stats = structuredClone(p.stats);
    fc.assert(fc.property(fc.array(fc.constantFrom(null,...ACHIEVEMENTS.map(d=>d.titleId)),{minLength:1,maxLength:8}),ids => {
      sys.setTitle(p,null);
      let active: string|null = null;
      for (const id of ids) {
        sys.setTitle(p,id);
        if (id===null || id.startsWith('title_kills_')) active = id;
        expect(sys.view(p).title).toBe(active);
        p.refreshStats(false);
        expect(p.stats).toEqual(stats);
      }
    }),PBT_PARAMS);
    const {c:viewer,w:vw} = await env.join('TitleViewer');
    const v = world.sessions.get(vw.selfId)!;
    Object.assign(v.state,p.state);
    c.send({t:'title',id:'title_kills_10'});
    const visible = await viewer.snap(s=>s.titles?.[p.id]==='title_kills_10');
    v.state.x += 205;
    await viewer.snap(s=>s.tick>visible.tick && !s.titles?.[p.id]);
    c.send({t:'title',id:null});
    await c.snap(s=>s.tick>visible.tick && s.me.achievements?.title===null);
  } finally { await env.close(); }
});
