/**
 * Chuyển cảnh (Yêu cầu 4.22, 4.23): lên/xuống Mount và ngự kiếm. Thuần toán, không phụ thuộc
 * Three.js. Mỗi loại có thời lượng cố định và tiến độ đơn điệu trong [0, 1]. Vật ngự là mesh vũ
 * khí chính bay Bezier lưng ↔ chân khi ngự kiếm (lớp Three.js áp ở `CharacterModel`).
 */

export const MOUNT_ON = 0.6;
export const MOUNT_OFF = 0.5;
export const MOUNT_OFF_FAST = 0.2;
export const FLY_ON = 0.4;
export const FLY_OFF = 0.4;

export type Transition = 'mountOn' | 'mountOff' | 'mountOffFast' | 'flyOn' | 'flyOff';
export type RideState = 'walk' | 'mount' | 'fly';

/** Thời lượng (giây) của từng loại chuyển cảnh. */
export const TRANSITION_DUR: Readonly<Record<Transition, number>> = {
  mountOn: MOUNT_ON,
  mountOff: MOUNT_OFF,
  mountOffFast: MOUNT_OFF_FAST,
  flyOn: FLY_ON,
  flyOff: FLY_OFF,
};

/**
 * Chọn loại chuyển cảnh khi `prev → next`. `forced = true` khi server ép xuống (bị đánh, dịch chuyển),
 * dùng cho Mount. Không hợp lệ (walk ↔ walk, hoặc mount ↔ fly trực tiếp) trả null.
 */
export function pickTransition(prev: RideState, next: RideState, forced: boolean): Transition | null {
  if (prev === next) return null;
  if (prev === 'walk' && next === 'mount') return 'mountOn';
  if (prev === 'mount' && next === 'walk') return forced ? 'mountOffFast' : 'mountOff';
  if (prev === 'walk' && next === 'fly') return 'flyOn';
  if (prev === 'fly' && next === 'walk') return 'flyOff';
  return null;
}

/** Tiến độ trong [0, 1] của chuyển cảnh `tr` tại `t` giây sau khi bắt đầu; đơn điệu không giảm. */
export function transitionProgress(tr: Transition, t: number): number {
  const dur = TRANSITION_DUR[tr];
  if (!(dur > 0) || !(t >= 0)) return 0;
  if (t >= dur) return 1;
  return t / dur;
}

/**
 * Vị trí vật ngự (vũ khí bay) trên đường Bezier từ lưng (p0) qua đỉnh (p1) tới chân (p2). `u` là
 * tiến độ: 0 = ở lưng, 1 = dưới chân. Dùng cho cả flyOn (chạy từ 0 → 1) và flyOff (1 → 0).
 */
export function flyWeaponBezier(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  u: number,
): [number, number, number] {
  const t = u <= 0 ? 0 : u >= 1 ? 1 : u;
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0],
    mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1],
    mt * mt * p0[2] + 2 * mt * t * p1[2] + t * t * p2[2],
  ];
}
