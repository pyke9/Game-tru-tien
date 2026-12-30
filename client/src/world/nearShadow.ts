/**
 * Near_Shadow (Yêu cầu 1.20 đến 1.22): bóng đổ chi tiết cho một nhóm nhỏ nhân vật quanh camera.
 *
 * Mức Thấp giữ bóng chung 1024 và vẽ đĩa tối (`blobShadow`) dưới chân nhân vật nằm ngoài vùng bóng
 * chung. High quality uses a separate depth texture for PCF.
 *
 * `nearShadowSet` là thuần toán (không Three.js) để dễ kiểm thử.
 */
import * as THREE from 'three';
import type { GfxQuality } from '../world/environment';

const nearGlsl = `
uniform sampler2D uNearDepth;
uniform float uNearOn;
varying vec4 vNearClip;
float nearVisibility() {
  if (uNearOn < 0.5) return 1.0;
  vec3 p = vNearClip.xyz / vNearClip.w * 0.5 + 0.5;
  if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      lit += step(p.z - 0.00045, texture2D(uNearDepth, p.xy + vec2(float(x),float(y)) / 2048.0).r);
    }
  }
  return lit / 9.0;
}
`;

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
  if (q !== 'high' || budget <= 0) return out;
  const order = dists.map((_, i) => i).filter(i => dists[i] >= 0).sort((a, b) => (dists[a] ?? Infinity) - (dists[b] ?? Infinity));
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
  /** Cảnh riêng cho lượt vẽ này: dùng chung cảnh chính thì số đèn đổi qua lại, Three.js phải soát lại shader của mọi vật liệu ở mỗi khung hình. */
  private readonly stage = new THREE.Scene();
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

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, private readonly sun: THREE.DirectionalLight, maxInstances = 64) {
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
    this.target.depthTexture = new THREE.DepthTexture(NEAR_SHADOW.mapSize, NEAR_SHADOW.mapSize);
    this.depthMaterial.colorWrite = false;
    this.stage.overrideMaterial = this.depthMaterial;
    this.stage.matrixWorldAutoUpdate = false;
    this.uniforms.uNearDepth.value = this.target.depthTexture;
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

  private readonly receivers = new WeakSet<THREE.Material>();

  receive(mesh: THREE.Mesh): void {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhongMaterial || material instanceof THREE.MeshLambertMaterial)) continue;
      mesh.receiveShadow = true;
      if (this.receivers.has(material)) continue;
      this.receivers.add(material);
      const before = material.onBeforeCompile;
      const key = material.customProgramCacheKey();
      material.customProgramCacheKey = () => key + ":near-pcf";
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer);
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = "uniform mat4 uNearVp; varying vec4 vNearClip;\n" +
          shader.vertexShader.replace("#include <worldpos_vertex>",
            "#include <worldpos_vertex>\nvNearClip = uNearVp * modelMatrix * vec4(transformed, 1.0);");
        const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
          /getShadow\( directionalShadowMap[^;]+?\)/,
          match => "min(nearVisibility(), " + match + ")"
        );
        shader.fragmentShader = nearGlsl + shader.fragmentShader.replace("#include <lights_fragment_begin>", lights);
      };
      material.needsUpdate = true;
    }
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
      this.uniforms.uNearOn.value = feetWorld.length && casters.length ? 1 : 0;
      if (this.uniforms.uNearOn.value) this.renderDepth(feetWorld[0], casters);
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
    for (const root of casters) root.updateMatrixWorld(true);
    // Chỉ mượn danh sách để vẽ, cha của nhân vật vẫn là cảnh chính.
    this.stage.children = casters.slice();
    for (const root of casters) root.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // Mảnh nhận bóng không nhất thiết tự đổ bóng (nhân vật GLB đổ bóng bằng một lưới riêng).
      if (o.receiveShadow || o.castShadow) this.receive(o);
      if (!o.castShadow) return;
      if (!o.layers.isEnabled(NEAR_SHADOW.layer)) {
        o.layers.enable(NEAR_SHADOW.layer);
        enabled.push(o);
      }
    });
    this.camera.position.subVectors(this.sun.position, this.sun.target.position)
      .normalize().multiplyScalar(30).add(center);
    this.camera.position.y += 1;
    this.camera.lookAt(center.x, center.y + 1, center.z);
    this.camera.updateMatrixWorld();
    this.uniforms.uNearVp.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

    const oldTarget = this.renderer.getRenderTarget();
    const oldAutoClear = this.renderer.autoClear;
    const shadows = this.renderer.shadowMap.autoUpdate;
    try {
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.autoClear = true;
      this.beginQuery();
      this.renderer.setRenderTarget(this.target);
      this.renderer.render(this.stage, this.camera);
    } finally {
      this.endQuery();
      this.renderer.setRenderTarget(oldTarget);
      this.stage.children = [];
      this.renderer.autoClear = oldAutoClear;
      this.renderer.shadowMap.autoUpdate = shadows;
      for (const o of enabled) o.layers.disable(NEAR_SHADOW.layer);
    }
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
