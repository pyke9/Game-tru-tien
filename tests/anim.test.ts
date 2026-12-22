import fc from 'fast-check';
import { knockOffset, planHitFeedback, shakeOffset } from '../client/src/fx/hitFeedback';
import { footSlip, slopeLean, strideLen } from '../client/src/entities/gait';
import { describe, expect, it } from 'vitest';
import { AnimBlender, BLEND_TIME, MAX_JOINT_STEP, POSE_KEYS, ZERO_POSE, blendTime, type Pose } from '../client/src/entities/animBlender';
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

const unit = fc.integer({ min: 0, max: 1000 }).map(n => n / 1000);
const hit = fc.record({
  s: fc.integer({ min: 1, max: 3 }), d: fc.integer({ min: 1, max: 3 }),
  h: fc.constantFrom('dmg' as const, 'heal' as const, 'miss' as const),
  a: fc.integer({ min: 0, max: 200 }), c: fc.constantFrom(1 as const, undefined),
  p: fc.constantFrom(1 as const, undefined),
});

describe('Animation and combat', () => {
  it('17 limits angular steps across state changes', () => {
    fc.assert(fc.property(fc.array(unit, { minLength: 2 }), values => {
      const b = new AnimBlender();
      let prev = 0;
      for (const v of values) {
        b.setState(v > 0.5 ? 'run' : 'idle');
        const next = b.step({ ...ZERO_POSE, legLX: v * 6 - 3 }, 1 / 60).legLX;
        expect(Math.abs(next - prev)).toBeLessThanOrEqual(MAX_JOINT_STEP + 1e-9);
        prev = next;
      }
    }));
  });
  it('uses bounded blends and windups', () => {
    for (const row of Object.values(BLEND_TIME)) {
      for (const t of Object.values(row)) expect(t >= 0.12 && t <= 0.25).toBe(true);
    }
    for (const ph of Object.values(ATTACK_PHASES)) expect(ph.windup >= 0.08 && ph.windup <= 0.15).toBe(true);
  });
  it('18 aligns impact with the damage indicator', () => {
    fc.assert(fc.property(unit, fc.constantFrom(...Object.values(ATTACK_PHASES)), (t, ph) => {
      const { delay, timeScale } = scheduleImpact(t, ph);
      expect(delay >= 0 && delay <= 0.15).toBe(true);
      expect(t + delay * timeScale).toBeCloseTo(Math.max(t, impactAt(ph)), 8);
    }));
  });
  it('19 stops only participating players on direct damage', () => {
    fc.assert(fc.property(hit, ev => {
      const stop = ev.h === 'dmg' && !ev.p && (ev.s === 1 || ev.d === 1);
      expect(planHitFeedback(ev, 1, 100, true).stop).toBe(stop ? ev.c ? 0.08 : 0.05 : 0);
    }));
  });
  it('20 limits total camera displacement and respects settings', () => {
    fc.assert(fc.property(hit, unit, fc.integer(), (ev, t, seed) => {
      const plan = planHitFeedback(ev, 1, 100, true);
      expect(!!plan.shake).toBe(ev.h === 'dmg' && !ev.p && ((ev.s === 1 && !!ev.c) || (ev.d === 1 && ev.a >= 10)));
      expect(planHitFeedback(ev, 1, 100, false)).toEqual({ ...plan, shake: null });
      const {x,y,z} = shakeOffset(t / 3, 0.15, 0.25, seed);
      expect(Math.hypot(x,y,z)).toBeLessThanOrEqual(t >= 0.75 ? 0 : 0.150000001);
    }));
  });
  it('21 knock returns to rest', () => {
    fc.assert(fc.property(unit, t => {
      expect(Math.abs(knockOffset(t))).toBeLessThanOrEqual(t >= 0.2 ? 0 : 0.1);
    }));
  });
  it('22 scales stride with height and bounds slip and lean', () => {
    fc.assert(fc.property(unit, unit, (v, h) => {
      expect(strideLen(h + 0.8)).toBeCloseTo(strideLen(1) * (h + 0.8));
      expect(footSlip(v * 16, h + 0.8, 1 / 60)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(slopeLean(v * 10 - 5))).toBeLessThanOrEqual(Math.PI / 12);
    }));
  });
});
