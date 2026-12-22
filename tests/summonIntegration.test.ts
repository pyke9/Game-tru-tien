import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getSummon } from '../shared/data/summons';
import { isMonsterId, isSummonId } from '../shared/protocol';
import { dist2, isHostile, secToTicks } from '../server/units';
import { startTestServer, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => { env = await startTestServer({spawnMonsters:false}); });
afterEach(async () => { await env.close(); });

it.each([
  ['u_minh','um_chieu_hon','hon_ma',6,20],
  ['huyet_anh','ha_phan_than','phan_than',50,12],
] as const)('casts %s and replicates a named, temporary ally', async (sect, skill, kind, cost, seconds) => {
  const {c,w} = await env.join('Vân Hải',sect);
  await c.dev('level 20');
  await c.dev('tp 0 60');
  const world = env.server.world, owner = world.sessions.get(w.selfId)!;
  owner.lastCombatTick = world.tick;
  owner.record.sectRes = cost;
  c.send({t:'skill',sk:skill,d:null});
  const snap = await c.snap(s=>s.ms.some(row=>row[9]?.ownerId===w.selfId));
  const row = snap.ms.find(r=>r[9]?.ownerId===w.selfId)!;
  expect(isSummonId(row[0])).toBe(true);
  expect(isMonsterId(row[0])).toBe(false);
  const s = world.summons.units.get(row[0])!;
  const def = getSummon(kind)!;
  expect(row[9]).toEqual({ownerId:w.selfId, summonId:kind, hostile:false, name:def.name+' của Vân Hải'});
  expect(snap.me.resource?.value).toBe(0);
  expect(s.maxHp).toBe(Math.round(owner.maxHp*def.statMul.hp));
  expect(s.level).toBe(owner.level);
  expect(s.expireAt-world.tick).toBeGreaterThan(secToTicks(seconds-1));
  s.moveTo(100,60);
  world.summons.update(world.tick,id=>world.getUnit(id));
  expect(dist2(s.pos(),owner.pos())).toBeLessThanOrEqual(30);
  world.summons.expire(s.expireAt);
  expect(world.getUnit(s.id)).toBeUndefined();
  await c.event(e=>e.k==='vanish' && e.d===s.id);
});

it('respects owner PvP, AOI, and gives no loot for killing a summon', async () => {
  const {c,w} = await env.join('Huyết Nguyệt','huyet_anh');
  const other = await env.join('Thanh Sơn','lang_tieu');
  const world = env.server.world;
  const owner = world.sessions.get(w.selfId)!, enemy = world.sessions.get(other.w.selfId)!;
  await c.dev('tp 0 60');
  const s = world.summons.spawn(owner,getSummon('phan_than')!,12,1,world.tick)!;
  expect(isHostile(s,owner)).toBe(false);
  expect(isHostile(s,enemy)).toBe(false);
  expect(world.combat.strike(s,enemy,100,'physical')).toBe(0);
  await other.c.dev('tp 0 62');
  expect(isHostile(s,enemy)).toBe(true);
  await other.c.snap(m=>m.ms.some(row=>row[0]===s.id && row[9]?.hostile===true));
  await other.c.dev('tp 0 300');
  await other.c.snap(m=>!m.ms.some(row=>row[0]===s.id));
  await other.c.dev('tp 0 62');
  const loot = vi.spyOn(world.items,'dropLoot');
  const xp = enemy.record.exp;
  world.combat.kill(enemy,s);
  expect(world.getUnit(s.id)).toBeUndefined();
  expect(loot).not.toHaveBeenCalled();
  expect(enemy.record.exp).toBe(xp);
  await c.event(e=>e.k==='die' && e.d===s.id);
});

it('retaliates for the owner, credits a monster kill, then disappears on owner death', async () => {
  const {c,w} = await env.join('U Linh','u_minh');
  await c.dev('tp 0 60');
  const world = env.server.world, p = world.sessions.get(w.selfId)!;
  const s = world.summons.spawn(p,getSummon('hon_ma')!,20,1,world.tick)!;
  const m = world.monsters.spawnAt('da_tru',1,2,60)!;
  p.lastAttacker = { id:m.id, tick:world.tick };
  world.summons.update(world.tick,id=>world.getUnit(id));
  expect(s.targetId).toBe(m.id);
  const loot = vi.spyOn(world.items,'dropLoot'), quest = vi.spyOn(world.quests,'onKill');
  const xp = p.record.exp;
  world.combat.kill(s,m);
  expect(p.record.exp).toBeGreaterThan(xp);
  expect(loot).toHaveBeenCalledWith('da_tru',p,[p]);
  expect(quest).toHaveBeenCalledWith(p,'da_tru');
  world.combat.kill(null,p);
  expect(world.summons.units.size).toBe(0);
});

it('limits active units and clears them when returning to character selection or disconnecting', async () => {
  const {c,w} = await env.join('Vân Bóng','huyet_anh');
  const {c:other,w:remote} = await env.join('Vân Sương','u_minh');
  const world = env.server.world;
  const a = world.sessions.get(w.selfId)!, b = world.sessions.get(remote.selfId)!;
  const first = world.summons.spawn(a,getSummon('phan_than')!,12,1,world.tick)!;
  const next = world.summons.spawn(a,getSummon('phan_than')!,12,1,world.tick)!;
  const ghost = world.summons.spawn(b,getSummon('hon_ma')!,20,1,world.tick)!;
  expect(world.getUnit(first.id)).toBeUndefined();
  expect(world.getUnit(next.id)).toBe(next);
  c.send({t:'leave'});
  await c.waitFor('chars');
  expect(world.getUnit(next.id)).toBeUndefined();
  expect(world.getUnit(ghost.id)).toBe(ghost);
  other.close();
  await vi.waitFor(() => expect(world.getUnit(ghost.id)).toBeUndefined());
});
