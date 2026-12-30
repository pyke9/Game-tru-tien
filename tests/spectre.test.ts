import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Spectre } from '../client/src/entities/spectre';

function body() {
  const root = new THREE.Group();
  const add = (name: string, o: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name, ...o }));
    m.castShadow = true;
    root.add(m);
    return m;
  };
  return { root, robe: add('Outfit'), hair: add('Hair', { alphaTest: 0.35, side: THREE.DoubleSide }), eye: add('Eye'), aura: add('Aura', { transparent: true }), caster: add('ShadowOnly') };
}

describe('Chất bóng của tâm ma, phân thân, hồn ma, pháp tướng', () => {
  it('thay vật liệu mà giữ lọn tóc, mắt sáng, ẩn hào quang; tô lại không tạo thêm vật liệu', () => {
    const b = body();
    const robe = b.robe.material;
    const caster = b.caster.material;
    const s = new Spectre({ body: 0x111111, edge: 0xff0000, eyes: 0xffffff });
    s.paint(b.root, 0.016, 1);
    expect(b.robe.material).not.toBe(robe);
    expect(b.hair.material.alphaTest).toBe(0.35);
    expect(b.hair.material.side).toBe(THREE.DoubleSide);
    expect(b.eye.material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect(b.aura.material.visible).toBe(false);
    expect(b.caster.material).toBe(caster);
    expect(b.robe.castShadow).toBe(true);
    const painted = b.robe.material;
    s.paint(b.root, 0.016, 2);
    expect(b.robe.material).toBe(painted);
    // Mảnh hiện ra sau (đổi trang bị, gộp lưới) dùng lại đúng vật liệu của mảnh cùng loại.
    const late = new THREE.Mesh(new THREE.BufferGeometry(), robe);
    b.root.add(late);
    s.paint(b.root, 0.016, 3);
    expect(late.material).toBe(painted);
    s.dispose();
  });
  it('bóng trong suốt không đổ bóng xuống đất', () => {
    const b = body();
    const s = new Spectre({ body: 0x111111, edge: 0xff0000, alpha: [0.05, 0.9] });
    s.paint(b.root, 0.016, 1);
    expect(b.robe.material.transparent).toBe(true);
    expect([b.robe, b.caster].map((m) => m.castShadow)).toEqual([false, false]);
    expect(b.caster.material.visible).toBe(false);
    s.dispose();
  });
});
