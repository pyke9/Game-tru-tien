import * as THREE from 'three';

/**
 * Giảm lệnh vẽ cho sinh vật đọc từ file GLB: mọi mảnh chung một bộ xương, các mảnh cùng vật liệu gộp làm một,
 * bóng đổ vẽ bằng một lưới nhẹ duy nhất. Hình nhìn thấy không đổi.
 */

type Skinned = THREE.SkinnedMesh;
const isSkinned = (o: THREE.Object3D): o is Skinned => o instanceof THREE.SkinnedMesh;

function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number, out = new Float32Array(a.count * size), at = 0): Float32Array {
  for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[at + i * size + k] = a.getComponent(i, k);
  return out;
}

/**
 * Nén tọa độ khiến mỗi mảnh trong file có ma trận gốc xương riêng, nên máy phải tính cả bộ xương cho từng mảnh.
 * Đưa mọi mảnh về cùng một hệ tọa độ (một lần cho mỗi file) để dùng chung một bộ xương.
 */
export function unifyRig(scene: THREE.Object3D): void {
  let main: THREE.Skeleton | null = null;
  const shift = new THREE.Matrix4();
  const test = new THREE.Matrix4();
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  scene.traverse((m) => {
    if (!isSkinned(m)) return;
    const s = m.skeleton;
    if (!main) {
      main = s;
      return;
    }
    const to: THREE.Skeleton = main;
    if (s === to || s.bones.length !== to.bones.length || s.bones.some((b, i) => b !== to.bones[i])) return;
    shift.copy(to.boneInverses[0]).invert().multiply(s.boneInverses[0]);
    const fits = s.boneInverses.every((inv, i) => {
      test.multiplyMatrices(to.boneInverses[i], shift);
      return test.elements.every((v, k) => Math.abs(v - inv.elements[k]) < 1e-3);
    });
    if (!fits) return;
    let geo = done.get(m.geometry);
    if (!geo) {
      geo = m.geometry.clone();
      geo.setAttribute('position', new THREE.BufferAttribute(floats(geo.attributes.position, 3), 3).applyMatrix4(shift));
      const turn = new THREE.Matrix3().setFromMatrix4(shift);
      const morphs = geo.morphAttributes.position;
      if (morphs && geo.morphTargetsRelative) geo.morphAttributes.position = morphs.map((a) => new THREE.BufferAttribute(floats(a, 3), 3).applyMatrix3(turn));
      geo.boundingBox = geo.boundingSphere = null;
      done.set(m.geometry, geo);
    }
    m.geometry = geo;
    m.bind(to, m.bindMatrix);
  });
}

/** Nhân bản một file sẽ nhân cả bộ xương theo từng mảnh; trả các mảnh về chung một bộ. */
export function shareSkeleton(root: THREE.Object3D): Set<THREE.Skeleton> {
  const kept: THREE.Skeleton[] = [];
  root.traverse((o) => {
    if (!isSkinned(o)) return;
    const s = o.skeleton;
    const same = kept.find((k) => k.boneInverses === s.boneInverses && k.bones.every((b, i) => b === s.bones[i]));
    if (same) o.skeleton = same;
    else kept.push(s);
  });
  return new Set(kept);
}

const merged = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();

/** Gộp hình của các mảnh cùng hệ tọa độ. Kết quả dùng chung cho mọi nhân vật cùng kiểu, nên không được hủy theo từng người. */
function mergedGeometry(parts: readonly THREE.Mesh[], look: boolean): THREE.BufferGeometry {
  const first = parts[0].geometry;
  const key = `${look}|${parts.map((p) => p.geometry.id).join()}`;
  let byKey = merged.get(first);
  if (!byKey) merged.set(first, (byKey = new Map()));
  const old = byKey.get(key);
  if (old) return old;
  const total = parts.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
  const geo = new THREE.BufferGeometry();
  const skin = !!first.attributes.skinIndex;
  const put = (name: string, size: number, Out: typeof Float32Array | typeof Uint16Array) => {
    const out = new Out(total * size);
    let at = 0;
    for (const p of parts) {
      const a = p.geometry.attributes[name];
      const n = p.geometry.attributes.position.count;
      if (a) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[at + i * size + k] = a.getComponent(i, k);
      at += n * size;
    }
    geo.setAttribute(name, new THREE.BufferAttribute(out, size));
  };
  put('position', 3, Float32Array);
  if (skin) {
    put('skinIndex', 4, Uint16Array);
    put('skinWeight', 4, Float32Array);
  }
  if (look) {
    put('normal', 3, Float32Array);
    put('uv', 2, Float32Array);
  }
  const index: number[] = [];
  let base = 0;
  for (const p of parts) {
    const n = p.geometry.attributes.position.count;
    const ix = p.geometry.index;
    for (let i = 0; i < (ix ? ix.count : n); i++) index.push(base + (ix ? ix.getX(i) : i));
    base += n;
  }
  geo.setIndex(index);
  byKey.set(key, geo);
  return geo;
}

/** Các mảnh gộp được với nhau: cùng loại lưới, cùng bộ xương hoặc cùng chỗ gắn. */
function together(parts: readonly THREE.Mesh[]): boolean {
  const a = parts[0];
  return parts.every((p) => {
    if (!p.geometry.attributes.position) return false;
    if (isSkinned(a)) return isSkinned(p) && p.skeleton === a.skeleton && p.bindMatrix.equals(a.bindMatrix);
    return !isSkinned(p) && p.parent === a.parent && p.position.equals(a.position) && p.scale.equals(a.scale) && p.quaternion.equals(a.quaternion);
  });
}

function meshLike(a: THREE.Mesh, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  if (isSkinned(a)) {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(a.skeleton, a.bindMatrix);
    m.boundingSphere = a.boundingSphere;
    m.frustumCulled = a.frustumCulled;
    return m;
  }
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a.position);
  m.quaternion.copy(a.quaternion);
  m.scale.copy(a.scale);
  return m;
}

/** Vật liệu một mặt: Three.js vẽ bóng bằng mặt khuất nắng, nên lưới nhẹ không tự in vệt lên lưới đầy đủ. */
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
SHADOW_ONLY.name = 'ShadowOnly';

/** Một lưới chỉ để đổ bóng, thay cho bóng của từng mảnh. Trả null (và không đụng gì) nếu các mảnh không gộp được. */
export function shadowCaster(parts: readonly THREE.Mesh[]): THREE.Mesh | null {
  if (!parts.length || !together(parts)) return null;
  const own = SHADOW_ONLY;
  const m = meshLike(parts[0], mergedGeometry(parts, false), own);
  m.name = 'ShadowCaster';
  m.castShadow = true;
  m.receiveShadow = false;
  // Lượt vẽ hình không cần lưới này: chỉ mở phạm vi vẽ khi đang vẽ bóng (bóng gần vẽ bằng vật liệu thay thế).
  const range = (n: number) => m.geometry.setDrawRange(0, n);
  m.onBeforeRender = (_r, _s, _c, _g, mat) => range(mat === own ? 0 : Infinity);
  m.onBeforeShadow = () => range(Infinity);
  return m;
}

/** Gộp các mảnh cùng vật liệu để vẽ một lần. Mảnh gốc giữ nguyên `visible`, chỉ rút khỏi lớp vẽ. */
export function mergeSameMaterial(parts: readonly THREE.Mesh[]): { mesh: THREE.Mesh; from: THREE.Mesh[] }[] {
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  for (const p of parts) {
    if (Array.isArray(p.material) || Object.keys(p.geometry.morphAttributes).length || p.geometry.attributes.color) continue;
    const g = groups.get(p.material);
    if (g) g.push(p);
    else groups.set(p.material, [p]);
  }
  const out: { mesh: THREE.Mesh; from: THREE.Mesh[] }[] = [];
  for (const [mat, from] of groups) {
    if (from.length < 2 || !together(from)) continue;
    const mesh = meshLike(from[0], mergedGeometry(from, true), mat);
    mesh.name = 'Merged';
    mesh.receiveShadow = true;
    out.push({ mesh, from });
  }
  return out;
}

/** Quả cầu bao rộng tay để bỏ qua cả nhân vật khi ra ngoài màn hình; `center`, `radius` theo hệ của `root`. */
export function cullSphere(root: THREE.Object3D, meshes: readonly THREE.Object3D[], center: THREE.Vector3, radius: number): void {
  root.updateMatrixWorld(true);
  for (const m of meshes) {
    if (!isSkinned(m)) continue;
    const toLocal = m.matrixWorld.clone().invert().multiply(root.matrixWorld);
    m.boundingSphere = new THREE.Sphere(center.clone(), radius).applyMatrix4(toLocal);
    m.frustumCulled = true;
  }
}
