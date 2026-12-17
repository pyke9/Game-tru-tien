import { describe, expect, it } from 'vitest';
import {
  COL_HEAD,
  COL_TORSO,
  insideCollider,
  pushOut,
  type Collider,
  type Vec3,
} from '../client/src/entities/clothCollide';
import { PendulumChain, SWING_PARAMS, swayAngle } from '../client/src/entities/motion/pendulum';

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const len = (p: Vec3) => Math.hypot(p.x, p.y, p.z);

const torso: Collider = { kind: 'capsule', a: v(0, 0, 0), b: v(0, 1, 0), r: 0.2, mask: COL_TORSO };
const head: Collider = { kind: 'sphere', c: v(0, 1.3, 0), r: 0.15, mask: COL_HEAD };

describe('pushOut', () => {
  it('giữ nguyên điểm đã nằm ngoài', () => {
    const p = v(0.5, 0.5, 0);
    pushOut(p, [torso, head]);
    expect(p).toEqual(v(0.5, 0.5, 0));
  });

  it('đẩy điểm trong viên nang ra mặt theo pháp tuyến ngang', () => {
    const p = pushOut(v(0.05, 0.4, 0), [torso]);
    expect(p.y).toBeCloseTo(0.4, 9);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(0.2, 6);
    expect(p.x).toBeGreaterThan(0);
  });

  it('điểm nằm đúng trên trục vẫn ra được ngoài', () => {
    const p = pushOut(v(0, 0.5, 0), [torso]);
    expect(insideCollider(p, torso)).toBe(false);
  });

  it('cộng margin vào bán kính và lọc theo mask', () => {
    const p = pushOut(v(0.21, 0.5, 0), [torso], 0.05);
    expect(p.x).toBeCloseTo(0.25, 6);
    const q = pushOut(v(0.1, 0.5, 0), [torso], 0, COL_HEAD);
    expect(q).toEqual(v(0.1, 0.5, 0));
  });

  it('ra khỏi cả hai khối chồng nhau', () => {
    const a: Collider = { kind: 'sphere', c: v(0, 0, 0), r: 0.3, mask: COL_TORSO };
    const b: Collider = { kind: 'sphere', c: v(0.25, 0, 0), r: 0.3, mask: COL_TORSO };
    const p = pushOut(v(0.12, 0.01, 0), [a, b]);
    expect(insideCollider(p, a, -1e-6)).toBe(false);
    expect(insideCollider(p, b, -1e-6)).toBe(false);
  });
});

describe('PendulumChain', () => {
  const down = v(0, -1, 0);
  const still = v(0, 0, 0);

  it('đứng yên ở dáng nghỉ khi không gió', () => {
    const c = new PendulumChain(0.6, SWING_PARAMS.hair);
    c.reset(v(0, 2, 0), down);
    for (let i = 0; i < 120; i++) c.step(1 / 60, v(0, 2, 0), down, still, still, null);
    const d = c.tipDir(v(0, 0, 0));
    expect(d.y).toBeLessThan(-0.99);
  });

  it('gió nhẹ chỉ làm tóc lệch ít, gió chạy làm lệch nhiều hơn và theo chiều gió', () => {
    const angle = (air: Vec3) => {
      const c = new PendulumChain(0.6, SWING_PARAMS.hair);
      c.reset(v(0, 2, 0), down);
      for (let i = 0; i < 240; i++) c.step(1 / 60, v(0, 2, 0), down, still, air, null);
      const d = c.tipDir(v(0, 0, 0));
      return { a: Math.acos(-d.y), x: d.x };
    };
    const light = angle(v(1.6, 0, 0));
    const run = angle(v(6, 0, 0));
    expect(light.x).toBeGreaterThan(0);
    expect(light.a).toBeLessThan(0.15);
    expect(run.a).toBeGreaterThan(light.a);
    expect(run.a).toBeLessThan(SWING_PARAMS.hair.maxAngle + 1e-6);
  });

  it('giữ độ dài đốt và không xuyên khối va chạm', () => {
    const body: Collider = { kind: 'capsule', a: v(0, 0, -0.15), b: v(0, 2, -0.15), r: 0.12, mask: COL_TORSO };
    const c = new PendulumChain(0.6, SWING_PARAMS.hair);
    c.reset(v(0, 1.8, 0), down);
    // Gió thổi về phía thân (-z).
    for (let i = 0; i < 240; i++) c.step(1 / 60, v(0, 1.8, 0), down, still, v(0, 0, -8), [body]);
    for (let i = 1; i < c.pts.length; i++) {
      const p = c.pts[i];
      const q = c.pts[i - 1];
      expect(len(v(p.x - q.x, p.y - q.y, p.z - q.z))).toBeCloseTo(0.2, 4);
      expect(insideCollider(p, body, SWING_PARAMS.hair.margin - 1e-4)).toBe(false);
    }
  });

  it('gốc nhảy xa (dịch chuyển) thì dựng lại ở dáng nghỉ', () => {
    const c = new PendulumChain(0.6, SWING_PARAMS.tassel);
    c.reset(v(0, 2, 0), down);
    c.step(1 / 60, v(50, 2, 0), down, still, still, null);
    expect(c.pts[c.pts.length - 1].x).toBeCloseTo(50, 9);
    expect(c.pts[c.pts.length - 1].y).toBeCloseTo(1.4, 9);
  });
});

describe('swayAngle (mức giản lược)', () => {
  it('tỉ lệ với sức gió, bằng 0 khi lặng gió', () => {
    expect(swayAngle('banner', 0, 1.3, 0.5)).toBeCloseTo(0, 12);
    const a = swayAngle('banner', 0.5, 1.3, 0.5);
    expect(swayAngle('banner', 1, 1.3, 0.5)).toBeCloseTo(a * 2, 12);
  });
});
