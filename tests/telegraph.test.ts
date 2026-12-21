import { describe, expect, it } from 'vitest';
import { getMonster } from '../shared/data/monsters';
import { TG_WINDUP, inTelegraph, telegraphWindup } from '../shared/telegraph';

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
