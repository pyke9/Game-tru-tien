/**
 * Quay thân trên theo mục tiêu (Yêu cầu 4.20): chest + spine quay tối đa `TORSO_MAX`, phần dư do
 * hông đuổi theo trong `HIP_FOLLOW_TIME` giây. Không đổi hướng gốc (`root.rotation.y`). Thuần toán.
 */

export const TORSO_MAX = (60 * Math.PI) / 180;
export const HIP_FOLLOW_TIME = 0.15;

/** Chuẩn hoá về (-π, π]. */
function norm(a: number): number {
  let x = ((a + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}

export interface TorsoState {
  /** Góc hông tích luỹ, so với `bodyYaw` khi bắt đầu quay. */
  hipOffset: number;
}

export function createTorsoState(): TorsoState {
  return { hipOffset: 0 };
}

/**
 * Twist thân trên: tính góc `chest` (áp vào chest group) và `hip` (áp vào hông, không đổi root).
 * `targetYaw` là yaw cần nhìn trong khung hình, `bodyYaw` là yaw cơ thể hiện tại (`root.rotation.y`).
 * Trả state mới của hông.
 */
export function torsoTwist(
  bodyYaw: number,
  targetYaw: number,
  state: TorsoState,
  dt: number,
): { chest: number; hip: number; next: TorsoState } {
  const diff = norm(targetYaw - bodyYaw);
  // Chest cố nắm tối đa `TORSO_MAX`, phần dư để hông chịu.
  const chest = Math.max(-TORSO_MAX, Math.min(TORSO_MAX, diff));
  const remain = diff - chest;
  // Hông đuổi theo `remain` với hằng thời gian `HIP_FOLLOW_TIME`.
  const k = HIP_FOLLOW_TIME > 0 ? 1 - Math.exp(-dt / HIP_FOLLOW_TIME) : 1;
  const hip = state.hipOffset + (remain - state.hipOffset) * k;
  return { chest, hip, next: { hipOffset: hip } };
}
