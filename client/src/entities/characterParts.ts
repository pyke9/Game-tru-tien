import * as THREE from 'three';
import { RefCache, type AssetLease } from './assetCache';
import type { BaseLook, Weapon } from './characterLooks';
import { paintingTexture } from './characterTextures';
import { FACE_CLEAR, FRINGES, FRINGE_THICK, fringeStrand, skullFrame, type Vec3 } from './faceLayout';
import type { SwingKind } from './motion/pendulum';

/** Vật liệu dùng chung trong một nhân vật. */
export interface Mats {
  robe: THREE.MeshStandardMaterial;
  robeDark: THREE.MeshStandardMaterial;
  inner: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  face: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  jade: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
}

/**
 * Hình học tóc, vũ khí dùng chung giữa các nhân vật (14.6). Khóa = `kiểu#thứ tự`: bộ dựng tất định theo
 * kiểu tóc / loại vũ khí nên mảnh thứ n luôn cùng tham số. Không được biến đổi đỉnh của hình học lấy từ đây.
 */
export const geometryCache = new RefCache<string, THREE.BufferGeometry>();

type GeoFn = (make: () => THREE.BufferGeometry) => THREE.BufferGeometry;

/** Có `lease` thì lấy từ `geometryCache`; không có thì tạo mới, người gọi tự sở hữu như trước. */
function geoScope(prefix: string, lease?: AssetLease): GeoFn {
  let n = 0;
  return (make) => (lease ? lease.acquire(geometryCache, `${prefix}#${n++}`, make) : make());
}

export function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

/**
 * Nhãn cho phụ kiện lay theo gió (2.11): Character_Model gắn một `PendulumChain` vào mọi object có nhãn.
 * Dáng nghỉ: ngọn ở `(0, -len, -back)` trong tọa độ của object; `hingeX` chỉ cho xoay quanh trục X của object
 * (cờ treo trên thanh ngang). Trang bị (tua mũ, chuông, bùa) chỉ cần gắn nhãn này.
 */
export interface SwingTag {
  kind: SwingKind;
  len: number;
  back?: number;
  hingeX?: boolean;
}

export function markSwing(o: THREE.Object3D, tag: SwingTag): void {
  o.userData.swing = tag;
}

/** Lọn tóc: nón dài thon, uốn cong ra sau theo `bend`. */
// Elliptical tapered locks that follow a curved centreline.
export function lockGeometry(points: number[][], radius: number, depth=.55) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  const g = new THREE.TubeGeometry(curve,20,1,9,false);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=Math.floor(i/10)/20;
    const center=curve.getPointAt(t);
    const r=radius*Math.pow(1-t,.64)*(.68+.73*Math.sin(Math.PI*t));
    p.setXYZ(i,center.x+(p.getX(i)-center.x)*r,center.y+(p.getY(i)-center.y)*r,
      center.z+(p.getZ(i)-center.z)*r*depth);
  }
  g.computeVertexNormals();
  return g;
}

function strand(len: number, r: number, bend: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, len, 6, 6, false).rotateX(Math.PI).translate(0, -len / 2, 0);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const t = -P.getY(i) / len;
    P.setZ(i, P.getZ(i) - bend * t * t);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Lọn mái nằm theo hình bao của sọ (1.17): mỗi vòng cắt ngang đặt trên khung tiếp tuyến của sọ tại (u, v),
 * mặt trong của lọn luôn cách sọ đúng `FACE_CLEAR`, nên tóc không xuyên mặt với mọi khuôn mặt (sọ chỉ
 * khác nhau ở nửa dưới, dưới hàng mái). Lọn dẹt: ngang `1,5·r`, dày `FRINGE_THICK·r`, thon dần về ngọn.
 */
function shellStrand(u0: number, v0: number, v1: number, fan: number, r: number): THREE.BufferGeometry {
  const SEG = 10;
  const RING = 7;
  const pos: number[] = [];
  const idx: number[] = [];
  let last: { c: Vec3; b: Vec3 } | null = null;
  for (let k = 0; k <= SEG; k++) {
    const t = k / SEG;
    const F = skullFrame(u0 + fan * t * t, v0 + (v1 - v0) * t);
    const rr = r * (1 - 0.82 * Math.pow(t, 1.6));
    const off = FACE_CLEAR + rr * FRINGE_THICK;
    const c: Vec3 = [F.p[0] + F.n[0] * off, F.p[1] + F.n[1] * off, F.p[2] + F.n[2] * off];
    for (let j = 0; j < RING; j++) {
      const a = (j / RING) * Math.PI * 2;
      const w = Math.cos(a) * rr * 1.5;
      const d = Math.sin(a) * rr * FRINGE_THICK;
      pos.push(c[0] + F.t[0] * w + F.n[0] * d, c[1] + F.t[1] * w + F.n[1] * d, c[2] + F.t[2] * w + F.n[2] * d);
    }
    last = { c, b: F.b };
  }
  for (let k = 0; k < SEG; k++)
    for (let j = 0; j < RING; j++) {
      const a = k * RING + j;
      const b = k * RING + ((j + 1) % RING);
      idx.push(a, a + RING, b, b, a + RING, b + RING);
    }
  // Ngọn nhọn, kéo dài xuống theo mặt sọ
  const tip = pos.length / 3;
  pos.push(last!.c[0] - last!.b[0] * 0.008, last!.c[1] - last!.b[1] * 0.008, last!.c[2] - last!.b[2] * 0.008);
  for (let j = 0; j < RING; j++) idx.push(SEG * RING + j, tip, SEG * RING + ((j + 1) % RING));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Hướng (0,1,0) xoay tới `dir` (đã chuẩn hóa). */
const upTo = (dir: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

/**
 * Cách dựng tóc: `full` bình thường; khi đội mũ (1.17) `tuck` là bản thu gọn (lớp ôm sọ + búi thấp ở gáy,
 * bán kính ngoài dưới `TUCK_OUTER_R`) và `hide` là không dựng tóc.
 */
export type HairMode = 'full' | 'tuck' | 'hide';

/**
 * Tóc / mũ. `head` là nhóm gốc tại tâm sọ; `back` là nhóm tóc sau gáy (lắc theo chuyển động).
 */
export function buildHair(
  head: THREE.Group,
  back: THREE.Group,
  look: Pick<BaseLook, 'hair'>,
  M: Mats,
  lease?: AssetLease,
  mode: HairMode = 'full',
): void {
  if (mode === 'hide' || look.hair === 'bald') return;
  if (mode === 'tuck') {
    const T = geoScope('hair-tuck', lease);
    const capMesh = add(head, T(() => new THREE.SphereGeometry(0.15, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.97, 1.03, 1.02)), M.hair, 0, 0.005, -0.005);
    capMesh.rotation.x = -0.62;
    add(head, T(() => new THREE.SphereGeometry(0.04, 12, 10).scale(1.15, 0.9, 1)), M.hair, 0, -0.045, -0.118);
    return;
  }
  const G = geoScope(`hair-${look.hair}`, lease);
  const fringeDef = FRINGES[look.hair];
  /** Hàng mái theo `FRINGES` (ngọn luôn trên FACE_RECT). */
  const shellFringe = () => {
    if (!fringeDef) return;
    if (['ponytail','bun','long'].includes(look.hair)) {
      for(const d of [-1,1]) for(let i=0;i<5;i++) {
        const k=i/4;
        const x=-.032+d*.017*k;
        add(head,G(()=>lockGeometry([[x,.148,.048],[x+d*.046,.119+k*.015,.115-k*.023],
          [d*(.065+.052*k),.066+.03*k,.141-.05*k],
          [d*(.105+.031*k),.011-.025*k,.094-.04*k],
          [d*(.087+.076*k),-.129-.085*k,.107-.04*k]],.023+.005*k)),M.hair);
      }
      return;
    }
    for (let i = 0; i < fringeDef.n; i++) {
      const s = fringeStrand(fringeDef, i);
      add(head, G(() => shellStrand(s.u, fringeDef.rootV, s.tipV, s.fan, fringeDef.r)), M.hair);
    }
  };
  /** Gai tóc tỏa ra từ đỉnh đầu: `n` gai, độ cao (rad) từ `elev0` tới `elev1`, chỉ nửa sau và đỉnh. */
  const spikes = (n: number, r: number, h: number, elev0: number, elev1: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const az = Math.PI * (0.15 + 0.7 * ((i * 0.618 + seed) % 1)) + Math.PI; // nửa sau: z < 0
      const el = elev0 + (elev1 - elev0) * ((i * 0.377 + seed * 0.5) % 1);
      const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
      const m = add(head, G(() => new THREE.ConeGeometry(r, h, 5).translate(0, h / 2, 0)), M.hair, dir.x * 0.135, dir.y * 0.14, dir.z * 0.135);
      m.quaternion.copy(upTo(dir.clone().add(new THREE.Vector3(0, 0.25, -0.2)).normalize()));
    }
  };
  const cap = () => {
    // Mái tóc ôm đầu + tóc mai
    // Mái tóc ôm sọ, nghiêng ra sau để lộ trán (đường chân tóc ở trên lông mày)
    const capMesh = add(head, G(() => new THREE.SphereGeometry(0.156, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.95, 1.06, 1.04)), M.hair, 0, 0.012, -0.01);
    capMesh.rotation.x = -0.62;
    for (const s of [-1, 1]) {
      add(head, G(() => strand(.21,.012,.052)), M.hair,s*.132,.048,.012).rotation.z=s*.11;
      const side = add(head, G(() => strand(0.17, 0.028, 0.02)), M.hair, s * 0.118, 0.05, 0.035);
      side.rotation.z = s * 0.08;
    }
  };
  const backStrands = (n: number, len: number, spread: number) => {
    back.position.set(0, 0.052, -0.09);
    head.add(back);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5;
      const s = add(back, G(() => strand(len * (0.85 + Math.abs(Math.sin(i * 7.1)) * 0.25), 0.05, 0.08)), M.hair, t * spread * .59, 0, -Math.abs(t) * 0.04);
      s.rotation.z = t * 0.46;
    }
  };
  switch (look.hair) {
    case 'topknot':
      cap();
      shellFringe();
      add(head, G(() => new THREE.SphereGeometry(0.065, 12, 10)), M.hair, 0, 0.18, -0.03);
      // Mũ quan nhỏ bằng vàng + trâm ngang
      add(head, G(() => new THREE.CylinderGeometry(0.045, 0.062, 0.07, 12)), M.gold, 0, 0.17, -0.03);
      add(head, G(() => new THREE.BoxGeometry(0.02, 0.05, 0.11)), M.gold, 0, 0.215, -0.03);
      add(head, G(() => new THREE.CylinderGeometry(0.006, 0.006, 0.24, 5).rotateZ(Math.PI / 2)), M.gold, 0, 0.18, -0.03);
      add(head, G(() => new THREE.SphereGeometry(0.014, 8, 6)), M.jade, 0.12, 0.18, -0.03);
      backStrands(4, 0.3, 0.16);
      break;
    case 'long':
      cap();
      shellFringe();
      backStrands(9, 0.82, 0.31);
      for (const side of [-1,1]) {
        const lock = add(head, G(() => strand(.39,.023,-.094)), M.hair, side*.12,.04,.032);
        lock.rotation.z = side*.16;
      }
      // Búi nhỏ + trâm hoa
      add(head, G(() => new THREE.TorusGeometry(0.06, 0.022, 8, 16)), M.hair, 0, 0.13, -0.11);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(head, G(() => new THREE.SphereGeometry(0.016, 6, 5)), M.glow, 0.1 + Math.cos(a) * 0.022, 0.12 + Math.sin(a) * 0.022, -0.04);
      }
      add(head, G(() => new THREE.CylinderGeometry(0.004, 0.004, 0.16, 4).rotateZ(1.2)), M.gold, 0.06, 0.15, -0.1);
      break;
    case 'scholar':
      cap();
      shellFringe();
      // Mũ nho sinh: thân hộp + hai cánh dẹt
      add(head, G(() => new THREE.BoxGeometry(0.2, 0.15, 0.2)), M.robeDark, 0, 0.185, -0.01);
      add(head, G(() => new THREE.BoxGeometry(0.235, 0.025, 0.235)), M.robeDark, 0, 0.115, -0.01);
      add(head, G(() => new THREE.BoxGeometry(0.205, 0.012, 0.205)), M.gold, 0, 0.26, -0.01);
      for (const s of [-1, 1]) add(head, G(() => new THREE.BoxGeometry(0.2, 0.024, 0.035)), M.robeDark, s * 0.19, 0.16, -0.1);
      add(head, G(() => new THREE.SphereGeometry(0.022, 8, 6)), M.jade, 0, 0.19, 0.1);
      backStrands(3, 0.25, 0.12);
      break;
    case 'hood': {
      const hood = add(head, G(() => new THREE.SphereGeometry(0.205, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 1.15, 1.12)), M.robeDark, 0, 0.025, -0.03);
      hood.rotation.x = -0.28;
      const drape = add(head, G(() => new THREE.ConeGeometry(0.19, 0.45, 16, 1, true).translate(0, -0.18, 0)), M.robeDark, 0, 0, -0.08);
      drape.rotation.x = 0.35;
      // Viền mũ trùm
      add(head, G(() => new THREE.TorusGeometry(0.155, 0.012, 6, 20, Math.PI * 1.2).rotateZ(-Math.PI * 0.1)), M.trim, 0, 0.03, 0.12).rotation.x = -0.25;
      break;
    }
    case 'ponytail':
      cap();
      shellFringe();
      add(head, G(() => new THREE.TorusGeometry(0.038, 0.016, 6, 12).rotateX(Math.PI / 2)), M.trim, 0, 0.16, -0.07);
      add(head, G(() => new THREE.SphereGeometry(.047,12,10)), M.hair, 0,.168,-.086);
      back.position.set(0, 0.19, -0.09);
      for (const side of [-1,1]) {
        const lock = add(back, G(() => strand(.66,.048,.21)), M.hair, side*.012,-.024,0);
        lock.rotation.z = side*.36;
      }
      head.add(back);
      for (let i = 0; i < 3; i++) add(back, G(() => strand(0.5, 0.045 - i * 0.008, 0.18)), M.hair, (i - 1) * 0.02, 0, -i * 0.01);
      // Dải buộc tóc bay
      add(back, G(() => new THREE.PlaneGeometry(0.03, 0.3).translate(0, -0.15, 0)), M.trim, 0.03, 0, 0.01);
      break;
    case 'elder':
      cap();
      add(head, G(() => new THREE.SphereGeometry(0.058, 12, 10)), M.hair, 0, 0.17, -0.04);
      add(head, G(() => new THREE.CylinderGeometry(0.004, 0.004, 0.2, 4).rotateZ(Math.PI / 2)), M.wood, 0, 0.18, -0.04);
      backStrands(5, 0.48, 0.2);
      break;
    case 'bun':
      cap();
      shellFringe();
      add(head, G(() => new THREE.SphereGeometry(0.078, 12, 10)), M.hair, 0, 0.165, -0.085);
      add(head, G(() => new THREE.CylinderGeometry(0.004, 0.004, 0.22, 4).rotateZ(Math.PI / 2 - 0.3)), M.gold, 0, 0.175, -0.085);
      add(head, G(() => new THREE.SphereGeometry(0.016, 6, 5)), M.jade, 0.1, 0.205, -0.085);
      break;
    case 'crew': {
      // Tóc ngắn cắt sát: lớp ôm sọ thấp + gai tóc ngắn trên đỉnh + tóc mai ngắn
      const c = add(head, G(() => new THREE.SphereGeometry(0.153, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(0.96, 1.04, 1.03)), M.hair, 0, 0.008, -0.008);
      c.rotation.x = -0.55;
      spikes(14, 0.016, 0.035, 0.75, 1.45, 0.11);
      for (const s of [-1, 1]) add(head, G(() => strand(0.07, 0.02, 0)), M.hair, s * 0.124, 0.04, 0.03).rotation.z = s * 0.06;
      break;
    }
    case 'wild':
      // Tóc bù xù: gai lớn hất ngược, nhiều lọn sau dài ngắn
      cap();
      shellFringe();
      spikes(8, 0.034, 0.11, 0.35, 1.2, 0.37);
      backStrands(9, 0.42, 0.32);
      for (const s of [-1, 1]) add(head, G(() => strand(0.24, 0.03, 0.06)), M.hair, s * 0.125, 0.03, -0.02).rotation.z = s * 0.18;
      break;
    case 'braid': {
      // Bím tóc dài sau lưng
      cap();
      shellFringe();
      back.position.set(0, 0.0, -0.13);
      head.add(back);
      add(back, G(() => new THREE.TorusGeometry(0.03, 0.012, 6, 12).rotateX(Math.PI / 2)), M.trim, 0, 0.01, 0);
      for (let i = 0; i < 10; i++) {
        const r = 0.034 - i * 0.0012;
        add(back, G(() => new THREE.SphereGeometry(r, 10, 8).scale(1, 1.25, 0.9)), M.hair, i % 2 ? 0.008 : -0.008, -0.02 - i * 0.047, -i * 0.01);
      }
      add(back, G(() => new THREE.TorusGeometry(0.02, 0.008, 6, 10).rotateX(Math.PI / 2)), M.trim, 0, -0.5, -0.1);
      add(back, G(() => new THREE.ConeGeometry(0.022, 0.09, 8).translate(0, -0.045, 0)), M.hair, 0, -0.51, -0.1);
      break;
    }
    case 'twinBuns': {
      // Hai búi hai bên đỉnh đầu, dải lụa và lọn tóc rủ sau
      cap();
      shellFringe();
      for (const s of [-1, 1]) {
        add(head, G(() => new THREE.SphereGeometry(0.06, 14, 12).scale(1, 0.92, 1)), M.hair, s * 0.1, 0.12, -0.04);
        add(head, G(() => new THREE.TorusGeometry(0.05, 0.009, 6, 18).rotateX(Math.PI / 2)), M.trim, s * 0.098, 0.095, -0.04).rotation.z = s * 0.5;
        add(head, G(() => new THREE.SphereGeometry(0.012, 6, 5)), M.glow, s * 0.14, 0.15, 0.0);
      }
      back.position.set(0, 0.08, -0.08);
      head.add(back);
      for (const s of [-1, 1]) {
        add(back, G(() => strand(0.32, 0.03, 0.06)), M.hair, s * 0.1, 0.04, 0.03).rotation.z = -s * 0.1;
        add(back, G(() => new THREE.PlaneGeometry(0.025, 0.26).translate(0, -0.13, 0)), M.trim, s * 0.13, 0.05, 0.04);
      }
      for (let i = 0; i < 3; i++) add(back, G(() => strand(0.3, 0.04, 0.06)), M.hair, (i - 1) * 0.05, 0, -0.01);
      break;
    }
    case 'bob': {
      // Tóc ngắn ngang cằm: mái bằng + rèm tóc ôm hai bên và sau, hở mặt trước ±60°
      cap();
      shellFringe();
      const curtain = G(() => {
        const g = new THREE.SphereGeometry(0.168, 28, 8, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, Math.PI * 0.3, Math.PI * 0.42);
        const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const th = Math.acos(THREE.MathUtils.clamp(P.getY(i) / 0.168, -1, 1));
          const t = THREE.MathUtils.clamp((th - Math.PI * 0.3) / (Math.PI * 0.42), 0, 1);
          const k = 1 + 0.13 * t * t;
          P.setX(i, P.getX(i) * k);
          P.setZ(i, P.getZ(i) * k);
        }
        g.scale(0.95, 1.04, 1.02);
        g.computeVertexNormals();
        return g;
      });
      add(head, curtain, M.hair, 0, 0.005, -0.005);
      break;
    }
    case 'halfUp':
      // Nửa búi: búi nhỏ sau đỉnh đầu + tóc xõa dài
      cap();
      shellFringe();
      add(head, G(() => new THREE.TorusGeometry(0.045, 0.02, 8, 16)), M.hair, 0, 0.11, -0.12).rotation.x = 0.5;
      add(head, G(() => new THREE.CylinderGeometry(0.004, 0.004, 0.18, 4).rotateZ(Math.PI / 2 - 0.2)), M.gold, 0, 0.12, -0.13);
      add(head, G(() => new THREE.SphereGeometry(0.014, 8, 6)), M.jade, 0.09, 0.14, -0.13);
      backStrands(6, 0.6, 0.24);
      break;
  }
}

/** Một bản vũ khí (gốc tọa độ ở chuôi, lưỡi hướng +Y). */
export function buildWeapon(w: Weapon, M: Mats, accent: number, lease?: AssetLease): THREE.Group {
  const g = new THREE.Group();
  const G = geoScope(`weapon-${w}`, lease);
  switch (w) {
    case 'sword': {
      add(g, G(() => new THREE.BoxGeometry(0.038, 0.86, 0.01).translate(0, 0.56, 0)), M.steel);
      add(g, G(() => new THREE.BoxGeometry(0.008, 0.82, 0.014).translate(0, 0.55, 0)), M.gold); // sống kiếm
      add(g, G(() => new THREE.ConeGeometry(0.019, 0.11, 4).scale(1, 1, 0.3).translate(0, 1.04, 0)), M.steel);
      add(g, G(() => new THREE.TorusGeometry(0.05, 0.014, 6, 12, Math.PI).rotateZ(Math.PI).translate(0, 0.13, 0)), M.gold);
      add(g, G(() => new THREE.BoxGeometry(0.13, 0.025, 0.035).translate(0, 0.12, 0)), M.gold);
      for (let i = 0; i < 5; i++) add(g, G(() => new THREE.CylinderGeometry(0.019, 0.019, 0.028, 8).translate(0, 0.08 - i * 0.034, 0)), i % 2 ? M.leather : M.trim);
      add(g, G(() => new THREE.SphereGeometry(0.025, 8, 6).translate(0, -0.1, 0)), M.gold);
      add(g, G(() => new THREE.CylinderGeometry(0.004, 0.016, 0.2, 5).translate(0, -0.22, 0)), M.trim);
      break;
    }
    case 'staff': {
      add(g, G(() => new THREE.CylinderGeometry(0.022, 0.024, 1.9, 10).translate(0, 0.4, 0)), M.wood);
      for (const y of [-0.3, 0.2, 0.9]) add(g, G(() => new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10).translate(0, y, 0)), M.gold);
      add(g, G(() => new THREE.ConeGeometry(0.03, 0.1, 8).rotateX(Math.PI).translate(0, -0.6, 0)), M.gold);
      add(g, G(() => new THREE.TorusGeometry(0.11, 0.013, 8, 20).translate(0, 1.45, 0)), M.gold);
      add(g, G(() => new THREE.TorusGeometry(0.07, 0.01, 6, 16).translate(0, 1.45, 0).rotateY(Math.PI / 2)), M.gold);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(g, G(() => new THREE.TorusGeometry(0.028, 0.006, 4, 10).translate(Math.cos(a) * 0.11, 1.45 + Math.sin(a) * 0.11, 0)), M.gold);
      }
      add(g, G(() => new THREE.ConeGeometry(0.032, 0.14, 8).translate(0, 1.6, 0)), M.gold);
      break;
    }
    case 'talisman': {
      const disc = new THREE.Group();
      add(disc, G(() => new THREE.CylinderGeometry(0.13, 0.13, 0.025, 28).rotateX(Math.PI / 2)), M.gold);
      add(disc, G(() => new THREE.CylinderGeometry(0.105, 0.105, 0.03, 28).rotateX(Math.PI / 2)), M.robeDark);
      add(disc, G(() => new THREE.TorusGeometry(0.075, 0.006, 4, 24)), M.gold);
      add(disc, G(() => new THREE.TorusGeometry(0.045, 0.005, 4, 20)), M.gold);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(disc, G(() => new THREE.BoxGeometry(0.01, 0.02, 0.01)), M.gold, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.018);
      }
      add(disc, G(() => new THREE.BoxGeometry(0.01, 0.15, 0.012)), M.glow, 0, 0, 0.02);
      disc.position.set(0, 0.08, 0.05);
      g.add(disc);
      break;
    }
    case 'fan': {
      const paper = new THREE.MeshStandardMaterial({ map: paintingTexture('landscape', accent, lease), side: THREE.DoubleSide, roughness: 0.8 });
      add(g, G(() => new THREE.CircleGeometry(0.34, 20, Math.PI * 0.1, Math.PI * 0.8)), paper, 0, 0.04, 0);
      for (let i = 0; i <= 8; i++) {
        const rib = add(g, G(() => new THREE.BoxGeometry(0.007, 0.35, 0.006).translate(0, 0.175, 0.004)), M.wood, 0, 0.04, 0);
        rib.rotation.z = Math.PI * 0.1 + (i / 8) * Math.PI * 0.8 - Math.PI / 2;
      }
      add(g, G(() => new THREE.TorusGeometry(0.34, 0.008, 4, 24, Math.PI * 0.8).rotateZ(Math.PI * 0.1).translate(0, 0.04, 0)), M.gold);
      add(g, G(() => new THREE.CylinderGeometry(0.004, 0.012, 0.16, 5).translate(0, -0.06, 0)), M.trim);
      break;
    }
    case 'banner': {
      add(g, G(() => new THREE.CylinderGeometry(0.016, 0.018, 1.65, 8).translate(0, 0.45, 0)), M.wood);
      add(g, G(() => new THREE.SphereGeometry(0.045, 10, 8).translate(0, 1.3, 0)), M.glow);
      add(g, G(() => new THREE.BoxGeometry(0.4, 0.02, 0.02).translate(0.18, 1.2, 0)), M.wood);
      const clothMat = new THREE.MeshStandardMaterial({ map: paintingTexture('glyph', accent, lease), side: THREE.DoubleSide, roughness: 0.8 });
      // Cờ hồn treo trên thanh ngang (y = 1,2): khớp bản lề ở thanh, lay theo gió.
      const flag = new THREE.Group();
      flag.position.set(0, 1.2, 0);
      g.add(flag);
      add(flag, G(() => new THREE.PlaneGeometry(0.36, 0.72, 3, 6).translate(0.18, 0.84, 0)), clothMat, 0, -1.2, 0);
      for (let i = 0; i < 3; i++) add(flag, G(() => new THREE.PlaneGeometry(0.03, 0.2).translate(0.06 + i * 0.12, 0.38, 0.001)), M.trim, 0, -1.2, 0);
      markSwing(flag, { kind: 'banner', len: 0.8, hingeX: true });
      break;
    }
    case 'daggers': {
      const blade = G(() => {
        const b = new THREE.ConeGeometry(0.022, 0.46, 4, 4).scale(1, 1, 0.28).translate(0, 0.3, 0);
        const P = b.attributes.position;
        for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + Math.pow(Math.max(0, P.getY(i) - 0.07) / 0.46, 2) * 0.06);
        b.computeVertexNormals();
        return b;
      });
      add(g, blade, M.steel);
      add(g, G(() => new THREE.BoxGeometry(0.09, 0.022, 0.03).translate(0, 0.07, 0)), M.trim);
      add(g, G(() => new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6)), M.leather);
      add(g, G(() => new THREE.TorusGeometry(0.02, 0.006, 4, 8).translate(0, -0.07, 0)), M.gold);
      break;
    }
    case 'hammer': {
      add(g, G(() => new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8).translate(0, 0.15, 0)), M.wood);
      add(g, G(() => new THREE.BoxGeometry(0.2, 0.11, 0.11).translate(0, 0.45, 0)), M.steel);
      add(g, G(() => new THREE.CylinderGeometry(0.06, 0.06, 0.13, 8).rotateZ(Math.PI / 2).translate(0.13, 0.45, 0)), M.steel);
      break;
    }
    case 'none':
      break;
  }
  return g;
}
