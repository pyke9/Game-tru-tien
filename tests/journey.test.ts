import { afterEach, expect, it, vi } from 'vitest';
import { startTestServer, type TestEnv } from './helpers';
import { migrateRecord } from '../server/characterStore';
import { getHeightfield } from '../shared/terrain';
import { spawnState } from '../shared/movement';
import { ALTAR, MASTER, episodes, readJourney, type Stage } from '../shared/journey';
import { OPENING_QUEST_IDS, getQuest, questAvailability, QUESTS } from '../shared/data/quests';
import { SECTS } from '../shared/data/sects';
import { sectSkills } from '../shared/data/skills';
import { isHostile } from '../server/units';
import { SIM_HZ } from '../shared/constants';
import { findPath, type Pt } from '../shared/pathfinding';

let env: TestEnv | undefined;
afterEach(async()=>{ await env?.close(); env=undefined; });
const at = ({x,z}:{x:number;z:number}) => spawnState(getHeightfield(),x,z);
async function setup(sect='lang_tieu') {
  env = await startTestServer({spawnMonsters:false});
  const {c,w} = await env.join('DaoHuu',sect);
  const world = env.server.world;
  const p = world.sessions.get(w.selfId)!;
  const system = world.quests.journey;
  const j = p.record.journey!;
  const view = () => system.view(p)!;
  const mob = () => world.monsters.monsters.get(view().enemy!)!;
  let seq = 0;
  function input(extra:Record<string,unknown>) {
    world['handleMessage'](p,{t:'input',seq:++seq,mx:0,mz:0,camYaw:0,...extra});
    world.step();
  }
  function action(action:string, stage:Stage=j.stage) {
    world.tick += 5;
    world['handleMessage'](p,{t:'journey',stage,action});
  }
  const travel = () => { p.state = at(episodes[j.stage][2]); };
  world.combat['rng'] = () => 0.2;
  return {c,world,p,system,j,view,mob,input,action,travel};
}

it('preserves all nine legacy IDs and partial logs without awarding or relocking level 13',()=>{
  const keys = Object.keys(OPENING_QUEST_IDS);
  expect(keys).toHaveLength(9);
  for (const [i,id] of keys.entries()) {
    expect(getQuest(id)).toBeDefined();
    const quests = { active:{[id]:[i%3]}, done:keys.slice(0,i) };
    const record = migrateRecord({name:'Legacy',level:10,gold:31,quests});
    expect(record.quests).toEqual(quests);
    expect(record.gold).toBe(31);
    expect(record.journey).toBeUndefined();
  }
  const old = migrateRecord({name:'Old',level:13,quests:{done:keys,active:{}}});
  expect(questAvailability(QUESTS.find(q=>q.requires==='lang_vuong')!,old.quests,13)).toBeNull();
  expect(readJourney({stage:'boar',relic:'storm',seal:99})).toEqual({stage:'boar'});
});

it('rejects wrong place, replay, out of order, skip rewards and remote choice',async()=>{
  const {action,travel,p,j,view,world} = await setup();
  p.state = at(ALTAR);
  action('start');
  expect(j.stage).toBe('alarm');
  travel();
  action('start','defend');
  action('pause');
  action('start');
  action('storm');
  expect(j).toMatchObject({stage:'alarm',paused:true});
  expect(j.relic).toBeUndefined();
  action('resume');
  action('start');
  action('start','alarm');
  expect(view().trial).toBeUndefined();
  expect(j.stage).toBe('boar');
  expect(world.monsters.monsters.size).toBe(0);
  expect(p.record.quests.done).toHaveLength(0);
});

it('sends private warnings only to the participant and restores a partial seal after leaving',async()=>{
  const {world,p,j,travel,c,action} = await setup();
  const other = await env!.join('NguoiXem');
  j.stage='boar';
  travel();
  world.sessions.get(other.w.selfId)!.state = at(p.state);
  c.send({t:'journey',stage:'boar',action:'start'});
  const snap = await c.waitFor('snap',s=>!!s.me.journey?.enemy && s.ev.some(e=>e.k==='tg'));
  const enemy=snap.me.journey!.enemy!;
  const remote = await other.c.waitFor('snap',s=>s.tick===snap.tick);
  expect(remote.ms.some(row=>row[0]===enemy)).toBe(false);
  expect(remote.ev.some(e=>'s' in e && e.s===enemy)).toBe(false);
  action('cancel');
  j.stage='seal';travel();
  action('sky');
  c.close();
  const next=await env!.join('DaoHuu');
  const restored=world.sessions.get(next.w.selfId)!;
  expect(restored.record.journey).toMatchObject({stage:'seal',seal:1});
  expect(world.monsters.monsters.size).toBe(0);
});

it('legacy characters can select and retry the altar without overwriting the original stage',async()=>{
  const {world,p,c} = await setup();
  p.level=20;
  p.record.quests.active.nhap_mon=[1];
  delete p.record.journey;
  c.close();
  const next=await env!.join('DaoHuu');
  const old=world.sessions.get(next.w.selfId)!;
  expect(old.record.quests.active.nhap_mon).toEqual([1]);
  expect(old.record.journey).toMatchObject({stage:'alarm',paused:true});
  old.state=at(ALTAR);
  for (const a of ['resume','altar','ascend','cancel','story']) {
    world.tick+=5;
    world.quests.journey.action(old,'alarm',a);
    if (a==='ascend') expect(world.quests.journey.view(old)?.trial).toBe('lightning');
  }
  expect(old.record.journey?.stage).toBe('alarm');
  expect(old.record.quests.active.nhap_mon).toEqual([1]);
  world['handleMessage'](old,{t:'input',seq:1,mx:0,mz:0,camYaw:0,fly:true});
  world.step();
  expect(old.state.flying).toBe(true);
});

it('real charge, lateral Shift, defense, two waves, personal enemies and no farming credit',async()=>{
  const {world,p,travel,action,input,j,view,mob} = await setup();
  const other = world.sessions.get((await env!.join('NguoiKhac')).w.selfId)!;
  travel(); action('start');
  travel(); other.state = at(p.state);
  action('start');
  const boar = mob();
  expect(isHostile(other,boar)).toBe(false);
  expect(world.combat.strike(other,boar,10,'physical')).toBe(0);
  world.step();
  expect(boar.pendingSpecial).not.toBeNull();
  input({shift:true,mx:1});
  for(let n=0;n<60;n++) input({});
  expect(j.stage).toBe('choice');
  expect(other.hp).toBe(other.maxHp);
  travel(); action('gate');
  action('rescue','choice');
  expect(j.branch).toBe('gate');
  action('start');
  const before = p.record.exp;
  world.combat.kill(p,mob());
  expect(view().wave).toBe(2);
  world.combat.kill(p,mob());
  expect(j.stage).toBe('chief');
  expect(p.record.exp).toBe(before);
  expect(world.monsters.monsters.size).toBe(0);
});

it('failed defense cleans up, death offers local retry and departure clears the encounter',async()=>{
  const {world,p,travel,action,j,view,mob} = await setup();
  j.stage='gate'; travel(); action('start');
  for (let i=0;i<5;i++) {
    world.tick+=6*SIM_HZ;
    world.quests.journey.update(p);
  }
  expect(view().trial).toBeUndefined();
  expect(world.monsters.monsters.size).toBe(0);
  action('start');
  world.combat.kill(mob(),p);
  world.tick+=30*SIM_HZ;
  world['handleMessage'](p,{t:'respawn'});
  expect(p.alive).toBe(true);
  expect(p.state.x).toBe(episodes.gate[2].x);
  action('start');
  expect(view().trial).toBe('gate');
  p.state = at(MASTER);
  world.step();
  expect(world.monsters.monsters.size).toBe(0);
});

it('flight is bounded, expires, survives no logout and can reach the seal by movement inputs',async()=>{
  const {world,p,travel,action,input,j,view,c} = await setup();
  j.stage='mentor'; travel();
  input({fly:true});
  expect(p.state.flying).toBe(false);
  action('start');
  input({fly:true,up:true});
  expect(p.state.flying).toBe(true);
  world.tick = view().until!;
  world.step();
  expect(p.state).toMatchObject({...MASTER,flying:false});
  action('start');
  const goal = episodes.seal[2];
  for(let i=0;i<300 && j.stage==='mentor';i++) input({
    fly:true,mz:1,camYaw:Math.atan2(p.state.x-goal.x,p.state.z-goal.z),up:i<50,
  });
  expect(j.stage).toBe('seal');
  expect(p.state).toMatchObject({...goal,flying:false});
  input({fly:true});
  expect(p.state.flying).toBe(false);
  j.stage='mentor'; travel(); action('start');
  input({fly:true,up:true});
  c.close();
  const next = await env!.join('DaoHuu');
  const restored = world.sessions.get(next.w.selfId)!;
  expect(restored.state).toMatchObject({...MASTER,flying:false});
  expect(world.quests.journey.view(restored)?.trial).toBeUndefined();
  expect(restored.record.journey?.stage).toBe('mentor');
});

it.each(['friend','elder'] as const)('seal order, branching consequence %s, two fragments and reconnect',async path=>{
  const {world,p,j,travel,action,mob,c} = await setup();
  j.stage='seal'; travel();
  action('sky'); action('human');
  expect(j.seal).toBe(0);
  action('sky'); action('earth'); action('human');
  expect(j.relic).toBe('ember');
  action('storm');
  expect(j.relic).toBe('ember');
  action('start');
  world.combat.kill(p,mob());
  world.combat.kill(p,mob());
  travel(); action(path);
  action(path==='friend'?'elder':'friend','fox');
  expect(j.fox).toBe(path);
  c.close();
  const next = await env!.join('DaoHuu');
  const restored = world.sessions.get(next.w.selfId)!;
  const state = restored.record.journey!;
  expect(state).toMatchObject({stage:path,fox:path});
  for (const stage of [path,'scroll'] as const) {
    restored.state=at(episodes[stage][2]);
    world.tick+=5;
    world.quests.journey.action(restored,stage,'start');
  }
  expect(state.stage).toBe('done');
  world.tick+=5;
  world.quests.journey.action(restored,'done','storm');
  expect(state.relic).toBe('storm');
});

it('relic effects are reversible without Dao or points and storm is limited to three nearby monsters',async()=>{
  const {world,p,action,j} = await setup();
  j.stage='done';
  p.state=at(ALTAR);
  const target = world.monsters.spawnAt('thach_khoi',12,ALTAR.x,ALTAR.z+1)!;
  const foes = Array.from({length:4},()=>world.monsters.spawnAt('da_tru',12,ALTAR.x+2,ALTAR.z)!);
  const budget = p.record.skillPoints;
  for(const relic of ['ember','jade','storm','off']) {
    action(relic);
    const strike=vi.spyOn(world.combat,'strike');
    world.tick+=5*SIM_HZ;
    expect(world.combat.useSkill(p,'lt_luu_van',target.id)).toBeNull();
    expect(strike.mock.calls.length).toBe(relic==='ember'?4:relic==='storm'?6:3);
    if(relic==='jade') expect(p.statuses.some(s=>s.key==='jade_relic:shield')).toBe(true);
    strike.mockRestore();
  }
  expect(foes.filter(m=>m.hp<m.maxHp)).toHaveLength(3);
  expect(p.record.skillPoints).toBe(budget);
  expect(p.record.dao).toBeFalsy();
  expect(j.relic).toBeUndefined();
  expect(p.statuses.some(s=>s.key==='jade_relic:shield')).toBe(false);
});

it('Trúc Cơ requires level 16, three warned bolts and demon, no repeated EXP or early flight',async()=>{
  const {world,p,j,action,view,mob,c,input} = await setup();
  j.stage='done';p.state=at(ALTAR);
  action('ascend');
  expect(view().trial).toBeUndefined();
  p.level=16; p.refreshStats(true);
  action('ascend');
  world.tick=view().bolt!.at-1; world.step();
  expect(view().trial).toBeUndefined();
  action('ascend');
  for(let i=0;i<3;i++){
    const bolt=view().bolt!;
    p.state=at({x:bolt.x+(i%2?-4:4),z:bolt.z});
    world.tick=bolt.at-1; world.step();
    expect(view().bolt).toBeUndefined();
    if(i<2) {world.tick+=2*SIM_HZ-1; world.step();}
  }
  expect(view().trial).toBe('demon');
  world.combat.kill(p,mob());
  expect(j.ascended).toBe(true);
  action('ascend');
  expect(view().trial).toBeUndefined();
  input({fly:true});
  expect(p.state.flying).toBe(false);
  const exp = p.record.exp;
  expect(exp).toBe(1000);
  c.close();
  const next = await env!.join('DaoHuu');
  const restored = world.sessions.get(next.w.selfId)!;
  world.quests.journey.action(restored,'done','ascend');
  expect(restored.record.exp).toBe(exp);
  expect(restored.record.journey?.ascended).toBe(true);
});

it.each([
  ['lang_tieu','rescue','friend'], ['thien_co','gate','elder'], ['huyen_nham','gate','friend'],
  ['bich_thuy','rescue','elder'], ['huyet_anh','gate','elder'], ['u_minh','rescue','friend'],
])('walks and flies from the plaza through both scrolls as %s',async (sect,branch,fox)=>{
  const {world,p,j,input,view,mob} = await setup(sect);
  p.state = at({x:8,z:0});
  const start = world.tick;
  const skill = sectSkills(sect).find(s=>s.slot===1)!;
  let path: Pt[] = [];
  let last = '';
  let lastAction = -100;
  const distance = (pt:Pt) => Math.hypot(p.state.x-pt.x,p.state.z-pt.z);
  const yaw = (pt:Pt) => Math.atan2(p.state.x-pt.x,p.state.z-pt.z);
  for(let frame=0; frame<10*60*SIM_HZ && j.stage!=='done' && p.alive; frame++) {
    const run=view().trial;
    const dest=episodes[j.stage][2];
    if (last!==j.stage) {
      path=[];
      last=j.stage;
    }
    if (run==='flight') {
      input({fly:true,up:!p.state.flying,mz:1,camYaw:yaw(episodes.seal[2])});
    } else if (run==='boar') {
      const m=mob();
      const dodge=(m.pendingSpecial?.atTick??0)-world.tick===15;
      input({shift:dodge,mx:dodge?1:0,camYaw:yaw(m)});
    } else if (run) {
      const m=mob();
      if(frame%6===0) {
        world.combat.setAuto(p,m.id);
        world.combat.useSkill(p,skill.id,m.id);
      }
      input({mz:distance(m)>2?1:0,camYaw:yaw(m)});
    } else if (distance(dest)>1.5) {
      if (!path.length) path=[...(findPath(getHeightfield(),p.state,dest)??[]),dest];
      while(path.length>1 && distance(path[0])<1) path.shift();
      input({mz:1,camYaw:yaw(path[0])});
    } else {
      if(frame-lastAction>6) {
        const action=j.stage==='choice'?branch:j.stage==='fox'?fox:j.stage==='seal'?['sky','earth','human'][j.seal??0]:'start';
        world['handleMessage'](p,{t:'journey',stage:j.stage,action});
        lastAction=frame;
      }
      input({});
    }
  }
  const time=Math.round((world.tick-start)/SIM_HZ);
  console.log('journey',sect,j.stage,time,'seconds',p.state.x,p.state.z,p.hp);
  expect(j).toMatchObject({stage:'done',branch,fox});
  expect(p.alive).toBe(true);
  expect(world.monsters.monsters.size).toBe(0);
});

it.each(SECTS.map(s=>s.id))('%s clears Nanh Chúa using only level 1 skills',async sect=>{
  const {world,p,j,travel,action,input,mob,view} = await setup(sect);
  j.stage='chief'; travel(); action('start');
  const enemy=mob();
  const skill=sectSkills(sect).find(s=>s.slot===1)!;
  expect(skill.unlockLevel).toBe(1);
  expect(enemy.elite).toBe(true);
  for(let i=0;i<1800 && p.alive && view().enemy;i++){
    const dx=p.state.x-enemy.x,dz=p.state.z-enemy.z;
    if(i%6===0) {
      world.combat.setAuto(p,enemy.id);
      world.combat.useSkill(p,skill.id,enemy.id);
    }
    input({mz:Math.hypot(dx,dz)>2?1:0,camYaw:Math.atan2(dx,dz)});
  }
  expect(p.alive).toBe(true);
  expect(j.stage).toBe('mentor');
});
