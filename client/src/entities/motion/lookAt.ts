/**
 * Look_At (Yêu cầu 4.17): nhân vật nhìn theo mục tiêu đang chọn, NPC đang nói chuyện, hoặc avatar
 * gần nhất. Giới hạn góc và tốc độ quay đầu/mắt. Thuần toán, không phụ thuộc Three.js.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const LOOK = {
  /** Giới hạn góc quay cổ (rad) từ hướng cơ thể. */
  headYaw: (70 * Math.PI) / 180,
  headPitch: (30 * Math.PI) / 180,
  /** Mắt quay thêm so với đầu (rad). */
  eyeYaw: (15 * Math.PI) / 180,
  eyePitch: (15 * Math.PI) / 180,
  /** Tốc độ tối đa (rad/s). */
  maxSpeed: (240 * Math.PI) / 180,
  /** Ưu tiên 1: mục tiêu đang chọn. */
  targetRange: 15,
  /** Ưu tiên 3: avatar gần nhất. */
  idleRange: 4,
} as const;

export interface LookCandidates {
  self: Vec3;
  /** Yaw cơ thể (rad). */
  forwardYaw: number;
  /** Mục tiêu đang chọn (Game.target.root.position hoặc null). */
  target: Vec3 | null;
  /** NPC đang nói chuyện (NpcDialog.openNpc.position hoặc null). */
  npcDialog: Vec3 | null;
  /** Avatar gần nhất trong `idleRange` (không tính mình, null nếu không có). */
  nearestAvatar: Vec3 | null;
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Chọn mục tiêu nhìn theo thứ tự: target ≤ 15 m → NPC đang nói → avatar gần nhất ≤ 4 m.
 * Trả null khi không có ứng viên hợp lệ.
 */
export function pickLookTarget(c: LookCandidates): Vec3 | null {
  if (c.target && dist(c.self, c.target) <= LOOK.targetRange) return c.target;
  if (c.npcDialog) return c.npcDialog;
  if (c.nearestAvatar && dist(c.self, c.nearestAvatar) <= LOOK.idleRange) return c.nearestAvatar;
  return null;
}

/** Chuẩn hoá góc về (-π, π]. */
function norm(a: number): number {
  let x = ((a + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (x <= -Math.PI) x += 2 * Math.PI;
  return x;
}

export interface LookResult {
  headYaw: number;
  headPitch: number;
  eyeYaw: number;
  eyePitch: number;
}

/**
 * Góc cần quay đầu và mắt để nhìn `to` từ vị trí `from` với yaw cơ thể `forwardYaw`. Nếu mục tiêu
 * nằm ngoài giới hạn ngang (> LOOK.headYaw), trả 0 cho mọi trường (nhìn thẳng). Mắt quay thêm so
 * với đầu trong giới hạn `eyeYaw/eyePitch` để tạo cảm giác tinh tế.
 */
export function lookAngles(forwardYaw: number, from: Vec3, to: Vec3 | null): LookResult {
  if (!to) return { headYaw: 0, headPitch: 0, eyeYaw: 0, eyePitch: 0 };
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dy = to.y - from.y;
  const dh = Math.hypot(dx, dz);
  // Yaw thế giới của `to`.
  const worldYaw = Math.atan2(dx, dz);
  const headYaw = norm(worldYaw - forwardYaw);
  if (Math.abs(headYaw) > LOOK.headYaw) return { headYaw: 0, headPitch: 0, eyeYaw: 0, eyePitch: 0 };
  let headPitch = dh > 0 ? Math.atan2(dy, dh) : 0;
  if (headPitch > LOOK.headPitch) headPitch = LOOK.headPitch;
  if (headPitch < -LOOK.headPitch) headPitch = -LOOK.headPitch;
  // Mắt bù phần còn lại trong giới hạn.
  const wantEyeYaw = headYaw - clamp(headYaw, -LOOK.headYaw, LOOK.headYaw);
  const eyeYaw = clamp(wantEyeYaw, -LOOK.eyeYaw, LOOK.eyeYaw);
  const eyePitch = clamp(headPitch * 0.3, -LOOK.eyePitch, LOOK.eyePitch);
  return { headYaw, headPitch, eyeYaw, eyePitch };
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Tiến `cur` về `target` tối đa `maxRadPerSec · dt` rad/khung, không vượt đích. */
export function stepAngle(cur: number, target: number, dt: number, maxRadPerSec = LOOK.maxSpeed): number {
  if (!(dt > 0)) return cur;
  const d = norm(target - cur);
  const step = maxRadPerSec * dt;
  if (Math.abs(d) <= step) return target;
  return cur + Math.sign(d) * step;
}
