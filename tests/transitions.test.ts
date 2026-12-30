import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BEAST_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import type { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { RISE_TIME, Rise } from '../client/src/entities/motion/rise';
import { MOUNTS } from '../shared/data/mounts';
import { loadGlb } from './helpers/glb';
import { mainBones, realPerson } from './helpers/person';

// D3, D5: chuyển trạng thái đo trên file GLB thật, ở 30 và 60 FPS.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const ground = (speed: number) => ({ speed, flying: false, grounded: true, vy: 0 });
const flying = { speed: 0, flying: true, grounded: false, vy: 0 };

describe('Đứng → chạy → né → chém → dừng', () => {
  it.each([30, 60])('ở %i FPS không giật khớp, không bật về tư thế nghỉ, chân không guồng khi né', async (fps) => {
    const c = await realPerson('nam_lang_tieu');
    const bones = mainBones(c.root);
    const rest = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]));
    const steps: [string, number, number][] = [['đứng', 1, 0], ['chạy', 1.2, 6], ['né', 0.27, 18], ['chạy tiếp', 0.5, 6], ['chạy chém', 0.8, 6], ['dừng', 0.8, 0], ['đứng chém', 0.8, 0], ['trúng đòn', 0.2, 0], ['trúng tiếp', 0.5, 0]];
    let before: Map<string, THREE.Quaternion> | null = null;
    let time = 0;
    const fast: Record<string, number> = {};
    for (const [name, sec, speed] of steps) {
      if (name.includes('chém')) c.playAttack(1);
      if (name.startsWith('trúng')) c.flashHit();
      for (let i = 0; i < Math.round(sec * fps); i++, time += 1 / fps) {
        c.update(1 / fps, ground(speed), time);
        c.root.updateMatrixWorld(true);
        const now = new Map([...bones].map(([n, b]) => [n, b.quaternion.clone()]));
        if (before) for (const [n, q] of now) fast[name] = Math.max(fast[name] ?? 0, q.angleTo(before.get(n)!) * fps);
        before = now;
        // Tay trong tư thế gốc dang ngang; clip nào cũng để tay xuống nên góc này luôn lớn.
        for (const n of ['LeftArm', 'RightArm']) expect(now.get(n)!.angleTo(rest.get(n)!), `${name} ${n}`).toBeGreaterThan(0.9);
        // Hông không tự trôi khỏi gốc: chỉ vị trí game dịch người đi, clip không cộng thêm.
        const hips = at(bones.get('Hips')!);
        if (speed !== 18 && !name.startsWith('trúng')) expect(Math.hypot(hips.x, hips.z), name).toBeLessThan(0.25);
        if (name === 'né' && i > 0.15 * fps) for (const n of ['LeftToeBase', 'RightToeBase']) expect(at(bones.get(n)!).y, 'chân rời đất khi lướt').toBeGreaterThan(0.1);
      }
    }
    // Chạy bình thường khớp gối đã quay khoảng 21 rad/s; chuyển trạng thái không được giật hơn hẳn mức đó.
    for (const [n, v] of Object.entries(fast)) expect(v, `${n} ${v.toFixed(1)} rad/s`).toBeLessThan(n === 'né' ? 36 : 28.5);
  }, 30_000);

  it('30 và 60 FPS cho cùng một dáng', async () => {
    const pose = async (fps: number) => {
      const c = await realPerson('nam_lang_tieu');
      for (let i = 0; i < fps; i++) c.update(1 / fps, ground(0), i / fps);
      for (let i = 0; i < fps * 0.2; i++) c.update(1 / fps, ground(6), 1 + i / fps);
      return [...mainBones(c.root)].map(([, b]) => b.quaternion.clone());
    };
    const [a, b] = [await pose(30), await pose(60)];
    expect(Math.max(...a.map((q, i) => q.angleTo(b[i])))).toBeLessThan(0.2);
  }, 30_000);
});

describe('Ngự kiếm', () => {
  it('hai bàn chân đặt trên thân kiếm và đứng yên so với kiếm khi nhấp nhô', async () => {
    for (const id of ['nam_lang_tieu', 'nu_lang_tieu', 'nam_huyen_nham', 'nam_huyet_anh', 'nam_thien_co', 'nam_bich_thuy', 'nam_u_minh'] as const) {
      const c = await realPerson(id);
      const bones = mainBones(c.root);
      const sword = (c as unknown as { flySword: THREE.Object3D }).flySword;
      const gaps: number[] = [];
      for (let i = 0; i < 240; i++) {
        c.update(1 / 60, flying, i / 60);
        if (i < 60) continue;
        c.root.updateMatrixWorld(true);
        for (const n of ['LeftFoot', 'RightFoot']) {
          const p = at(bones.get(n)!);
          expect(Math.abs(p.x), `${id} ${n} lệch trục kiếm`).toBeLessThan(0.03);
          if (n === 'LeftFoot') gaps.push(p.y - at(sword).y);
        }
      }
      expect(Math.max(...gaps) - Math.min(...gaps), `${id} chân rời mặt kiếm`).toBeLessThan(0.015);
    }
  }, 60_000);

  it('xuống kiếm là rơi, không diễn động tác bật nhảy', async () => {
    const c = await realPerson('nam_lang_tieu');
    for (let i = 0; i < 60; i++) c.update(1 / 60, flying, i / 60);
    c.update(1 / 60, { speed: 0, flying: false, grounded: false, vy: -0.3 }, 1);
    expect((c as unknown as { low: { current: string } }).low.current).toBe('Fall Loop');
  });

  it('cất cánh kéo hình lên dần dù server nâng 1,5 m trong một tick', () => {
    for (const fps of [30, 60]) {
      const r = new Rise();
      let last = r.step(10, false, 1 / fps);
      let step = 0;
      let y = last;
      for (let t = 0; t < RISE_TIME + 0.1; t += 1 / fps) {
        y = r.step(11.5, true, 1 / fps);
        expect(y).toBeGreaterThanOrEqual(last);
        step = Math.max(step, (y - last) * fps);
        last = y;
      }
      expect(y).toBeCloseTo(11.5);
      expect(step, 'm/s').toBeLessThan(6);
      // Dịch chuyển xa thì tới thẳng, xuống kiếm thì theo đúng độ cao thật.
      expect(r.step(8, false, 1 / fps)).toBe(8);
      expect(r.step(90, true, 1 / fps)).toBe(90);
    }
  });
});

describe('Cưỡi thú', () => {
  it('hông đặt đúng lòng yên, hai chân ở hai bên lưng', async () => {
    const c: GltfCharacter = await realPerson('nam_lang_tieu');
    const bones = mainBones(c.root);
    for (const { id } of MOUNTS) {
      const asset = BEAST_MODELS[id];
      const beast = new GltfMonster({ id, scale: 1, noElement: true }, asset, await loadGlb(id));
      beast.update(1 / 60, 0, false);
      beast.root.updateMatrixWorld(true);
      for (let i = 0; i < 90; i++) c.update(1 / 60, { ...ground(0), seated: 1, seatHeight: asset.seat }, i / 60);
      c.root.updateMatrixWorld(true);
      const hips = at(bones.get('Hips')!);
      let saddle = -1;
      const p = new THREE.Vector3();
      beast.root.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh) || !o.visible) return;
        for (let k = 0; k < o.geometry.attributes.position.count; k++) {
          o.getVertexPosition(k, p).applyMatrix4(o.matrixWorld);
          if (Math.abs(p.x) < 0.1 && Math.abs(p.z + 0.07) < 0.03) saddle = Math.max(saddle, p.y);
        }
      });
      // Khớp hông cao hơn chỗ ngồi khoảng một gang tay.
      expect(hips.y - saddle, id).toBeGreaterThan(0.05);
      expect(hips.y - saddle, id).toBeLessThan(0.16);
      expect(Math.abs(hips.z + 0.07), `${id} ngồi giữa yên`).toBeLessThan(0.05);
      expect(at(bones.get('LeftFoot')!).x, id).toBeGreaterThan(0.3);
      expect(at(bones.get('RightFoot')!).x, id).toBeLessThan(-0.3);
    }
  }, 60_000);
});
