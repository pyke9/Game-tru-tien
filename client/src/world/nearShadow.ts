/**
 * Near_Shadow (Yêu cầu 1.20 đến 1.22): bóng đổ chi tiết cho một nhóm nhỏ nhân vật quanh camera.
 *
 * Mức Thấp giữ bóng chung 1024 và vẽ đĩa tối (`blobShadow`) dưới chân nhân vật nằm ngoài vùng bóng
 * chung (`InstancedMesh`). API uniform của mức Cao được giữ ổn định để nối depth pass 2048 + PCF 3×3
 * vào shader địa hình/nhân vật mà không đổi caller.
 *
 * `nearShadowSet` là thuần toán (không Three.js) để dễ kiểm thử.
 */
import * as THREE from 'three';
import type { GfxQuality } from '../world/environment';

export const NEAR_SHADOW = {
  mapSize: 2048,
  /** Kích thước ô camera trực giao (m). */
  extent: 20,
  /** Bán kính quanh camera được cân nhắc bật bóng gần (m). */
  radius: 15,
  /** Số tối đa nhân vật được cấp bóng gần. */
  budget: 8,
  /** Layer dùng cho pass bóng gần. */
  layer: 3,
} as const;

/**
 * Tập nhân vật được cấp Near_Shadow theo mảng khoảng cách (m) tới camera, chọn theo ngân sách.
 * Mức Thấp: luôn trả toàn `false` (Property 62).
 */
export function nearShadowSet(dists: readonly number[], q: GfxQuality, budget: number = NEAR_SHADOW.budget): boolean[] {
  const out = new Array<boolean>(dists.length).fill(false);
  if (q !== 'high') return out;
  const order = dists.map((_, i) => i).sort((a, b) => (dists[a] ?? Infinity) - (dists[b] ?? Infinity));
  let used = 0;
  for (const i of order) {
    const d = dists[i];
    if (!(d >= 0) || d > NEAR_SHADOW.radius) break;
    out[i] = true;
    if (++used >= budget) break;
  }
  return out;
}

/**
 * Blob shadow dưới chân nhân vật khi mức Thấp: đĩa tối render bằng `InstancedMesh`, một instance mỗi
 * nhân vật. Mức Cao có bóng chung nên không vẽ (tránh bóng kép).
 */
export class NearShadow {
  readonly uniforms = {
    uNearDepth: { value: null as THREE.Texture | null },
    uNearVp: { value: new THREE.Matrix4() },
    uNearOn: { value: 0 as 0 | 1 },
  };

  // TODO(1.20): nối uniforms vào depth pass 2048 và material.onBeforeCompile. Mức Cao hiện tiếp tục
  // dùng DirectionalLight shadow chung để tránh thay shader địa hình/nhân vật trong cùng đợt animation.

  private blob: THREE.InstancedMesh;
  private matrix = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private quality: GfxQuality = 'high';
  private readonly scene: THREE.Scene;
  private readonly maxInstances: number;

  constructor(scene: THREE.Scene, maxInstances = 64) {
    this.scene = scene;
    this.maxInstances = maxInstances;
    const geom = new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.blob = new THREE.InstancedMesh(geom, mat, maxInstances);
    this.blob.count = 0;
    this.blob.frustumCulled = false;
    this.blob.renderOrder = -1;
    this.blob.visible = false;
    scene.add(this.blob);
  }

  setQuality(q: GfxQuality): void {
    this.quality = q;
    // Cao: bóng chung + Near_Shadow pass (nếu triển khai đầy đủ) → không cần blob.
    // Thấp: blob dưới chân các nhân vật không nằm trong vùng bóng chung.
    this.blob.visible = q === 'low';
    this.uniforms.uNearOn.value = q === 'high' ? 1 : 0;
  }

  /**
   * Cập nhật vị trí đĩa tối. `feetWorld[i]` là tọa độ chân nhân vật thứ i; `shaded[i]` cho biết nhân
   * vật đã nhận bóng chung (true) thì không vẽ blob. Ở mức Cao, blob tắt hoàn toàn.
   */
  update(feetWorld: readonly THREE.Vector3[], shaded: readonly boolean[]): void {
    if (this.quality !== 'low') {
      this.blob.count = 0;
      return;
    }
    let n = 0;
    for (let i = 0; i < feetWorld.length && n < this.maxInstances; i++) {
      if (shaded[i]) continue;
      this.pos.copy(feetWorld[i]);
      this.pos.y += 0.02; // nhấc khỏi mặt đất một chút để tránh z-fight
      this.matrix.makeTranslation(this.pos.x, this.pos.y, this.pos.z);
      this.blob.setMatrixAt(n++, this.matrix);
    }
    this.blob.count = n;
    this.blob.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.blob);
    this.blob.geometry.dispose();
    (this.blob.material as THREE.Material).dispose();
  }
}
