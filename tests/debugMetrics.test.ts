import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { estimateTextureMemory } from '../client/src/ui/debugMetrics';

describe('debug metrics', () => {
  it('đếm texture duy nhất theo kích thước thật và mip 1,33', () => {
    const scene = new THREE.Scene();
    const data = new Uint8Array(64 * 32 * 4);
    const texture = new THREE.DataTexture(data, 64, 32);
    texture.generateMipmaps = true;
    const materialA = new THREE.MeshBasicMaterial({ map: texture });
    const materialB = new THREE.MeshBasicMaterial({ alphaMap: texture });
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), materialA), new THREE.Mesh(new THREE.BoxGeometry(), materialB));

    const stats = estimateTextureMemory(scene, 1);
    expect(stats.known).toBe(1);
    expect(stats.total).toBe(1);
    expect(stats.bytes).toBeCloseTo(64 * 32 * 4 * 1.33);

    texture.dispose();
    materialA.dispose();
    materialB.dispose();
  });

  it('dùng fallback 512² cho texture renderer không có metadata', () => {
    const stats = estimateTextureMemory(new THREE.Scene(), 2);
    expect(stats.known).toBe(0);
    expect(stats.total).toBe(2);
    expect(stats.bytes).toBeCloseTo(2 * 512 * 512 * 4 * 1.33);
  });

  it('không coi texture không có kích thước là 1x1 đã biết', () => {
    const scene = new THREE.Scene();
    const texture = new THREE.Texture();
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map: texture })));
    const stats = estimateTextureMemory(scene, 1);
    expect(stats.known).toBe(0);
    expect(stats.bytes).toBeCloseTo(512 * 512 * 4 * 1.33);
  });
});
