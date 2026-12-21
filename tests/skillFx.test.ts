import { describe, expect, it } from 'vitest';
import { SKILLS } from '../shared/data/skills';
import { MAX_VOICES, pickVoiceToSteal, skillVolume } from '../client/src/audio/voices';
import { FX_BUDGET, allocateFx, fxAlpha } from '../client/src/fx/fxBudget';
import { decalColor, decalFill, decalVertices } from '../client/src/fx/groundDecal';
import { SKILL_FX } from '../client/src/fx/skillFx/defs';
import { PREDICTION_TIMEOUT, predictionOutcome } from '../client/src/fx/skillFx/prediction';
import { planTimeline } from '../client/src/fx/skillFx/timeline';
import { PHASE_LIMITS } from '../client/src/fx/skillFx/types';

describe('phased skill FX', () => {
  it('khai báo đủ kỹ năng hiện có và chiêu quái', () => {
    expect(SKILLS).toHaveLength(36);
    expect(SKILLS.filter((skill) => !SKILL_FX.has(skill.id))).toEqual([]);
    for (const id of ['mon_melee', 'mon_ranged', 'mon_special', 'mon:hac_phong_vuong:special']) {
      expect(SKILL_FX.has(id)).toBe(true);
    }
    for (const skill of SKILLS) {
      const def = SKILL_FX.get(skill.id)!;
      expect(def.phases.release?.layers.length).toBeGreaterThan(0);
      expect(def.phases.impact?.layers.length).toBeGreaterThan(0);
      expect(def.phases.release?.body).toContain(skill.id);
    }
  });

  it('nén release và travel để impact không trễ hit quá 150 ms', () => {
    const def = SKILL_FX.get('lt_phi_kiem')!;
    const line = planTimeline({
      def,
      castTime: 0,
      cast: false,
      castAt: null,
      predictedAt: 10,
      useAt: 10.04,
      hitAt: 10.08,
      distance: 18,
    });
    expect(line.windup?.[1]! - line.windup?.[0]!).toBeGreaterThanOrEqual(PHASE_LIMITS.windupInstant[0]);
    expect(line.impact).toBeLessThanOrEqual(10.08 + PHASE_LIMITS.travelMaxLate + 1e-9);
    expect(line.lingerEnd).toBeGreaterThan(line.impact);
  });

  it('prediction xác nhận, bị từ chối hoặc timeout đúng 300 ms', () => {
    expect(predictionOutcome(1, 1.2, null, 1.2)).toBe('confirmed');
    expect(predictionOutcome(1, null, 1.1, 1.1)).toBe('cancel');
    expect(predictionOutcome(1, null, null, 1 + PREDICTION_TIMEOUT - 0.001)).toBe('pending');
    expect(predictionOutcome(1, null, null, 1 + PREDICTION_TIMEOUT)).toBe('cancel');
  });

  it('budget giữ giới hạn tổng, mỗi lần dùng và dynamic light', () => {
    const reqs = Array.from({ length: 30 }, (_, id) => ({
      id,
      rel: id < 4 ? ('self' as const) : ('other' as const),
      dist: id,
      particles: 500,
      wantsLight: true,
    }));
    const high = allocateFx(reqs, 'high');
    expect([...high.values()].reduce((sum, x) => sum + x.particles, 0)).toBeLessThanOrEqual(FX_BUDGET.high.total);
    expect([...high.values()].every((x) => x.particles <= FX_BUDGET.high.perUse)).toBe(true);
    expect([...high.values()].filter((x) => x.light)).toHaveLength(FX_BUDGET.high.lights);
    expect([...allocateFx(reqs, 'low').values()].some((x) => x.light)).toBe(false);
    expect(fxAlpha('other', 'minimal', false)).toBe(0.15);
    expect(fxAlpha('other', 'minimal', true)).toBe(1);
  });

  it('decal bám Heightfield, fill clamp và màu cảnh báo đúng', () => {
    const data = decalVertices({ kind: 'circle', r: 5 }, 2, 3, 0, (x, z) => x * 0.1 + z * 0.2, 0.5);
    expect(data.pos.length).toBeGreaterThan(0);
    for (let i = 0; i < data.pos.length; i += 3) {
      expect(data.pos[i + 1]).toBeCloseTo(data.pos[i] * 0.1 + data.pos[i + 2] * 0.2 + 0.04, 5);
    }
    expect(decalFill(0, 10, 20)).toBe(0);
    expect(decalFill(15, 10, 20)).toBe(0.5);
    expect(decalFill(30, 10, 20)).toBe(1);
    expect(decalColor(true, 0x123456)).toBe(0xff5a2a);
  });

  it('VoicePool cắt voice ưu tiên thấp/cũ và tắt ngoài 60 m', () => {
    expect(MAX_VOICES).toBe(24);
    expect(pickVoiceToSteal([
      { priority: 1, startedAt: 5 },
      { priority: 0, startedAt: 4 },
      { priority: 0, startedAt: 2 },
    ], 1)).toBe(2);
    expect(pickVoiceToSteal([{ priority: 3, startedAt: 1 }], 2)).toBeNull();
    expect(skillVolume(60, 'self')).toBe(0);
    expect(skillVolume(30, 'other')).toBeCloseTo(0.125);
  });
});
