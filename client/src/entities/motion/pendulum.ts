/**
 * Chuỗi con lắc (`pendulumChain`, Yêu cầu 2.11, 2.14) cho tóc dài, tua mũ, chuông, bùa, cờ hồn.
 * Mô phỏng trong tọa độ thế giới nên quán tính theo chuyển động và xoay người của nhân vật có sẵn;
 * lực cản gió tính theo vận tốc tương đối với thân. File thuần, không import Three.js.
 */
import { COL_ALL, COL_LEG, COL_MOUNT, COL_TORSO, pushOut, type Collider, type Vec3 } from '../clothCollide';

export type SwingKind = 'hair' | 'tassel' | 'bell' | 'charm' | 'banner';

export interface ChainParams {
  /** Số đốt (3 đến 5). */
  segs: number;
  /** Lực kéo về dáng nghỉ, theo góc (m/s² mỗi m lệch, nhân độ dài đốt). Lớn = cứng. */
  stiff: number;
  /** Tỉ lệ trọng lực (0..1); tóc giữ dáng nhờ `stiff` nên trọng lực nhỏ. */
  gravity: number;
  /** Hệ số cản không khí (1/s): gia tốc = drag · (gió − vận tốc tương đối). */
  drag: number;
  /** Tắt dần dao động tương đối với thân (1/s). */
  damping: number;
  /** Góc lệch tối đa mỗi đốt so với dáng nghỉ (rad). */
  maxAngle: number;
  /** Độ dày cộng vào bán kính khối va chạm (m). */
  margin: number;
  /** Nhóm khối va chạm (`COL_*`). */
  mask: number;
}

/** Biên độ (rad) và tần số góc (rad/s) của dao động sin ở mức giản lược (2.15). */
export interface SwayParams {
  amp: number;
  omega: number;
}

/**
 * Tham số theo loại phụ kiện. Góc lệch cân bằng mỗi đốt ≈ drag·v / (stiff + g·gravity) với v là sức gió (m/s):
 * tóc ≈ 4° ở gió trời quang (≈ 1,6 m/s), ≈ 15° khi chạy 6 m/s; tua, cờ mềm hơn.
 */
export const SWING_PARAMS: Record<SwingKind, ChainParams> = {
  hair: { segs: 3, stiff: 11, gravity: 0.25, drag: 0.6, damping: 3, maxAngle: 1.1, margin: 0.02, mask: COL_TORSO | COL_LEG | COL_MOUNT },
  tassel: { segs: 3, stiff: 2.5, gravity: 1, drag: 0.5, damping: 2.5, maxAngle: 1.3, margin: 0.012, mask: COL_ALL },
  bell: { segs: 3, stiff: 3.5, gravity: 1, drag: 0.35, damping: 3, maxAngle: 1.0, margin: 0.02, mask: COL_ALL },
  charm: { segs: 3, stiff: 4, gravity: 1, drag: 0.3, damping: 3.5, maxAngle: 0.9, margin: 0.02, mask: COL_ALL },
  banner: { segs: 4, stiff: 6, gravity: 0.6, drag: 0.9, damping: 2.5, maxAngle: 1.25, margin: 0.01, mask: COL_ALL },
};

/** Mức giản lược (2.15): góc lay `a = strength · amp · sin(omega·t + phase)`. */
export const SWING_SWAY: Record<SwingKind, SwayParams> = {
  hair: { amp: 0.35, omega: 2.2 },
  tassel: { amp: 0.9, omega: 3.1 },
  bell: { amp: 0.7, omega: 3.6 },
  charm: { amp: 0.5, omega: 2.7 },
  banner: { amp: 1.1, omega: 2.5 },
};

/** Góc lay mức giản lược theo công thức thiết kế, `strength` trong [0, 1]. */
export function swayAngle(kind: SwingKind, strength: number, time: number, phase: number): number {
  const s = SWING_SWAY[kind];
  return strength * s.amp * Math.sin(s.omega * time + phase);
}

const G = 9.8;
const STEP = 1 / 60;
const MAX_DT = 1 / 20;
/** Gốc nhảy xa hơn chừng này trong một bước (dịch chuyển, hồi sinh) thì dựng lại chuỗi ở dáng nghỉ. */
const SNAP_DIST = 1.5;

export class PendulumChain {
  readonly pts: Vec3[];
  private vel: Vec3[];
  private seg: number;
  private cosMax: number;
  private sinMax: number;
  private ready = false;

  constructor(
    readonly len: number,
    readonly p: ChainParams,
  ) {
    const n = Math.max(1, Math.round(p.segs));
    this.seg = len / n;
    this.pts = Array.from({ length: n + 1 }, () => ({ x: 0, y: 0, z: 0 }));
    this.vel = Array.from({ length: n + 1 }, () => ({ x: 0, y: 0, z: 0 }));
    this.cosMax = Math.cos(p.maxAngle);
    this.sinMax = Math.sin(p.maxAngle);
  }

  /** Đặt chuỗi thẳng theo hướng nghỉ `rest` (đơn vị) từ `anchor`, vận tốc bằng vận tốc thân. */
  reset(anchor: Vec3, rest: Vec3, bodyVel?: Vec3): void {
    for (let i = 0; i < this.pts.length; i++) {
      const s = this.seg * i;
      this.pts[i].x = anchor.x + rest.x * s;
      this.pts[i].y = anchor.y + rest.y * s;
      this.pts[i].z = anchor.z + rest.z * s;
      this.vel[i].x = bodyVel?.x ?? 0;
      this.vel[i].y = bodyVel?.y ?? 0;
      this.vel[i].z = bodyVel?.z ?? 0;
    }
    this.ready = true;
  }

  /** Bỏ trạng thái; lần `step` sau dựng lại ở dáng nghỉ (dùng khi đổi mức chi tiết). */
  invalidate(): void {
    this.ready = false;
  }

  /**
   * Một bước mô phỏng `dt` giây (chia bước con 1/60 s).
   * `anchor`: điểm gốc (thế giới); `rest`: hướng nghỉ đơn vị; `bodyVel`: vận tốc thân (m/s);
   * `air`: vận tốc không khí so với thân (gió trừ vận tốc chạy theo hoạt cảnh), m/s.
   */
  step(dt: number, anchor: Vec3, rest: Vec3, bodyVel: Vec3, air: Vec3, colliders: readonly Collider[] | null): void {
    const P = this.pts;
    if (!this.ready || dist(P[0], anchor) > SNAP_DIST) {
      this.reset(anchor, rest, bodyVel);
      return;
    }
    dt = Math.min(Math.max(dt, 0), MAX_DT);
    if (dt <= 0) return;
    const n = Math.ceil(dt / STEP - 1e-6);
    const h = dt / n;
    // Gốc đi thẳng từ vị trí cũ tới mới qua các bước con.
    const ax0 = P[0].x;
    const ay0 = P[0].y;
    const az0 = P[0].z;
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      P[0].x = ax0 + (anchor.x - ax0) * f;
      P[0].y = ay0 + (anchor.y - ay0) * f;
      P[0].z = az0 + (anchor.z - az0) * f;
      this.substep(h, rest, bodyVel, air, colliders);
    }
  }

  private substep(h: number, rest: Vec3, bodyVel: Vec3, air: Vec3, colliders: readonly Collider[] | null): void {
    const P = this.pts;
    const V = this.vel;
    const p = this.p;
    const l = this.seg;
    const k = p.stiff / l;
    const damp = Math.exp(-p.damping * h);
    const g = -G * p.gravity;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1];
      const x = P[i];
      const v = V[i];
      // Gia tốc: kéo về dáng nghỉ + trọng lực + cản gió theo vận tốc tương đối với thân.
      const rx = v.x - bodyVel.x;
      const ry = v.y - bodyVel.y;
      const rz = v.z - bodyVel.z;
      const fx = k * (a.x + rest.x * l - x.x) + p.drag * (air.x - rx);
      const fy = k * (a.y + rest.y * l - x.y) + p.drag * (air.y - ry) + g;
      const fz = k * (a.z + rest.z * l - x.z) + p.drag * (air.z - rz);
      // Tắt dần phần vận tốc tương đối, giữ phần đi theo thân.
      v.x = bodyVel.x + (rx + fx * h) * damp;
      v.y = bodyVel.y + (ry + fy * h) * damp;
      v.z = bodyVel.z + (rz + fz * h) * damp;
      const ox = x.x;
      const oy = x.y;
      const oz = x.z;
      x.x += v.x * h;
      x.y += v.y * h;
      x.z += v.z * h;
      // Giữ độ dài đốt và giới hạn góc so với dáng nghỉ.
      let dx = x.x - a.x;
      let dy = x.y - a.y;
      let dz = x.z - a.z;
      let d = Math.hypot(dx, dy, dz);
      if (d < 1e-9) {
        dx = rest.x;
        dy = rest.y;
        dz = rest.z;
        d = 1;
      }
      dx /= d;
      dy /= d;
      dz /= d;
      const c = dx * rest.x + dy * rest.y + dz * rest.z;
      if (c < this.cosMax) {
        let px = dx - rest.x * c;
        let py = dy - rest.y * c;
        let pz = dz - rest.z * c;
        const pl = Math.hypot(px, py, pz);
        if (pl > 1e-9) {
          px /= pl;
          py /= pl;
          pz /= pl;
          dx = rest.x * this.cosMax + px * this.sinMax;
          dy = rest.y * this.cosMax + py * this.sinMax;
          dz = rest.z * this.cosMax + pz * this.sinMax;
        } else {
          dx = rest.x;
          dy = rest.y;
          dz = rest.z;
        }
      }
      x.x = a.x + dx * l;
      x.y = a.y + dy * l;
      x.z = a.z + dz * l;
      if (colliders) {
        pushOut(x, colliders, p.margin, p.mask);
        // Sau khi đẩy, kéo lại đúng độ dài đốt theo hướng mới (vẫn ngoài khối nếu gốc ở ngoài).
        dx = x.x - a.x;
        dy = x.y - a.y;
        dz = x.z - a.z;
        d = Math.hypot(dx, dy, dz);
        if (d > 1e-9) {
          const s = l / d;
          x.x = a.x + dx * s;
          x.y = a.y + dy * s;
          x.z = a.z + dz * s;
          pushOut(x, colliders, p.margin, p.mask);
        }
      }
      // Vận tốc theo vị trí sau ràng buộc (PBD).
      v.x = (x.x - ox) / h;
      v.y = (x.y - oy) / h;
      v.z = (x.z - oz) / h;
    }
  }

  /** Hướng đơn vị từ gốc tới ngọn chuỗi, ghi vào `out`. */
  tipDir(out: Vec3): Vec3 {
    const a = this.pts[0];
    const b = this.pts[this.pts.length - 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    out.x = dx / d;
    out.y = dy / d;
    out.z = dz / d;
    return out;
  }
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
