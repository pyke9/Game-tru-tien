/**
 * Chống xuyên cho vải, tóc và phụ kiện (Yêu cầu 2.14): khối va chạm đơn giản (cầu, viên nang) gắn theo xương
 * và hàm đẩy điểm ra ngoài. File thuần, không import Three.js, để kiểm thử được.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Nhóm khối va chạm, lọc theo `mask` (tóc không va với đầu vì gốc tóc nằm sát sọ). */
export const COL_TORSO = 1;
export const COL_HEAD = 2;
export const COL_LEG = 4;
export const COL_MOUNT = 8;
export const COL_ALL = 0xff;

export interface SphereCollider {
  kind: 'sphere';
  c: Vec3;
  r: number;
  mask: number;
}

export interface CapsuleCollider {
  kind: 'capsule';
  a: Vec3;
  b: Vec3;
  r: number;
  mask: number;
}

export type Collider = SphereCollider | CapsuleCollider;

/** Xương mà khối va chạm bám theo trong Character_Model. */
export type BodyBone = 'chest' | 'head' | 'thighL' | 'thighR' | 'shinL' | 'shinR';

/** Khối va chạm khai báo trong hệ tọa độ của xương (m, trước khi nhân vóc dáng). */
export interface BoneCollider {
  bone: BodyBone;
  kind: 'sphere' | 'capsule';
  /** Tâm cầu, hoặc đầu thứ nhất của viên nang. */
  a: Vec3;
  /** Đầu thứ hai của viên nang. */
  b?: Vec3;
  r: number;
  mask: number;
}

/**
 * Khối va chạm thân (2.14): viên nang thân (từ hông tới vai), hai đùi, hai cẳng chân, cầu cho đầu.
 * Bán kính hơi nhỏ hơn hình thật vài cm để vải gắn sát thân (đai lụa, áo choàng) ở tư thế nghỉ không bị đẩy;
 * phần dày của vải cộng vào qua `margin` của từng loại.
 */
export const BODY_COLLIDERS: readonly BoneCollider[] = [
  { bone: 'chest', kind: 'capsule', a: { x: 0, y: 0, z: -0.005 }, b: { x: 0, y: 0.42, z: -0.005 }, r: 0.125, mask: COL_TORSO },
  { bone: 'head', kind: 'sphere', a: { x: 0, y: 0.11, z: 0 }, r: 0.15, mask: COL_HEAD },
  { bone: 'thighL', kind: 'capsule', a: { x: 0, y: -0.06, z: 0 }, b: { x: 0, y: -0.44, z: 0 }, r: 0.068, mask: COL_LEG },
  { bone: 'thighR', kind: 'capsule', a: { x: 0, y: -0.06, z: 0 }, b: { x: 0, y: -0.44, z: 0 }, r: 0.068, mask: COL_LEG },
  { bone: 'shinL', kind: 'capsule', a: { x: 0, y: -0.02, z: 0 }, b: { x: 0, y: -0.4, z: 0 }, r: 0.056, mask: COL_LEG },
  { bone: 'shinR', kind: 'capsule', a: { x: 0, y: -0.02, z: 0 }, b: { x: 0, y: -0.4, z: 0 }, r: 0.056, mask: COL_LEG },
];

/** Bản khối va chạm có thể ghi đè tọa độ mỗi khung hình, cùng thứ tự với `defs`. */
export function makeColliders(defs: readonly BoneCollider[]): Collider[] {
  return defs.map((d): Collider =>
    d.kind === 'sphere'
      ? { kind: 'sphere', c: { ...d.a }, r: d.r, mask: d.mask }
      : { kind: 'capsule', a: { ...d.a }, b: { ...(d.b ?? d.a) }, r: d.r, mask: d.mask },
  );
}

const EPS = 1e-9;
/** Lượng đẩy thêm khi ra khỏi khối, tránh sai số làm điểm vẫn nằm trong. */
const SKIN = 1e-7;
const MAX_PASSES = 4;

/** Điểm gần nhất trên tâm khối tới `p`: ghi vào `out`, trả `t` của viên nang (cầu: 0). */
function closest(p: Vec3, c: Collider, out: Vec3): void {
  if (c.kind === 'sphere') {
    out.x = c.c.x;
    out.y = c.c.y;
    out.z = c.c.z;
    return;
  }
  const ux = c.b.x - c.a.x;
  const uy = c.b.y - c.a.y;
  const uz = c.b.z - c.a.z;
  const l2 = ux * ux + uy * uy + uz * uz;
  let t = l2 > EPS ? ((p.x - c.a.x) * ux + (p.y - c.a.y) * uy + (p.z - c.a.z) * uz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.x = c.a.x + ux * t;
  out.y = c.a.y + uy * t;
  out.z = c.a.z + uz * t;
}

/** Hướng đẩy khi điểm nằm đúng trên tâm khối: vuông góc với trục viên nang, hoặc ra sau (-Z) với cầu. */
function fallbackDir(c: Collider, out: Vec3): void {
  if (c.kind === 'capsule') {
    const ux = c.b.x - c.a.x;
    const uy = c.b.y - c.a.y;
    const uz = c.b.z - c.a.z;
    // cross(u, (0,0,1)) hoặc cross(u, (1,0,0)) khi u gần song song Z
    let x = uy;
    let y = -ux;
    let z = 0;
    if (x * x + y * y < EPS) {
      x = 0;
      y = uz;
      z = -uy;
    }
    const l = Math.hypot(x, y, z);
    if (l > EPS) {
      out.x = x / l;
      out.y = y / l;
      out.z = z / l;
      return;
    }
  }
  out.x = 0;
  out.y = 0;
  out.z = -1;
}

const q: Vec3 = { x: 0, y: 0, z: 0 };
const fd: Vec3 = { x: 0, y: 0, z: 0 };

/** Đẩy `p` ra mặt một khối nếu đang nằm trong; trả true khi có đẩy. */
function pushOne(p: Vec3, c: Collider, R: number): boolean {
  closest(p, c, q);
  const dx = p.x - q.x;
  const dy = p.y - q.y;
  const dz = p.z - q.z;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= R * R) return false;
  const d = Math.sqrt(d2);
  if (d > EPS) {
    const k = (R + SKIN) / d;
    p.x = q.x + dx * k;
    p.y = q.y + dy * k;
    p.z = q.z + dz * k;
  } else {
    fallbackDir(c, fd);
    p.x = q.x + fd.x * (R + SKIN);
    p.y = q.y + fd.y * (R + SKIN);
    p.z = q.z + fd.z * (R + SKIN);
  }
  return true;
}

/** Tham số xa nhất (≥ 0) mà tia `p + t·d` (d đơn vị) còn trong cầu tâm `c` bán kính `R`; 0 nếu không cắt. */
function sphereExit(p: Vec3, d: Vec3, c: Vec3, R: number): number {
  const ox = p.x - c.x;
  const oy = p.y - c.y;
  const oz = p.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const cc = ox * ox + oy * oy + oz * oz - R * R;
  const disc = b * b - cc;
  if (disc < 0) return 0;
  return Math.max(0, -b + Math.sqrt(disc));
}

/** Như `sphereExit` cho khối lồi bất kỳ trong tập: viên nang = hai cầu đầu ∪ trụ giữa. */
function exitOf(p: Vec3, d: Vec3, c: Collider, R: number): number {
  if (c.kind === 'sphere') return sphereExit(p, d, c.c, R);
  let t = Math.max(sphereExit(p, d, c.a, R), sphereExit(p, d, c.b, R));
  const ux = c.b.x - c.a.x;
  const uy = c.b.y - c.a.y;
  const uz = c.b.z - c.a.z;
  const L = Math.hypot(ux, uy, uz);
  if (L < EPS) return t;
  const ax = ux / L;
  const ay = uy / L;
  const az = uz / L;
  // Bỏ thành phần dọc trục: bài toán cầu 2 chiều trong mặt phẳng vuông góc trục.
  const ox = p.x - c.a.x;
  const oy = p.y - c.a.y;
  const oz = p.z - c.a.z;
  const od = ox * ax + oy * ay + oz * az;
  const dd = d.x * ax + d.y * ay + d.z * az;
  const px = ox - ax * od;
  const py = oy - ay * od;
  const pz = oz - az * od;
  const vx = d.x - ax * dd;
  const vy = d.y - ay * dd;
  const vz = d.z - az * dd;
  const A = vx * vx + vy * vy + vz * vz;
  if (A < EPS) return t; // tia song song trục: lối ra nằm ở hai cầu đầu
  const B = px * vx + py * vy + pz * vz;
  const C = px * px + py * py + pz * pz - R * R;
  const disc = B * B - A * C;
  if (disc < 0) return t;
  const tc = (-B + Math.sqrt(disc)) / A;
  const s = od + dd * tc;
  if (tc > t && s >= 0 && s <= L) t = tc;
  return t;
}

/** Điểm có nằm trong (chặt) khối `c` nở thêm `margin` không. */
export function insideCollider(p: Vec3, c: Collider, margin = 0): boolean {
  closest(p, c, q);
  const R = c.r + margin;
  const dx = p.x - q.x;
  const dy = p.y - q.y;
  const dz = p.z - q.z;
  return dx * dx + dy * dy + dz * dz < R * R;
}

/**
 * Đẩy điểm `p` ra ngoài mọi khối trong `colliders` (bán kính cộng `margin`, chỉ khối có `mask` khớp).
 * Ghi đè và trả lại chính `p`. Điểm đã nằm ngoài mọi khối giữ nguyên.
 *
 * Mỗi lượt đẩy điểm ra mặt gần nhất của từng khối; nếu sau vài lượt vẫn kẹt giữa các khối chồng nhau thì đi
 * theo hướng đã đẩy tới điểm ra xa nhất của mọi khối trên tia đó. Mọi khối đều lồi nên điểm cuối nằm ngoài
 * hoặc trên mặt tất cả.
 */
export function pushOut(p: Vec3, colliders: readonly Collider[], margin = 0, mask = COL_ALL): Vec3 {
  const x0 = p.x;
  const y0 = p.y;
  const z0 = p.z;
  let moved = false;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let any = false;
    for (const c of colliders) {
      if (!(c.mask & mask)) continue;
      if (pushOne(p, c, c.r + margin)) any = true;
    }
    if (!any) return p;
    moved = true;
  }
  if (!moved) return p;
  let still = false;
  for (const c of colliders) if (c.mask & mask && insideCollider(p, c, margin)) still = true;
  if (!still) return p;
  // Kẹt: đi theo hướng đẩy tổng từ điểm ban đầu.
  const d: Vec3 = { x: p.x - x0, y: p.y - y0, z: p.z - z0 };
  let l = Math.hypot(d.x, d.y, d.z);
  if (l < EPS) {
    d.x = 0;
    d.y = 0;
    d.z = -1;
    l = 1;
  }
  d.x /= l;
  d.y /= l;
  d.z /= l;
  let t = 0;
  for (const c of colliders) {
    if (!(c.mask & mask)) continue;
    t = Math.max(t, exitOf(p, d, c, c.r + margin));
  }
  const k = t + SKIN * 10;
  p.x += d.x * k;
  p.y += d.y * k;
  p.z += d.z * k;
  return p;
}
