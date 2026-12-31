import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sleepHidden } from '../client/src/entities/sleepHidden';
import { LodInstances } from '../client/src/world/lodInstances';
import { ProgramKeeper } from '../client/src/world/programKeeper';
import { THIN, thinTile } from '../client/src/world/terrain';
import { ViewCull } from '../client/src/world/viewCull';

// X24: các khoản tiết kiệm khi đông người không được đổi hình người chơi thấy.
describe('Cây và đá ngoài khung nhìn', () => {
  const camera = (yaw: number, pitch: number, x = 0, z = 0) => {
    const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
    c.position.set(x, 4, z);
    c.rotation.set(pitch, yaw, 0, 'YXZ');
    c.updateMatrixWorld();
    return c;
  };

  it('không bao giờ bỏ cây còn thấy được, kể cả khi đã xoay và dời sát ngưỡng xếp lại', () => {
    const cull = new ViewCull(), v = new THREE.Vector3();
    let dropped = 0, checked = 0;
    for (let i = 0; i < 60; i++) {
      const yaw = i * 0.7, pitch = -1.2 + (i % 9) * 0.2;
      expect(cull.follow(camera(yaw, pitch))).toBe(true);
      const now = camera(yaw + 0.1 * (i % 2 ? 1 : -1), pitch + 0.1, 5, -5);
      expect(cull.follow(now)).toBe(false);
      for (let a = 0; a < 6.28; a += 0.13) for (const d of [14, 40, 90, 200]) {
        const x = 5 + Math.sin(a) * d, z = -5 + Math.cos(a) * d;
        checked++;
        if (cull.sees(x, 0, z)) continue;
        dropped++;
        // Thân và tán: từ gốc tới 14 m, rộng 5 m mỗi bên.
        for (const h of [0, 7, 14]) for (const s of [-5, 0, 5]) {
          v.set(x + Math.cos(a) * s, h, z - Math.sin(a) * s).project(now);
          expect(v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1, `góc ${a} xa ${d}`).toBe(false);
        }
      }
    }
    expect(dropped / checked).toBeGreaterThan(0.35);
  });

  it('cây quanh người chơi luôn giữ để đổ bóng, cây sau lưng ở xa thì bỏ', () => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
    [[0, 6], [0, 150], [0, -150]].forEach(([x, z], i) => im.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0, z)));
    const cull = new ViewCull();
    cull.follow(camera(0, 0));
    const lod = new LodInstances(im, null);
    lod.update(cull.position, new THREE.Vector3(), { far: 45, radius: 240, shadow: 60 }, cull);
    expect([...im.instanceMatrix.array].filter((_, i) => i % 16 === 14).slice(0, im.count)).toEqual([6, -150]);
  });
});

describe('Lưới đất thưa', () => {
  const res = 16, id = (x: number, z: number) => z * (res + 1) + x;
  it.each(THIN.map((t) => t.step))('bước %i: phủ kín ô, mép giữ đủ đỉnh gốc, mặt nào cũng ngửa lên', (s) => {
    const ids = thinTile(res, 8, 0, 8, 8, s), xy = (i: number) => [i % (res + 1), Math.floor(i / (res + 1))];
    let area = 0;
    const edges = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 3) {
      const [a, b, c] = [ids[i], ids[i + 1], ids[i + 2]], [ax, az] = xy(a), [bx, bz] = xy(b), [cx, cz] = xy(c);
      const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      expect(up).toBeGreaterThan(0);
      area += up / 2;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) edges.set(`${Math.min(p, q)}-${Math.max(p, q)}`, (edges.get(`${Math.min(p, q)}-${Math.max(p, q)}`) ?? 0) + 1);
    }
    expect(area).toBe(64);
    expect(ids.length / 3).toBeLessThan(128 * (s === 2 ? 0.6 : 0.4));
    // Cạnh chỉ có một mặt là mép ô: phải là đúng các đoạn dài một mắt lưới, trùng với ô dày bên cạnh.
    const rim = [...edges].filter(([, n]) => n === 1).map(([k]) => k).sort(), want: string[] = [];
    for (let k = 0; k < 8; k++) want.push(`${id(8 + k, 0)}-${id(9 + k, 0)}`, `${id(8 + k, 8)}-${id(9 + k, 8)}`, `${id(8, k)}-${id(8, k + 1)}`, `${id(16, k)}-${id(16, k + 1)}`);
    expect(rim).toEqual(want.sort());
    expect([...edges.values()].every((n) => n <= 2)).toBe(true);
  });
});

it('shader đã dựng không bị xóa khi hiệu ứng tắt', () => {
  const keep = new ProgramKeeper(), a = { usedTimes: 1 }, b = { usedTimes: 2 };
  keep.hold([a]);
  keep.hold([a]);
  keep.hold([a, b]);
  expect([a.usedTimes, b.usedTimes]).toEqual([2, 3]);
  keep.hold(null);
});

it('nhóm ẩn không tính lại vị trí; hiện lại thì đúng ngay, và hỏi vị trí lúc ẩn vẫn đúng', () => {
  const root = new THREE.Group(), body = sleepHidden(new THREE.Group()), hand = new THREE.Object3D();
  root.add(body);
  body.add(hand);
  hand.position.x = 1;
  root.updateMatrixWorld();
  body.visible = false;
  root.position.x = 10;
  root.updateMatrixWorld();
  expect(hand.matrixWorld.elements[12]).toBe(1);
  expect(hand.getWorldPosition(new THREE.Vector3()).x).toBe(11);
  hand.matrixWorld.identity();
  body.visible = true;
  root.updateMatrixWorld();
  expect(hand.matrixWorld.elements[12]).toBe(11);
});
