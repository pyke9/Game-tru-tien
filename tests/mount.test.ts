import { basicAttack } from '../shared/data/skills';
import { it, expect } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { skillPlayer } from './skillFixture';
import { startTestServer } from './helpers';
import { MountSystem } from '../server/mount';
import { secToTicks } from '../server/units';
import { Heightfield } from '../shared/terrain';
import { mountSpeed, MOUNTS } from '../shared/data/mounts';
import { spawnState, stepMovement } from '../shared/movement';
import { SIM_DT, FLY_SPEED } from '../shared/constants';

const dry = new Heightfield(4,1000,()=>10);
const wet = new Heightfield(4,1000,()=>0);
const id = 'van_ma';

it('Property 83: ownership, level, combat, flight, water, death, control and 1.5 second cast', () => {
  const {p} = skillPlayer(15,'lang_tieu');
  fc.assert(fc.property(fc.constantFrom('valid','level','combat','flight','water','dead','control','ownership','wait'),
    fc.integer({min:0,max:100}), (test,extra) => {
      const clock = {tick:500};
      const hf = test==='water'?wet:dry;
      const system = new MountSystem(clock,hf);
      system.dismount(p);
      p.level = test==='level'?9:10;
      p.record.mounts = test==='ownership'?[]:[id];
      p.state = spawnState(hf,60,60);
      p.state.flying = test==='flight';
      p.alive = test!=='dead';
      p.statuses = test==='control'?[{type:'stun'} as typeof p.statuses[number]]:[];
      p.remountAt = test==='wait'?501:0;
      p.lastCombatTick = clock.tick-secToTicks(6)+(test==='combat'?1:-extra);
      const result = system.requestMount(p,id);
      if (test!=='valid') {
        expect(result).toBeTruthy();
        expect(p.mounting).toBeNull();
        return;
      }
      expect(result).toBeUndefined();
      clock.tick += secToTicks(1.5)-1;
      system.update(p);
      expect(p.mount).toBeNull();
      clock.tick++;
      system.update(p);
      expect(p.mount).toBe(id);
    }),PBT_PARAMS);
});

it('Property 84: only ground movement receives the mount multiplier', () => {
  fc.assert(fc.property(fc.constantFrom(...MOUNTS),fc.integer({min:1,max:15}),fc.boolean(),(def,runSpeed,fly)=>{
    const s = spawnState(dry,60,60);
    const inp = {seq:1,mx:1,mz:0,camYaw:0,jump:false,up:false,down:false,fly};
    const moved = stepMovement(s,inp,{runSpeed,canFly:true,mountSpeed:mountSpeed(def.id)},dry);
    const factor = {common:1.4,rare:1.6,legendary:1.8}[def.rarity];
    expect(moved.x-s.x).toBeCloseTo(SIM_DT*(fly?FLY_SPEED:runSpeed*factor),6);
  }),PBT_PARAMS);
});

it('Property 85: immediate cancellation, only damage and control lock remount', () => {
  const {p} = skillPlayer(15,'lang_tieu');
  p.record.mounts = [id];
  p.state = spawnState(dry,60,60);
  fc.assert(fc.property(fc.constantFrom('damage','control','skill','water','flight','death'),fc.nat({max:10000}),(reason,tick)=>{
    const clock = {tick};
    const system = new MountSystem(clock,dry);
    p.remountAt = 0;
    system.dismount(p);
    p.mount = id;
    system.forceDismount(p,reason);
    expect(p.mount).toBeNull();
    const blocked = reason==='control'||reason==='damage';
    clock.tick += secToTicks(3)-1;
    expect(!!system.requestMount(p,id)).toBe(blocked);
    system.dismount(p);
    clock.tick++;
    expect(system.requestMount(p,id)).toBeUndefined();
    system.forceDismount(p,'skill');
    expect(p.mounting).toBeNull();
  }),PBT_PARAMS);
});

it('using a saddle, channel, nearby broadcast and combat dismount over WebSocket', async () => {
  const env = await startTestServer({spawnMonsters:false});
  try {
    const {w,c} = await env.join('MountHero');
    const viewer = await env.join('MountWatch');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    await c.dev('level 15');
    await c.dev('item mount_van_ma 1');
    const slot = p.record.bag.findIndex(i=>i?.id==='mount_van_ma');
    c.send({t:'use',slot});
    await c.snap(s=>!!s.me.mounts?.includes(id));
    c.send({t:'mount',id});
    const start = await c.snap(s=>s.me.mounting?.id===id);
    const seen = await viewer.c.snap(s=>s.companions?.[p.id]?.mount===id);
    expect(seen.tick).toBeGreaterThanOrEqual(start.me.mounting!.end);
    world.combat.applyDamage(null,p,{amount:1,crit:false,miss:false},false);
    expect(p.mount).toBeNull();
    expect(p.remountAt).toBe(world.tick+secToTicks(3));
    await viewer.c.snap(s=>s.tick>seen.tick && !s.companions?.[p.id]?.mount);
    p.mount = id;
    world.combat.addStatus(p,p,basicAttack(p.sect.id),'root',1,{name:'root'});
    expect(p.mount).toBeNull();
    expect(p.remountAt).toBe(world.tick+secToTicks(3));
    p.statuses = [];
    p.mount = id;
    p.state.flying = true;
    world.mounts.update(p);
    expect(p.mount).toBeNull();
    p.mount = id;
    p.state = spawnState(wet,60,60);
    new MountSystem(world,wet).update(p);
    expect(p.mount).toBeNull();
  } finally { await env.close(); }
},10000);
