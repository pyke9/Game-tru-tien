import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { NpcView } from '../client/src/entities/npcView';
import { getNpc } from '../shared/data/npcs';
import { realPerson } from './helpers/person';

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

// S5: Lý Tuần Sơn xách đèn lồng đi tuần đêm.
it.each([30, 60])('%i FPS: đèn nằm trong tay, luôn rủ thẳng, đung đưa vừa phải; trời sáng thì cất', async (fps) => {
  const def = getNpc('ly_tuan_son')!, model = await realPerson('ly_tuan_son');
  const v = new NpcView(def, 0, { character: () => model, monster: () => { throw new Error('không dùng'); } });
  const scene = new THREE.Scene();
  scene.add(v.root);
  const lamp = model.lantern!, body = lamp.pole.getObjectByName('Den_than')!, hand = model.root.getObjectByName('LeftHandMiddle1')!;
  const at = { x: def.x, y: 0, z: def.z, moving: false, yaw: 0, dark: true };
  let t = 0;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), down = new THREE.Vector3();
  let gap = 0, tilt = 0, low = 9;
  const run = (sec: number, measure = true) => {
    for (let i = 0; i < sec * fps; i++) {
      if (at.moving) at.z -= 1.3 / fps;
      v.update(1 / fps, (t += 1 / fps), undefined, false, undefined, at, []);
      scene.updateMatrixWorld(true);
      if (!measure) continue;
      gap = Math.max(gap, lamp.pole.getWorldPosition(p).distanceTo(hand.getWorldPosition(q)));
      down.set(0, 1, 0).applyQuaternion(body.getWorldQuaternion(new THREE.Quaternion()));
      tilt = Math.max(tilt, Math.acos(Math.min(1, down.y)));
      low = Math.min(low, body.getWorldPosition(p).y - 0.56);
    }
  };
  run(1.5, false);
  expect(lamp.pole.visible).toBe(true);
  run(2);
  expect(tilt, 'đứng yên đèn phải rủ thẳng').toBeLessThan(0.2);
  at.moving = true;
  run(6);
  at.moving = false;
  run(3);
  expect(gap).toBeLessThan(0.075);
  expect(tilt).toBeLessThan(0.65);
  expect(low, 'đèn không quệt đất').toBeGreaterThan(0.25);
  let n = 0;
  for (const d of [30, 60, 5]) { v.setDistance(d); run(0.2, false); }
  scene.traverse((o) => void (o.name === 'Den_than' && n++));
  expect(n).toBe(1);
  at.dark = false;
  run(1.5, false);
  expect(lamp.pole.visible).toBe(false);
  expect(lamp.weight).toBe(0);
}, 20_000);
