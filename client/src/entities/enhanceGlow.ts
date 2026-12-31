import * as THREE from 'three';
import {
  glowParams,
  glowTier,
  releaseFlash,
  type GlowLod,
  type GlowQuality,
  type GlowTier,
} from '../../../shared/glow';

/**
 * Enhance_Glow (Yêu cầu 3) phía hình: viền sáng và emissive của vật liệu vũ khí, hạt sáng bay quanh lưỡi,
 * hào quang và vệt vung. Luật bậc, chất lượng, LOD, bùng sáng lấy ở `shared/glow.ts`.
 *
 * Mỗi bản vũ khí (sau lưng, cầm tay, bản thứ hai của song đao) và phi kiếm dưới chân có một nhóm glow con,
 * nên glow đi theo vũ khí ở mọi vị trí (3.9). Vệt vung nằm trong `root` của model, lấy mẫu mũi vũ khí cầm tay.
 */

/** Gfx_Quality hiện tại cho mọi model; Game đặt trong `applyQuality`, Showroom đặt bằng nút. */
export const glowQuality: { q: GlowQuality; edge: boolean } = { q: 'high', edge: true };

/** `edge`: có vẽ viền phẩm chất vũ khí không; mức Vừa vẫn vẽ, mức Thấp tắt. */
export function setGlowQuality(q: GlowQuality, edge = q === 'high'): void {
  glowQuality.q = q;
  glowQuality.edge = edge;
}

const MAX_PARTICLES = 40;
const TRAIL_N = 14;
/** Hiệu ứng lên mốc (3.8), giây. */
export const GLOW_UP_TIME = 1.2;

// ---- Tài nguyên dùng chung mọi model (không giải phóng)

let radialTex: THREE.CanvasTexture | null = null;
function radialTexture(): THREE.CanvasTexture {
  if (radialTex) return radialTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  radialTex = new THREE.CanvasTexture(c);
  return radialTex;
}

let pointsMat: THREE.PointsMaterial | null = null;
/** Vật liệu hạt chung cho mọi vũ khí; màu phái nằm ở thuộc tính `color` của từng hình học. */
export function glowPointsMaterial(): THREE.PointsMaterial {
  pointsMat ??= new THREE.PointsMaterial({
    size: 0.055,
    map: radialTexture(),
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return pointsMat;
}

let trailMat: THREE.MeshBasicMaterial | null = null;
function trailMaterial(): THREE.MeshBasicMaterial {
  trailMat ??= new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return trailMat;
}

/** Hộp bao các lưới con của `g` trong tọa độ riêng của `g` (không tính phép biến đổi của chính `g`). */
export function localBounds(g: THREE.Object3D, skip: readonly THREE.Object3D[] = []): THREE.Box3 {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  const walk = (o: THREE.Object3D, m: THREE.Matrix4) => {
    for (const c of o.children) {
      if (skip.includes(c)) continue;
      c.updateMatrix();
      const mc = m.clone().multiply(c.matrix);
      if (c instanceof THREE.Mesh) {
        const geo = c.geometry as THREE.BufferGeometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (geo.boundingBox) box.union(tmp.copy(geo.boundingBox).applyMatrix4(mc));
      }
      walk(c, mc);
    }
  };
  walk(g, new THREE.Matrix4());
  return box;
}

/** Trục dọc của vũ khí (chiều dài nhất của hộp bao). */
interface Anchor {
  start: THREE.Vector3;
  dir: THREE.Vector3;
  e1: THREE.Vector3;
  e2: THREE.Vector3;
  len: number;
  radius: number;
}

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

function anchorOf(box: THREE.Box3): Anchor | null {
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3());
  const s = [size.x, size.y, size.z];
  const k = s.indexOf(Math.max(...s));
  const o = [0, 1, 2].filter((i) => i !== k);
  const start = box.getCenter(new THREE.Vector3());
  start.setComponent(k, box.min.getComponent(k));
  return {
    start,
    dir: AXES[k].clone(),
    e1: AXES[o[0]].clone(),
    e2: AXES[o[1]].clone(),
    len: s[k],
    radius: Math.max(s[o[0]], s[o[1]]) * 0.5 + 0.03,
  };
}

/** Hạt và hào quang của một hình vũ khí; hình học dùng chung giữa các bản cùng hình trong một model. */
class GlowSet {
  readonly points: THREE.BufferGeometry;
  readonly aura: THREE.BufferGeometry;
  private readonly pos = new Float32Array(MAX_PARTICLES * 3);
  private readonly col = new Float32Array(MAX_PARTICLES * 3);
  private readonly seeds = new Float32Array(MAX_PARTICLES * 3);
  readonly groups: THREE.Group[] = [];
  readonly auras: THREE.Mesh[] = [];

  constructor(readonly a: Anchor) {
    for (let i = 0; i < this.seeds.length; i++) this.seeds[i] = Math.random();
    this.points = new THREE.BufferGeometry();
    this.points.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.points.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points.setDrawRange(0, 0);
    // Hai mặt phẳng chéo nhau dọc trục vũ khí, texture tròn mờ cho quầng sáng hình bầu dục.
    const h = a.len * 1.15;
    const w = a.radius * 4.4;
    const c = a.start.clone().addScaledVector(a.dir, a.len / 2);
    const P: number[] = [];
    const UV: number[] = [];
    const I: number[] = [];
    for (const e of [a.e1, a.e2]) {
      const b = P.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = c.clone().addScaledVector(e, (u - 0.5) * w).addScaledVector(a.dir, (v - 0.5) * h);
        P.push(p.x, p.y, p.z);
        UV.push(u, v);
      }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    this.aura = new THREE.BufferGeometry();
    this.aura.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.aura.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    this.aura.setIndex(I);
  }

  /** Gắn một nhóm glow con vào bản vũ khí `parent`. */
  mount(parent: THREE.Object3D, auraMat: THREE.Material): void {
    const g = new THREE.Group();
    g.name = 'enhanceGlow';
    const pts = new THREE.Points(this.points, glowPointsMaterial());
    pts.frustumCulled = false;
    const aura = new THREE.Mesh(this.aura, auraMat);
    aura.frustumCulled = false;
    aura.renderOrder = 2;
    aura.visible = false;
    g.add(pts, aura);
    parent.add(g);
    this.groups.push(g);
    this.auras.push(aura);
  }

  /** Hạt xoáy dọc lưỡi: đi từ chuôi lên mũi rồi quay lại, sáng dần rồi tắt. */
  update(t: number, n: number, color: THREE.Color, spread: number): void {
    const a = this.a;
    const S = this.seeds;
    for (let i = 0; i < n; i++) {
      const s0 = S[i * 3];
      const s1 = S[i * 3 + 1];
      const s2 = S[i * 3 + 2];
      const u = (t * (0.22 + 0.25 * s1) + s0) % 1;
      const ang = s2 * Math.PI * 2 + t * (1.3 + 1.4 * s1);
      const r = a.radius * (0.55 + 0.7 * s1) * spread;
      const along = a.len * (0.08 + 0.95 * u);
      const ca = Math.cos(ang) * r;
      const sa = Math.sin(ang) * r;
      const j = i * 3;
      this.pos[j] = a.start.x + a.dir.x * along + a.e1.x * ca + a.e2.x * sa;
      this.pos[j + 1] = a.start.y + a.dir.y * along + a.e1.y * ca + a.e2.y * sa;
      this.pos[j + 2] = a.start.z + a.dir.z * along + a.e1.z * ca + a.e2.z * sa;
      const b = Math.sin(Math.PI * u) * (0.65 + 0.35 * Math.sin(t * 7 + s0 * 20));
      this.col[j] = color.r * b;
      this.col[j + 1] = color.g * b;
      this.col[j + 2] = color.b * b;
    }
    this.points.setDrawRange(0, n);
    if (n > 0) {
      this.points.attributes.position.needsUpdate = true;
      this.points.attributes.color.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const g of this.groups) g.parent?.remove(g);
    this.groups.length = 0;
    this.auras.length = 0;
    this.points.dispose();
    this.aura.dispose();
  }
}

/** Vệt sáng theo đường vung (bậc 3): dải nối các mẫu mũi vũ khí cầm tay trong tọa độ `root`. */
class SwingTrail {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(TRAIL_N * 6);
  private readonly col = new Float32Array(TRAIL_N * 6);
  private count = 0;
  private life = 0;
  private readonly v = new THREE.Vector3();

  constructor(private readonly root: THREE.Object3D) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const I: number[] = [];
    for (let i = 0; i < TRAIL_N - 1; i++) {
      const a = i * 2;
      I.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    geo.setIndex(I);
    this.mesh = new THREE.Mesh(geo, trailMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    root.add(this.mesh);
  }

  update(dt: number, active: boolean, hand: THREE.Object3D | null, a: Anchor | null, color: THREE.Color, mul: number): void {
    this.life = active ? 1 : Math.max(0, this.life - dt * 5);
    if (this.life <= 0 || !hand || !a || !hand.visible) {
      this.mesh.visible = false;
      this.count = 0;
      return;
    }
    hand.updateWorldMatrix(true, false);
    this.pos.copyWithin(6, 0, (TRAIL_N - 1) * 6);
    const put = (along: number, o: number) => {
      this.v.copy(a.start).addScaledVector(a.dir, along).applyMatrix4(hand.matrixWorld);
      this.root.worldToLocal(this.v);
      this.pos[o] = this.v.x;
      this.pos[o + 1] = this.v.y;
      this.pos[o + 2] = this.v.z;
    };
    put(a.len * 0.4, 0);
    put(a.len, 3);
    if (this.count === 0) for (let i = 1; i < TRAIL_N; i++) this.pos.copyWithin(i * 6, 0, 6);
    this.count = Math.min(TRAIL_N, this.count + 1);
    for (let i = 0; i < TRAIL_N; i++) {
      const f = i < this.count ? Math.pow(1 - i / (TRAIL_N - 1), 1.5) * this.life * Math.min(mul, 1.5) : 0;
      const o = i * 6;
      for (let k = 0; k < 3; k++) {
        const c = k === 0 ? color.r : k === 1 ? color.g : color.b;
        this.col[o + k] = c * f * 0.25;
        this.col[o + 3 + k] = c * f;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
  }
}

export interface GlowFrame {
  lod: GlowLod;
  stealth: boolean;
  /** Đang trong pha ra đòn và cầm vũ khí trên tay. */
  swinging: boolean;
  /** Bản vũ khí trên tay phải (lấy mẫu vệt vung), null khi không cầm. */
  hand: THREE.Object3D | null;
}

/**
 * Enhance_Glow của một Character_Model. Model gọi `attach` mỗi lần dựng lại bộ vũ khí, `setLevel` khi `pvis.e`
 * đổi (áp ngay, 3.5), `update` mỗi khung hình. Emissive ghi qua `writeEmissive` để model giữ đúng màu gốc
 * cho chớp trúng đòn.
 */
export class EnhanceGlow {
  /** Màu viền Fresnel cho vật liệu vũ khí (uniform `uRim` của các vật liệu đó). */
  readonly rim: THREE.Color;
  private readonly color: THREE.Color;
  private _tier: GlowTier = 0;
  private weapon: GlowSet | null = null;
  private flyer: GlowSet | null = null;
  private readonly auraMat: THREE.MeshBasicMaterial;
  private readonly trail: SwingTrail;
  private readonly orig = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private applied = -1;
  private t = 0;
  private flashT = Infinity;
  private burstT = 0;
  private readonly tmp = new THREE.Color();

  constructor(
    color: THREE.ColorRepresentation,
    private readonly baseRim: THREE.Color,
    root: THREE.Object3D,
    private readonly writeEmissive: (m: THREE.MeshStandardMaterial, c: THREE.Color) => void,
  ) {
    this.color = new THREE.Color(color);
    this.rim = baseRim.clone();
    this.auraMat = new THREE.MeshBasicMaterial({
      map: radialTexture(),
      color: this.color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.trail = new SwingTrail(root);
  }

  get tier(): GlowTier {
    return this._tier;
  }

  /** Đổi mốc theo cấp cường hóa; trả true nếu mốc đổi. */
  setLevel(e: number): boolean {
    const tier = glowTier(e);
    if (tier === this._tier) return false;
    this._tier = tier;
    this.rim.copy(this.baseRim).add(this.tmp.copy(this.color).multiplyScalar(glowParams(tier, 'high', 'full').rim * 0.6));
    this.applied = -1;
    return true;
  }

  /**
   * Gắn nhóm glow vào các bản vũ khí `copies` (cùng hình) và phi kiếm `flyer`. Gỡ nhóm cũ trước;
   * gọi `detach` trước khi giải phóng bộ vũ khí cũ.
   */
  attach(copies: readonly THREE.Object3D[], flyer: THREE.Object3D | null, flyerSkip: readonly THREE.Object3D[] = []): void {
    this.detach();
    const a = copies.length ? anchorOf(localBounds(copies[0])) : null;
    if (a) {
      this.weapon = new GlowSet(a);
      for (const c of copies) this.weapon.mount(c, this.auraMat);
    }
    const fa = flyer ? anchorOf(localBounds(flyer, flyerSkip)) : null;
    if (flyer && fa) {
      this.flyer = new GlowSet(fa);
      this.flyer.mount(flyer, this.auraMat);
    }
  }

  detach(): void {
    this.weapon?.dispose();
    this.flyer?.dispose();
    this.weapon = this.flyer = null;
  }

  /** Vật liệu nhận emissive của Enhance_Glow; `origOf` cho màu emissive gốc của vật liệu mới. */
  setTargets(mats: readonly THREE.MeshStandardMaterial[], origOf: (m: THREE.MeshStandardMaterial) => THREE.Color): void {
    const keep = new Set(mats);
    for (const m of [...this.orig.keys()]) if (!keep.has(m)) this.orig.delete(m);
    for (const m of mats) if (!this.orig.has(m)) this.orig.set(m, origOf(m).clone());
    this.applied = -1;
  }

  /** Bùng sáng khi vào pha phóng (3.10): emissive nhân `releaseFlash`. */
  flash(): void {
    this.flashT = 0;
  }

  /** Hiệu ứng lên mốc mới (3.8): hạt tung rộng, hào quang và độ sáng tăng rồi tắt dần. */
  burst(): void {
    this.burstT = GLOW_UP_TIME;
  }

  update(dt: number, f: GlowFrame): void {
    this.t += dt;
    this.flashT += dt;
    this.burstT = Math.max(0, this.burstT - dt);
    const burst = this.burstT / GLOW_UP_TIME;
    const p = glowParams(this._tier, glowQuality.q, f.lod);
    const show = !f.stealth && f.lod !== 'proxy' && (this._tier > 0 || burst > 0);
    const mul = releaseFlash(this.flashT) * (1 + 0.8 * burst);

    // Emissive: bậc 2 trở lên vượt ngưỡng bloom (3.3); giữ ở mọi chất lượng (3.7).
    const k = glowParams(this._tier, 'high', 'full').emissive * mul + 0.6 * burst;
    if (Math.abs(k - this.applied) > 1e-3) {
      this.applied = k;
      for (const [m, o] of this.orig) {
        this.tmp.copy(this.color).multiplyScalar(k / Math.max(m.emissiveIntensity, 0.01)).add(o);
        this.writeEmissive(m, this.tmp);
      }
    }

    let n = p.particles;
    if (burst > 0 && f.lod === 'full') {
      const max = glowQuality.q === 'low' ? Math.floor(MAX_PARTICLES * 0.45) : MAX_PARTICLES;
      n = Math.max(n, Math.ceil(max * burst));
    }
    const auraOp =
      ((p.aura ? 0.42 : 0) + 0.55 * burst) * (0.85 + 0.15 * Math.sin(this.t * 3.2)) * Math.min(mul, 1.5);
    for (const s of [this.weapon, this.flyer]) {
      if (!s) continue;
      for (const g of s.groups) g.visible = show;
      if (!show) continue;
      s.update(this.t, Math.min(n, MAX_PARTICLES), this.color, 1 + burst * 1.6);
      for (const a of s.auras) a.visible = auraOp > 0.01;
    }
    this.auraMat.opacity = auraOp;

    this.trail.update(
      dt,
      show && p.trail && f.swinging,
      show ? f.hand : null,
      this.weapon?.a ?? null,
      this.color,
      mul,
    );
  }

  dispose(): void {
    this.detach();
    this.trail.dispose();
    this.auraMat.dispose();
    this.orig.clear();
  }
}
