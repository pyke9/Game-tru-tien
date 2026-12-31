import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { ANVIL, BEATS, ForgeWork, HAMMER, REST_TIME, beatTime } from '../client/src/entities/motion/forge';
import { NpcView } from '../client/src/entities/npcView';
import { getNpc, npcYaw } from '../shared/data/npcs';
import { realPerson } from './helpers/person';

// K6: Hàn Thiết gõ đe, dừng để trò chuyện rồi làm tiếp, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const def = getNpc('han_thiet')!;
const face = new THREE.Vector3(HAMMER.reach, 0, HAMMER.face);

async function smith(fps: number) {
  const model = await realPerson('han_thiet');
  const v = new NpcView(def, 3, { character: () => model, monster: () => { throw new Error('không dùng'); } });
  const scene = new THREE.Scene();
  scene.add(v.root);
  let t = 0;
  const run = (sec: number, each: (t: number) => void = () => {}, talking = false, player?: { x: number; z: number }) => {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      v.update(1 / fps, (t += 1 / fps), player, talking);
      scene.updateMatrixWorld(true);
      each(t);
    }
  };
  return { v, model, scene, run, work: model.work as ForgeWork };
}
const palmGap = (m: GltfCharacter) => {
  // Chỗ nắm trên cán so với tâm nắm tay phải (gốc ngón giữa).
  const at = (m.work as ForgeWork).hammer.getWorldPosition(new THREE.Vector3());
  return at.distanceTo(m.root.getObjectByName('RightHandMiddle1')!.getWorldPosition(new THREE.Vector3()));
};
const billet = () => new THREE.Vector3(0, ANVIL.top, ANVIL.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), npcYaw(def)).add(new THREE.Vector3(def.x, 3, def.z));

describe('Thợ rèn gõ đe', () => {
  it.each([30, 60])('%i FPS: đủ nhát, mặt búa chạm đúng phôi, không xuyên đe, búa không rời tay', async (fps) => {
    const { run, work, model, v } = await smith(fps);
    const beats: number[] = [];
    let n = 0, low = 9, gap = 0;
    v.onStrike = () => void n++;
    run(1);
    const cycle = BEATS.reduce((s: number, p) => s + beatTime(p), 0) + REST_TIME;
    let seen = work.strikes;
    run(cycle * 2, (t) => {
      const p = work.hammer.localToWorld(face.clone());
      low = Math.min(low, p.y - billet().y);
      gap = Math.max(gap, palmGap(model));
      if (work.strikes === seen) return;
      seen = work.strikes;
      beats.push(t);
      expect(p.distanceTo(billet()), 'mặt búa cách phôi lúc chạm').toBeLessThan(0.012);
    });
    expect(beats.length).toBe(BEATS.length * 2);
    expect(n).toBe(work.strikes);
    expect(low, 'mặt búa lún dưới mặt phôi').toBeGreaterThan(-0.012);
    expect(gap).toBeLessThan(0.075);
    // Khoảng giữa hai nhát mạnh liền nhau đúng nhịp, lệch không quá một khung.
    expect(Math.abs(beats[2] - beats[1] - beatTime(1))).toBeLessThan(1.01 / fps);
  }, 20_000);

  it('bắt chuyện ở mọi thời điểm trong nhịp: ngừng gõ ngay, búa vẫn trong tay, quay ra, nói xong gõ lại đúng chỗ', async () => {
    for (const at of [0.1, 0.35, 0.6, 0.8, 0.9]) {
      const { run, work, model, v, scene } = await smith(60);
      const wrist = model.root.getObjectByName('RightHand')!;
      run(1.6 + at);
      const [struck, yaw] = [work.strikes, v.root.rotation.y];
      const player = { x: def.x + Math.sin(yaw + 2) * 2, z: def.z + Math.cos(yaw + 2) * 2 };
      let last = wrist.getWorldPosition(new THREE.Vector3()), top = 0, gap = 0;
      const watch = () => {
        const p = wrist.getWorldPosition(new THREE.Vector3());
        top = Math.max(top, p.distanceTo(last) * 60);
        last = p;
        gap = Math.max(gap, palmGap(model));
      };
      run(2.5, watch, true, player);
      expect(work.strikes, `gõ thêm khi đang nói (mở lúc ${at})`).toBe(struck);
      expect(work.weight).toBe(0);
      const want = Math.atan2(player.x - def.x, player.z - def.z) - v.root.rotation.y;
      expect(Math.abs(Math.atan2(Math.sin(want), Math.cos(want)))).toBeLessThan(0.03);
      // Đe không quay theo người.
      expect(work.station.parent).toBe(scene);
      expect(work.station.rotation.y).toBeCloseTo(npcYaw(def), 6);
      expect(top, 'tay giật khi dừng').toBeLessThan(6);
      expect(gap).toBeLessThan(0.075);
      // Đóng hội thoại: quay về đe rồi gõ tiếp, đúng chỗ cũ.
      let hits = 0, miss = 0;
      v.onStrike = () => { hits++; miss = Math.max(miss, work.hammer.localToWorld(face.clone()).distanceTo(billet())); };
      run(5, watch, false, player);
      expect(hits).toBeGreaterThan(1);
      expect(miss).toBeLessThan(0.012);
      expect(Math.abs(v.root.rotation.y - yaw) % (Math.PI * 2)).toBeLessThan(0.06);
      v.dispose();
      expect(work.station.parent).toBeNull();
    }
  }, 30_000);

  it('mở rồi đóng hội thoại liên tục không làm kẹt búa', async () => {
    const { run, work } = await smith(30);
    for (let i = 0; i < 12; i++) run(0.13 + (i % 4) * 0.21, undefined, i % 2 === 0, { x: 0, z: 0 });
    const n = work.strikes;
    run(4);
    expect(work.weight).toBe(1);
    expect(work.strikes - n).toBeGreaterThan(1);
  });
});
