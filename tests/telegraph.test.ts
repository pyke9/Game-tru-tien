import { describe, expect, it } from 'vitest';
import { getMonster } from '../shared/data/monsters';
import { TG_WINDUP, inTelegraph, telegraphWindup } from '../shared/telegraph';
import { RESOURCE_VIS_INTERVAL_MS, ResourceVisThrottle, resourceLevel } from '../shared/sectResourceVis';

describe('Telegraph geometry', () => {
  it('circle includes body radius and rejects points outside', () => {
    const tg = { shape: 'circle' as const, r: 5 };
    expect(inTelegraph(tg, 10, 20, 0, 15.5, 20, 0.5)).toBe(true);
    expect(inTelegraph(tg, 10, 20, 0, 15.51, 20, 0.5)).toBe(false);
  });

  it('cone follows yaw and expands its edge by body radius', () => {
    const tg = { shape: 'cone' as const, r: 8, angle: Math.PI / 2 };
    // yaw 0 faces +z
    expect(inTelegraph(tg, 0, 0, 0, 0, 7, 0.4)).toBe(true);
    expect(inTelegraph(tg, 0, 0, 0, 7, 0, 0.2)).toBe(false);
    // yaw PI/2 faces +x
    expect(inTelegraph(tg, 0, 0, Math.PI / 2, 7, 0, 0.4)).toBe(true);
  });

  it('line is a forward rectangle with body-radius padding', () => {
    const tg = { shape: 'line' as const, r: 10, width: 2 };
    expect(inTelegraph(tg, 0, 0, 0, 0.9, 9.8, 0.2)).toBe(true);
    expect(inTelegraph(tg, 0, 0, 0, 1.21, 5, 0.2)).toBe(false);
    expect(inTelegraph(tg, 0, 0, 0, 0, -0.3, 0.3)).toBe(true);
  });

  it('uses one second for normal monsters and 1.5 seconds for bosses by default', () => {
    const boss = getMonster('hac_phong_vuong')!;
    expect(boss.boss).toBe(true);
    expect(telegraphWindup(boss)).toBe(TG_WINDUP.boss);
    expect(TG_WINDUP.monster).toBe(1);
  });

  it('honors an explicit positive windup', () => {
    const boss = getMonster('hac_phong_vuong')!;
    expect(telegraphWindup({ ...boss, special: { ...boss.special!, windup: 2.25 } })).toBe(2.25);
  });
});

describe('Sect Resource visibility', () => {
  it('maps every value to the four specified levels', () => {
    expect(resourceLevel(0, 100)).toBe(0);
    expect(resourceLevel(0.01, 100)).toBe(1);
    expect(resourceLevel(49.99, 100)).toBe(1);
    expect(resourceLevel(50, 100)).toBe(2);
    expect(resourceLevel(99.99, 100)).toBe(2);
    expect(resourceLevel(100, 100)).toBe(3);
    expect(resourceLevel(150, 100)).toBe(3);
    expect(resourceLevel(10, 0)).toBe(0);
    expect(resourceLevel(Number.NaN, 100)).toBe(0);
  });

  it('always returns a valid level over a broad deterministic domain', () => {
    for (let i = 0; i < 200; i++) {
      const max = 1 + ((i * 7919) % 10_000);
      const value = ((i * 104729) % 20_000) - 2_000;
      expect([0, 1, 2, 3]).toContain(resourceLevel(value, max));
    }
  });

  it('sends changes at most twice per second and flushes only the latest level', () => {
    const throttle = new ResourceVisThrottle();
    expect(throttle.update(7, 0, 1_000)).toBe(0);
    expect(throttle.update(7, 1, 1_100)).toBeNull();
    expect(throttle.update(7, 2, 1_200)).toBeNull();
    expect(throttle.flush(1_499)).toEqual([]);
    expect(throttle.flush(1_000 + RESOURCE_VIS_INTERVAL_MS)).toEqual([[7, 2]]);
    expect(throttle.update(7, 3, 1_700)).toBeNull();
    expect(throttle.update(7, 2, 1_800)).toBeNull();
    expect(throttle.flush(2_000)).toEqual([]);
  });

  it('throttles each player independently', () => {
    const throttle = new ResourceVisThrottle();
    expect(throttle.update(1, 0, 0)).toBe(0);
    expect(throttle.update(2, 1, 0)).toBe(1);
    throttle.update(1, 3, 100);
    throttle.update(2, 2, 400);
    expect(throttle.flush(500)).toEqual([[1, 3], [2, 2]]);
  });
});
