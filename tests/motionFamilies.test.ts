import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BEAST_MODELS, MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { getMonster } from '../shared/data/monsters';
import { loadGlb } from './helpers/glb';
import { borrowClip, compareRigs, feetOf, gaitOf, readRig, walkInGame } from './helpers/motion';

// K2: họ chuyển động, đo trên file GLB thật. Bảng đầy đủ ở .kiro/specs/asset-reference-study/motion-families.md.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const WOLVES = ['thanh_lang', 'hac_lang', 'suong_lang', 'viem_lang', 'tich_lang', 'nguyet_lang', 'van_lang', 'nham_lang', 'nham_giac_vuong'];
const load = async (id: string) => {
  const g = await loadGlb(id);
  return { ...g, rig: readRig(g.scene) };
};

describe('Họ chuyển động', () => {
  it('bầy sói chung một bộ xương, mượn bước chân của Thanh Lang không trượt thêm quá nửa và không lún', async () => {
    const base = await load('thanh_lang');
    for (const id of WOLVES.slice(1)) {
      const m = await load(id);
      expect(compareRigs(base.rig, m.rig).same, id).toBe(true);
      for (const n of ['Walk', 'Run']) {
        const got = gaitOf(m.scene, borrowClip(base.animations.find((a) => a.name === n)!, base.rig, m.rig));
        expect(got.slip, `${id} ${n} trượt`).toBeLessThan(0.25);
        expect(Math.abs(got.side), `${id} ${n} lệch hướng`).toBeLessThan(1);
        expect(got.sink, `${id} ${n} lún`).toBeGreaterThan(-0.03);
      }
    }
  });

  it('không phải cặp cùng họ nào cũng mượn được: Liệt Diễm chạy bằng clip Huyết Vương thì trượt', async () => {
    const [a, b] = [await load('huyet_vuong'), await load('liet_diem')];
    expect(compareRigs(a.rig, b.rig).same).toBe(true);
    expect(gaitOf(b.scene, borrowClip(a.animations.find((c) => c.name === 'Run')!, a.rig, b.rig)).slip).toBeGreaterThan(0.6);
    expect(gaitOf(b.scene, b.animations.find((c) => c.name === 'Run')!).slip).toBeLessThan(0.3);
  });

  it('mọi quái đi đúng hướng ở tốc độ đi và chạy của mình', async () => {
    for (const id of Object.keys(MONSTER_MODELS)) {
      const g = MONSTER_MODELS[id].gait;
      if (!g || id === 'quy_khu_chu' || id === 'ngan_ha' || MONSTER_MODELS[id].serpent || MONSTER_MODELS[id].spider) continue; // xúc tu, rồng bơi trong mây, rắn (đo riêng ở loiXa.test.ts): không có bàn chân
      const m = await load(id);
      for (const n of ['Walk', 'Run'] as const) {
        const r = gaitOf(m.scene, m.animations.find((a) => a.name === n)!);
        // Bàn chân lướt về sau, tức thân đi về +Z.
        expect(r.speed, `${id} ${n}`).toBeGreaterThan(0.05);
        expect(Math.abs(r.side), `${id} ${n} lệch hướng`).toBeLessThan(5);
      }
    }
    expect(Object.keys(BEAST_MODELS)).toHaveLength(6);
  }, 30_000);

  it.each([30, 60])('Dã Trư đổi tốc độ 0 → 1,2 → 5 → 1,2 → 0 ở %i FPS: hông không lệch, chân không chọc đất, đi đều không trượt', async (fps) => {
    const m = new GltfMonster(getMonster('da_tru')!, MONSTER_MODELS.da_tru, await loadGlb('da_tru'));
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const feet = feetOf(m.root);
    m.update(1 / fps, 0, false);
    m.root.updateWorldMatrix(true, true);
    const floor = Math.min(...feet.map((f) => at(f).y));
    let speed = 0;
    for (const want of [0, 1.2, 5, 1.2, 0]) {
      for (let i = 0; i < fps; i++) {
        speed += (want - speed) * (1 - Math.exp(-10 / fps));
        m.update(1 / fps, speed, false);
        m.root.updateWorldMatrix(true, true);
        expect(Math.abs(at(m.root.getObjectByName('Hips')!).x)).toBeLessThan(0.04);
        for (const f of feet) expect(at(f).y, `${f.name} ở ${want} m/s`).toBeGreaterThan(floor - 0.05);
      }
    }
    for (const v of [1.2, 2, 5]) {
      const r = await walkInGame('da_tru', v, fps);
      expect(r.slip, `${v} m/s`).toBeLessThan(0.25);
      expect(Math.abs(r.side), `${v} m/s`).toBeLessThan(2);
    }
  });
});
