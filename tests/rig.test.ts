import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { describe, expect, it, vi } from 'vitest';
import { mergeSameMaterial, shadowCaster, shareSkeleton, unifyRig } from '../client/src/entities/rig';
import { LodInstances } from '../client/src/world/lodInstances';

/** Hai mảnh chung khớp, mỗi mảnh nén tọa độ theo tỉ lệ và gốc riêng như file GLB thật. */
function rigged() {
  const root = new THREE.Group();
  const hip = new THREE.Bone();
  const arm = new THREE.Bone();
  arm.position.set(0, 1, 0);
  hip.add(arm);
  root.add(hip);
  root.updateMatrixWorld(true);
  const mat = new THREE.MeshStandardMaterial();
  const part = (name: string, scale: number, at: THREE.Vector3) => {
    const pack = new THREE.Matrix4().compose(at, new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale));
    const geo = new THREE.BoxGeometry(0.2, 0.4, 0.2).translate(0, 1.2, 0);
    geo.applyMatrix4(pack.clone().invert());
    const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4).fill(1), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
    const m = new THREE.SkinnedMesh(geo, mat);
    m.name = name;
    m.bind(new THREE.Skeleton([hip, arm], [hip, arm].map((b) => b.matrixWorld.clone().invert().multiply(pack))), new THREE.Matrix4());
    root.add(m);
    return m;
  };
  return { root, arm, a: part('A', 0.5, new THREE.Vector3(0.1, 0, 0)), b: part('B', 2, new THREE.Vector3(0, 0.7, -0.3)) };
}
const corner = (m: THREE.SkinnedMesh, i: number) => m.getVertexPosition(i, new THREE.Vector3());

describe('Gộp bộ xương và lưới của file GLB', () => {
  it('đưa mọi mảnh về một bộ xương mà đỉnh vẫn đứng nguyên chỗ, kể cả khi khớp đã xoay', () => {
    const { root, arm, a, b } = rigged();
    arm.rotation.z = 0.7;
    root.updateMatrixWorld(true);
    for (const m of [a, b]) m.skeleton.update();
    const before = [0, 7, 13].map((i) => corner(b, i));
    unifyRig(root);
    expect(b.skeleton).toBe(a.skeleton);
    [0, 7, 13].forEach((i, k) => expect(corner(b, i).distanceTo(before[k])).toBeLessThan(1e-5));
  });

  it('nhân bản xong các mảnh vẫn chung một bộ xương, không dùng chung với bản gốc', () => {
    const { root, a } = rigged();
    unifyRig(root);
    const copy = clone(root);
    const kept = shareSkeleton(copy);
    expect(kept.size).toBe(1);
    expect(kept.has(a.skeleton)).toBe(false);
  });

  it('gộp mảnh cùng vật liệu và tạo một lưới đổ bóng; hình gộp dùng lại cho người sau', () => {
    const { root, a, b } = rigged();
    expect(shadowCaster([a, b])).toBeNull(); // chưa chung bộ xương thì để nguyên
    unifyRig(root);
    const [one] = mergeSameMaterial([a, b]);
    expect(one.from).toEqual([a, b]);
    expect(one.mesh.geometry.attributes.position.count).toBe(48);
    expect(mergeSameMaterial([a, b])[0].mesh.geometry).toBe(one.mesh.geometry);
    const cast = shadowCaster([a, b])!;
    expect(cast.castShadow).toBe(true);
    expect((cast.material as THREE.Material).colorWrite).toBe(false);
    expect(shadowCaster([])).toBeNull();
  });
});

describe('LodInstances', () => {
  it('gần dùng hình đầy đủ, xa dùng hình thưa, ngoài tầm thì bỏ; vật gần người chơi xếp đầu để đổ bóng', () => {
    const geo = new THREE.BoxGeometry();
    const mat = new THREE.MeshBasicMaterial();
    const xs = [30, 5, 100, 500];
    const near = new THREE.InstancedMesh(geo, mat, xs.length);
    xs.forEach((x, i) => near.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0)));
    const lod = new LodInstances(near, new THREE.InstancedMesh(geo, mat, xs.length));
    const o = new THREE.Vector3();
    lod.update(o, o, { far: 50, radius: 200, shadow: 0 });
    expect([near.count, lod.far!.count]).toEqual([2, 1]);
    expect(near.userData.near).toBe(1);
    expect(near.instanceMatrix.array[12]).toBe(5);
    lod.update(new THREE.Vector3(480, 0, 0), o, { far: 50, radius: 200, shadow: 0 });
    expect([near.count, lod.far!.count]).toEqual([1, 0]);
  });
});

describe('Quái tạo lúc file còn đang tải', () => {
  it('được thay bằng model GLB khi tải xong, không kẹt ở bản dựng bằng code', async () => {
    vi.resetModules();
    const T = await import('three');
    const scene = new T.Group();
    scene.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()));
    const animations = ['Idle', 'Attack'].map((n) => new T.AnimationClip(n, 1, []));
    let open = () => {};
    const gate = new Promise<void>((r) => (open = r));
    vi.doMock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
      GLTFLoader: class {
        setMeshoptDecoder() { return this; }
        async loadAsync(url: string) {
          await gate;
          if (!url.includes('thanh_lang')) throw new Error('bỏ qua');
          return { scene, animations };
        }
      },
    }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { preloadModels } = await import('../client/src/entities/modelLibrary');
    const { proceduralFactory } = await import('../client/src/entities/modelApi');
    const { GltfMonster } = await import('../client/src/entities/gltfMonster');
    const { getMonster } = await import('../shared/data/monsters');
    const done = preloadModels();
    const view = proceduralFactory.monster(getMonster('thanh_lang')!);
    expect(view.root.children).toHaveLength(0);
    expect(view.height).toBeGreaterThan(0.5);
    open();
    await done;
    expect(view.root.children).toHaveLength(1);
    expect((view as unknown as { view: unknown }).view).toBeInstanceOf(GltfMonster);
    warn.mockRestore();
    vi.doUnmock('three/examples/jsm/loaders/GLTFLoader.js');
  });
});
