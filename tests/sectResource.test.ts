import fc from 'fast-check';
import { it, expect } from 'vitest';
import { SECTS } from '../shared/data/sects';
import { SectResourceSystem } from '../server/sectResource';
import type { PlayerSession } from '../server/player';
import { startTestServer } from './helpers';

const system = new SectResourceSystem();
const sectGen = fc.constantFrom(...SECTS);
it('3 clamps generation and decays only outside combat', () => {
  fc.assert(fc.property(sectGen, fc.array(fc.nat(100)), (sect, steps) => {
    const p = { sect, record: { sectRes: 0 }, lastCombatTick: 0 } as PlayerSession;
    let expected = 0;
    for (const n of steps) {
      system.add(p, n);
      expected = Math.min(sect.resource.max, expected + n);
      system.update(1, [p], 1);
      expect(p.record.sectRes).toBe(expected);
      system.update(1, [p], 10000);
      expected = Math.max(0, expected - sect.resource.decayPerSecOutOfCombat);
      expect(p.record.sectRes).toBe(expected);
    }
  }));
});

it('4 rejects insufficient funds without partial spending', () => {
  fc.assert(fc.property(sectGen, fc.nat(100), fc.nat(100), (sect, n, cost) => {
    const value = Math.min(n, sect.resource.max);
    const p = { sect, record: { sectRes: value } } as PlayerSession;
    expect(system.trySpend(p, cost)).toBe(value >= cost);
    expect(p.record.sectRes).toBe(value >= cost ? value - cost : value);
  }));
});

it('10 restores only the remaining resource after offline decay', () => {
  fc.assert(fc.property(sectGen, fc.nat(100), fc.nat(60), (sect, saved, seconds) => {
    const p = { sect, record: { sectRes: saved, sectResAt: 1000 } } as PlayerSession;
    system.restore(p, 1000 + seconds * 1000);
    expect(p.record.sectRes).toBeCloseTo(Math.max(0, Math.min(saved, sect.resource.max) -
      seconds * sect.resource.decayPerSecOutOfCombat));
  }));
});

it('sends the resource, rejects a missing cost and applies the paid shield once', async () => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { c, w } = await env.join('Thiết Giáp', 'huyen_nham');
    await c.dev('level 20');
    const p = env.server.world.sessions.get(w.selfId)!;
    const skill = { t: 'skill', sk: 'hn_thiet_bo', d: null } as const;
    expect(w.skillTexts?.hn_thiet_bo).toContain('40 Phật Lực');
    c.send(skill);
    await c.waitFor('notice', n => n.text.includes('Không đủ Phật Lực.'));
    expect(p.cooldowns.has(skill.sk)).toBe(false);
    p.lastCombatTick = env.server.world.tick;
    system.add(p, 60);
    c.send(skill);
    const snap = await c.snap(m => m.me.st.some(s => s.type === 'shield'));
    expect(snap.me.resource).toEqual({ name: 'Phật Lực', value: 20, max: 100 });
  } finally { await env.close(); }
});
