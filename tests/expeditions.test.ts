import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {startTestServer,sleep,type TestEnv} from './helpers';
import {SIM_HZ} from '../shared/constants';
import {seal,sites} from '../shared/expeditions';
import type {PlayerSession} from '../server/player';

let env:TestEnv;
beforeEach(async()=>{env=await startTestServer({spawnMonsters:false});});
afterEach(async()=>{vi.restoreAllMocks();await env.close();});
async function join(name:string) {
  const {c,w}=await env.join(name);
  return {p:env.server.world.sessions.get(w.selfId)!,c};
}
function hit(p:PlayerSession) {
  const w=env.server.world;
  const m=[...w.monsters.monsters.values()][0];
  return w.combat.applyDamage(p,m,{amount:999999,miss:false,crit:false},false);
}
it('validates clue, weather, one-time rewards and private layout after reconnect',async()=>{
  const {p,c}=await join('ThanhAn'), {p:q}=await join('ThanhBinh');
  const w=env.server.world,s=w.expeditions;
  const start=p.record.gold;
  p.moveTo(...sites.chest);
  s.action(p,'chest');
  expect(p.record.gold).toBe(start);
  p.record.quests.done.push('lang_vuong');
  s.action(p,'chest');s.action(p,'chest');
  expect(p.record.gold).toBe(start+100);
  const climate=vi.spyOn(w.environment,'climate','get');
  climate.mockReturnValue(undefined);
  p.moveTo(...sites.gate);
  s.action(p,'mist');
  expect(s.view(p).run).toBeUndefined();
  p.moveTo(...sites.herb);s.action(p,'herb');
  expect(s.view(p).herb).toBeFalsy();
  climate.mockRestore();
  vi.spyOn(w.environment,'climate','get').mockReturnValue({...w.environment.climate!,kind:'rain'});
  s.action(p,'herb');p.moveTo(...s.view(p).merchant);s.action(p,'trade');
  expect(p.record.gold).toBe(start+200);
  p.moveTo(...sites.home);q.moveTo(...sites.home);
  s.action(p,'layout');
  expect(s.view(q).guests![0]).toEqual(s.view(p).hall);
  s.action(q,'layout');s.action(q,'layout');
  expect(s.view(p).layout).toBe(1);
  c.close();await sleep(150);
  const {p:r}=await join('ThanhAn');
  expect(s.view(r).layout).toBe(1);
  r.moveTo(...sites.chest);s.action(r,'chest');
  expect(r.record.gold).toBe(start+200);
});
it('locks floors behind dodge and interruption, cleans village after win, loss and timeout',async()=>{
  const {p}=await join('ThanhAn');
  const w=env.server.world,s=w.expeditions;
  p.moveTo(...sites.tower);
  s.action(p,'tower');hit(p);
  expect(s.view(p).floor).toBe(1);
  s.action(p,'tower');expect(hit(p)).toBe(0);
  p.moveTo(-105,-25);
  for(let i=0;i<9*SIM_HZ;i++) w.step();
  hit(p);
  expect(s.view(p).floor).toBe(2);
  p.moveTo(...sites.tower);s.action(p,'tower');expect(hit(p)).toBe(0);
  p.moveTo(...seal('tower','stop'));s.action(p,'stop');hit(p);
  expect(s.view(p).floor).toBe(3);
  for(const outcome of ['timeout','loss','win']) {
    p.moveTo(...sites.village);s.action(p,'village');
    expect(s.view(p).run).toBeDefined();
    if(outcome==='timeout') w.tick+=121*SIM_HZ;
    if(outcome==='loss') p.alive=false;
    if(outcome==='win') hit(p);
    s.update();
    p.alive=true;
    expect(w.monsters.monsters.size).toBe(0);
    expect(s.view(p).won.includes('village')).toBe(outcome==='win');
  }
});
it('shares dungeon with three volunteers, restores session, excludes outsiders and credits support',async()=>{
  const {p:a}=await join('MinhAn'),{p:b,c}=await join('MinhHa'),{p:d}=await join('MinhTu'),{p:o}=await join('MinhVu');
  const w=env.server.world,s=w.expeditions;
  for(const p of [b,d]) {w.party.invite(a,p.name);w.party.answer(p,a.id,true);}
  for(const p of [a,b,d]) {p.moveTo(...sites.tower);s.action(p,'dungeon');}
  expect(s.view(a).run?.tasks).toHaveLength(3);
  a.moveTo(...seal('dungeon','stop'));s.action(a,'stop');
  a.moveTo(...seal('dungeon','break'));s.action(a,'break');
  expect(s.view(a).run?.tasks).toHaveLength(2);
  c.close();await sleep(150);
  const {p:r}=await join('MinhHa');
  s.update();
  r.moveTo(...seal('dungeon','guard'));s.action(r,'guard');
  d.moveTo(...seal('dungeon','break'));s.action(d,'break');
  expect(hit(o)).toBe(0);
  hit(a);
  for(const p of [a,r,d]) expect(s.view(p).won).toContain('dungeon');
  expect(s.view(o).won).toEqual([]);
  expect(w.monsters.monsters.size).toBe(0);
});
it('counts the protector and attacker separately for guild and mentor challenges',async()=>{
  const {p:a}=await join('HoangAn'),{p:b}=await join('HoangTu');
  const w=env.server.world,s=w.expeditions;
  w.party.invite(a,b.name);w.party.answer(b,a.id,true);
  for(const k of ['pair','guild'] as const) {
    const pt=k==='pair'?sites.tower:sites.village;
    a.moveTo(pt[0],pt[1]);b.moveTo(pt[0],pt[1]);
    s.action(a,k);s.action(b,k);
    expect(s.view(a).run).toBeUndefined();
    if(k==='pair') a.level=2;
    else a.guild=b.guild=14;
    s.action(a,k);
    if(!s.view(a).run) s.action(b,k);
    expect(s.view(a).run?.mode).toBe(k);
    b.hp-=5;
    a.moveTo(...seal(k,'guard'));s.action(a,'guard');
    expect(b.hp).toBe(b.maxHp);
    expect(s.view(a).run?.points).toBe(1);
    hit(b);
    for(const p of [a,b]) expect(s.view(p).won).toContain(k);
  }
  a.guild=b.guild=null;
  a.moveTo(...sites.village);b.moveTo(...sites.village);
  s.action(a,'village');
  expect(s.view(a).run).toBeUndefined();
  s.action(b,'village');
  expect(s.view(a).run?.enemy).toBe(s.view(b).run?.enemy);
  expect(hit(a)).toBeGreaterThan(0);
  expect(s.view(a).won).toContain('village');
});
