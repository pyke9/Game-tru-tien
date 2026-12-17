import { describe, expect, it } from 'vitest';
import { AnimBlender, MAX_JOINT_STEP, POSE_KEYS, ZERO_POSE, blendTime, type Pose } from '../client/src/entities/animBlender';
import {
  ATTACK_PHASES,
  IMPACT_MAX_DELAY,
  WINDUP_MIN,
  advanceAttack,
  attackDuration,
  attackWeights,
  impactAt,
  phasesFor,
  scheduleImpact,
} from '../client/src/entities/attackTiming';

const pose = (o: Partial<Pose>): Pose => ({ ...ZERO_POSE, ...o });

describe('AnimBlender', () => {
  it('trộn sang tư thế mới đúng thời lượng BLEND_TIME rồi khớp đích', () => {
    const b = new AnimBlender('idle');
    const tgt = pose({ shRX: -0.5, kneeL: 0.4 });
    b.setState('run');
    const dur = blendTime('idle', 'run');
    const dt = 1 / 60;
    b.step(tgt, dt);
    expect(b.blending).toBe(true);
    expect(Math.abs(b.pose.shRX)).toBeLessThan(0.5);
    for (let t = dt; t < dur + 1e-9; t += dt) b.step(tgt, dt);
    expect(b.blending).toBe(false);
    expect(b.pose.shRX).toBeCloseTo(-0.5, 6);
    expect(b.pose.kneeL).toBeCloseTo(0.4, 6);
  });

  it('giới hạn mỗi khớp 15° mỗi 1/60 giây khi đích nhảy', () => {
    const b = new AnimBlender('idle');
    const tgt = pose({ shRX: -3, headY: 2 });
    const dt = 1 / 60;
    let prev = { ...b.pose };
    for (let i = 0; i < 30; i++) {
      b.step(tgt, dt);
      for (const k of POSE_KEYS) expect(Math.abs(b.pose[k] - prev[k])).toBeLessThanOrEqual(MAX_JOINT_STEP + 1e-9);
      prev = { ...b.pose };
    }
    expect(b.pose.shRX).toBeCloseTo(-3, 6);
  });

  it('cùng trạng thái thì setState không khởi động lại phần trộn', () => {
    const b = new AnimBlender('run');
    b.setState('run');
    expect(b.blending).toBe(false);
  });

  it('snap nhảy thẳng tới đích và bỏ phần trộn', () => {
    const b = new AnimBlender('idle');
    b.setState('fly');
    const tgt = pose({ lean: 0.3, shLZ: -0.55 });
    b.snap(tgt);
    expect(b.blending).toBe(false);
    expect(b.pose).toEqual(tgt);
    b.step(tgt, 1 / 60, 12);
    expect(b.pose).toEqual(tgt);
  });
});

describe('attackTiming', () => {
  const ph = ATTACK_PHASES.staff;

  it('hit tới cùng use: hiện sau 150 ms, khung trúng rơi đúng lúc hiện, lấy đà vẫn ≥ 80 ms', () => {
    const { delay, timeScale } = scheduleImpact(0, ph);
    expect(delay).toBeCloseTo(IMPACT_MAX_DELAY, 9);
    // Chạy model theo khung 1/60 s với hệ số tua: sau đúng `delay` giây thực, đòn tới khung trúng.
    let e = 0;
    let t = 0;
    let windupReal = 0;
    const dt = 1 / 600;
    while (e < impactAt(ph) - 1e-9) {
      e = advanceAttack(e, dt, ph, timeScale);
      t += dt;
      if (e <= ph.windup) windupReal = t;
    }
    expect(t).toBeCloseTo(delay, 2);
    expect(windupReal).toBeGreaterThanOrEqual(WINDUP_MIN - 0.005);
  });

  it('hit tới muộn (đã qua khung trúng) thì hiện ngay, không tua', () => {
    expect(scheduleImpact(impactAt(ph) + 0.05, ph)).toEqual({ delay: 0, timeScale: 1 });
  });

  it('advanceAttack chỉ tua phần trước khung trúng, thu đòn chạy thường', () => {
    const hit = impactAt(ph);
    expect(advanceAttack(hit - 0.02, 0.05, ph, 2)).toBeCloseTo(hit + 0.04, 9);
    expect(advanceAttack(hit + 0.1, 0.05, ph, 2)).toBeCloseTo(hit + 0.15, 9);
  });

  it('trọng số tư thế: đủ lấy đà cuối pha lấy đà, ra đòn trọn ở khung trúng, về 0 khi hết đòn', () => {
    for (const p of Object.values(ATTACK_PHASES)) {
      expect(attackWeights(p.windup, p).wind).toBeCloseTo(1, 6);
      expect(attackWeights(impactAt(p), p).hit).toBeCloseTo(1, 6);
      const end = attackWeights(attackDuration(p), p);
      expect(end.wind + end.hit).toBeCloseTo(0, 6);
      for (let e = 0; e <= attackDuration(p); e += 0.01) {
        const w = attackWeights(e, p);
        expect(w.wind + w.hit).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it('loại vũ khí lạ dùng pha npc', () => {
    expect(phasesFor('hammer')).toBe(ATTACK_PHASES.npc);
    expect(phasesFor('sword')).toBe(ATTACK_PHASES.sword);
  });
});
