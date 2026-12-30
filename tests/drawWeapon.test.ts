import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { HUMAN_MODELS, type HumanModelId } from '../client/src/entities/humanModels';
import { DRAW, SHEATHE } from '../client/src/entities/motion/drawWeapon';
import { NpcView } from '../client/src/entities/npcView';
import { BUILD_RANGE, HEIGHT_RANGE } from '../shared/data/appearance';
import { getNpc } from '../shared/data/npcs';
import { realPerson } from './helpers/person';

// K5: chuỗi đứng, đi, chạy, rút vũ khí và chuỗi quay về người chơi, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const still = { speed: 0, flying: false, grounded: true, vy: 0 };
type Inside = { handSword: THREE.Object3D; hipSword: THREE.Object3D; drawing: { miss: number; weight: number; held: boolean } };
const inside = (c: GltfCharacter) => c as unknown as Inside;
const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const players = Object.keys(HUMAN_MODELS).filter((id) => /^n[amu]+_/.test(id)) as HumanModelId[];
const small = { height: HEIGHT_RANGE.min, build: BUILD_RANGE.min }, big = { height: HEIGHT_RANGE.max, build: BUILD_RANGE.max };

function driver(c: GltfCharacter, fps: number) {
  let t = 0;
  return (sec: number, a: object = {}, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      c.update(1 / fps, { ...still, ...a }, (t += 1 / fps));
      c.root.updateMatrixWorld(true);
      each();
    }
  };
}

describe('Rút và cất vũ khí', () => {
  it.each([['nam', {}], ['nam', small], ['nam', big], ['nu', {}], ['nu', small], ['nu', big]] as const)('kiếm tu %s %o: lòng bàn tay nắm đúng chuôi rồi kiếm mới đổi chỗ', async (g, body) => {
    const c = await realPerson(`${g}_lang_tieu` as HumanModelId, body);
    const run = driver(c, 120), s = inside(c);
    run(1);
    expect([s.handSword.visible, s.hipSword.visible]).toEqual([false, true]);
    let swap = -1, gap = 9, jump = 0, frames = 0, tip: THREE.Vector3 | null = null;
    const point = (o: THREE.Object3D) => o.localToWorld(new THREE.Vector3(0.6, 0, 0));
    run(DRAW.reach + DRAW.back + 0.05, { combat: true }, () => {
      frames++;
      if (s.handSword.visible && swap < 0) {
        swap = frames / 120;
        gap = at(s.handSword).distanceTo(at(s.hipSword));
        jump = tip!.distanceTo(point(s.handSword));
      }
      tip = point(s.handSword.visible ? s.handSword : s.hipSword);
    });
    expect(swap).toBeCloseTo(DRAW.reach, 1);
    expect(gap, `bàn tay cách chuôi ${gap.toFixed(3)} m`).toBeLessThan(0.04);
    expect(jump, `mũi kiếm nhảy ${jump.toFixed(3)} m ở khung đổi chỗ`).toBeLessThan(0.2);
    expect(s.drawing.weight).toBe(0);
    // Hết trận ba giây thì cất, tay trở về buông.
    run(3.4 + SHEATHE.reach + SHEATHE.back);
    expect([s.handSword.visible, s.hipSword.visible, s.drawing.weight]).toEqual([false, true, 0]);
  }, 20_000);

  it('cả sáu phái: tay với tới chỗ đeo, xương trở lại đúng clip sau khi rút', async () => {
    for (const id of players) {
      const [c, plain] = [await realPerson(id), await realPerson(id)];
      // Bản đối chứng đổi vũ khí ngay, không với tay.
      (plain as unknown as { drawing: { apply: () => void } }).drawing.apply = () => {};
      const [run, ref] = [driver(c, 60), driver(plain, 60)], s = inside(c);
      run(0.5);
      ref(0.5);
      let miss = 0;
      run(1.5, { combat: true }, () => (miss = Math.max(miss, s.drawing.miss)));
      ref(1.5, { combat: true });
      expect(miss, `${id} thiếu tầm với`).toBeLessThan(0.08);
      for (const n of ['RightArm', 'RightForeArm', 'RightHand', 'Spine1']) {
        const [a, b] = [c.root.getObjectByName(n)!, plain.root.getObjectByName(n)!];
        a.quaternion.toArray().forEach((v, i) => expect(v, `${id} ${n}`).toBeCloseTo(b.quaternion.toArray()[i], 4)); // góc trong file nén không chuẩn hóa hẳn nên so từng số
      }
    }
  }, 30_000);

  it('ra đòn lúc chưa rút xong thì vũ khí có ngay, khung trúng không trễ', async () => {
    const c = await realPerson('nu_lang_tieu');
    const run = driver(c, 60), s = inside(c);
    run(0.5);
    run(0.05, { combat: true });
    expect(s.handSword.visible).toBe(false);
    c.playAttack(1);
    run(1 / 60, { combat: true });
    expect(s.handSword.visible).toBe(true);
    expect(s.drawing.weight).toBe(0);
  });

  it.each([30, 60])('đứng → đi → chạy → rút khi đang chạy → đứng thủ ở %i FPS: chân theo clip, tay không giật', async (fps) => {
    for (const id of ['nam_lang_tieu', 'nu_lang_tieu'] as const) {
      const c = await realPerson(id);
      const run = driver(c, fps), s = inside(c);
      const hand = c.root.getObjectByName('RightHand')!;
      let last: THREE.Vector3 | null = null, top = 0;
      const calm = () => { const p = at(hand); if (last) top = Math.max(top, p.distanceTo(last) * fps); last = p; };
      run(0.8);
      run(0.8, { speed: 1.5 }, calm);
      run(0.8, { speed: 5.5 }, calm);
      expect(s.handSword.visible).toBe(false);
      run(0.6, { speed: 5.5, combat: true }, calm);
      expect(s.handSword.visible).toBe(true);
      run(0.6, { combat: true }, calm);
      // Tay khi rút không nhanh hơn chính cú chém của nhân vật này.
      const drawn = top;
      top = 0;
      c.playAttack(1);
      run(0.6, { combat: true }, calm);
      c.playAttack(2);
      run(0.6, { combat: true }, calm);
      expect(drawn, `${id} rút ${drawn.toFixed(1)} m/s, chém ${top.toFixed(1)} m/s`).toBeLessThan(top);
    }
  }, 20_000);
});

describe('NPC quay về người chơi', () => {
  it('Vân Hạc: nhấc bước khi xoay, quay xong mới chào, hai mắt hướng về người chơi', async () => {
    const model = await realPerson('van_hac');
    const def = getNpc('van_hac')!;
    const v = new NpcView(def, 0, { character: () => model, monster: () => { throw new Error('không dùng'); } });
    const clip = () => (model as unknown as { low: { current: string } }).low.current;
    let t = 0;
    const run = (sec: number, player?: { x: number; z: number }, talking = false, each: () => void = () => {}) => {
      for (let i = 0; i < sec * 60; i++) {
        v.update(1 / 60, (t += 1 / 60), player, talking);
        v.root.updateMatrixWorld(true);
        each();
      }
    };
    run(1);
    const yaw = v.root.rotation.y;
    // Người chơi tới từ phía sau lưng rồi bắt chuyện.
    const player = { x: def.x - Math.sin(yaw) * 2.5, z: def.z - Math.cos(yaw) * 2.5 };
    const order: string[] = [];
    run(2.6, player, true, () => { if (order[order.length - 1] !== clip()) order.push(clip()); });
    expect(order.slice(-3)).toEqual(['Walk', 'Salute', 'Talking 1']);
    const want = Math.atan2(player.x - def.x, player.z - def.z);
    const off = Math.abs(Math.atan2(Math.sin(want - v.root.rotation.y), Math.cos(want - v.root.rotation.y)));
    expect(off).toBeLessThan(0.03);
    // Trọng tâm: hông nằm giữa hai bàn chân khi nói chuyện.
    const [hips, l, r] = ['Hips', 'LeftFoot', 'RightFoot'].map((n) => at(v.root.getObjectByName(n)!));
    expect(Math.hypot(hips.x - (l.x + r.x) / 2, hips.z - (l.z + r.z) / 2)).toBeLessThan(0.12);
    run(0.2, player);
    run(1.5);
    expect(['Breathing Idle', 'Look Around', 'Kneeling Idle']).toContain(clip());
    v.dispose();
  }, 20_000);

  it.each(['nam_lang_tieu', 'nu_lang_tieu'] as const)('%s với chéo người: khuỷu tay ở trước ngực, không lún vào thân', async (id) => {
    const c = await realPerson(id), s = c as unknown as Inside, at = (n: string) => c.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    const pose = { speed: 0, flying: false, grounded: true, vy: 0 };
    let t = 0, ahead = 9;
    for (let i = 0; i < 60; i++) c.update(1 / 60, pose, (t += 1 / 60));
    for (let i = 0; i < 60; i++) {
      c.update(1 / 120, { ...pose, combat: true }, (t += 1 / 120));
      c.root.updateMatrixWorld(true);
      if (s.drawing.weight < 0.9) continue;
      // Hướng trước của ngực: vuông góc với đường nối hai vai.
      const across = at('LeftArm').sub(at('RightArm')).setY(0).normalize(), front = new THREE.Vector3(-across.z, 0, across.x);
      ahead = Math.min(ahead, at('RightForeArm').sub(at('Spine2')).dot(front));
    }
    expect(ahead, `khuỷu cách trục ngực ${ahead.toFixed(3)} m`).toBeLessThan(9);
    expect(ahead, `khuỷu cách trục ngực ${ahead.toFixed(3)} m`).toBeGreaterThan(0.12);
  });
});
