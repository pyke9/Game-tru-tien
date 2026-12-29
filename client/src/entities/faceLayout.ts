import type { FaceDef, Gender, HairShape } from '../../../shared/data/appearance';

/**
 * Bố cục khuôn mặt (Yêu cầu 1.17 đến 1.19), thuần, không import Three.js: dùng chung cho bộ vẽ atlas
 * (`characterTextures.ts`), bộ dựng đầu (`characterModel.ts`, `characterParts.ts`) và kiểm thử dữ liệu.
 *
 * Hệ tọa độ:
 * - Khối cầu sọ: `SphereGeometry(SKULL.r)` co giãn `SKULL.sx/sy/sz`, nửa dưới vuốt về cằm theo `jaw`.
 *   Tâm sọ là gốc của nhóm `hairHolder` (cao `SKULL.cy` so với nhóm đầu). Mặt trước ở u = 0,25 (hướng +Z).
 * - Một ô atlas `ATLAS.cell` × `ATLAS.cell` px phủ vùng UV `FACE_UV` của khối cầu.
 *   px tăng theo u (sang +X), py tăng xuống dưới (v giảm).
 */

export const EXPRESSIONS = ['neutral', 'blink', 'pain', 'shout', 'focus', 'down'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export const exprIndex = (e: Expression): number => EXPRESSIONS.indexOf(e);

/** Atlas 3 cột × 2 hàng, mỗi ô một Expression theo thứ tự `EXPRESSIONS`. */
export const ATLAS = { cols: 3, rows: 2, cell: 256 } as const;
/** Vùng UV của khối cầu sọ mà một ô atlas phủ; ngoài vùng này shader tô màu da phẳng. */
export const FACE_UV = { u0: 0.116, u1: 0.384, v0: 0.245, v1: 0.735 } as const;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Khung chứa mắt, lông mày, miệng trong một ô (px). Tóc và vành mũ phải nằm trên mép trên của khung. */
export const FACE_RECT: Box = { x0: 24, y0: 84, x1: 232, y1: 228 };

/** Khoảng hở tối thiểu giữa tóc và mặt trước (m), đo theo pháp tuyến của khối sọ. */
export const FACE_CLEAR = 0.01;
export const SKULL = { r: 0.145, sx: 0.9, sy: 1.05, sz: 0.98, cy: 0.11 } as const;
/** Bán kính ngoài của mọi bản tóc thu gọn (`tuck`), m, tính từ tâm sọ. Mũ phải có `hatClear` lớn hơn. */
export const TUCK_OUTER_R = 0.17;

/** Hốc mắt: bán kính quay của con ngươi quanh tâm hốc, độ nổi trên mặt, góc quay tối đa (1.19, 4.17). */
export const EYE_SOCKET = { rs: 0.016, lift: 0.001, maxTurn: (15 * Math.PI) / 180 } as const;

export function pxToUv(px: number, py: number): { u: number; v: number } {
  return {
    u: FACE_UV.u0 + (px / ATLAS.cell) * (FACE_UV.u1 - FACE_UV.u0),
    v: FACE_UV.v1 - (py / ATLAS.cell) * (FACE_UV.v1 - FACE_UV.v0),
  };
}
export function vToPy(v: number): number {
  return ((FACE_UV.v1 - v) / (FACE_UV.v1 - FACE_UV.v0)) * ATLAS.cell;
}

/** Độ vuốt cằm theo `jaw` (0 thon .. 1 vuông); 0,5 cho đúng hình đầu cũ. */
export const chinPinch = (jaw: number): number => 0.48 - 0.19 * jaw;

export type Vec3 = [number, number, number];

/** Điểm trên bề mặt sọ (tọa độ tâm sọ) tại (u, v), khớp đúng hình học `skullGeometry`. */
export function skullPoint(u: number, v: number, jaw = 0.5): Vec3 {
  const th = (1 - v) * Math.PI;
  const ph = u * Math.PI * 2;
  const { r, sx, sy, sz } = SKULL;
  let x = -r * Math.cos(ph) * Math.sin(th) * sx;
  let y = r * Math.cos(th) * sy;
  let z = r * Math.sin(ph) * Math.sin(th) * sz;
  if (y < 0) {
    const t = -y / (r * sy);
    x *= 1 - t * t * chinPinch(jaw);
    y *= 1 + t * 0.045;
    if (z > 0) z *= 1 + t * 0.08;
  }
  if (z > 0) {
    // Sculpt the bridge, cheekbones and chin in the same surface used by the eye sockets.
    const bump = (cx:number,cy:number,w:number,h:number) =>
      Math.exp(-(((Math.abs(x)-cx)/w)**2 + ((y-cy)/h)**2));
    const front = Math.min(1,z/.07);
    z += front*(.013*bump(0,-.012,.015,.048) + .018*bump(0,-.034,.017,.013)
      + .011*bump(.066,-.034,.039,.032) - .005*bump(.042,.002,.031,.018)
      + .033*bump(0,-.106,.08,.056));
    x *= 1-.21*front*bump(.088,-.069,.065,.063);
  }
  return [x, y, z];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3): Vec3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Khung tiếp tuyến của sọ tại (u, v): `t` theo u (sang +X ở mặt trước), `b` lên trên, `n` pháp tuyến ngoài. */
export function skullFrame(u: number, v: number, jaw = 0.5): { p: Vec3; t: Vec3; b: Vec3; n: Vec3; du: number; dv: number } {
  const e = 1e-4;
  const dU = sub(skullPoint(u + e, v, jaw), skullPoint(u - e, v, jaw));
  const dV = sub(skullPoint(u, v + e, jaw), skullPoint(u, v - e, jaw));
  const t = norm(dU);
  const n = norm(cross(dU, dV));
  const b = cross(n, t);
  return { p: skullPoint(u, v, jaw), t, b, n, du: len(dU) / (2 * e), dv: len(dV) / (2 * e) };
}

// ======================= Nét mặt =======================

export interface EyeShape {
  /** Tâm hốc mắt (px), cố định theo khuôn mặt; con ngươi quay quanh điểm này. */
  cx: number;
  cy: number;
  /** -1 bên trái ô (u nhỏ), 1 bên phải. */
  side: -1 | 1;
  /** Hình lòng trắng đang mở (px): tâm lệch `dy`, bán trục `rx`, `ry`. `ry = 0` là nhắm. */
  rx: number;
  ry: number;
  dy: number;
  /** Đuôi mắt xếch lên (rad, > 0 là đuôi mắt cao hơn khóe trong). */
  tilt: number;
  kind: 'open' | 'closed' | 'squeeze' | 'droop';
}
export interface BrowShape {
  /** Đầu trong, điểm giữa (đỉnh cung), đuôi ngoài (px). */
  inner: [number, number];
  mid: [number, number];
  outer: [number, number];
  thick: number;
}
export interface MouthShape {
  kind: 'line' | 'grimace' | 'open' | 'small';
  cx: number;
  cy: number;
  /** Nửa bề ngang (px). */
  w: number;
  /** Nửa chiều cao khi mở (px). */
  h: number;
  /** > 0 khóe miệng cong lên. */
  curve: number;
}
export interface FaceFeatures {
  eyes: [EyeShape, EyeShape];
  brows: [BrowShape, BrowShape];
  mouth: MouthShape;
  /** Bán kính mống mắt (px theo trục ngang). */
  iris: number;
  /** Hộp bao (px, đã tính độ dày nét) của mắt, lông mày, miệng; dùng kiểm thử nằm trong FACE_RECT. */
  boxes: Box[];
}

const EYE_Y = 128;
const MOUTH_Y = 212;

/** Nét mặt của (khuôn mặt, giới tính, Expression) trong một ô atlas. Hàm thuần, tất định. */
export function faceFeatures(face: FaceDef, gender: Gender, expr: Expression): FaceFeatures {
  const fem = gender === 'female';
  const es = face.eyeShape;
  const br = face.brow;
  const eyeDx = fem ? 56 : 57;
  const rx = (fem ? 34 : 31) + 6 * es;
  const ry0 = (fem ? 17 : 14) - 5 * es;
  const tilt = 0.06 + (es - 0.35) * 0.3;
  const thick = fem ? 3 + 2 * br : 4.5 + 4.5 * br;
  const gap = (fem ? 30 : 28) - br * 3;
  const outerUp = (br - 0.4) * 7;

  // Chỉnh theo Expression: độ mở mắt, kiểu mắt, lông mày (đầu trong lên/xuống, cả cặp lên/xuống), miệng.
  let open = 1;
  let eyeKind: EyeShape['kind'] = 'open';
  let dyEye = 0;
  let innerUp = 0;
  let lift = 0;
  let pinchIn = 0;
  const mw = fem ? 27 : 27 + 3 * face.jaw;
  let mouth: MouthShape = { kind: 'line', cx: 128, cy: MOUTH_Y, w: mw, h: 0, curve: fem || face.soft ? 2 : 0.8 };
  switch (expr) {
    case 'neutral':
      break;
    case 'blink':
      eyeKind = 'closed';
      open = 0;
      break;
    case 'pain':
      eyeKind = 'squeeze';
      open = 0;
      innerUp = 6;
      pinchIn = 5;
      mouth = { kind: 'grimace', cx: 128, cy: MOUTH_Y + 1, w: mw * 1.15, h: 6, curve: -2.5 };
      break;
    case 'shout':
      open = 1.22;
      innerUp = -7;
      lift = -1;
      pinchIn = 3;
      mouth = { kind: 'open', cx: 128, cy: MOUTH_Y + 2, w: mw * 0.95, h: 14, curve: 0 };
      break;
    case 'focus':
      open = 0.55;
      dyEye = 2;
      innerUp = -3;
      lift = -3;
      pinchIn = 2;
      mouth = { kind: 'line', cx: 128, cy: MOUTH_Y, w: mw * 0.85, h: 0, curve: -0.8 };
      break;
    case 'down':
      eyeKind = 'droop';
      open = 0;
      innerUp = 5;
      mouth = { kind: 'small', cx: 128, cy: MOUTH_Y + 2, w: mw * 0.45, h: 4, curve: -2.5 };
      break;
  }

  const eyes = ([-1, 1] as const).map((s): EyeShape => ({
    cx: 128 + s * eyeDx,
    cy: EYE_Y,
    side: s,
    rx,
    ry: ry0 * open,
    dy: dyEye,
    tilt,
    kind: eyeKind,
  })) as [EyeShape, EyeShape];

  const brows = ([-1, 1] as const).map((s): BrowShape => {
    const ex = 128 + s * eyeDx;
    const by = EYE_Y - gap - lift;
    return {
      inner: [ex - s * (rx * 0.8 - pinchIn), by + 3 - innerUp],
      mid: [ex + s * rx * 0.15, by - 5 - innerUp * 0.3],
      outer: [ex + s * (rx + 5), by + 2 - outerUp],
      thick,
    };
  }) as [BrowShape, BrowShape];

  const boxes: Box[] = [];
  for (const e of eyes) {
    const h = Math.max(e.ry, 6);
    boxes.push({ x0: e.cx - e.rx - 6, y0: e.cy + e.dy - h - 6, x1: e.cx + e.rx + 6, y1: e.cy + e.dy + h + 4 });
  }
  for (const b of brows) {
    const xs = [b.inner[0], b.mid[0], b.outer[0]];
    const ys = [b.inner[1], b.mid[1], b.outer[1]];
    const p = b.thick / 2 + 1;
    boxes.push({ x0: Math.min(...xs) - p, y0: Math.min(...ys) - p, x1: Math.max(...xs) + p, y1: Math.max(...ys) + p });
  }
  boxes.push({
    x0: mouth.cx - mouth.w - 4,
    y0: mouth.cy - mouth.h - Math.abs(mouth.curve) - 5,
    x1: mouth.cx + mouth.w + 4,
    y1: mouth.cy + mouth.h + Math.abs(mouth.curve) + 6,
  });
  return { eyes, brows, mouth, iris: fem ? 18 : 15, boxes };
}

/** Vùng mở để con ngươi hiện (px, đã trừ độ dày nét mí): null khi mắt nhắm. */
export function irisWindow(e: EyeShape): { cx: number; cy: number; rx: number; ry: number; tilt: number } | null {
  if (e.kind !== 'open' || e.ry < 3) return null;
  return { cx: e.cx, cy: e.cy + e.dy, rx: e.rx - 3, ry: e.ry - 2.5, tilt: e.tilt };
}

// ======================= Tóc phía trước mặt =======================

export interface FringeDef {
  /** Số lọn mái. */
  n: number;
  /** Nửa độ rộng theo u (mặt trước ở 0,25). */
  spread: number;
  /** v của chân lọn (nằm dưới lớp tóc ôm sọ). */
  rootV: number;
  /** v của ngọn lọn ở giữa; lọn ngoài ngắn hơn. Luôn ≥ FRINGE_TIP_MIN_V. */
  tipV: number;
  /** Bán kính chân lọn (m). */
  r: number;
}
/** Ngọn mái thấp nhất được phép: trên mép trên của FACE_RECT. */
export const FRINGE_TIP_MIN_V = 0.585;

/** Mái tóc của mỗi kiểu (null = không có mái). Ngọn lọn thứ i: `tipV + |t|·0,03` với t ∈ [-0,5; 0,5]. */
export const FRINGES: Record<HairShape, FringeDef | null> = {
  topknot: { n: 3, spread: 0.07, rootV: 0.67, tipV: 0.615, r: 0.022 },
  long: { n: 4, spread: 0.09, rootV: 0.8, tipV: 0.605, r: 0.02 },
  bald: null,
  scholar: { n: 3, spread: 0.06, rootV: 0.78, tipV: 0.625, r: 0.018 },
  hood: null,
  ponytail: { n: 4, spread: 0.085, rootV: 0.8, tipV: 0.595, r: 0.022 },
  elder: null,
  bun: { n: 5, spread: 0.09, rootV: 0.8, tipV: 0.61, r: 0.016 },
  crew: null,
  wild: { n: 6, spread: 0.1, rootV: 0.8, tipV: 0.59, r: 0.022 },
  braid: { n: 3, spread: 0.065, rootV: 0.8, tipV: 0.61, r: 0.02 },
  twinBuns: { n: 5, spread: 0.085, rootV: 0.8, tipV: 0.6, r: 0.018 },
  bob: { n: 7, spread: 0.1, rootV: 0.8, tipV: 0.592, r: 0.016 },
  halfUp: { n: 4, spread: 0.08, rootV: 0.8, tipV: 0.6, r: 0.019 },
};
/** Hàng mái chỉ phần nằm dưới mép lớp tóc ôm sọ mới chạm trán: tâm lọn cách sọ FACE_CLEAR + nửa bề dày. */
export const FRINGE_THICK = 0.6;

/** v ngọn và u của lọn mái thứ i (0..n-1), cùng độ xòe ra hai bên khi rủ xuống. */
export function fringeStrand(f: FringeDef, i: number): { u: number; tipV: number; fan: number } {
  const t = f.n === 1 ? 0 : i / (f.n - 1) - 0.5;
  return { u: 0.25 + t * 2 * f.spread, tipV: f.tipV + Math.abs(t) * 0.03 + (i % 2) * 0.006, fan: t * 0.05 };
}

/** v thấp nhất của tóc ở dải mặt trước (u trong FACE_UV) cho mỗi kiểu; 1 nếu không có tóc phía trước. */
export function hairFrontEdgeV(shape: HairShape): number {
  const f = FRINGES[shape];
  if (f) return f.tipV;
  // Lớp tóc ôm sọ: mép trước ở khoảng v 0,63 (xem `buildHair`).
  return shape === 'bald' || shape === 'hood' ? 1 : 0.628;
}
