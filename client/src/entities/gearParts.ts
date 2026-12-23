import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Gender } from '../../../shared/data/appearance';
import type { Material as VisMaterial, VisualDef, VisualDetail } from '../../../shared/data/visuals';
import { AssetLease } from './assetCache';
import { add, geometryCache, markSwing, type Mats } from './characterParts';
import { fabricTexture, paintingTexture, textureCache, type Motif } from './characterTextures';

/**
 * Lưới Equipment_Visual (Yêu cầu 2.4 đến 2.7) theo `VisualDef` của Visual_Catalog.
 * Bậc 1 mộc mạc (gỗ, vải, rơm), bậc 2 có viền và kim loại thường, bậc 3 tinh xảo (khắc phát sáng, ngọc, tua);
 * món có tên có hình riêng (vương miện lá, giáp đá, giày lông sói).
 *
 * Quy ước tọa độ khớp `characterModel.ts`:
 * - Vũ khí: gốc ở chuôi, lưỡi hướng +Y (như `buildWeapon`), nên chỗ đeo sau lưng và cầm tay giữ nguyên.
 * - Mũ: gốc ở tâm sọ (nhóm tóc), mọi phần nằm ngoài bán kính `hatClear` (lớn hơn tóc `tuck`) và mép trước
 *   cao hơn chân tóc, nên không xuyên tóc và mặt.
 * - Áo: phần phủ gắn vào ngực, hông, bắp tay và hai vạt áo (con của vạt nên lay theo vạt); thân áo, vạt áo
 *   và tay áo có sẵn đổi texture nên vẫn biến dạng theo vải.
 * - Giày: phần ống gắn vào cẳng chân (gốc ở gối), phần bàn chân gắn vào khớp cổ chân.
 *
 * Hình học lấy qua `GearKit.scope` từ `geometryCache` (dùng chung giữa các nhân vật), vật liệu thuộc riêng
 * một bộ dựng (`GearKit.mats`), model gỡ và giải phóng khi thay ô.
 */

type MatKind = VisMaterial | 'glow' | 'gem' | 'gold' | 'fur';

const MAT_PARAMS: Record<VisMaterial | 'fur', THREE.MeshStandardMaterialParameters> = {
  cloth: { roughness: 0.92, side: THREE.DoubleSide },
  leather: { roughness: 0.62, metalness: 0.05 },
  metal: { roughness: 0.3, metalness: 0.6 },
  jade: { roughness: 0.2, metalness: 0.05 },
  bone: { roughness: 0.55 },
  wood: { roughness: 0.78 },
  stone: { roughness: 0.95, flatShading: true },
  fur: { roughness: 1, flatShading: true },
};

/** Bộ dựng một ô trang bị: hình học dùng chung qua `lease`, vật liệu riêng trong `mats`. */
export class GearKit {
  readonly lease = new AssetLease();
  readonly mats: THREE.MeshStandardMaterial[] = [];
  private cache = new Map<string, THREE.MeshStandardMaterial>();

  constructor(
    readonly M: Mats,
    /** Màu phụ của môn phái (ngọc, tua). */
    readonly accent: number,
  ) {}

  /** Hình học tất định theo `prefix`: mảnh thứ n luôn cùng tham số nên dùng chung được. */
  scope(prefix: string): (make: () => THREE.BufferGeometry) => THREE.BufferGeometry {
    let n = 0;
    return (make) => this.lease.acquire(geometryCache, `gear-${prefix}#${n++}`, make);
  }

  mat(kind: MatKind, color: number, map?: THREE.Texture, double = false): THREE.MeshStandardMaterial {
    const key = `${kind}-${color}-${map?.uuid ?? ''}-${double}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const c = new THREE.Color(color);
    let m: THREE.MeshStandardMaterial;
    if (kind === 'glow') m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, roughness: 0.4 });
    else if (kind === 'gem')
      m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.1 });
    else if (kind === 'gold')
      m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.8, roughness: 0.28, emissive: c.clone().multiplyScalar(0.08) });
    else {
      m = new THREE.MeshStandardMaterial({ color: c, ...MAT_PARAMS[kind], map: map ?? null });
      if (kind === 'metal') m.emissive.copy(c).multiplyScalar(0.07);
      if (kind === 'jade') m.emissive.copy(c).multiplyScalar(0.22);
    }
    if (double) m.side = THREE.DoubleSide;
    this.cache.set(key, m);
    this.mats.push(m);
    return m;
  }

  fabric(base: number, accent: number, motif: Motif, band: number): THREE.CanvasTexture {
    return fabricTexture(base, accent, motif, band, this.lease);
  }

  painting(kind: 'landscape' | 'glyph', color: number): THREE.CanvasTexture {
    return paintingTexture(kind, color, this.lease);
  }
}

// ======================= Tiện ích hình học =======================

type G = (make: () => THREE.BufferGeometry) => THREE.BufferGeometry;

const mixHex = (a: number, b: number, t: number): number => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

/** Số giả ngẫu nhiên tất định theo vị trí (đỉnh trùng nhau ở đường nối nhận cùng giá trị). */
function hash3(x: number, y: number, z: number, seed = 0): number {
  const q = (v: number) => Math.round(v * 1e4) / 1e4;
  const s = Math.sin(q(x) * 127.1 + q(y) * 311.7 + q(z) * 74.7 + seed * 19.3) * 43758.5453;
  return s - Math.floor(s);
}

/** Gộp nhiều bản sao của một hình học đặt theo các ma trận thành một lưới (ít draw call). */
function merged(base: () => THREE.BufferGeometry, mats: readonly THREE.Matrix4[]): THREE.BufferGeometry {
  const parts = mats.map((m) => base().applyMatrix4(m));
  const g = mergeGeometries(parts) ?? parts[0];
  if (g !== parts[0]) for (const p of parts) p.dispose();
  return g;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
function mtx(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, order: THREE.EulerOrder = 'XYZ'): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, order)), _s);
}

/** Đai quấn quanh trục Y từ `y0` tới `y1`. */
function bands(parent: THREE.Object3D, G: G, mat: THREE.Material, y0: number, y1: number, n: number, r: number, tube = 0.005): void {
  const list: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i++) list.push(mtx(0, y0 + ((y1 - y0) * i) / Math.max(1, n - 1), 0, Math.PI / 2 + (i % 2 ? 0.18 : -0.18)));
  add(parent, G(() => merged(() => new THREE.TorusGeometry(r, tube, 4, 14), list)), mat);
}

/** Tua treo: gốc ở (x, y, z), lay theo gió (tua mũ, tua kiếm). */
function tassel(parent: THREE.Object3D, G: G, cord: THREE.Material, silk: THREE.Material, x: number, y: number, z: number, len: number): THREE.Group {
  const pv = new THREE.Group();
  pv.position.set(x, y, z);
  parent.add(pv);
  markSwing(pv, { kind: 'tassel', len });
  const c = len * 0.42;
  add(pv, G(() => new THREE.CylinderGeometry(0.0035, 0.0035, c, 4).translate(0, -c / 2, 0)), cord);
  add(pv, G(() => new THREE.SphereGeometry(0.011, 8, 6).translate(0, -c, 0)), cord);
  const h = len - c;
  add(pv, G(() => new THREE.ConeGeometry(0.017, h, 8).translate(0, -c - h / 2, 0)), silk);
  return pv;
}

/** Lưỡi nhọn 4 cạnh, cong ngang theo `bend` ở ngọn. */
function curvedBlade(r: number, len: number, bend: number, y0: number, zs = 0.28): THREE.BufferGeometry {
  const b = new THREE.ConeGeometry(r, len, 4, 6).scale(1, 1, zs).translate(0, y0 + len / 2, 0);
  const P = b.attributes.position;
  for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + Math.pow(Math.max(0, P.getY(i) - y0) / len, 2) * bend);
  b.computeVertexNormals();
  return b;
}

/** Vòng lông xù: vòng xuyến có ống phình ngẫu nhiên tất định. */
function fluff(R: number, tube: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(R, tube, 7, 26).rotateX(Math.PI / 2);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i);
    const y = P.getY(i);
    const z = P.getZ(i);
    const l = Math.hypot(x, z) || 1;
    const cx = (x / l) * R;
    const cz = (z / l) * R;
    const k = 0.75 + 0.6 * hash3(x, y, z, seed);
    P.setXYZ(i, cx + (x - cx) * k, y * k, cz + (z - cz) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Khối đá thô: hộp chia ô, đỉnh xô lệch tất định (vật liệu `flatShading`). */
function rock(w: number, h: number, d: number, seed: number, amt = 0.22): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 1);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i);
    const y = P.getY(i);
    const z = P.getZ(i);
    const j = (k: number) => (hash3(x, y, z, seed + k) - 0.5) * amt;
    P.setXYZ(i, x * (1 + j(1)), y * (1 + j(2)), z * (1 + j(3) * 0.6));
  }
  g.computeVertexNormals();
  return g;
}

// ======================= Vũ khí =======================

/** Một bản vũ khí theo hình `vis` (gốc ở chuôi, lưỡi hướng +Y). Gọi nhiều lần cho bản sau lưng và bản cầm tay. */
export function buildGearWeapon(vis: VisualDef, kit: GearKit): THREE.Group {
  const g = new THREE.Group();
  const w = new THREE.Group();
  w.scale.setScalar(vis.size);
  g.add(w);
  const G = kit.scope(`w-${vis.shape}`);
  const [c0, c1, c2] = vis.palette;
  const has = (d: VisualDetail) => vis.details.includes(d);
  const M = kit.M;
  if (vis.tier >= 4) {
    const count = vis.tier - 3;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.064;
      add(w, G(() => new THREE.OctahedronGeometry(0.04).scale(0.8, 1.6, 1).translate(x, 0.12, 0.05)), kit.mat('gem', c2));
    }
  }
  switch (vis.baseShape ?? vis.shape) {
    // ---- Kiếm
    case 'swordWood': {
      const wood = kit.mat('wood', c0);
      const dark = kit.mat('wood', c1);
      add(w, G(() => new THREE.BoxGeometry(0.05, 0.78, 0.02).translate(0, 0.52, 0)), wood);
      add(w, G(() => new THREE.SphereGeometry(0.025, 10, 6).scale(1, 1.4, 0.4).translate(0, 0.91, 0)), wood);
      add(w, G(() => new THREE.BoxGeometry(0.11, 0.028, 0.045).translate(0, 0.12, 0)), dark);
      add(w, G(() => new THREE.CylinderGeometry(0.018, 0.02, 0.21, 8)), dark);
      if (has('wraps')) bands(w, G, kit.mat('cloth', c2), -0.08, 0.08, 5, 0.021);
      add(w, G(() => new THREE.SphereGeometry(0.024, 8, 6).translate(0, -0.115, 0)), dark);
      break;
    }
    case 'swordSteel': {
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1);
      const acc = kit.mat('gold', c2);
      add(w, G(() => new THREE.BoxGeometry(0.04, 0.86, 0.01).translate(0, 0.56, 0)), steel);
      add(w, G(() => new THREE.BoxGeometry(0.009, 0.74, 0.013).translate(0, 0.52, 0)), acc);
      add(w, G(() => new THREE.ConeGeometry(0.02, 0.11, 4).scale(1, 1, 0.3).translate(0, 1.045, 0)), steel);
      add(w, G(() => new THREE.BoxGeometry(0.15, 0.03, 0.042).translate(0, 0.12, 0)), dark);
      for (const s of [-1, 1]) add(w, G(() => new THREE.SphereGeometry(0.02, 8, 6)), acc, s * 0.078, 0.12, 0);
      add(w, G(() => new THREE.CylinderGeometry(0.019, 0.019, 0.2, 8)), kit.mat('leather', c1));
      if (has('wraps')) bands(w, G, acc, -0.08, 0.08, 4, 0.0205, 0.004);
      add(w, G(() => new THREE.CylinderGeometry(0.026, 0.02, 0.035, 8).translate(0, -0.12, 0)), dark);
      break;
    }
    case 'swordFlowing': {
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1);
      const glow = kit.mat('glow', c2);
      const blade = G(() => {
        const b = new THREE.BoxGeometry(0.046, 0.94, 0.01, 1, 8, 1).translate(0, 0.6, 0);
        const P = b.attributes.position;
        for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (1 - 0.35 * ((P.getY(i) - 0.13) / 0.94)));
        b.computeVertexNormals();
        return b;
      });
      add(w, blade, steel);
      add(w, G(() => new THREE.ConeGeometry(0.0152, 0.13, 4).scale(1, 1, 0.33).translate(0, 1.135, 0)), steel);
      if (has('engraving')) add(w, G(() => new THREE.BoxGeometry(0.006, 0.66, 0.012).translate(0, 0.5, 0)), glow);
      add(w, G(() => new THREE.BoxGeometry(0.06, 0.04, 0.04).translate(0, 0.125, 0)), dark);
      for (const s of [-1, 1]) {
        // Cuộn mây hai bên chắn tay (bên trái là bản soi gương).
        const curl = add(w, G(() => new THREE.TorusGeometry(0.036, 0.01, 6, 14, Math.PI * 1.3)), M.gold, s * 0.055, 0.14, 0);
        curl.rotation.z = -0.5;
        curl.scale.x = s;
      }
      if (has('gem')) for (const z of [-0.022, 0.022]) add(w, G(() => new THREE.SphereGeometry(0.014, 10, 8)), kit.mat('gem', c2), 0, 0.125, z);
      add(w, G(() => new THREE.CylinderGeometry(0.018, 0.02, 0.2, 8)), kit.mat('leather', c1));
      bands(w, G, M.gold, -0.08, 0.08, 4, 0.0205, 0.004);
      add(w, G(() => new THREE.SphereGeometry(0.024, 10, 8).translate(0, -0.118, 0)), M.gold);
      if (has('tassel')) tassel(w, G, M.gold, kit.mat('cloth', c2), 0, -0.14, 0, 0.22);
      break;
    }
    // ---- Thiền trượng
    case 'staffBamboo': {
      const bam = kit.mat('wood', c0);
      const node = kit.mat('wood', c1);
      for (let i = 0; i < 5; i++) add(w, G(() => new THREE.CylinderGeometry(0.021, 0.023, 0.37, 10).translate(0, -0.55 + 0.19 + i * 0.38, 0)), bam);
      const joints: THREE.Matrix4[] = [];
      for (let k = 1; k <= 4; k++) joints.push(mtx(0, -0.55 + k * 0.38, 0, Math.PI / 2));
      add(w, G(() => merged(() => new THREE.TorusGeometry(0.023, 0.006, 5, 14), joints)), node);
      add(w, G(() => new THREE.CylinderGeometry(0.027, 0.023, 0.035, 10).translate(0, 1.36, 0)), node);
      add(w, G(() => new THREE.CylinderGeometry(0.023, 0.027, 0.03, 10).translate(0, -0.56, 0)), node);
      if (has('wraps')) bands(w, G, kit.mat('cloth', c2), 0.12, 0.34, 5, 0.025, 0.006);
      break;
    }
    case 'staffRings': {
      const pole = kit.mat('wood', c1);
      const bronze = kit.mat('metal', c0);
      const gold = kit.mat('gold', c2);
      add(w, G(() => new THREE.CylinderGeometry(0.022, 0.024, 1.9, 10).translate(0, 0.4, 0)), pole);
      for (const y of [-0.3, 0.35, 1.0]) add(w, G(() => new THREE.CylinderGeometry(0.029, 0.029, 0.05, 10).translate(0, y, 0)), bronze);
      if (has('trim')) bands(w, G, gold, -0.33, 1.03, 6, 0.03, 0.004);
      add(w, G(() => new THREE.ConeGeometry(0.03, 0.1, 8).rotateX(Math.PI).translate(0, -0.6, 0)), bronze);
      add(w, G(() => new THREE.CylinderGeometry(0.03, 0.024, 0.08, 10).translate(0, 1.32, 0)), bronze);
      add(w, G(() => new THREE.TorusGeometry(0.1, 0.012, 8, 24).translate(0, 1.46, 0)), bronze);
      add(w, G(() => new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6).translate(0, 1.46, 0)), bronze);
      add(w, G(() => new THREE.ConeGeometry(0.028, 0.12, 8).translate(0, 1.62, 0)), gold);
      if (has('rings')) {
        const list: THREE.Matrix4[] = [];
        for (const a of [0.45, -0.45, Math.PI - 0.45, Math.PI + 0.45]) list.push(mtx(Math.cos(a) * 0.1, 1.46 + Math.sin(a) * 0.1, 0, 0, Math.PI / 2, 0));
        add(w, G(() => merged(() => new THREE.TorusGeometry(0.03, 0.006, 5, 12), list)), gold);
      }
      break;
    }
    case 'staffVajra': {
      const gold = kit.mat('gold', c0);
      const lac = kit.mat('wood', c1);
      const glow = kit.mat('glow', c2);
      add(w, G(() => new THREE.CylinderGeometry(0.024, 0.026, 1.95, 12).translate(0, 0.4, 0)), lac);
      for (const y of [-0.35, 0.2, 0.8]) {
        add(w, G(() => new THREE.CylinderGeometry(0.031, 0.031, 0.07, 12).translate(0, y, 0)), gold);
        if (has('engraving')) add(w, G(() => new THREE.TorusGeometry(0.032, 0.004, 4, 16).rotateX(Math.PI / 2).translate(0, y, 0)), glow);
      }
      add(w, G(() => new THREE.ConeGeometry(0.034, 0.12, 8).rotateX(Math.PI).translate(0, -0.62, 0)), gold);
      add(w, G(() => new THREE.CylinderGeometry(0.055, 0.026, 0.07, 12).translate(0, 1.34, 0)), gold);
      add(w, G(() => new THREE.TorusGeometry(0.135, 0.016, 8, 32).translate(0, 1.5, 0)), gold);
      add(w, G(() => new THREE.TorusGeometry(0.09, 0.01, 6, 24).rotateY(Math.PI / 2).translate(0, 1.5, 0)), gold);
      add(w, G(() => new THREE.ConeGeometry(0.03, 0.24, 8).translate(0, 1.7, 0)), gold);
      for (const [x, z, rz, rx] of [[0.05, 0, -0.35, 0], [-0.05, 0, 0.35, 0], [0, 0.05, 0, 0.35], [0, -0.05, 0, -0.35]] as const) {
        const p = add(w, G(() => new THREE.ConeGeometry(0.014, 0.15, 6).translate(0, 0.075, 0)), gold, x, 1.58, z);
        p.rotation.set(rx, 0, rz);
      }
      if (has('gem')) add(w, G(() => new THREE.SphereGeometry(0.032, 14, 10).translate(0, 1.5, 0)), kit.mat('gem', c2));
      if (has('rings')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI / 2 + ((i - 2.5) / 6) * Math.PI * 1.5 + (i >= 3 ? Math.PI * 0.25 : -Math.PI * 0.25);
          list.push(mtx(Math.cos(a) * 0.135, 1.5 + Math.sin(a) * 0.135, 0, 0, Math.PI / 2, 0));
        }
        add(w, G(() => merged(() => new THREE.TorusGeometry(0.032, 0.006, 5, 12), list)), gold);
      }
      if (has('tassel')) tassel(w, G, gold, kit.mat('cloth', c2), 0.05, 1.33, 0, 0.26);
      break;
    }
    // ---- Pháp ấn / bùa
    case 'talismanPaper': {
      const disc = new THREE.Group();
      disc.position.set(0, 0.08, 0.05);
      w.add(disc);
      const paper = kit.mat('cloth', 0xffffff, kit.painting('glyph', c0));
      for (let i = 0; i < 3; i++) {
        const p = add(disc, G(() => new THREE.PlaneGeometry(0.075, 0.2)), paper, (i - 1) * 0.035, 0.01 - Math.abs(i - 1) * 0.012, i * 0.004);
        p.rotation.z = -(i - 1) * 0.32;
      }
      add(disc, G(() => new THREE.BoxGeometry(0.09, 0.01, 0.014)), kit.mat('cloth', c1), 0, -0.06, 0.006);
      break;
    }
    case 'talismanCompass': {
      const disc = new THREE.Group();
      disc.position.set(0, 0.08, 0.05);
      w.add(disc);
      const gold = kit.mat('gold', c2);
      add(disc, G(() => new THREE.CylinderGeometry(0.13, 0.13, 0.028, 32).rotateX(Math.PI / 2)), kit.mat('wood', c0));
      add(disc, G(() => new THREE.CylinderGeometry(0.1, 0.1, 0.032, 32).rotateX(Math.PI / 2)), kit.mat('wood', c1));
      if (has('trim')) add(disc, G(() => new THREE.TorusGeometry(0.13, 0.008, 6, 36)), gold);
      if (has('engraving')) for (const r of [0.085, 0.06, 0.035]) add(disc, G(() => new THREE.TorusGeometry(r, 0.0035, 4, 28)), gold, 0, 0, 0.017);
      const ticks: THREE.Matrix4[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ticks.push(mtx(Math.cos(a) * 0.113, Math.sin(a) * 0.113, 0.015, 0, 0, a));
      }
      add(disc, G(() => merged(() => new THREE.BoxGeometry(0.016, 0.004, 0.004), ticks)), gold);
      add(disc, G(() => new THREE.BoxGeometry(0.012, 0.15, 0.006).translate(0, 0, 0.02)), kit.mat('glow', 0xff4a3a));
      add(disc, G(() => new THREE.SphereGeometry(0.012, 8, 6).translate(0, 0, 0.022)), gold);
      break;
    }
    case 'talismanBagua': {
      const disc = new THREE.Group();
      disc.position.set(0, 0.08, 0.05);
      w.add(disc);
      const gold = kit.mat('gold', c2);
      add(disc, G(() => new THREE.CylinderGeometry(0.145, 0.145, 0.026, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8)), kit.mat('jade', c0));
      add(disc, G(() => new THREE.TorusGeometry(0.15, 0.009, 4, 8).rotateZ(Math.PI / 8)), gold);
      if (has('engraving')) {
        const bars: THREE.Matrix4[] = [];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 2;
          for (let l = 0; l < 3; l++) {
            const r = 0.085 + l * 0.017;
            const broken = ((k >> l) & 1) === 1;
            const tx = -Math.sin(a);
            const ty = Math.cos(a);
            const offs = broken ? [-0.014, 0.014] : [0];
            for (const o of offs) bars.push(mtx(Math.cos(a) * r + tx * o, Math.sin(a) * r + ty * o, 0.015, 0, 0, a + Math.PI / 2));
          }
        }
        add(disc, G(() => merged(() => new THREE.BoxGeometry(0.02, 0.007, 0.005), bars)), gold);
      }
      add(disc, G(() => new THREE.TorusGeometry(0.045, 0.005, 4, 24)), gold, 0, 0, 0.015);
      if (has('gem')) add(disc, G(() => new THREE.SphereGeometry(0.034, 14, 10).scale(1, 1, 0.45)), kit.mat('gem', kit.accent), 0, 0, 0.012);
      if (has('charms'))
        for (const s of [-1, 1]) {
          const pv = new THREE.Group();
          pv.position.set(s * 0.08, -0.12, 0);
          disc.add(pv);
          markSwing(pv, { kind: 'bell', len: 0.11 });
          add(pv, G(() => new THREE.CylinderGeometry(0.003, 0.003, 0.07, 4).translate(0, -0.035, 0)), gold);
          add(pv, G(() => new THREE.SphereGeometry(0.019, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(0, -0.088, 0)), gold);
        }
      if (has('tassel')) tassel(disc, G, gold, kit.mat('cloth', kit.accent), 0, -0.15, 0, 0.2);
      break;
    }
    // ---- Quạt
    case 'fanBamboo': {
      const slat = kit.mat('wood', c0);
      const dark = kit.mat('wood', c1);
      const list: THREE.Matrix4[] = [];
      for (let i = 0; i <= 12; i++) list.push(mtx(0, 0.02, 0.0008 * i, 0, 0, -Math.PI * 0.4 + (i / 12) * Math.PI * 0.8));
      add(w, G(() => merged(() => new THREE.BoxGeometry(0.026, 0.33, 0.004).translate(0, 0.165, 0), list)), slat);
      for (const s of [-1, 1]) {
        const gr = add(w, G(() => new THREE.BoxGeometry(0.03, 0.345, 0.008).translate(0, 0.172, 0)), dark, 0, 0.02, s * 0.008);
        gr.rotation.z = s * Math.PI * 0.4;
      }
      add(w, G(() => new THREE.BoxGeometry(0.03, 0.07, 0.014).translate(0, -0.02, 0)), dark);
      add(w, G(() => new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8).rotateX(Math.PI / 2).translate(0, 0.02, 0)), dark);
      add(w, G(() => new THREE.TorusGeometry(0.018, 0.004, 4, 12).translate(0, -0.07, 0)), kit.mat('cloth', c2));
      break;
    }
    case 'fanSilk':
    case 'fanJade': {
      const jade = (vis.baseShape ?? vis.shape) === 'fanJade';
      const silk = kit.mat('cloth', jade ? c1 : c0, kit.painting('landscape', c2));
      const ribMat = jade ? kit.mat('jade', c0) : kit.mat('wood', c1);
      const edge = jade ? M.gold : kit.mat('leather', c1);
      add(w, G(() => new THREE.RingGeometry(0.11, 0.34, 22, 1, Math.PI * 0.1, Math.PI * 0.8)), silk, 0, 0.04, 0);
      const ribs: THREE.Matrix4[] = [];
      for (let i = 0; i <= 9; i++) ribs.push(mtx(0, 0.04, 0.004, 0, 0, Math.PI * 0.1 + (i / 9) * Math.PI * 0.8 - Math.PI / 2));
      add(w, G(() => merged(() => new THREE.BoxGeometry(0.007, 0.35, 0.006).translate(0, 0.175, 0), ribs)), ribMat);
      for (const s of [-1, 1]) {
        const gr = add(w, G(() => new THREE.BoxGeometry(jade ? 0.022 : 0.016, 0.36, 0.01).translate(0, 0.18, 0)), ribMat, 0, 0.04, s * 0.006);
        gr.rotation.z = s * Math.PI * 0.4;
        if (jade && has('engraving')) {
          const e = add(w, G(() => new THREE.BoxGeometry(0.004, 0.28, 0.012).translate(0, 0.19, 0)), kit.mat('glow', c2), 0, 0.04, s * 0.006);
          e.rotation.z = s * Math.PI * 0.4;
        }
      }
      if (has('trim')) {
        add(w, G(() => new THREE.TorusGeometry(0.34, 0.007, 4, 28, Math.PI * 0.8).rotateZ(Math.PI * 0.1)), edge, 0, 0.04, 0);
        add(w, G(() => new THREE.TorusGeometry(0.11, 0.005, 4, 16, Math.PI * 0.8).rotateZ(Math.PI * 0.1)), edge, 0, 0.04, 0);
      }
      add(w, G(() => new THREE.BoxGeometry(0.028, 0.12, 0.012).translate(0, -0.03, 0)), ribMat);
      if (has('gem')) add(w, G(() => new THREE.SphereGeometry(0.018, 10, 8)), kit.mat('gem', c2), 0, 0.04, 0.01);
      else add(w, G(() => new THREE.CylinderGeometry(0.011, 0.011, 0.028, 8).rotateX(Math.PI / 2)), edge, 0, 0.04, 0);
      if (has('tassel')) tassel(w, G, jade ? M.gold : kit.mat('cloth', c1), kit.mat('cloth', c2), 0, -0.095, 0, 0.18);
      break;
    }
    // ---- Cờ hồn
    case 'bannerCloth':
    case 'bannerSoulOrb':
    case 'bannerNether': {
      const tier = vis.shape === 'bannerCloth' ? 1 : vis.shape === 'bannerSoulOrb' ? 2 : 3;
      const pole = tier === 1 ? kit.mat('wood', c1) : tier === 2 ? kit.mat('bone', c1) : kit.mat('wood', c0);
      const bone = kit.mat('bone', c1);
      const glow = kit.mat('glow', c2);
      const flagW = tier === 3 ? 0.46 : 0.36;
      const flagH = tier === 3 ? 0.86 : 0.72;
      const top = tier === 3 ? 1.25 : 1.2;
      add(w, G(() => new THREE.CylinderGeometry(0.017, 0.019, 1.65 + (top - 1.2) * 2, 8).translate(0, 0.45 + (top - 1.2), 0)), pole);
      add(w, G(() => new THREE.BoxGeometry(flagW + 0.04, 0.022, 0.022).translate(flagW / 2, top, 0)), pole);
      if (tier === 1) {
        add(w, G(() => new THREE.SphereGeometry(0.03, 10, 8).translate(0, 1.29, 0)), pole);
        if (has('wraps')) bands(w, G, kit.mat('cloth', c0), 0.15, 0.4, 5, 0.021);
      } else if (tier === 2) {
        const nodes: THREE.Matrix4[] = [];
        for (let i = 0; i < 6; i++) nodes.push(mtx(0, -0.1 + i * 0.2, 0));
        add(w, G(() => merged(() => new THREE.SphereGeometry(0.026, 8, 6).scale(1, 0.6, 1), nodes)), bone);
        add(w, G(() => new THREE.SphereGeometry(0.05, 14, 10).translate(0, 1.32, 0)), glow);
        for (const r of [0, Math.PI / 2]) add(w, G(() => new THREE.TorusGeometry(0.062, 0.006, 4, 18).rotateY(r).translate(0, 1.32, 0)), bone);
      } else {
        add(w, G(() => new THREE.SphereGeometry(0.06, 14, 10).scale(0.9, 1, 1).translate(0, 1.38, 0)), bone);
        add(w, G(() => new THREE.BoxGeometry(0.06, 0.028, 0.05).translate(0, 1.325, 0.015)), bone);
        for (const s of [-1, 1]) add(w, G(() => new THREE.SphereGeometry(0.012, 6, 5)), glow, s * 0.022, 1.385, 0.048);
        add(w, G(() => new THREE.SphereGeometry(0.034, 12, 8).translate(0, 1.48, 0)), glow);
        add(w, G(() => new THREE.TorusGeometry(0.05, 0.005, 4, 18).rotateX(Math.PI / 2).translate(0, 1.48, 0)), bone);
        if (has('engraving')) for (const y of [0.1, 0.45, 0.8]) add(w, G(() => new THREE.TorusGeometry(0.021, 0.004, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0)), glow);
      }
      // Lá cờ treo trên thanh ngang: khớp bản lề ở thanh, lay theo gió.
      const flag = new THREE.Group();
      flag.position.set(0, top, 0);
      w.add(flag);
      const cloth = kit.mat('cloth', tier === 3 ? c1 : 0xffffff, kit.painting('glyph', c2));
      add(
        flag,
        G(() => {
          const p = new THREE.PlaneGeometry(flagW, flagH, 4, 8).translate(flagW / 2, -flagH / 2, 0);
          if (tier === 3) {
            // Gấu cờ rách răng cưa.
            const P = p.attributes.position;
            for (let i = 0; i < P.count; i++) if (P.getY(i) < -flagH + 1e-4) P.setY(i, P.getY(i) + (Math.round(P.getX(i) / (flagW / 4)) % 2 ? 0.1 : 0));
            p.computeVertexNormals();
          }
          return p;
        }),
        cloth,
      );
      if (has('trim')) {
        const strip = tier === 2 ? kit.mat('cloth', c0) : kit.mat('cloth', c1);
        for (let i = 0; i < 3; i++) add(flag, G(() => new THREE.PlaneGeometry(0.03, 0.2).translate(0.06 + i * ((flagW - 0.12) / 2), -flagH - 0.08, 0.001)), strip);
      }
      markSwing(flag, { kind: 'banner', len: flagH + 0.08, hingeX: true });
      if (has('charms')) {
        const pv = new THREE.Group();
        pv.position.set(flagW + 0.02, top - 0.01, 0);
        w.add(pv);
        markSwing(pv, { kind: 'charm', len: 0.14 });
        add(pv, G(() => new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4).translate(0, -0.04, 0)), bone);
        add(pv, G(() => new THREE.SphereGeometry(0.024, 10, 8).scale(0.9, 1, 1).translate(0, -0.1, 0)), bone);
        for (const s of [-1, 1]) add(pv, G(() => new THREE.SphereGeometry(0.006, 5, 4)), glow, s * 0.009, -0.098, 0.02);
      }
      if (has('tassel')) tassel(w, G, glow, kit.mat('cloth', c0), 0, top - 0.02, 0.02, 0.24);
      break;
    }
    // ---- Song đao
    case 'daggersIron': {
      const iron = kit.mat('metal', c0);
      const wood = kit.mat('wood', c1);
      add(w, G(() => curvedBlade(0.02, 0.36, 0.012, 0.06)), iron);
      add(w, G(() => new THREE.BoxGeometry(0.06, 0.018, 0.026).translate(0, 0.06, 0)), iron);
      add(w, G(() => new THREE.CylinderGeometry(0.015, 0.016, 0.12, 6)), wood);
      if (has('wraps')) bands(w, G, kit.mat('cloth', c2), -0.045, 0.045, 4, 0.017);
      add(w, G(() => new THREE.TorusGeometry(0.018, 0.005, 4, 10).translate(0, -0.072, 0)), iron);
      break;
    }
    case 'daggersHook': {
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1);
      const red = kit.mat('metal', c2);
      add(w, G(() => curvedBlade(0.023, 0.44, 0.075, 0.07)), steel);
      const hook = add(w, G(() => new THREE.ConeGeometry(0.012, 0.075, 4).scale(1, 1, 0.3).translate(0, 0.037, 0)), steel, -0.016, 0.15, 0);
      hook.rotation.z = 0.9;
      add(w, G(() => new THREE.BoxGeometry(0.1, 0.022, 0.032).translate(0, 0.07, 0)), dark);
      if (has('trim')) for (const s of [-1, 1]) add(w, G(() => new THREE.SphereGeometry(0.013, 8, 6)), red, s * 0.052, 0.07, 0);
      add(w, G(() => new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6)), kit.mat('leather', c1));
      if (has('wraps')) bands(w, G, red, -0.045, 0.045, 4, 0.0165, 0.004);
      add(w, G(() => new THREE.TorusGeometry(0.02, 0.006, 4, 10).translate(0, -0.072, 0)), dark);
      break;
    }
    case 'daggersBlood': {
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1);
      const glow = kit.mat('glow', c2);
      add(w, G(() => curvedBlade(0.025, 0.5, 0.09, 0.075)), steel);
      if (has('engraving')) add(w, G(() => curvedBlade(0.0272, 0.5, 0.09, 0.075, 0.1)), glow);
      add(w, G(() => new THREE.TorusGeometry(0.036, 0.008, 6, 12, Math.PI).rotateZ(Math.PI).translate(0, 0.08, 0)), dark);
      add(w, G(() => new THREE.BoxGeometry(0.05, 0.02, 0.03).translate(0, 0.07, 0)), dark);
      if (has('gem')) {
        add(w, G(() => new THREE.SphereGeometry(0.013, 10, 8)), kit.mat('gem', c2), 0, 0.07, 0.017);
        add(w, G(() => new THREE.SphereGeometry(0.016, 10, 8).translate(0, -0.075, 0)), kit.mat('gem', c2));
      }
      add(w, G(() => new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6)), kit.mat('leather', c1));
      bands(w, G, dark, -0.045, 0.045, 4, 0.0165, 0.004);
      if (has('tassel')) tassel(w, G, dark, kit.mat('cloth', c2), 0, -0.09, 0, 0.17);
      break;
    }
    default:
      console.warn(`Equipment_Visual: chưa có kiểu dựng vũ khí "${vis.shape}" (${vis.id})`);
      add(w, G(() => new THREE.BoxGeometry(0.04, 0.8, 0.01).translate(0, 0.5, 0)), kit.mat('metal', c0));
  }
  return g;
}

// ======================= Mũ =======================

/**
 * Khung vành mũ trong tọa độ tâm sọ: vòng bán kính `r` (ngang nhân `sx`), nâng `h`, ngả trước lên `tilt`.
 * Mép trước ở góc ≈ 61° từ đỉnh (trên chân tóc ≈ 72°), mọi điểm của vòng cách tâm sọ ≥ 0,179 m (> `TUCK_OUTER_R`).
 */
const BAND = { r: 0.176, h: 0.068, tilt: 0.15, sx: 0.92 } as const;

const bandGeo = (tube: number, sy = 1, r: number = BAND.r) =>
  new THREE.TorusGeometry(r, tube, 6, 40).rotateX(Math.PI / 2).scale(BAND.sx, sy, 1);

/** Chỏm mũ bán kính `R`, mép trùng vòng vành (y = 0); `squash` dẹt theo chiều cao; `phi` giới hạn nửa sau. */
function domeGeo(R: number, squash: number, back = false): THREE.BufferGeometry {
  const th = Math.asin(Math.min(1, BAND.r / R));
  return new THREE.SphereGeometry(R, 28, 10, back ? Math.PI : 0, back ? Math.PI : Math.PI * 2, 0, th)
    .translate(0, -R * Math.cos(th), 0)
    .scale(BAND.sx, squash, 1);
}
const domeTop = (R: number, squash: number) => (R - R * Math.cos(Math.asin(Math.min(1, BAND.r / R)))) * squash;

/** Điểm trên vành ở góc `phi` (0 = trước, dương sang +X), lệch ra ngoài `out`. */
function onBand(phi: number, out = 0, y = 0): THREE.Vector3 {
  return new THREE.Vector3(Math.sin(phi) * (BAND.r + out) * BAND.sx, y, Math.cos(phi) * (BAND.r + out));
}

/** Mũ theo hình `vis` và giới tính (2.6). Gốc ở tâm sọ; đầu đã co giãn theo chiều cao, vóc dáng. */
export function buildHat(vis: VisualDef, gender: Gender, kit: GearKit): THREE.Group {
  const root = new THREE.Group();
  root.scale.setScalar((vis.hatClear ?? 0.185) / 0.185);
  const F = new THREE.Group();
  F.position.y = BAND.h;
  F.rotation.x = -BAND.tilt;
  root.add(F);
  const fem = gender === 'female';
  const G = kit.scope(`h-${vis.shape}-${gender}`);
  const [c0, c1, c2] = vis.palette;
  const has = (d: VisualDetail) => vis.details.includes(d);
  switch (vis.baseShape ?? vis.shape) {
    case 'headCloth': {
      // Khăn vấn (nam) / khăn trùm có trâm gỗ (nữ), đuôi khăn sau gáy bay theo gió.
      const cloth = kit.mat('cloth', c0);
      const wrap = kit.mat('cloth', c1);
      add(F, G(() => domeGeo(fem ? 0.205 : 0.198, fem ? 0.88 : 0.97)), cloth);
      add(F, G(() => bandGeo(fem ? 0.012 : 0.016, 1.2)), wrap);
      if (!fem) {
        const b2 = add(F, G(() => bandGeo(0.014, 1, BAND.r * 0.97)), wrap, 0, 0.03, -0.004);
        b2.rotation.z = 0.06;
      } else {
        const pin = add(F, G(() => new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5).rotateZ(Math.PI / 2 - 0.25)), kit.mat('wood', c2), 0.02, 0.06, -0.1);
        pin.castShadow = false;
        add(F, G(() => new THREE.SphereGeometry(0.012, 8, 6)), kit.mat('wood', c2), 0.115, 0.085, -0.1);
      }
      const back = onBand(Math.PI, 0.01, 0.005);
      add(F, G(() => new THREE.SphereGeometry(0.028, 10, 8).scale(1.2, 0.9, 0.8)), wrap, back.x, back.y, back.z);
      const tail = new THREE.Group();
      tail.position.set(back.x, back.y - 0.01, back.z - 0.01);
      F.add(tail);
      const len = fem ? 0.34 : 0.24;
      markSwing(tail, { kind: 'tassel', len, back: 0.03 });
      for (const s of [-1, 1]) {
        const t = add(tail, G(() => new THREE.PlaneGeometry(fem ? 0.055 : 0.036, len).translate(0, -len / 2, 0)), cloth, s * 0.018, 0, 0);
        t.rotation.z = s * 0.14;
      }
      break;
    }
    case 'headLeatherCap': {
      const lea = kit.mat('leather', c0);
      const lea2 = kit.mat('leather', c1);
      const metal = kit.mat('metal', c2);
      if (!fem) {
        // Mũ da tròn có vành kim loại, đinh tán, núm đỉnh và hai tai che.
        add(F, G(() => domeGeo(0.19, 1.05)), lea);
        if (has('trim')) add(F, G(() => bandGeo(0.014, 1.3)), metal);
        const top = domeTop(0.19, 1.05);
        add(F, G(() => new THREE.CylinderGeometry(0.012, 0.02, 0.03, 10).translate(0, top + 0.01, 0)), metal);
        add(F, G(() => new THREE.SphereGeometry(0.016, 10, 8).translate(0, top + 0.03, 0)), metal);
        for (const s of [-1, 1]) {
          const p = onBand((s * Math.PI) / 2, 0.006, -0.05);
          const flap = add(F, G(() => new THREE.BoxGeometry(0.012, 0.095, 0.075)), lea2, p.x, p.y, p.z - 0.01);
          flap.rotation.z = s * 0.12;
        }
      } else {
        // Đai trán bằng da, tấm kim loại trước trán, lưới da ôm nửa sau, hai dải da buông sau tai.
        add(F, G(() => bandGeo(0.016, 1.9)), lea);
        add(F, G(() => domeGeo(0.188, 0.95, true)), lea2);
        const p = onBand(0, 0.014, 0.004);
        const plate = add(F, G(() => new THREE.BoxGeometry(0.055, 0.036, 0.008)), metal, p.x, p.y, p.z);
        plate.rotation.x = -0.1;
        for (const s of [-1, 1]) {
          const q = onBand(s * 1.75, 0.004, -0.008);
          const pv = new THREE.Group();
          pv.position.copy(q);
          F.add(pv);
          markSwing(pv, { kind: 'tassel', len: 0.2 });
          add(pv, G(() => new THREE.BoxGeometry(0.02, 0.18, 0.004).translate(0, -0.09, 0)), lea2);
          add(pv, G(() => new THREE.ConeGeometry(0.012, 0.03, 4).rotateX(Math.PI).translate(0, -0.195, 0)), metal);
        }
      }
      if (has('rivets')) {
        const list: THREE.Matrix4[] = [];
        const n = fem ? 4 : 8;
        for (let i = 0; i < n; i++) {
          const phi = fem ? (i - 1.5) * 0.25 : (i / n) * Math.PI * 2;
          const p = onBand(phi, fem ? 0.019 : 0.014, fem ? 0.004 : 0);
          list.push(mtx(p.x, p.y, p.z));
        }
        add(F, G(() => merged(() => new THREE.SphereGeometry(fem ? 0.005 : 0.008, 6, 4), list)), fem ? kit.mat('gold', c2) : metal);
      }
      break;
    }
    case 'headIronCrown': {
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1);
      const gold = kit.mat('gold', c2);
      const gem = kit.mat('gem', kit.accent);
      if (!fem) {
        // Kim quan: chỏm sắt thấp, vành phiến giáp, chỉ vàng khắc, lưỡi lửa trước trán có ngọc, hai tua bên.
        add(F, G(() => domeGeo(0.215, 0.82)), dark);
        add(F, G(() => bandGeo(0.02, 1.6)), steel);
        if (has('plates')) {
          const list: THREE.Matrix4[] = [];
          for (let i = 0; i < 14; i++) {
            const phi = (i / 14) * Math.PI * 2;
            const p = onBand(phi, 0.021, 0.004);
            list.push(mtx(p.x, p.y, p.z, -0.12, phi, 0, 'YXZ'));
          }
          add(F, G(() => merged(() => new THREE.BoxGeometry(0.036, 0.058, 0.008), list)), steel);
        }
        if (has('engraving')) for (const y of [-0.03, 0.035]) add(F, G(() => bandGeo(0.0045, 1, BAND.r + 0.022)), gold, 0, y, 0);
        const f = onBand(0, 0.026, 0.07);
        const flame = add(F, G(() => new THREE.ConeGeometry(0.038, 0.13, 3).scale(1, 1, 0.25)), gold, f.x, f.y, f.z);
        flame.rotation.x = -0.18;
        if (has('gem')) {
          const g0 = onBand(0, 0.034, 0.045);
          add(F, G(() => new THREE.SphereGeometry(0.017, 12, 10)), gem, g0.x, g0.y, g0.z);
        }
        const top = domeTop(0.215, 0.82);
        add(F, G(() => new THREE.ConeGeometry(0.012, 0.06, 8).translate(0, top + 0.03, 0)), gold);
        add(F, G(() => new THREE.SphereGeometry(0.015, 10, 8).translate(0, top + 0.005, 0)), gold);
        if (has('tassel'))
          for (const s of [-1, 1]) {
            const p = onBand((s * Math.PI) / 2, 0.024, -0.02);
            tassel(F, G, gold, kit.mat('cloth', 0xb02a20), p.x, p.y, p.z, 0.22);
          }
      } else {
        // Phượng quan: vành vàng mảnh, hoa văn cung, phượng trước trán có ngọc, hai chuỗi bộ diêu.
        add(F, G(() => bandGeo(0.011, 1.4)), gold);
        const arcs: THREE.Matrix4[] = [];
        for (let i = 0; i < 9; i++) {
          const phi = (i - 4) * 0.34;
          const p = onBand(phi, 0.006, 0.006);
          arcs.push(mtx(p.x, p.y, p.z, 0, phi, 0));
        }
        add(F, G(() => merged(() => new THREE.TorusGeometry(0.03, 0.004, 4, 12, Math.PI), arcs)), gold);
        if (has('plates')) {
          const list: THREE.Matrix4[] = [];
          for (let i = 0; i < 8; i++) {
            const phi = Math.PI * 0.55 + (i / 7) * Math.PI * 0.9;
            const p = onBand(phi, 0.012, 0);
            list.push(mtx(p.x, p.y, p.z, 0, phi, 0));
          }
          add(F, G(() => merged(() => new THREE.BoxGeometry(0.026, 0.03, 0.006), list)), steel);
        }
        const f = onBand(0, 0.016, 0.05);
        add(F, G(() => new THREE.ConeGeometry(0.014, 0.08, 6)), gold, f.x, f.y + 0.02, f.z).rotation.x = -0.3;
        for (const s of [-1, 1]) {
          const wing = add(F, G(() => new THREE.ConeGeometry(0.03, 0.11, 3).scale(1, 1, 0.2)), gold, f.x + s * 0.045, f.y + 0.02, f.z - 0.012);
          wing.rotation.set(-0.2, -s * 0.35, -s * 1.05);
        }
        if (has('gem')) add(F, G(() => new THREE.SphereGeometry(0.015, 12, 10)), gem, f.x, f.y - 0.008, f.z + 0.008);
        if (has('tassel'))
          for (const s of [-1, 1]) {
            const p = onBand(s * 1.0, 0.012, 0.01);
            const pv = new THREE.Group();
            pv.position.copy(p);
            F.add(pv);
            markSwing(pv, { kind: 'bell', len: 0.16 });
            add(pv, G(() => new THREE.CylinderGeometry(0.002, 0.002, 0.13, 3).translate(0, -0.065, 0)), gold);
            const beads: THREE.Matrix4[] = [mtx(0, -0.04, 0), mtx(0, -0.08, 0), mtx(0, -0.115, 0)];
            add(pv, G(() => merged(() => new THREE.SphereGeometry(0.007, 6, 4), beads)), steel);
            add(pv, G(() => new THREE.ConeGeometry(0.009, 0.03, 6).rotateX(Math.PI).translate(0, -0.145, 0)), gem);
          }
      }
      break;
    }
    case 'headLeafCrown': {
      // Vương miện lá (Mộc Linh): vòng cành, lá kết quanh đầu, ngọc trước trán; nữ thêm hoa nhỏ, lá dựng cao hơn.
      const leaf = kit.mat('wood', c0, undefined, true);
      const twig = kit.mat('wood', c1);
      const light = kit.mat('gem', c2);
      add(F, G(() => bandGeo(0.009, 1)), twig);
      if (has('trim')) add(F, G(() => bandGeo(0.004, 1, BAND.r + 0.008)), kit.mat('gold', mixHex(c2, 0xd4a648, 0.5)), 0, 0.012, 0);
      const leaves: THREE.Matrix4[] = [];
      const n = fem ? 22 : 18;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const phi = (t - 0.5) * Math.PI * 1.75;
        const side = phi >= 0 ? 1 : -1;
        const p = onBand(phi, 0.008, (i % 2) * 0.008);
        const big = 1 - Math.abs(t - 0.5) * 0.6;
        const m = mtx(p.x, p.y, p.z, fem ? -0.25 : -0.45, phi, side * (fem ? 0.35 : 0.95), 'YXZ');
        m.multiply(new THREE.Matrix4().makeScale(big, big * (fem && i % 3 === 0 ? 1.25 : 1), 1));
        leaves.push(m);
      }
      add(
        F,
        G(() => merged(() => new THREE.SphereGeometry(0.042, 8, 6).scale(0.42, 1, 0.12).translate(0, 0.038, 0), leaves)),
        leaf,
      );
      if (fem) {
        const flowers: THREE.Matrix4[] = [];
        for (const phi of [-0.9, -0.45, 0.45, 0.9]) {
          const p = onBand(phi, 0.016, 0.02);
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2;
            flowers.push(mtx(p.x + Math.cos(a) * 0.01 * Math.cos(phi), p.y + Math.sin(a) * 0.01, p.z - Math.cos(a) * 0.01 * Math.sin(phi), 0, phi, 0));
          }
        }
        add(F, G(() => merged(() => new THREE.SphereGeometry(0.008, 6, 4).scale(1, 1, 0.5), flowers)), kit.mat('cloth', 0xf6e8f0));
      }
      if (has('gem')) {
        const g0 = onBand(0, 0.02, 0.022);
        add(F, G(() => new THREE.OctahedronGeometry(0.019, 0).scale(0.8, 1.2, 0.6)), light, g0.x, g0.y, g0.z);
      }
      break;
    }
    default:
      console.warn(`Equipment_Visual: chưa có kiểu dựng mũ "${vis.shape}" (${vis.id})`);
      add(F, G(() => domeGeo(0.2, 0.9)), kit.mat('cloth', c0));
  }
  return root;
}

// ======================= Áo =======================

/** Bán kính thân (trước khi dẹt z = 0,74) theo chiều cao, khớp `buildTorso`. */
const TORSO_PROF: readonly (readonly [number, number])[] = [
  [0.15, 0],
  [0.163, 0.1],
  [0.185, 0.26],
  [0.198, 0.38],
  [0.19, 0.46],
  [0.15, 0.52],
  [0.085, 0.57],
  [0.055, 0.6],
];
function torsoR(y: number): number {
  for (let i = 1; i < TORSO_PROF.length; i++) {
    const [r1, y1] = TORSO_PROF[i];
    const [r0, y0] = TORSO_PROF[i - 1];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return TORSO_PROF[TORSO_PROF.length - 1][0];
}
const TORSO_Z = 0.74;

/** Dáng nữ (2.6): eo thon, ngực đầy ở mặt trước. Trả hệ số (ngang, trước) tại chiều cao `y`, hướng `front` (0..1). */
function femShape(y: number, front: number): [number, number] {
  const waist = 1 - 0.07 * Math.exp(-(((y - 0.14) / 0.09) ** 2));
  const bust = 1 + 0.13 * Math.exp(-(((y - 0.35) / 0.06) ** 2)) * front * front;
  return [waist, waist * bust];
}

/** Điểm trên mặt phủ thân tại (y, phi) lệch `off`, theo giới tính. */
function torsoPoint(y: number, phi: number, off: number, fem: boolean): THREE.Vector3 {
  const r = torsoR(y) + off;
  let x = Math.sin(phi) * r;
  let z = Math.cos(phi) * r * TORSO_Z;
  if (fem) {
    const [kx, kz] = femShape(y, Math.max(0, Math.cos(phi)));
    x *= kx;
    z *= z > 0 ? kz : kx;
  }
  return new THREE.Vector3(x, y, z);
}

/** Lớp phủ thân (áo giáp, áo khoác) từ `y0` tới `y1`, hở trước `open` rad mỗi bên. */
function torsoShell(y0: number, y1: number, off: number, open: number, fem: boolean): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const N = Math.max(2, Math.round((y1 - y0) / 0.03));
  for (let i = 0; i <= N; i++) {
    const y = y0 + ((y1 - y0) * i) / N;
    pts.push(new THREE.Vector2(torsoR(y) + off, y));
  }
  const g = new THREE.LatheGeometry(pts, 32, open, Math.PI * 2 - open * 2).scale(1, 1, TORSO_Z);
  if (fem) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i);
      const y = P.getY(i);
      const z = P.getZ(i);
      const front = Math.max(0, z / ((torsoR(y) + off) * TORSO_Z));
      const [kx, kz] = femShape(y, front);
      P.setXYZ(i, x * kx, y, z * (z > 0 ? kz : kx));
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Hướng pháp tuyến ngang của mặt thân tại góc `phi` (thân dẹt z). */
const normalYaw = (phi: number) => Math.atan2(Math.sin(phi), Math.cos(phi) / TORSO_Z);

/** Texture thay cho thân áo, viền, áo trong của áo phái (vạt và tay áo vẫn biến dạng như cũ). */
export interface RobeSkin {
  robe: THREE.Texture;
  trim: THREE.Texture;
  inner: THREE.Texture | null;
  dark: number;
}

export interface BodyGear {
  chest: THREE.Group;
  hips: THREE.Group;
  /** Gắn vào bắp tay trái, phải (gốc ở khớp vai). */
  armL: THREE.Group;
  armR: THREE.Group;
  /** Gắn vào vạt trước, vạt sau (con của vạt nên lay theo vạt). */
  panelF: THREE.Group;
  panelB: THREE.Group;
  skin: RobeSkin;
}

/** Phiến giáp xếp hàng trên một vạt áo; `side` 1 = vạt trước (mặt ngoài +z), -1 = vạt sau. */
function panelPlates(group: THREE.Group, G: G, mat: THREE.Material, side: number, rows: number, cols: number, w: number, h: number): void {
  const list: THREE.Matrix4[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * (w * 0.92) + (r % 2 ? w * 0.25 : 0);
      list.push(mtx(x, -0.035 - r * h * 0.78, side * (0.006 + r * 0.0015), side * 0.08, 0, 0));
    }
  add(group, G(() => merged(() => new THREE.BoxGeometry(w, h, 0.006), list)), mat);
}

/** Giáp vai nhiều lớp trên bắp tay (`s` = -1 trái, 1 phải). */
function pauldron(group: THREE.Group, G: G, mat: THREE.Material, trim: THREE.Material | null, s: number, layers: number, R: number): void {
  for (let i = 0; i < layers; i++) {
    const r = R - i * 0.012;
    const p = add(group, G(() => new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45).scale(1.05, 0.7, 1)), mat, 0, 0.035 - i * 0.045, 0);
    p.rotation.z = -s * 0.15;
    if (trim) {
      const t = add(group, G(() => new THREE.TorusGeometry(r * 1.03, 0.005, 4, 24).rotateX(Math.PI / 2).scale(1.05, 1, 1)), trim, 0, 0.035 - i * 0.045 + r * 0.11, 0);
      t.rotation.z = -s * 0.15;
    }
  }
}

/** Áo theo hình `vis` và giới tính (2.6); `sectColor`, `sectAccent` giữ chút màu phái trên vải. */
export function buildBodyGear(vis: VisualDef, gender: Gender, sectColor: number, sectAccent: number, kit: GearKit): BodyGear {
  const fem = gender === 'female';
  const out: BodyGear = {
    chest: new THREE.Group(),
    hips: new THREE.Group(),
    armL: new THREE.Group(),
    armR: new THREE.Group(),
    panelF: new THREE.Group(),
    panelB: new THREE.Group(),
    skin: { robe: null!, trim: null!, inner: null, dark: 0 },
  };
  const C = out.chest;
  const G = kit.scope(`b-${vis.shape}-${gender}`);
  const [c0, c1, c2] = vis.palette;
  const has = (d: VisualDetail) => vis.details.includes(d);
  const front = (y: number, off: number) => torsoR(y) * TORSO_Z + off;
  const beltGeo = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 28, 1, true).scale(1, 1, 0.78);
  switch (vis.baseShape ?? vis.shape) {
    case 'robePlain': {
      // Áo vải thô: vải nhạt pha màu phái, đai dây thừng thắt nút có hai đầu dây buông; nam vá vai, nữ thắt nơ.
      out.skin = {
        robe: kit.fabric(mixHex(c0, sectColor, 0.3), c1, 'plain', 0.1),
        trim: kit.fabric(c1, c2, 'plain', 0.2),
        inner: kit.fabric(mixHex(c0, 0xffffff, 0.45), c1, 'plain', 0.06),
        dark: c1,
      };
      const rope = kit.mat('cloth', c2);
      if (has('belt')) {
        if (!fem) {
          add(C, G(() => new THREE.TorusGeometry(0.176, 0.012, 6, 30).rotateX(Math.PI / 2).scale(1, 1, 0.78)), rope, 0, 0.05, 0);
          add(C, G(() => new THREE.TorusGeometry(0.174, 0.011, 6, 30).rotateX(Math.PI / 2).scale(1, 1, 0.78)), rope, 0, 0.073, 0);
        } else {
          add(C, G(() => beltGeo(0.176, 0.07)), kit.mat('cloth', c1, undefined, true), 0, 0.05, 0);
          for (const s of [-1, 1]) {
            const loop = add(C, G(() => new THREE.TorusGeometry(0.028, 0.009, 6, 12).scale(1.3, 0.8, 0.5)), kit.mat('cloth', c1), s * 0.03, 0.06, 0.145);
            loop.rotation.z = s * 0.3;
          }
        }
        const kx = fem ? 0 : 0.075;
        add(C, G(() => new THREE.SphereGeometry(0.02, 8, 6)), fem ? kit.mat('cloth', c1) : rope, kx, 0.055, 0.142 - Math.abs(kx) * 0.12);
        const pv = new THREE.Group();
        pv.position.set(kx, 0.045, 0.145 - Math.abs(kx) * 0.12);
        C.add(pv);
        markSwing(pv, { kind: 'tassel', len: 0.24 });
        for (const s of [-1, 1]) {
          const t = add(pv, G(() => new THREE.CylinderGeometry(0.006, 0.004, 0.24, 5).translate(0, -0.12, 0)), fem ? kit.mat('cloth', c1) : rope, s * 0.012, 0, 0);
          t.rotation.z = s * 0.08;
        }
      }
      if (!fem) {
        const p = torsoPoint(0.36, -0.75, 0.004, false);
        const patch = add(C, G(() => new THREE.BoxGeometry(0.07, 0.06, 0.004)), kit.mat('cloth', c1), p.x, p.y, p.z);
        patch.rotation.set(0, normalYaw(-0.75), 0.15);
      }
      break;
    }
    case 'robeLeather': {
      // Áo da khoác ngoài: thân da mở trước, viền kim loại, đinh tán, cổ lông, đai da khóa đồng.
      out.skin = {
        robe: kit.fabric(mixHex(sectColor, c0, 0.45), c2, 'plain', 0.12),
        trim: kit.fabric(c1, c2, 'lattice', 0.2),
        inner: null,
        dark: c1,
      };
      const lea = kit.mat('leather', c0, undefined, true);
      const metal = kit.mat('metal', c2);
      const y0 = fem ? 0.12 : 0.1;
      const y1 = fem ? 0.46 : 0.5;
      const open = fem ? 0.32 : 0.38;
      add(C, G(() => torsoShell(y0, y1, 0.014, open, fem)), lea);
      if (has('trim')) add(C, G(() => torsoShell(y0, y0 + 0.018, 0.019, open, fem)), metal);
      if (fem) {
        // Dây buộc chéo qua chỗ hở trước.
        const laces: THREE.Matrix4[] = [];
        for (let i = 0; i < 4; i++) {
          const y = 0.18 + i * 0.065;
          const z = front(y, 0.016) * (y > 0.28 && y < 0.42 ? 1.08 : 1);
          laces.push(mtx(0, y, z, 0, 0, 0.7), mtx(0, y, z, 0, 0, -0.7));
        }
        add(C, G(() => merged(() => new THREE.BoxGeometry(0.075, 0.005, 0.005), laces)), kit.mat('cloth', c2));
      }
      if (has('fur')) add(C, G(() => fluff(0.088, 0.028, 3).scale(1, 0.75, 0.85)), kit.mat('fur', mixHex(c2, 0xffffff, 0.35)), 0, 0.535, 0);
      if (has('belt')) {
        add(C, G(() => beltGeo(0.18, 0.06)), kit.mat('leather', c1, undefined, true), 0, 0.05, 0);
        add(C, G(() => new THREE.BoxGeometry(0.05, 0.045, 0.012)), metal, 0, 0.05, 0.142);
        add(C, G(() => new THREE.BoxGeometry(0.03, 0.026, 0.014)), kit.mat('leather', c1), 0, 0.05, 0.146);
      }
      if (has('rivets')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 12; i++) {
          const phi = open + 0.15 + (i / 11) * (Math.PI * 2 - open * 2 - 0.3);
          list.push(new THREE.Matrix4().makeTranslation(torsoPoint(y0 + 0.035, phi, 0.018, fem)));
        }
        add(C, G(() => merged(() => new THREE.SphereGeometry(0.0065, 6, 4), list)), metal);
      }
      break;
    }
    case 'armorLamellar': {
      // Giáp phiến: lớp lót kim loại tối, hàng phiến giáp chồng so le, hộ tâm kính khắc vàng, giáp vai ba lớp,
      // đai giáp có đinh, phiến giáp trên hai vạt áo.
      out.skin = {
        robe: kit.fabric(mixHex(sectColor, c1, 0.35), c2, 'lattice', 0.14),
        trim: kit.fabric(c1, c2, 'cloud', 0.2),
        inner: null,
        dark: c1,
      };
      const steel = kit.mat('metal', c0);
      const dark = kit.mat('metal', c1, undefined, true);
      const gold = kit.mat('gold', c2);
      const y0 = fem ? 0.12 : 0.1;
      const y1 = fem ? 0.45 : 0.47;
      add(C, G(() => torsoShell(y0, y1, 0.01, 0, fem)), dark);
      if (has('plates')) {
        const list: THREE.Matrix4[] = [];
        const per = fem ? 24 : 26;
        for (let r = 0; r * 0.042 + y0 + 0.025 < y1; r++) {
          const y = y0 + 0.025 + r * 0.042;
          for (let i = 0; i < per; i++) {
            const phi = ((i + (r % 2) * 0.5) / per) * Math.PI * 2;
            const p = torsoPoint(y, phi, 0.018, fem);
            list.push(mtx(p.x, p.y, p.z, -0.12, normalYaw(phi), 0, 'YXZ'));
          }
        }
        add(C, G(() => merged(() => new THREE.BoxGeometry(fem ? 0.034 : 0.038, 0.05, 0.006), list)), steel);
      }
      if (has('engraving')) {
        const y = fem ? 0.3 : 0.33;
        const r = fem ? 0.045 : 0.06;
        const z = (fem ? torsoPoint(y, 0, 0.03, true).z : front(y, 0.028)) + 0.004;
        add(C, G(() => new THREE.CylinderGeometry(r, r, 0.012, 24).rotateX(Math.PI / 2)), steel, 0, y, z);
        add(C, G(() => new THREE.TorusGeometry(r, 0.008, 6, 28)), gold, 0, y, z + 0.004);
        add(C, G(() => new THREE.TorusGeometry(r * 0.55, 0.003, 4, 24)), gold, 0, y, z + 0.007);
        add(C, G(() => new THREE.SphereGeometry(0.012, 10, 8).scale(1, 1, 0.5)), kit.mat('gem', sectAccent), 0, y, z + 0.008);
      }
      if (has('shoulder')) {
        pauldron(out.armL, G, steel, gold, -1, fem ? 2 : 3, fem ? 0.1 : 0.114);
        pauldron(out.armR, G, steel, gold, 1, fem ? 2 : 3, fem ? 0.1 : 0.114);
      }
      if (has('belt')) {
        add(C, G(() => beltGeo(0.183, 0.07)), dark, 0, 0.045, 0);
        const plates: THREE.Matrix4[] = [];
        for (let i = 0; i < 12; i++) {
          const phi = ((i + 0.5) / 12) * Math.PI * 2;
          plates.push(mtx(Math.sin(phi) * 0.186, 0.045, Math.cos(phi) * 0.186 * 0.78, 0, Math.atan2(Math.sin(phi), Math.cos(phi) / 0.78), 0));
        }
        add(C, G(() => merged(() => new THREE.BoxGeometry(0.06, 0.05, 0.006), plates)), steel);
        add(C, G(() => new THREE.BoxGeometry(0.07, 0.058, 0.014)), gold, 0, 0.045, 0.148);
        add(C, G(() => new THREE.SphereGeometry(0.02, 10, 8).scale(1, 1, 0.6)), gold, 0, 0.045, 0.157);
        if (has('rivets')) {
          const list: THREE.Matrix4[] = [];
          for (let i = 0; i < 14; i++) {
            const phi = 0.35 + (i / 13) * (Math.PI * 2 - 0.7);
            for (const y of [0.025, 0.065]) list.push(mtx(Math.sin(phi) * 0.19, y, Math.cos(phi) * 0.19 * 0.78));
          }
          add(C, G(() => merged(() => new THREE.SphereGeometry(0.0055, 6, 4), list)), gold);
        }
      }
      if (has('plates')) {
        panelPlates(out.panelF, G, steel, 1, 3, 4, 0.045, 0.065);
        panelPlates(out.panelB, G, steel, -1, 3, 4, 0.045, 0.065);
      }
      break;
    }
    case 'armorStone': {
      // Giáp đá (Thạch Tâm): phiến đá thô trước ngực và sau lưng, lõi tinh thạch phát sáng có vết nứt,
      // vai đá khối, đai đá, phiến đá trên hai vạt.
      out.skin = {
        robe: kit.fabric(mixHex(sectColor, c1, 0.5), c0, 'plain', 0.1),
        trim: kit.fabric(c1, c2, 'flame', 0.18),
        inner: null,
        dark: c1,
      };
      const stone = kit.mat('stone', c0);
      const stone2 = kit.mat('stone', c1);
      const glow = kit.mat('glow', c2);
      const y = fem ? 0.31 : 0.32;
      const fz = (fem ? torsoPoint(y, 0, 0.02, true).z : front(y, 0.02)) + 0.012;
      const slab = add(C, G(() => rock(fem ? 0.22 : 0.29, fem ? 0.2 : 0.25, 0.055, 1)), stone, 0, y, fz);
      slab.rotation.x = -0.08;
      const back = add(C, G(() => rock(fem ? 0.25 : 0.3, 0.27, 0.06, 2)), stone, 0, 0.3, -front(0.3, 0.024));
      back.rotation.x = 0.06;
      if (has('gem')) {
        add(C, G(() => new THREE.OctahedronGeometry(0.036, 0).scale(0.8, 1.15, 0.6)), glow, 0, y, fz + 0.034);
        const cracks: THREE.Matrix4[] = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          const l = 0.05 + (i % 2) * 0.025;
          cracks.push(mtx(Math.cos(a) * (0.03 + l / 2), Math.sin(a) * (0.03 + l / 2), 0, 0, 0, a));
        }
        const cr = add(C, G(() => merged(() => new THREE.BoxGeometry(1, 0.004, 0.004).scale(0.06, 1, 1), cracks)), glow, 0, y, fz + 0.03);
        cr.rotation.x = -0.08;
      }
      if (has('shoulder'))
        for (const [g, s] of [[out.armL, -1], [out.armR, 1]] as const) {
          const R = fem ? 0.085 : 0.1;
          const b = add(g, G(() => new THREE.IcosahedronGeometry(R, 0).scale(1.15, 0.8, 1.05)), stone, 0, 0.03, 0);
          b.rotation.set(0.3, s * 0.4, -s * 0.2);
          add(g, G(() => new THREE.IcosahedronGeometry(R * 0.55, 0)), stone2, s * 0.02, 0.085, -0.01).rotation.y = s;
          if (has('gem')) add(g, G(() => new THREE.OctahedronGeometry(0.014, 0)), glow, s * 0.075, 0.04, 0.05);
        }
      if (has('belt')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 9; i++) {
          const phi = (i / 9) * Math.PI * 2;
          list.push(mtx(Math.sin(phi) * 0.19, 0.05, Math.cos(phi) * 0.19 * 0.78, 0, Math.atan2(Math.sin(phi), Math.cos(phi) / 0.78), 0));
        }
        add(C, G(() => merged(() => rock(0.07, 0.065, 0.035, 5, 0.3), list)), stone2);
      }
      if (has('plates'))
        for (const [g, s] of [[out.panelF, 1], [out.panelB, -1]] as const) {
          add(g, G(() => rock(0.15, 0.09, 0.025, 7)), stone, 0, -0.065, s * 0.016);
          add(g, G(() => rock(0.13, 0.08, 0.022, 8)), stone2, 0, -0.15, s * 0.018);
        }
      break;
    }
    default:
      console.warn(`Equipment_Visual: chưa có kiểu dựng áo "${vis.shape}" (${vis.id})`);
      out.skin = { robe: kit.fabric(c0, c1, 'plain', 0.1), trim: kit.fabric(c1, c2, 'plain', 0.2), inner: null, dark: c1 };
  }
  return out;
}

// ======================= Giày =======================

export interface FeetGear {
  /** Gắn vào cẳng chân (gốc ở gối, cổ chân ở y = -0,44). */
  shin: THREE.Group;
  /** Gắn vào khớp cổ chân. */
  foot: THREE.Group;
}

/** Một chiếc giày theo hình `vis`; gọi hai lần cho hai chân (hình học dùng chung). */
export function buildFeetGear(vis: VisualDef, kit: GearKit): FeetGear {
  const shin = new THREE.Group();
  const foot = new THREE.Group();
  const G = kit.scope(`f-${vis.shape}`);
  const [c0, c1, c2] = vis.palette;
  const has = (d: VisualDetail) => vis.details.includes(d);
  const M = kit.M;
  const footBox = (mat: THREE.Material, w = 0.092, h = 0.062) => {
    add(foot, G(() => new THREE.BoxGeometry(w, h, 0.2).translate(0, -0.025, 0.045)), mat);
    add(foot, G(() => new THREE.CylinderGeometry(w / 2, w / 2, h, 10, 1, false, 0, Math.PI).rotateY(-Math.PI / 2).translate(0, -0.025, 0.145)), mat);
  };
  const sole = (mat: THREE.Material) => {
    add(foot, G(() => new THREE.BoxGeometry(0.098, 0.016, 0.215).translate(0, -0.055, 0.045)), mat);
    add(foot, G(() => new THREE.BoxGeometry(0.09, 0.022, 0.05).translate(0, -0.058, -0.035)), mat);
  };
  switch (vis.baseShape ?? vis.shape) {
    case 'sandalStraw': {
      // Dép rơm, xà cạp vải quấn ống chân, dây buộc qua mu bàn chân.
      const wrapCloth = kit.mat('cloth', mixHex(c0, 0xffffff, 0.3));
      const straw = kit.mat('cloth', c0);
      const strap = kit.mat('cloth', c2);
      add(shin, G(() => new THREE.CylinderGeometry(0.052, 0.047, 0.27, 12).translate(0, -0.31, 0)), wrapCloth);
      if (has('wraps')) bands(shin, G, kit.mat('cloth', c1), -0.2, -0.42, 6, 0.05, 0.005);
      add(shin, G(() => new THREE.TorusGeometry(0.053, 0.007, 4, 14).rotateX(Math.PI / 2).translate(0, -0.18, 0)), strap);
      add(foot, G(() => new THREE.BoxGeometry(0.078, 0.048, 0.17).translate(0, -0.024, 0.04)), M.skin);
      add(foot, G(() => new THREE.SphereGeometry(0.04, 10, 6).scale(1, 0.6, 1).translate(0, -0.03, 0.12)), M.skin);
      add(foot, G(() => new THREE.BoxGeometry(0.1, 0.02, 0.225).translate(0, -0.054, 0.045)), straw);
      const weave: THREE.Matrix4[] = [];
      for (let i = 0; i < 6; i++) weave.push(mtx(0, -0.054, -0.05 + i * 0.038));
      add(foot, G(() => merged(() => new THREE.BoxGeometry(0.102, 0.022, 0.006), weave)), kit.mat('cloth', c1));
      for (const z of [0.03, 0.1]) add(foot, G(() => new THREE.TorusGeometry(0.044, 0.006, 4, 12, Math.PI).translate(0, -0.045, 0)), strap, 0, 0, z);
      add(foot, G(() => new THREE.TorusGeometry(0.045, 0.006, 4, 14).rotateX(Math.PI / 2 - 0.3)), strap, 0, -0.01, -0.005);
      break;
    }
    case 'bootLeather': {
      // Ủng da cổ lật, viền kim loại, đinh tán, quai khóa ở cổ chân.
      const lea = kit.mat('leather', c0);
      const lea2 = kit.mat('leather', c1);
      const metal = kit.mat('metal', c2);
      add(shin, G(() => new THREE.CylinderGeometry(0.064, 0.054, 0.3, 14).translate(0, -0.29, 0)), lea);
      add(shin, G(() => new THREE.CylinderGeometry(0.073, 0.068, 0.055, 14).translate(0, -0.158, 0)), lea2);
      if (has('trim')) for (const y of [-0.13, -0.186]) add(shin, G(() => new THREE.TorusGeometry(0.072, 0.006, 5, 18).rotateX(Math.PI / 2).translate(0, y, 0)), metal);
      if (has('rivets')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          list.push(mtx(Math.sin(a) * 0.074, -0.158, Math.cos(a) * 0.074));
        }
        add(shin, G(() => merged(() => new THREE.SphereGeometry(0.006, 6, 4), list)), metal);
      }
      add(shin, G(() => new THREE.TorusGeometry(0.058, 0.008, 4, 16).rotateX(Math.PI / 2).translate(0, -0.385, 0)), lea2);
      add(shin, G(() => new THREE.BoxGeometry(0.022, 0.02, 0.008).translate(0, -0.385, 0.062)), metal);
      footBox(lea);
      sole(lea2);
      break;
    }
    case 'bootIron': {
      // Giáp chân sắt: ống giáp trước, giáp gối, sống khắc vàng, đinh tán, mũi giày phiến chồng.
      const steel = kit.mat('metal', c0, undefined, true);
      const dark = kit.mat('leather', c1);
      const gold = kit.mat('gold', c2);
      add(shin, G(() => new THREE.CylinderGeometry(0.06, 0.052, 0.3, 12).translate(0, -0.29, 0)), dark);
      add(shin, G(() => new THREE.CylinderGeometry(0.072, 0.064, 0.27, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84).translate(0, -0.28, 0)), steel);
      add(shin, G(() => new THREE.SphereGeometry(0.055, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.1, 0.7)), steel, 0, -0.01, 0.035);
      if (has('trim')) {
        add(shin, G(() => new THREE.TorusGeometry(0.067, 0.006, 4, 18).rotateX(Math.PI / 2).translate(0, -0.146, 0)), gold);
        for (const s of [-1, 1]) add(shin, G(() => new THREE.BoxGeometry(0.006, 0.27, 0.006).translate(0, -0.28, 0)), gold, s * 0.0675, 0, 0.0185);
      }
      if (has('engraving')) {
        add(shin, G(() => new THREE.BoxGeometry(0.012, 0.25, 0.01).translate(0, -0.285, 0.07)), gold);
        add(shin, G(() => new THREE.OctahedronGeometry(0.014, 0).scale(1, 1.3, 0.5)), gold, 0, -0.2, 0.074);
      }
      if (has('rivets')) {
        const list: THREE.Matrix4[] = [];
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) list.push(mtx(s * 0.06, -0.18 - i * 0.065, 0.034));
        add(shin, G(() => merged(() => new THREE.SphereGeometry(0.0055, 6, 4), list)), gold);
      }
      footBox(dark, 0.09, 0.058);
      if (has('plates')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 3; i++) list.push(mtx(0, 0.004 - i * 0.006, -0.0 + i * 0.05, 0.18, 0, 0));
        add(foot, G(() => merged(() => new THREE.BoxGeometry(0.1, 0.03, 0.06), list)), steel);
      }
      add(foot, G(() => new THREE.ConeGeometry(0.048, 0.075, 8).rotateX(Math.PI / 2).scale(1, 0.62, 1)), steel, 0, -0.03, 0.17);
      sole(dark);
      break;
    }
    case 'bootWolf': {
      // Giày lông sói (Phong Lang): ủng da xám xanh, cổ lông xù hai tầng, dây da quấn chéo, móng vuốt ở mũi, nanh treo.
      const lea = kit.mat('leather', c0);
      const lea2 = kit.mat('leather', c1);
      const fur = kit.mat('fur', c2);
      const bone = kit.mat('bone', c2);
      add(shin, G(() => new THREE.CylinderGeometry(0.062, 0.053, 0.3, 14).translate(0, -0.29, 0)), lea);
      if (has('fur')) {
        add(shin, G(() => fluff(0.07, 0.034, 11)), fur, 0, -0.15, 0);
        add(shin, G(() => fluff(0.066, 0.022, 12)), fur, 0, -0.19, 0);
        add(foot, G(() => fluff(0.058, 0.02, 13)), fur, 0, 0.012, 0.0);
      }
      if (has('wraps')) {
        const list: THREE.Matrix4[] = [];
        for (let i = 0; i < 3; i++) list.push(mtx(0, -0.26 - i * 0.05, 0, Math.PI / 2 + (i % 2 ? 0.3 : -0.3)));
        add(shin, G(() => merged(() => new THREE.TorusGeometry(0.061, 0.006, 4, 16), list)), lea2);
      }
      if (has('trim')) add(shin, G(() => new THREE.TorusGeometry(0.056, 0.005, 4, 16).rotateX(Math.PI / 2).translate(0, -0.42, 0)), lea2);
      const fang = new THREE.Group();
      fang.position.set(0.064, -0.2, 0.02);
      shin.add(fang);
      markSwing(fang, { kind: 'charm', len: 0.07 });
      add(fang, G(() => new THREE.CylinderGeometry(0.002, 0.002, 0.03, 3).translate(0, -0.015, 0)), lea2);
      add(fang, G(() => new THREE.ConeGeometry(0.008, 0.04, 6).rotateX(Math.PI).translate(0, -0.05, 0)), bone);
      footBox(lea);
      sole(lea2);
      const claws: THREE.Matrix4[] = [];
      for (const x of [-0.026, 0, 0.026]) claws.push(mtx(x, -0.04, 0.17, Math.PI / 2 + 0.3, 0, 0));
      add(foot, G(() => merged(() => new THREE.ConeGeometry(0.008, 0.035, 5).translate(0, 0.0175, 0), claws)), bone);
      break;
    }
    default:
      console.warn(`Equipment_Visual: chưa có kiểu dựng giày "${vis.shape}" (${vis.id})`);
      add(shin, G(() => new THREE.CylinderGeometry(0.064, 0.054, 0.3, 14).translate(0, -0.29, 0)), kit.mat('leather', c0));
      footBox(kit.mat('leather', c0));
      sole(kit.mat('leather', c1));
  }
  return { shin, foot };
}

// ======================= Nhẫn =======================

/** Texture đốm sáng tròn (dùng chung, giữ qua `lease`). */
export function ringGlowTexture(lease: AssetLease): THREE.CanvasTexture {
  return lease.acquire(textureCache, 'gear-ring-glow', () => {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,240,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
