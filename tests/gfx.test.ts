import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ADAPT, GFX, GFX_ORDER, ResolutionGovernor } from '../client/src/world/gfx';
import { mergeJoints, mergeStatic } from '../client/src/world/mergeStatic';

/** Chạy `seconds` giây ở tốc độ khung hình phụ thuộc độ nét hiện tại. */
function run(g: ResolutionGovernor, seconds: number, fps: (scale: number) => number): number[] {
  const seen: number[] = [];
  for (let t = 0; t < seconds; ) {
    const dt = 1 / fps(g.scale);
    if (g.frame(dt)) seen.push(g.scale);
    t += dt;
  }
  return seen;
}

describe('Mức đồ họa', () => {
  it('mức thấp hơn không bao giờ nặng hơn', () => {
    for (let i = 1; i < GFX_ORDER.length; i++) {
      const a = GFX[GFX_ORDER[i - 1]];
      const b = GFX[GFX_ORDER[i]];
      for (const k of ['pixelRatio', 'msaa', 'shadowSize', 'grass', 'trees', 'treeShadows', 'npcDist'] as const) expect(b[k], k).toBeLessThanOrEqual(a[k]);
    }
  });
  it('máy khỏe giữ nguyên độ nét, máy yếu dừng ở mức sàn', () => {
    const fast = new ResolutionGovernor(0.6);
    expect(run(fast, 20, () => 60)).toEqual([]);
    const slow = new ResolutionGovernor(0.6);
    run(slow, 20, () => 12);
    expect(slow.scale).toBe(0.6);
  });
  it('không nhảy qua lại khi mức nét hơn làm hụt khung hình', () => {
    const g = new ResolutionGovernor(0.6);
    run(g, 20, (s) => (s > 0.75 ? 30 : 60));
    const later = run(g, 60, (s) => (s > 0.75 ? 30 : 60));
    expect(later).toEqual([]);
    expect(g.scale).toBeLessThanOrEqual(0.75);
  });
  it('khung hình khựng do chuyển tab không làm giảm độ nét', () => {
    const g = new ResolutionGovernor(0.6);
    for (let i = 0; i < 50; i++) expect(g.frame(1)).toBe(false);
    expect(g.scale).toBe(1);
    expect(ADAPT.lowFps).toBeLessThan(ADAPT.highFps);
  });
});

describe('Gộp mesh', () => {
  const box = (m: THREE.Material, x: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    b.position.x = x;
    return b;
  };
  it('công trình: cùng vật liệu gộp làm một, giữ nguyên vị trí', () => {
    const m = new THREE.MeshStandardMaterial();
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.position.set(10, 0, 0);
    inner.add(box(m, 1));
    root.add(box(m, 0), inner, box(new THREE.MeshStandardMaterial(), 5));
    const before = new THREE.Box3().setFromObject(root);
    expect(mergeStatic(root)).toBe(1);
    const after = new THREE.Box3().setFromObject(root);
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-5);
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-5);
  });
  it('sinh vật: không gộp qua khớp, không đụng vật liệu có chuyển động riêng', () => {
    const m = new THREE.MeshStandardMaterial();
    const windy = new THREE.MeshStandardMaterial();
    windy.onBeforeCompile = () => {};
    const root = new THREE.Group();
    const joint = new THREE.Group();
    joint.add(box(m, 1), box(m, 2));
    root.add(box(m, 0), joint, box(windy, 3), box(windy, 4));
    expect(mergeJoints(root)).toBe(1);
    expect(joint.children.length).toBe(1);
    expect(root.children.length).toBe(4);
  });
});
