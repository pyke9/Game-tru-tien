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

  private blob: THREE.InstancedMesh;
  private target: THREE.WebGLRenderTarget;
  private camera: THREE.OrthographicCamera;
  private depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  private matrix = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private quality: GfxQuality = 'high';
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly maxInstances: number;
  private gpuMs: number | null = null;
  private query: WebGLQuery | null = null;
  private queryActive = false;
  private timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;

  get gpuStatus(): string {
    if (this.quality !== 'high') return 'Tắt (Thấp)';
    return this.gpuMs === null ? 'Đang đo / không hỗ trợ' : `${this.gpuMs.toFixed(3)} ms`;
  }

  get blobCount(): number {
    return this.blob.count;
  }

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, maxInstances = 64) {
    this.scene = scene;
    this.renderer = renderer;
    this.maxInstances = maxInstances;
    this.target = new THREE.WebGLRenderTarget(NEAR_SHADOW.mapSize, NEAR_SHADOW.mapSize, {
      depthBuffer: true,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });
    this.target.texture.name = 'NearShadowDepth';
    const half = NEAR_SHADOW.extent * 0.5;
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 60);
    this.camera.layers.set(NEAR_SHADOW.layer);
    this.uniforms.uNearDepth.value = this.target.texture;
    const gl = renderer.getContext();
    if (gl instanceof WebGL2RenderingContext) {
      this.timerExt = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.timerExt;
    }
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
  update(
    feetWorld: readonly THREE.Vector3[],
    shaded: readonly boolean[],
    casters: readonly THREE.Object3D[] = [],
  ): void {
    if (this.quality === 'high') {
      this.blob.count = 0;
      if (feetWorld[0]) this.renderDepth(feetWorld[0], casters);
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
    this.target.dispose();
    this.depthMaterial.dispose();
    const gl = this.renderer.getContext();
    if (gl instanceof WebGL2RenderingContext && this.query) gl.deleteQuery(this.query);
  }

  private renderDepth(center: THREE.Vector3, casters: readonly THREE.Object3D[]): void {
    this.pollQuery();
    const enabled: THREE.Object3D[] = [];
    for (const root of casters) root.traverse((o) => {
      if (!o.layers.isEnabled(NEAR_SHADOW.layer)) {
        o.layers.enable(NEAR_SHADOW.layer);
        enabled.push(o);
      }
    });
    this.camera.position.set(center.x + 18, center.y + 24, center.z + 14);
    this.camera.lookAt(center.x, center.y + 1, center.z);
    this.camera.updateMatrixWorld();
    this.uniforms.uNearVp.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

    const oldTarget = this.renderer.getRenderTarget();
    const oldOverride = this.scene.overrideMaterial;
    const oldAutoClear = this.renderer.autoClear;
    this.scene.overrideMaterial = this.depthMaterial;
    this.renderer.autoClear = true;
    this.beginQuery();
    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.endQuery();
    this.renderer.setRenderTarget(oldTarget);
    this.scene.overrideMaterial = oldOverride;
    this.renderer.autoClear = oldAutoClear;
    for (const o of enabled) o.layers.disable(NEAR_SHADOW.layer);
  }

  private beginQuery(): void {
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext) || !this.timerExt || this.query) return;
    const query = gl.createQuery();
    if (!query) return;
    this.query = query;
    gl.beginQuery(this.timerExt.TIME_ELAPSED_EXT, query);
    this.queryActive = true;
  }

  private endQuery(): void {
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext) || !this.timerExt || !this.query || !this.queryActive) return;
    gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
    this.queryActive = false;
  }

  private pollQuery(): void {
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext) || !this.timerExt || !this.query) return;
    const available = gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE) as boolean;
    const disjoint = gl.getParameter(this.timerExt.GPU_DISJOINT_EXT) as boolean;
    if (!available) return;
    if (!disjoint) this.gpuMs = Number(gl.getQueryParameter(this.query, gl.QUERY_RESULT)) / 1_000_000;
    gl.deleteQuery(this.query);
    this.query = null;
  }
}
