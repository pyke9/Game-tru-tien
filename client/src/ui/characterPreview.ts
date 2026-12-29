import * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { SectDef } from '../../../shared/data/sects';
import { proceduralFactory, type AnimInput, type CharacterView } from '../entities/modelApi';

/**
 * Khung xem trước nhân vật ở sảnh (Yêu cầu 1.2): một `WebGLRenderer` nhỏ riêng vì game chưa chạy.
 * Một thể hiện dùng chung cho màn tạo và màn chọn nhân vật: `mount` gắn canvas vào ô mới sau mỗi lần
 * sảnh vẽ lại HTML (không tạo context mới), vòng vẽ tự dừng khi canvas bị gỡ khỏi trang.
 * `dispose` giải phóng model, renderer và context WebGL; sảnh gọi khi vào game hoặc về màn đăng nhập.
 */

const IDLE: AnimInput = { speed: 0, flying: false, grounded: true, vy: 0 };
/** Khung toàn thân và khung cận mặt: [khoảng cách, độ cao nhìn]. */
const VIEW_BODY = { dist: 4.6, y: 0.98 };
const VIEW_FACE = { dist: 1.25, y: 1.62 };
/** Góc mặc định hơi chéo cho thấy khối 3D. */
const YAW_DEFAULT = -0.35;

export class CharacterPreview {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 0.7, 0.1, 50);
  private turntable = new THREE.Group();
  private model: CharacterView | null = null;
  private outfitKey: string | null = null;
  private yaw = YAW_DEFAULT;
  private yawTarget = YAW_DEFAULT;
  private face = false;
  private zoom = 0;
  private raf = 0;
  private last = 0;
  private time = 0;
  private host: HTMLElement | null = null;
  private resizeObs: ResizeObserver | null = null;
  private drag: { id: number; x: number } | null = null;
  private disposed = false;
  private disposables: { dispose(): void }[] = [];

  /** Ném lỗi nếu trình duyệt không tạo được context WebGL; nơi gọi tự hiện thông báo thay thế. */
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'preview-canvas';
    this.buildStage();
    this.scene.add(this.turntable);
    this.bindPointer();
  }

  /** Đèn ba điểm sáng rõ mặt, bệ tròn có bóng tiếp đất. */
  private buildStage(): void {
    this.scene.add(new THREE.HemisphereLight(0xeef4ff, 0x4a3c2a, 1.35));
    const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
    key.position.set(2.5, 4.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2.5, bottom: -0.5, near: 0.5, far: 12 });
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xbcd4ff, 0.8);
    fill.position.set(-3.5, 2, 2.5);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffe2a8, 1.6);
    rim.position.set(-1.5, 3, -4);
    this.scene.add(rim);

    const discGeo = new THREE.CylinderGeometry(0.95, 1.02, 0.08, 48);
    const discMat = new THREE.MeshStandardMaterial({ color: 0x3a2e20, roughness: 0.85, metalness: 0.1 });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.04;
    disc.receiveShadow = true;
    this.scene.add(disc);
    const ringGeo = new THREE.TorusGeometry(0.99, 0.012, 8, 64).rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xc9a45a });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.001;
    this.scene.add(ring);
    this.disposables.push(discGeo, discMat, ringGeo, ringMat);
  }

  private bindPointer(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      this.drag = { id: e.pointerId, x: e.clientX };
      c.setPointerCapture(e.pointerId);
      c.classList.add('dragging');
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const dx = e.clientX - this.drag.x;
      this.drag.x = e.clientX;
      this.yawTarget += dx * 0.012;
      this.yaw = this.yawTarget;
    });
    const end = (e: PointerEvent) => {
      if (this.drag?.id !== e.pointerId) return;
      this.drag = null;
      c.classList.remove('dragging');
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('dblclick', () => this.toggleFace());
  }

  /** Gắn canvas vào `host` (chiếm trọn ô) và chạy vòng vẽ. */
  mount(host: HTMLElement): void {
    if (this.disposed) return;
    this.resizeObs?.disconnect();
    this.host = host;
    host.appendChild(this.canvas);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  private resize(): void {
    if (!this.host) return;
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Hiện nhân vật phái `sect` với ngoại hình `ap`. Cùng phái thì chỉ gọi `setAppearance` (đổi ngay trong
   * khung kế tiếp, 1.2); khác phái thì dựng model mới vì trang phục theo phái.
   */
  show(sect: SectDef, ap: Appearance): void {
    if (this.disposed) return;
    const key = sect.id === 'lang_tieu' ? sect.id + '/' + ap.gender : sect.id;
    if (this.model && this.outfitKey === key) {
      this.model.setAppearance(ap);
      return;
    }
    this.clear();
    const m = proceduralFactory.character(sect, ap);
    this.turntable.add(m.root);
    this.model = m;
    this.outfitKey = key;
  }

  /** Gỡ model (không còn nhân vật để xem). */
  clear(): void {
    if (!this.model) return;
    this.turntable.remove(this.model.root);
    this.model.dispose();
    this.model = null;
    this.outfitKey = null;
  }

  /** Xoay một nấc (nút xoay trái/phải), có làm mượt. */
  rotateBy(rad: number): void {
    this.yawTarget += rad;
  }

  resetView(): void {
    this.yawTarget = YAW_DEFAULT + Math.round((this.yaw - YAW_DEFAULT) / (Math.PI * 2)) * Math.PI * 2;
    this.face = false;
  }

  /** Chuyển giữa khung toàn thân và cận mặt. Trả trạng thái mới (true = cận mặt). */
  toggleFace(): boolean {
    this.face = !this.face;
    return this.face;
  }

  get faceView(): boolean {
    return this.face;
  }

  private loop = (now: number): void => {
    this.raf = 0;
    if (this.disposed || !this.canvas.isConnected) return; // tự dừng khi bị gỡ; `mount` chạy lại
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const k = 1 - Math.exp(-dt * 10);
    this.yaw += (this.yawTarget - this.yaw) * k;
    this.zoom += ((this.face ? 1 : 0) - this.zoom) * k;
    this.turntable.rotation.y = this.yaw;
    const dist = THREE.MathUtils.lerp(VIEW_BODY.dist, VIEW_FACE.dist, this.zoom);
    const y = THREE.MathUtils.lerp(VIEW_BODY.y, VIEW_FACE.y, this.zoom);
    this.camera.position.set(0, y + 0.12 * (1 - this.zoom), dist);
    this.camera.lookAt(0, y, 0);
    this.model?.update(dt, IDLE, this.time);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  /** Giải phóng hết, kể cả context WebGL (gọi một lần, sau đó thể hiện không dùng được nữa). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    this.clear();
    for (const d of this.disposables) d.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight) o.shadow.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.host = null;
  }
}
