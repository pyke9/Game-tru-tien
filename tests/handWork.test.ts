import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CRAFTS, HandWork, type CraftId } from '../client/src/entities/motion/handWork';
import { NpcView } from '../client/src/entities/npcView';
import { getNpc } from '../shared/data/npcs';
import { realPerson } from './helpers/person';

// S2: Tố Lam mở bản đồ, Thanh Y xem dược liệu, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

async function worker(id: CraftId, fps = 60) {
  const model = await realPerson(id === 'to_lam' ? 'ngoc_thao' : 'thanh_y', {}, id);
  const v = new NpcView(getNpc(id)!, 3, { character: () => model, monster: () => { throw new Error('không dùng'); } });
  const scene = new THREE.Scene();
  scene.add(v.root);
  let t = 0;
  const run = (sec: number, each: () => void = () => {}, talking = false, player?: { x: number; z: number }) => {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      v.update(1 / fps, (t += 1 / fps), player, talking);
      scene.updateMatrixWorld(true);
      each();
    }
  };
  const work = model.work as HandWork;
  const names = CRAFTS[id].items;
  /** Mỗi món phải có đúng một bản trong cảnh. */
  const single = () => { for (const n of names) { let c = 0; scene.traverse((o) => void (o.name === n && !(o.parent?.name === n) && c++)); expect(c, n).toBe(1); } };
  return { v, model, scene, run, work, single };
}
const cycle = (id: CraftId) => CRAFTS[id].cycle.reduce((s, k) => s + k.dur, 0);
const pos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe.each(['to_lam', 'thanh_y'] as const)('%s làm việc', (id) => {
  it.each([30, 60])('%i FPS: cầm chắc đạo cụ, tay không giật, mỗi món chỉ một bản', async (fps) => {
    const { run, work, model, single } = await worker(id, fps);
    const palm = model.root.getObjectByName('RightHandMiddle1')!, wrist = model.root.getObjectByName('RightHand')!, left = model.root.getObjectByName('LeftHandMiddle1')!;
    run(0.5);
    let held = 0, gap = 0, pair = 0, top = 0, jump = 0, was = false, last = pos(wrist);
    const at = work.items.map(pos);
    run(cycle(id) * (id === 'thanh_y' ? 3 : 1), () => {
      const p = pos(wrist);
      top = Math.max(top, p.distanceTo(last) * fps);
      last = p;
      const items = work.items.map(pos);
      // Món đổi chủ (từ nia sang tay, từ hông sang tay) không được nhảy chỗ.
      if (work.holding !== was) items.forEach((q, i) => (jump = Math.max(jump, q.distanceTo(at[i]))));
      items.forEach((q, i) => at[i].copy(q));
      was = work.holding;
      if (!work.holding) return;
      held++;
      gap = Math.max(gap, Math.min(...items.map((q) => q.distanceTo(pos(palm)))));
      const far = work.items[0].getObjectByName('Truc_trai');
      if (far && work.items[0].getObjectByName('Giay')!.scale.y > 0.2) pair = Math.max(pair, pos(far).distanceTo(pos(left)));
    });
    expect(held / fps).toBeGreaterThan(id === 'thanh_y' ? 15 : 12);
    expect(gap, 'món cách lòng bàn tay').toBeLessThan(0.075);
    expect(pair, 'tay trái cách trục trái').toBeLessThan(0.075);
    expect(top, 'tay giật').toBeLessThan(4);
    expect(jump, 'món nhảy chỗ lúc cầm lên, đặt xuống').toBeLessThan(0.05);
    single();
  }, 30_000);

  it('bắt chuyện lúc nào cũng cất đạo cụ trước, nói xong làm lại; đổi khoảng cách không sinh thêm món', async () => {
    const total = cycle(id);
    for (const at of [0.3, 0.8, 1.3, 2.6, 5, total * 0.7]) {
      const { v, run, work, single } = await worker(id);
      run(0.4 + at);
      const def = getNpc(id)!, yaw = v.root.rotation.y, player = { x: def.x + Math.sin(yaw + 2) * 2, z: def.z + Math.cos(yaw + 2) * 2 };
      let turned = 0;
      run(3, () => { if (work.holding && work.station) turned = Math.max(turned, Math.abs(v.root.rotation.y - yaw)); }, true, player);
      expect(turned, 'quay đi khi chưa đặt nhành thuốc về nia').toBeLessThan(0.02);
      expect(work.holding, `còn cầm khi đang nói (mở lúc ${at})`).toBe(false);
      expect(work.weight).toBe(0);
      for (const [i, o] of work.items.entries()) expect(o.parent, String(i)).not.toBe(v.root);
      single();
      for (const d of [30, 60, 200, 60, 5]) { v.setDistance(d); run(0.3); single(); }
      let again = false;
      run(total + 2, () => { again ||= work.holding; });
      expect(again, 'không làm việc lại').toBe(true);
      single();
    }
  }, 60_000);
});

it('gỡ NPC thì đạo cụ đi theo, không sót trong cảnh', async () => {
  const { v, scene, run } = await worker('thanh_y');
  run(2.5);
  v.dispose();
  let left = 0;
  scene.traverse((o) => void (o.name.startsWith('Nhanh_') || o.name === 'Nia' ? left++ : 0));
  expect(left).toBe(0);
});
