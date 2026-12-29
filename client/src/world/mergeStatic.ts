import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Mesh có vật liệu gió hoặc shader riêng tính theo tọa độ cục bộ, gộp lại sẽ sai chuyển động. */
const movesByShader = (m: THREE.Material): boolean => m instanceof THREE.ShaderMaterial || Object.hasOwn(m, 'onBeforeCompile');

/** Gộp các mesh cùng vật liệu trong `list` rồi gắn vào `parent`; trả về số mesh đã bớt. */
function mergeInto(parent: THREE.Object3D, list: readonly THREE.Object3D[], keep: (o: THREE.Mesh) => boolean, toParent: (m: THREE.Mesh) => THREE.Matrix4): number {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const o of list) {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh || Array.isArray(o.material)) continue;
    if (o.children.length || !o.visible || movesByShader(o.material) || keep(o) || Object.keys(o.geometry.morphAttributes).length) continue;
    const attrs = Object.keys(o.geometry.attributes).sort().join();
    const key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, attrs, !!o.geometry.index].join('|');
    const group = groups.get(key);
    if (group) group.push(o);
    else groups.set(key, [o]);
  }
  let saved = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const parts = group.map((m) => m.geometry.clone().applyMatrix4(toParent(m)));
    const geo = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, group[0].material);
    mesh.castShadow = group[0].castShadow;
    mesh.receiveShadow = group[0].receiveShadow;
    mesh.renderOrder = group[0].renderOrder;
    for (const m of group) m.removeFromParent();
    parent.add(mesh);
    saved += group.length - 1;
  }
  return saved;
}

/** Công trình đứng yên: gộp mọi mesh trong cả cây con. */
export function mergeStatic(root: THREE.Object3D, keep: (o: THREE.Mesh) => boolean = () => false): number {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const all: THREE.Object3D[] = [];
  root.traverse((o) => void all.push(o));
  return mergeInto(root, all, keep, (m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
}

/** Sinh vật có khớp: chỉ gộp các mesh cùng một khớp, nên khớp vẫn cử động như cũ. */
export function mergeJoints(root: THREE.Object3D, keep: (o: THREE.Mesh) => boolean = () => false): number {
  const nodes: THREE.Object3D[] = [];
  root.traverse((o) => void nodes.push(o));
  let saved = 0;
  for (const n of nodes) {
    if (!n.children.length) continue;
    saved += mergeInto(n, [...n.children], keep, (m) => {
      m.updateMatrix();
      return m.matrix;
    });
  }
  return saved;
}
