/**
 * Foot_IK (Yêu cầu 4.21): hạ hông tối đa `maxPelvisDrop` và điều chỉnh hai chân sao cho bàn chân
 * đặt đúng mặt đỡ bên dưới, sai số ≤ `tolerance`. Khi chênh mặt đỡ giữa hai chân quá `maxStep`, bỏ
 * IK cho chân đó (chân đang vung). Thuần toán theo luật cosine đơn giản (chân hai khớp).
 */

export const FOOT_IK = {
  tolerance: 0.03,
  maxPelvisDrop: 0.35,
  maxStep: 0.5,
} as const;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface LegAngles {
  hipX: number;
  kneeX: number;
  ankleX: number;
}

export interface FootIkInput {
  pelvis: Vec3;
  leftFoot: Vec3;
  rightFoot: Vec3;
  /** Độ cao mặt đỡ dưới bàn chân, `max(heightfield, floorTop)`. */
  groundL: number;
  groundR: number;
  /** Chiều dài đùi và cẳng chân (đã nhân `heightScale`). */
  thigh: number;
  shin: number;
  forwardYaw: number;
  /** 0..1: < 0.5 chân trái đang chạm đất, ngược lại chân phải. Chỉ chân chạm đất IK. */
  phase: number;
  standing?: boolean;
}

export interface FootIkResult {
  pelvisDrop: number;
  left: LegAngles | null;
  right: LegAngles | null;
}

function solveLeg(hipY: number, footY: number, thigh: number, shin: number): LegAngles | null {
  const d = hipY - footY;
  const legLen = thigh + shin;
  // Xa quá: chân không với tới, bỏ IK.
  if (d > legLen + 1e-6 || d <= Math.abs(thigh - shin)) return null;
  // Gần quá (quặp nhiều): clamp.
  const dist = Math.max(Math.abs(thigh - shin) + 0.01, d);
  const cosKnee = (thigh * thigh + shin * shin - dist * dist) / (2 * thigh * shin);
  const kneeFlex = Math.acos(Math.max(-1, Math.min(1, cosKnee)));
  // Góc gối theo quy ước `legLX = 0` thẳng đứng, gối co lên bằng góc `kneeX > 0`.
  const kneeX = Math.PI - kneeFlex;
  // Hip nghiêng về trước / sau một nửa phần bù để giữ bàn chân thẳng đứng.
  const hipX = -Math.atan2(shin * Math.sin(kneeX), thigh + shin * Math.cos(kneeX));
  // Ankle bù cho hip + gối để bàn chân phẳng.
  const ankleX = -(hipX + kneeX) * 0.6;
  return { hipX, kneeX, ankleX };
}

export function solveFeet(i: FootIkInput): FootIkResult {
  const diff = i.groundL - i.groundR;
  // Chênh lớn: coi là bậc, bỏ IK chân cao.
  const bigStep = Math.abs(diff) > FOOT_IK.maxStep;
  // Pha chạm đất: < 0.5 = trái, >= 0.5 = phải (rough; CharacterModel có `phase` theo sin/cos).
  if (bigStep) return { pelvisDrop: 0, left: null, right: null };
  const leftStance = i.standing || i.phase < 0.5;
  const rightStance = i.standing || !leftStance;
  const support = i.standing ? Math.min(i.groundL, i.groundR) : leftStance ? i.groundL : i.groundR;
  const wantPelvisY = support + i.thigh + i.shin;
  const dropRaw = Math.max(0, i.pelvis.y - wantPelvisY);
  const pelvisDrop = Math.min(FOOT_IK.maxPelvisDrop, dropRaw);
  const hipY = i.pelvis.y - pelvisDrop;
  const left = leftStance ? solveLeg(hipY, i.groundL, i.thigh, i.shin) : null;
  const right = rightStance ? solveLeg(hipY, i.groundR, i.thigh, i.shin) : null;
  return { pelvisDrop, left, right };
}

/** Vị trí bàn chân theo forward kinematics; dùng cho kiểm thử Property 72. */
export function footPosition(hip: Vec3, a: LegAngles, thigh: number, shin: number): Vec3 {
  const kneeY = hip.y - Math.cos(a.hipX) * thigh;
  const kneeZ = hip.z + Math.sin(a.hipX) * thigh;
  const footX = hip.x;
  const footY = kneeY - Math.cos(a.hipX + a.kneeX) * shin;
  const footZ = kneeZ + Math.sin(a.hipX + a.kneeX) * shin;
  return { x: footX, y: footY, z: footZ };
}

// ---------- LOD motion tiers (Yêu cầu 4.25) ----------
export interface MotionTier {
  fidget: boolean;
  lookAt: boolean;
  footIk: boolean;
  expression: boolean;
  basePose: boolean;
  stance: boolean;
  transitions: boolean;
  clothSim: 'full' | 'sway' | 'off';
}

export const MOTION_TIERS: Record<'full' | 'reduced' | 'proxy', MotionTier> = {
  full: {
    fidget: true,
    lookAt: true,
    footIk: true,
    expression: true,
    basePose: true,
    stance: true,
    transitions: true,
    clothSim: 'full',
  },
  reduced: {
    fidget: false,
    lookAt: false,
    footIk: false,
    expression: false,
    basePose: true,
    stance: true,
    transitions: true,
    clothSim: 'sway',
  },
  proxy: {
    fidget: false,
    lookAt: false,
    footIk: false,
    expression: false,
    basePose: false,
    stance: false,
    transitions: false,
    clothSim: 'off',
  },
};
