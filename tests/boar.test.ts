import { expect, it, vi } from 'vitest';
import { getHeightfield } from '../shared/terrain';
import { sanitizeInput, spawnState, staminaAt, stepMovement } from '../shared/movement';
import { startTestServer } from './helpers';

const hf = getHeightfield();
const origin = () => spawnState(hf, -74, 60.51);
const key = { seq: 1, shift: true, mx: 1, mz: 0, camYaw: 0, jump: false, up: false, down: false, fly: false };
const params = { tick: 1, runSpeed: 6, canFly: true };

it('one shift edge spends once, travels 3.6 m and recovers on the simulation clock', () => {
  let s = origin();
  for (let tick = 1; tick <= 60; tick++) {
    s = stepMovement(s, { ...key, mx: tick === 1 ? 1 : 0 }, { ...params, tick }, hf);
    const duplicate = stepMovement(s, { ...key, mx: 0 }, { ...params, tick }, hf);
    expect(duplicate.x).toBe(s.x);
  }
  expect(s.x).toBeCloseTo(-70.4);
  expect(s.dodge?.start).toBe(1);
  expect(staminaAt(s, 31)).toBe(65);
  expect(staminaAt(s, 61)).toBeCloseTo(78.5);
  expect(staminaAt(s, 200)).toBe(100);
  expect(sanitizeInput({ ...key, shift: 'true' })?.shift).toBe(false);
});

it('rejects control effects, repeated taps, exhaustion, air and landing with shift held', () => {
  for (const mod of [{ rooted: true }, { bound: true }]) {
    expect(stepMovement(origin(), key, { ...params, ...mod }, hf).dodge).toBeUndefined();
  }
  let s = origin();
  for (const tick of [1, 10, 25, 49]) {
    s = stepMovement(s, { ...key, shift: false }, { ...params, tick: tick - 1 }, hf);
    s = stepMovement(s, key, { ...params, tick }, hf);
    expect(s.dodge?.start).toBe(tick < 25 ? 1 : 25);
  }
  const air = { ...origin(), grounded: false, flying: true };
  const landed = stepMovement(air, { ...key, down: true, fly: true }, params, hf);
  expect(landed.flying).toBe(false);
  expect(stepMovement(landed, key, params, hf).dodge).toBeUndefined();
  expect(stepMovement({ ...air, flying: false }, key, params, hf).dodge).toBeUndefined();
});

it.each(['lang_tieu', 'thien_co'])('%s sidesteps a locked charge into the real rock twice', async sect => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { w } = await env.join('ThuDa', sect);
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    const m = world.monsters.spawnAt('da_tru', 3, -69, 60.51)!;
    const emit = vi.spyOn(world.combat, 'emit');
    for (let i = 0; i < 2; i++) {
      p.state = origin();
      m.moveTo(-69, 60.51);
      m.statuses = [];
      m.specialReadyTick = world.tick;
      m.addThreat(p.id, 1);
      m.state = 'chase';
      world.step();
      const pending = m.pendingSpecial!;
      expect(pending.yaw).toBeCloseTo(-Math.PI / 2);
      expect(emit).toHaveBeenCalledWith(expect.objectContaining({ k: 'tg', sh: 'line', w: 2, r: 9 }), expect.anything());
      const msg = { ...key, t: 'input', seq: i + 1, mx: 0, mz: 1 };
      world['handleMessage'](p, msg);
      world['handleMessage'](p, msg);
      expect(p.inputs).toHaveLength(1);
      while (world.tick < pending.atTick + 16) world.step();
      expect(p.hp).toBe(p.maxHp);
      expect(p.state.z).toBeCloseTo(56.91);
      expect(m.x).toBeGreaterThan(-76.65);
      expect(m.x).toBeLessThan(-76.35);
      expect(m.statuses.some(s => s.type === 'stun')).toBe(true);
      expect(m.charge).toBeNull();
    }
    expect(emit.mock.calls.filter(([ev]) => ev.k === 'charge' && ev.result === 'stun')).toHaveLength(2);
  } finally { await env.close(); }
});

it('sweeps only at contact, once per target and per charge, with a four tick perfect window', async () => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { w } = await env.join('ThuNe');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    const m = world.monsters.spawnAt('da_tru', 1, -74, 60.51)!;
    const strike = vi.spyOn(world.combat, 'strike').mockReturnValue(1);
    const emit = vi.spyOn(world.combat, 'emit');
    for (const age of [0, 3, 4, -1]) {
      m.charge = { yaw: 0, remaining: 9, touched: new Set() };
      p.state = stepMovement(origin(), key, { ...params, tick: world.tick - age }, hf);
      strike.mockClear();
      emit.mockClear();
      for (let i = 0; i < 4; i++) world.combat.sweepCharge(m, 0.15);
      const perfect = age === 0 || age === 3;
      expect(strike).toHaveBeenCalledTimes(perfect ? 0 : 1);
      expect(p.state.dodge?.stamina).toBe(perfect ? 80 : 65);
      expect(emit).toHaveBeenCalledTimes(1);
    }
    m.charge = { yaw: 0, remaining: 9, touched: new Set() };
    p.state = stepMovement(spawnState(hf, -70, 60.51), key, { ...params, tick: world.tick }, hf);
    world.combat.sweepCharge(m, 0.15);
    expect(m.charge.touched.size).toBe(0);
    expect(p.state.dodge?.stamina).toBe(65);
  } finally { await env.close(); }
});

it.each(['hit', 'perfect', 'miss', 'interrupt'])('full windup and sweep: %s', async outcome => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { w } = await env.join('ThuHuc');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    p.state = spawnState(hf, -64, 64);
    const m = world.monsters.spawnAt('da_tru', 1, -64, 59)!;
    world.combat['rng'] = () => 0.1;
    const emit = vi.spyOn(world.combat, 'emit');
    m.addThreat(p.id, 1);
    m.state = 'chase';
    world.step();
    const at = m.pendingSpecial!.atTick;
    if (outcome === 'interrupt') {
      world.combat.addStatus(m, m, { id: 'test', damageType: 'physical' }, 'root', 3, { name: 'root' });
    }
    while (world.tick < at + 16) {
      // World movement runs before the eighth sweep segment reaches the original position.
      if (outcome === 'perfect' && world.tick === at + 7) world['handleMessage'](p, { t: 'input', ...key });
      if (outcome === 'miss' && world.tick < at) {
        world['handleMessage'](p, { t: 'input', ...key, shift: false, seq: world.tick });
      }
      world.step();
    }
    const events = emit.mock.calls.map(([ev]) => ev);
    expect(events.filter(e => e.k === 'charge').map(e => e.result)).toEqual(outcome === 'interrupt' ? [] : [outcome]);
    expect(events.some(e => e.k === 'tgx')).toBe(outcome === 'interrupt');
    expect(p.hp < p.maxHp).toBe(outcome === 'hit');
    if (outcome === 'perfect') expect(p.state.dodge?.stamina).toBe(80);
    expect(m.charge).toBeNull();
  } finally { await env.close(); }
});

it('WebSocket ignores forged stamina, duplicate input and repeated shift', async () => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { c } = await env.join('ThuMang');
    await c.dev('tp -74 60.51');
    for (const seq of [1, 1, 2]) c.send({ t: 'input', ...key, seq, stamina: 999 });
    const snap = await c.snap(m => m.ack === 2 && !!m.you.dodge && m.tick >= m.you.dodge.start + 6);
    expect(snap.you.dodge?.stamina).toBe(65);
    expect(snap.you.x).toBeCloseTo(-70.4);
  } finally { await env.close(); }
});
