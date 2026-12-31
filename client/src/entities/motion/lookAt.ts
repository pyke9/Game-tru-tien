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
  const rawPitch = dh > 0 ? Math.atan2(dy, dh) : 0;
  if (Math.abs(rawPitch) > LOOK.headPitch) return { headYaw: 0, headPitch: 0, eyeYaw: 0, eyePitch: 0 };
  const eyePitch = clamp(rawPitch * 0.3, -LOOK.eyePitch, LOOK.eyePitch);
  return { headYaw, headPitch: rawPitch, eyeYaw: clamp(headYaw * 0.2, -LOOK.eyeYaw, LOOK.eyeYaw), eyePitch };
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

/** NPC nhìn khách đi ngang. Khoảng cách tính bằng mét, thời gian bằng giây. */
export const GUEST = {
  /** Để ý khi khách vào tầm này, thôi khi ra quá tầm kia: hai ngưỡng khác nhau để đứng ở mép không bật tắt. */
  near: 7,
  leave: 8.2,
  /** Chỉ nhìn người trong góc này so với thân; đang nhìn dở thì theo thêm một chút. */
  yaw: (58 * Math.PI) / 180,
  yawKeep: (68 * Math.PI) / 180,
  /** Đã nhìn ai thì nhìn ít nhất chừng này, và chỉ đổi sang người gần hơn hẳn. */
  hold: 1.6,
  closer: 1.5,
  /** Mất dấu khách thì nghỉ một nhịp mới nhìn người khác. */
  pause: 0.7,
  /** Khách đứng yên lâu thì đưa mắt đi chỗ khác một lúc. */
  attention: 7,
  aside: 4.5,
  /** Tốc độ quay cổ tối đa (rad/s) và độ êm khi tới gần đích (1/s). */
  rate: 1.9,
  ease: 4.5,
} as const;

export interface Guest extends Vec3 { id: number }

/** Nhớ đang nhìn ai để không đảo qua lại khi hai người đi ngang nhau. */
export class GuestWatch {
  id: number | null = null;
  private since = 0;
  private rest = 0;
  private dull = false;

  /** Người đang được nhìn, hoặc null. `yaw` là hướng thân. */
  pick(self: Vec3, yaw: number, guests: readonly Guest[], now: number): Guest | null {
    const off = (g: Guest) => Math.abs(norm(Math.atan2(g.x - self.x, g.z - self.z) - yaw));
    const cur = guests.find((g) => g.id === this.id);
    let best: Guest | null = null;
    for (const g of guests) if (dist(self, g) <= GUEST.near && off(g) <= GUEST.yaw && (!best || dist(self, g) < dist(self, best))) best = g;
    if (cur && dist(self, cur) <= GUEST.leave && off(cur) <= GUEST.yawKeep) {
      const age = now - this.since;
      if (best && best !== cur && age >= GUEST.hold && dist(self, best) < dist(self, cur) - GUEST.closer) return this.take(best, now);
      // Nhìn chán thì quay đi, một lúc sau nhìn lại.
      if (age >= (this.dull ? GUEST.aside : GUEST.attention)) [this.dull, this.since] = [!this.dull, now];
      return this.dull ? null : cur;
    }
    if (this.id !== null) {
      this.id = null;
      this.rest = now + GUEST.pause;
    }
    return best && now >= this.rest ? this.take(best, now) : null;
  }
  private take(g: Guest, now: number): Guest {
    this.id = g.id;
    this.since = now;
    this.dull = false;
    return g;
  }
}

/** Quay cổ êm: nhanh khi còn lệch xa, chậm dần khi tới nơi. */
export const easeAngle = (cur: number, target: number, dt: number): number =>
  stepAngle(cur, target, dt, Math.min(GUEST.rate, 0.12 + Math.abs(norm(target - cur)) * GUEST.ease));
