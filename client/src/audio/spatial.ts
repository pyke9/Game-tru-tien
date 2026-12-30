/**
 * Độ suy giảm âm thanh theo khoảng cách (thuần, không phụ thuộc WebAudio).
 * Dùng cho tiếng thác (7.7) và bất kỳ nguồn âm vị trí nào khác.
 */

export const WATERFALL_AUDIO_RANGE = 60;

/** Tai nghe đặt ở nhân vật, hướng theo camera: bên phải màn hình là tai phải. */
export interface Listener {
  x: number;
  z: number;
  /** Góc camera quanh nhân vật (rad), như `OrbitCamera.yaw`. */
  yaw: number;
}

export interface Placement {
  dist: number;
  /** -1 trái, 1 phải. */
  pan: number;
  /** 0 ở trước mặt, 1 ở ngay sau lưng; dùng để làm đục tiếng vì loa stereo không phân được trước sau. */
  behind: number;
}

/** Nguồn sát người thì hướng nhòa dần, tránh tiếng nhảy tai khi địch đi xuyên qua mình. */
const NEAR = 3;

export function place(src: { x: number; z: number }, ear: Listener): Placement {
  const [dx, dz] = [src.x - ear.x, src.z - ear.z];
  const dist = Math.hypot(dx, dz);
  if (!Number.isFinite(dist)) return { dist: Infinity, pan: 0, behind: 0 };
  const k = Math.max(dist, NEAR);
  const side = (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / k;
  const front = (-dx * Math.sin(ear.yaw) - dz * Math.cos(ear.yaw)) / k;
  return { dist, pan: Math.max(-1, Math.min(1, side * 0.9)), behind: Math.max(0, -front) };
}

/** 1 tại nguồn, giảm dần rồi tắt hẳn ở 60 m (Property 38): (1 - d/60)². */
export function waterfallGain(d: number): number {
  if (!(d >= 0) || d >= WATERFALL_AUDIO_RANGE) return 0;
  const t = 1 - d / WATERFALL_AUDIO_RANGE;
  return t * t;
}
