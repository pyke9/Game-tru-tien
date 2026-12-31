import * as THREE from 'three';

/** Bản hình khối có pháp tuyến trung bình theo vị trí, để vỏ viền không hở ở cạnh gắt. Dùng chung cho mọi người cầm cùng món. */
const hulls = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
export function hullOf(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const old = hulls.get(src);
  if (old) return old;
  const p = src.attributes.position, n = src.attributes.normal;
  const sums = new Map<string, THREE.Vector3>(), keys: string[] = [], v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    keys.push(key);
    const s = sums.get(key) ?? sums.set(key, new THREE.Vector3()).get(key)!;
    s.add(v.fromBufferAttribute(n, i));
  }
  const out = new Float32Array(p.count * 3);
  keys.forEach((k, i) => v.copy(sums.get(k)!).normalize().toArray(out, i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', p);
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  g.setIndex(src.index);
  hulls.set(src, g);
  return g;
}

/**
 * Đường viền sáng quanh vũ khí cầm tay theo phẩm chất: vỏ mỏng lật mặt, nở theo pháp tuyến trong không gian nhìn
 * nên dày gần như nhau ở mọi khoảng cách và chỉ ló ra ngoài mép, không phủ lên vân lưỡi.
 */
export class WeaponEdge {
  readonly material = new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false });
  private shells: THREE.Mesh[] = [];

  constructor() {
    this.material.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace(
        '#include <project_vertex>',
        `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  mvPosition.xyz += normalize(normalMatrix * normal) * clamp(-mvPosition.z * 0.0026, 0.003, 0.02);
  gl_Position = projectionMatrix * mvPosition;
  // Lùi độ sâu ra sau vũ khí: vỏ của mảnh này không phủ lên mảnh bên cạnh.
  vec4 behind = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - 0.07, 1.0);
  gl_Position.z = behind.z / behind.w * gl_Position.w;`,
      );
    };
    this.material.customProgramCacheKey = () => 'weapon-edge';
  }

  /** Bọc các bản cầm tay; vải mỏng (vật liệu hai mặt, có mép trong suốt) không bọc vì vỏ sẽ phủ lên mặt vải. */
  attach(copies: readonly THREE.Object3D[]): void {
    this.detach();
    const meshes: THREE.Mesh[] = [];
    for (const c of copies) c.traverse((o) => {
      const m = o instanceof THREE.Mesh ? o.material : null;
      if (m instanceof THREE.MeshStandardMaterial && m.name !== 'Tassel' && !m.alphaTest && !m.transparent && (o as THREE.Mesh).geometry.attributes.normal) meshes.push(o as THREE.Mesh);
    });
    for (const m of meshes) {
      const shell = new THREE.Mesh(hullOf(m.geometry), this.material);
      shell.name = 'enhanceEdge';
      shell.visible = false;
      m.add(shell);
      this.shells.push(shell);
    }
  }
  set(color: string, strength: number): void {
    this.material.color.set(color);
    this.material.opacity = strength;
    for (const s of this.shells) s.visible = strength > 0;
  }
  detach(): void {
    for (const s of this.shells) s.removeFromParent();
    this.shells = [];
  }
  dispose(): void {
    this.detach();
    this.material.dispose();
  }
}
