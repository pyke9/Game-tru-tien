import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { REST_STYLES, habitAt } from '../client/src/entities/motion/idle';
import type { HumanModelId } from '../client/src/entities/humanModels';
import { SECTS } from '../shared/data/sects';
import { realPerson } from './helpers/person';

// R4: một vòng nghỉ → rút vũ khí → đánh → nghỉ, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const still = { speed: 0, flying: false, grounded: true, vy: 0 };
const ARMS = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'Spine1', 'Spine2', 'Head'];
const FEET = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
type Inside = { relax: { weight: number; apply: (...a: unknown[]) => void }; handSword: THREE.Object3D };
const sects = Object.keys(REST_STYLES);
const people = sects.flatMap((s) => [`nam_${s}`, `nu_${s}`]) as HumanModelId[];

/** Chạy trọn vòng, trả tốc độ xoay lớn nhất (rad/s) của tay và chỗ xảy ra. */
async function loop(id: HumanModelId, fps: number, on: boolean) {
  const c = await realPerson(id), s = c as unknown as Inside;
  if (!on) s.relax.apply = () => {};
  const last = new Map<string, THREE.Quaternion>(), bone = (n: string) => c.root.getObjectByName(n)!;
  let t = 0, fastest = 0, where = '', slide = 0;
  const run = (sec: number, a: object, feet = false) => {
    const from = FEET.map((n) => bone(n).getWorldPosition(new THREE.Vector3()));
    for (let i = 0; i < Math.round(sec * fps); i++) {
      c.update(1 / fps, { ...still, ...a }, (t += 1 / fps));
      c.root.updateMatrixWorld(true);
      for (const n of ARMS) {
        const q = bone(n).quaternion, old = last.get(n);
        if (old && t > 1) { const v = old.angleTo(q) * fps; if (v > fastest) [fastest, where] = [v, `${n} lúc ${t.toFixed(2)}`]; }
        last.set(n, q.clone());
      }
      if (feet) FEET.forEach((n, k) => (slide = Math.max(slide, bone(n).getWorldPosition(new THREE.Vector3()).distanceTo(from[k]))));
    }
  };
  run(1.5, {});
  run(14, {}, true);
  const shown = s.relax.weight;
  run(1.2, { combat: true });
  c.playAttack();
  run(1, { combat: true });
  const inFight = s.relax.weight;
  run(6, {});
  const armed = s.handSword.visible, back = s.relax.weight;
  // Đang nghỉ mà ra đòn ngay.
  c.playAttack();
  run(1, { combat: true });
  c.dispose();
  return { fastest, where, slide, shown, inFight, armed, back };
}

describe('Dáng nghỉ theo phái', () => {
  it.each(people)('%s: chân đứng yên, tay không giật hơn chính động tác đánh, hết trận trở lại dáng nghỉ', async (id) => {
    for (const fps of [30, 60]) {
      const r = await loop(id, fps, true), plain = await loop(id, fps, false);
      expect(r.shown).toBeGreaterThan(0.99);
      expect(r.inFight).toBeLessThan(0.001);
      expect([r.armed, r.back > 0.95]).toEqual([false, true]);
      expect(r.slide, 'bàn chân').toBeLessThan(Math.max(0.02, plain.slide + 0.003));
      expect(r.fastest, `${r.where}, bản không có dáng nghỉ ${plain.fastest.toFixed(1)} (${plain.where})`).toBeLessThan(plain.fastest * 1.15 + 1);
    }
  }, 40_000);
  it('các phái có dáng tay khác nhau và thói quen lên xuống êm', () => {
    expect(new Set(sects.map((s) => JSON.stringify(REST_STYLES[s].pose))).size).toBe(sects.length);
    for (const s of sects) {
      expect(SECTS.some((x) => x.id === s), s).toBe(true);
      const st = REST_STYLES[s];
      let old = habitAt(st, 0, 5), peak = 0;
      for (let t = 0; t < st.habit.every * 2; t += 1 / 60) { const k = habitAt(st, t, 5); expect(Math.abs(k - old)).toBeLessThan(0.04); old = k; peak = Math.max(peak, k); }
      expect(peak, s).toBeCloseTo(1, 1);
    }
  });
});
