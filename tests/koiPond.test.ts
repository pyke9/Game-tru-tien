import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { KoiPond, POND_FAR } from '../client/src/world/koiPond';
import { WATER_LEVEL } from '../shared/constants';
import { MONSTERS, SPAWN_ZONES } from '../shared/data/monsters';
import { getHeightfield } from '../shared/terrain';
import { POND, swim } from '../shared/world/koiPond';
import { loadGlb } from './helpers/glb';

// N10: đàn cá ở Vũng Cá. Đo trên file GLB, mặt nước và đáy hồ thật.
const hf = getHeightfield(), far = new THREE.Vector3(POND.x + 20, WATER_LEVEL + 2, POND.z);
async function pond() {
  const p = new KoiPond(hf, () => loadGlb('ca_canh'));
  p.update(far, 0);
  await vi.waitFor(() => expect(p.fish).toBeTruthy());
  return p;
}
/** Hộp bao của từng con ở khung hiện tại. */
function boxes(p: KoiPond): THREE.Box3[] {
  p.fish!.geometry.computeBoundingBox();
  const m = new THREE.Matrix4();
  return Array.from({ length: POND.fish }, (_, i) => { p.fish!.getMatrixAt(i, m); return p.fish!.geometry.boundingBox!.clone().applyMatrix4(m); });
}

describe('Vũng Cá', () => {
  it('cá luôn nằm giữa mặt nước và đáy, không chạm bờ, kể cả khi có người lội giữa vũng', async () => {
    const p = await pond(), me = new THREE.Vector3();
    let top = -9, low = 9, out = 0, jump = 0;
    const m = new THREE.Matrix4(), a = new THREE.Vector3(), old: THREE.Vector3[] = [];
    for (let n = 0; n < 30 * 150; n++) {
      const t = n / 30, r = 3 * Math.sin(t * 0.3);
      if (t < 60) me.copy(far);
      else me.set(POND.x + Math.cos(t * 0.7) * r, hf.heightAt(POND.x, POND.z), POND.z + Math.sin(t * 0.5) * r);
      p.update(me, t);
      for (let i = 0; i < POND.fish; i++) {
        p.fish!.getMatrixAt(i, m);
        a.setFromMatrixPosition(m);
        out = Math.max(out, Math.hypot(a.x - POND.x, a.z - POND.z));
        if (old[i]) jump = Math.max(jump, old[i].distanceTo(a) * 30);
        (old[i] ??= new THREE.Vector3()).copy(a);
      }
      if (n % 10 === 0) for (const b of boxes(p)) {
        top = Math.max(top, b.max.y);
        for (const x of [b.min.x, b.max.x]) for (const z of [b.min.z, b.max.z]) low = Math.min(low, b.min.y - hf.heightAt(x, z));
      }
    }
    expect(top, 'vây lưng không nhô khỏi nước').toBeLessThan(WATER_LEVEL);
    expect(low, 'bụng không chạm đáy').toBeGreaterThan(0.1);
    expect(out).toBeLessThanOrEqual(POND.r + 1e-3);
    expect(jump, 'không nhảy cóc (m/s)').toBeLessThan(5);
  });

  it('đường bơi tự nó nằm trong vũng; người tới gần thì cá dạt ra', async () => {
    for (let i = 0; i < POND.fish; i++) for (let t = 0; t < 900; t += 0.5) { const s = swim(i, t); expect(Math.hypot(s.x, s.z)).toBeLessThan(POND.r); }
    const p = await pond(), me = new THREE.Vector3(), m = new THREE.Matrix4();
    const nearest = () => Math.min(...Array.from({ length: POND.fish }, (_, i) => { p.fish!.getMatrixAt(i, m); return Math.hypot(m.elements[12] - me.x, m.elements[14] - me.z); }));
    let calm = 0, scared = 0;
    me.set(POND.x + 1, hf.heightAt(POND.x, POND.z), POND.z);
    const up = me.clone().setY(WATER_LEVEL + 20); // bay phía trên thì cá không sợ
    for (let n = 1; n < 600; n++) { p.update(up, n / 30); calm += nearest(); }
    for (let n = 600; n < 1200; n++) { p.update(me, n / 30); if (n > 660) scared += nearest() * (599 / 539); }
    expect(scared).toBeGreaterThan(calm * 1.2);
  });

  it('ẩn từ xa, chỉ tải khi tới gần, lỗi mạng thì thử lại chứ không làm hỏng cảnh', async () => {
    let calls = 0;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = new KoiPond(hf, async () => { if (++calls === 1) throw new Error('mất mạng'); return loadGlb('ca_canh'); });
    p.update(new THREE.Vector3(POND.x + 300, 10, POND.z), 0);
    expect([calls, p.group.visible]).toEqual([0, false]);
    p.update(far, 1);
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    await Promise.resolve();
    p.update(far, 5);
    expect([calls, p.group.visible]).toEqual([1, true]);
    await vi.waitFor(() => { p.update(far, 25); expect(p.fish).toBeTruthy(); });
    expect(calls).toBe(2);
    p.update(new THREE.Vector3(POND.x + POND_FAR + 1, 10, POND.z), 26);
    expect(p.group.visible).toBe(false);
    warn.mockRestore();
  });

  it('không phải mục tiêu chiến đấu, không bãi quái nào chạm tới, lưới nhẹ', async () => {
    expect(MONSTERS.some((m) => m.id === 'ca_canh')).toBe(false);
    for (const z of SPAWN_ZONES) expect(Math.hypot(z.x - POND.x, z.z - POND.z) - z.radius).toBeGreaterThan(30);
    const p = await pond();
    p.group.traverse((o) => expect(o.userData.id).toBeUndefined());
    expect(p.fish!.geometry.index!.count / 3).toBeLessThan(4000);
  });
});
