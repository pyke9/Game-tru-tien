import { it, expect } from 'vitest';
import fc from 'fast-check';
import { DeployableManager } from '../server/deployables';
import { getSkill } from '../shared/data/skills';
import { getSect } from '../shared/data/sects';
import { getHeightfield } from '../shared/terrain';
import type { PlayerSession } from '../server/player';
import { secToTicks, type Unit } from '../server/units';
import { zoneRing } from '../client/src/fx/deployableView';
import { startTestServer } from './helpers';

const skill = getSkill('tc_khon_tran')!;
const def = skill.effects.find(e => e.type === 'deploy')!;
const origin = { x: 0, z: 0 };
const owner = () => ({ id: 1, state: origin, kind: 'player', alive: true, sect: getSect('thien_co')! } as PlayerSession);

it('5 evicts the oldest zone and limits placement range', () => {
  fc.assert(fc.property(fc.nat(30), n => {
    const manager = new DeployableManager(), p = owner();
    for (let i = 0; i < n; i++) manager.place(p, { x: i, z: 0 }, def, skill, 0);
    const rows = manager.snapshot(origin, 200, 0);
    expect(rows.map(row => row[1])).toEqual(Array.from({length:n}, (_,i)=>Math.min(i,skill.range)).slice(-3));
  }));
});

it('6 applies each pulse only to eligible targets inside the radius until expiry', () => {
  fc.assert(fc.property(fc.array(fc.integer({min:-8,max:8})), xs => {
    const manager = new DeployableManager();
    manager.place(owner(), origin, def, skill, 0);
    const units = xs.map(x => ({alive:true, kind:'monster', pos:()=>({ x, y:0, z:0 })} as Unit));
    const hits: number[] = [];
    const pulse = (tick: number) => manager.update(tick, () => units, (_, u) => hits.push(u.pos().x));
    pulse(0);
    pulse(1);
    const inside = xs.filter(x => Math.abs(x) <= def.radius);
    expect(hits).toEqual(inside);
    pulse(secToTicks(def.tickSec));
    pulse(secToTicks(def.duration));
    expect(hits).toEqual([...inside,...inside]);
    expect(manager.snapshot(origin, 200, secToTicks(def.duration))).toEqual([]);
  }));
});

it('7 removes all zones on logout or death', () => {
  fc.assert(fc.property(fc.nat(10), fc.boolean(), (n, logout) => {
    const manager = new DeployableManager(), p = owner();
    for (let i = 0; i < n; i++) manager.place(p, origin, def, skill, 0);
    if (logout) manager.removeAllOf(p.id);
    else p.alive = false;
    manager.update(1, () => [], () => {});
    expect(manager.snapshot(origin, 200, 1)).toEqual([]);
  }));
});

it('8 renders the transmitted outer radius', () => {
  const hf = getHeightfield();
  fc.assert(fc.property(fc.integer({min:1,max:15}), radius => {
    const manager = new DeployableManager();
    manager.place(owner(), origin, {...def,radius}, skill, 0);
    const [row] = manager.snapshot(origin, 200, 0);
    expect(row[3]).toBe(radius);
    const ring = zoneRing(row, hf);
    const pos = ring.attributes.position;
    let outer = 0;
    for (let i = 0; i < pos.count; i++) outer = Math.max(outer, Math.hypot(pos.getX(i), pos.getZ(i)));
    expect(outer).toBeCloseTo(radius, 4);
    ring.dispose();
  }));
});

it('replicates a healing zone and spends only once for a group', async () => {
  const env = await startTestServer({ spawnMonsters:false });
  try {
    const { c, w } = await env.join('Thủy Tâm', 'bich_thuy');
    await c.dev('level 20');
    const { w: ally } = await env.join('Thanh Âm', 'bich_thuy');
    const world = env.server.world;
    const friend = world.sessions.get(ally.selfId)!;
    const p = world.sessions.get(w.selfId)!;
    p.lastCombatTick = world.tick;
    p.record.sectRes = 60;
    friend.state.x = p.state.x;
    friend.state.z = p.state.z;
    friend.hp = 1;
    c.send({t:'skill',sk:'bt_luu_thuy',d:null});
    const snap = await c.snap(m => !!m.dp?.length);
    expect(snap.dp![0][3]).toBe(10);
    expect(snap.me.resource?.value).toBe(20);
    expect(friend.hp).toBeGreaterThan(1);
  } finally { await env.close(); }
});
