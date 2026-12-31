import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GUEST, GuestWatch, LOOK, type Guest } from '../client/src/entities/motion/lookAt';
import { NpcView } from '../client/src/entities/npcView';
import { getNpc } from '../shared/data/npcs';
import { realPerson } from './helpers/person';

const me = { x: 0, y: 1.6, z: 0 };
const guest = (id: number, x: number, z: number): Guest => ({ id, x, y: 1.6, z });
/** Chạy `sec` giây ở 30 FPS, trả các mục tiêu nối tiếp (bỏ lặp). */
function follow(sec: number, at: (t: number) => Guest[], w = new GuestWatch()) {
  const seen: (number | null)[] = [];
  const marks: number[] = [];
  for (let i = 0; i < sec * 30; i++) {
    const id = w.pick(me, 0, at(i / 30), i / 30)?.id ?? null;
    if (seen.at(-1) !== id) { seen.push(id); marks.push(i / 30); }
  }
  return { seen, marks };
}

describe('S3 · chọn khách để nhìn', () => {
  it('hai người đi ngang ngược chiều: không đảo qua lại', () => {
    for (const gap of [0, 0.4, 1, 1.4]) {
      const { seen } = follow(8, (t) => [guest(1, -6 + t * 1.5, 3), guest(2, 6 - t * 1.5, 3 + gap)]);
      const changes = seen.filter((x) => x !== null).length;
      expect(changes, `cách nhau ${gap} m: ${seen.join()}`).toBeLessThanOrEqual(2);
    }
  });

  it('hai người đứng cạnh nhau, nhích qua nhích lại: chỉ nhìn một người', () => {
    const { seen } = follow(6, (t) => [guest(1, -0.6, 3 + 0.5 * Math.sin(t * 5)), guest(2, 0.6, 3 - 0.5 * Math.sin(t * 5))]);
    expect(seen.length).toBe(1);
  });

  it('đứng ngay mép tầm nhìn hay mép góc nhìn: không bật tắt', () => {
    expect(follow(6, (t) => [guest(1, 0, GUEST.near - 0.05 + 0.3 * Math.sin(t * 6))]).seen.filter((x) => x === 1).length).toBe(1);
    const a = (t: number) => GUEST.yaw - 0.02 + 0.08 * Math.sin(t * 6);
    expect(follow(6, (t) => [guest(1, 3 * Math.sin(a(t)), 3 * Math.cos(a(t)))]).seen.filter((x) => x === 1).length).toBe(1);
  });

  it('người gần hơn hẳn thì được đổi sang, nhưng chỉ sau khi nhìn người trước đủ lâu; người sau lưng không được nhìn', () => {
    const { seen, marks } = follow(4, (t) => [guest(1, 1, 5), ...(t > 0.3 ? [guest(2, -1, 2)] : [])]);
    expect(seen).toEqual([1, 2]);
    expect(marks[1]).toBeGreaterThanOrEqual(GUEST.hold);
    expect(follow(3, () => [guest(1, 0, -2)]).seen).toEqual([null]);
  });

  it('khách đứng mãi thì có lúc đưa mắt đi, rồi nhìn lại', () => {
    expect(follow(GUEST.attention + GUEST.aside + 2, () => [guest(1, 0, 3)]).seen).toEqual([1, null, 1]);
  });
});

describe('S3 · cổ quay trên người thật', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterAll(() => void vi.unstubAllGlobals());

  async function npc(id: 'ba_to' | 'han_thiet') {
    const model = await realPerson(id);
    const v = new NpcView(getNpc(id)!, 0, { character: () => model, monster: () => { throw new Error('không dùng'); } });
    new THREE.Scene().add(v.root);
    const neck = model as unknown as { yaw: number };
    return { v, model, neck, def: getNpc(id)! };
  }

  it.each([30, 60])('%i FPS: khách chạy vòng quanh, cổ không vượt giới hạn, không giật; đi khuất thì quay về', async (fps) => {
    const { v, neck, def } = await npc('ba_to');
    const base = v.root.rotation.y;
    let last = 0, top = 0, wide = 0;
    for (let i = 0; i < fps * 12; i++) {
      const a = base + (i / fps) * 0.9, g = { id: 5, x: def.x + 5 * Math.sin(a), y: 1.6, z: def.z + 5 * Math.cos(a) };
      v.update(1 / fps, i / fps, undefined, false, undefined, undefined, [g]);
      top = Math.max(top, Math.abs(neck.yaw - last) * fps);
      wide = Math.max(wide, Math.abs(neck.yaw));
      last = neck.yaw;
    }
    expect(wide).toBeGreaterThan(0.5);
    expect(wide).toBeLessThan(LOOK.headYaw);
    expect(top).toBeLessThan(GUEST.rate + 0.01);
    for (let i = 0; i < fps * 3; i++) v.update(1 / fps, 12 + i / fps, undefined, false, undefined, undefined, []);
    expect(Math.abs(neck.yaw)).toBeLessThan(0.02);
  }, 20_000);

  it('ở mức chi tiết giảm vẫn quay đầu nhìn khách', async () => {
    const { v, neck, def } = await npc('ba_to');
    v.setDistance(14);
    const a = v.root.rotation.y + 0.8;
    for (let i = 0; i < 60; i++) v.update(1 / 30, i / 30, undefined, false, undefined, undefined, [{ id: 5, x: def.x + 5 * Math.sin(a), y: 1.6, z: def.z + 5 * Math.cos(a) }]);
    expect(neck.yaw).toBeGreaterThan(0.5);
  });

  it('đang nhìn khách thì đầu không quay thêm vì động tác ngó quanh', async () => {
    const { v, model, def } = await npc('ba_to');
    const head = model.root.getObjectByName('Head')!, f = new THREE.Vector3();
    const a = v.root.rotation.y + 0.95, g = { id: 5, x: def.x + 5 * Math.sin(a), y: 1.6, z: def.z + 5 * Math.cos(a) };
    let wide = 0;
    for (let i = 0; i < 30 * 30; i++) {
      v.update(1 / 30, i / 30, undefined, false, undefined, undefined, [g]);
      v.root.updateMatrixWorld(true);
      if (i < 30 || !(model as unknown as { look: { npcDialog: unknown } }).look.npcDialog) continue;
      f.setFromMatrixColumn(head.matrixWorld, 2);
      const yaw = Math.atan2(f.x, f.z) - v.root.rotation.y;
      wide = Math.max(wide, Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))));
    }
    expect(wide).toBeLessThan((75 * Math.PI) / 180);
  }, 20_000);

  it('thợ rèn đang gõ thì mắt ở phôi, nghỉ giữa hai lượt mới liếc khách, nhịp gõ không đổi', async () => {
    const strikes = async (guests: Guest[]) => {
      const { v, model, neck, def } = await npc('han_thiet');
      const yaw = v.root.rotation.y + 0.7, g = guests.map((x) => ({ ...x, x: def.x + 4 * Math.sin(yaw), z: def.z + 4 * Math.cos(yaw) }));
      const beats: number[] = [];
      let busy = 0, rest = 0, n = 0, since = 0;
      for (let i = 0; i < 60 * 16; i++) {
        v.update(1 / 60, i / 60, undefined, false, undefined, undefined, g);
        const w = model.work!;
        if (w.strikes !== n) { n = w.strikes; beats.push(i); }
        since = w.free ? 0 : since + 1;
        // Bắt đầu gõ lại thì đầu có nửa giây để về phôi.
        if (since > 45) busy = Math.max(busy, Math.abs(neck.yaw));
        else if (w.free && i > 60) rest = Math.max(rest, Math.abs(neck.yaw));
      }
      return { beats, busy, rest };
    };
    const [alone, seen] = [await strikes([]), await strikes([guest(1, 0, 0)])];
    expect(seen.beats).toEqual(alone.beats);
    expect(seen.busy).toBeLessThan(0.03);
    expect(seen.rest).toBeGreaterThan(0.35);
  }, 20_000);
});
