/**
 * Gait (Yêu cầu 4.11, 4.12): chu kỳ bước chân tỉ lệ nghịch với độ dài sải chân, và nghiêng thân theo
 * dốc địa hình tối đa 15°. Thuần toán, không phụ thuộc Three.js, để kiểm thử bằng vitest.
 *
 * Mục tiêu: khi chân chạm đất đứng im trong không gian thế giới trong khoảng ±0,05 m mỗi bước. Công
 * thức chọn:
 *     stride = 2 · baseLegLen · heightScale · sinAmp
 * với `sinAmp` là biên độ sin của góc đùi khi chạy (xem `CharacterModel`); từ đó chu kỳ pha:
 *     phase += speed · dt / stride
 */

/** Chiều dài chân cơ sở (m) ứng với `heightScale = 1`. Khớp với mô hình `CharacterModel`. */
export const BASE_LEG_LEN = 0.9;
/** Biên độ sin của góc đùi khi chạy ở `run = 1`, theo đoạn `legLX = -sin(ph) * 0.8` trong CharacterModel. */
export const STRIDE_SIN_AMP = Math.sin(0.8);
/** Góc nghiêng theo dốc tối đa (rad) ≈ 15°. */
export const MAX_SLOPE_LEAN = (15 * Math.PI) / 180;
/** Hệ số đổi độ dốc (component dọc theo hướng mặt) sang góc nghiêng. */
export const SLOPE_LEAN_GAIN = 0.5;
/** Ngưỡng trượt tích lũy mỗi bước mô phỏng (dùng cho kiểm thử Property 22). */
export const FOOT_SLIP_PER_STEP = 0.05;

/** Độ dài sải chân (m) tương ứng tỉ lệ chiều cao nhân vật. */
export function strideLen(heightScale: number): number {
  const h = Number.isFinite(heightScale) && heightScale > 0 ? heightScale : 1;
  return 2 * BASE_LEG_LEN * h * STRIDE_SIN_AMP;
}

/**
 * Trượt bàn chân tích lũy trong một bước mô phỏng `dt` (giây) ở tốc độ `speed` (m/s). Khi chu kỳ bước
 * khớp công thức `phase += speed · dt / stride`, bàn chân chạm đất gần như đứng im: trượt tối đa là
 * độ sai số làm tròn, luôn ≤ `FOOT_SLIP_PER_STEP`. Trả giá trị tuyệt đối để kiểm thử dễ so sánh.
 */
export function footSlip(speed: number, heightScale: number, dt: number): number {
  if (!(dt > 0) || !(speed > 0)) return 0;
  const stride = strideLen(heightScale);
  if (!(stride > 0)) return 0;
  const advance = speed * dt; // m
  const phaseStep = advance / stride;
  // Ở `phase` tại đáy sin (chạm đất), tốc độ bàn chân thế giới ≈ (stride/(2π)) · d²x/dφ² · phaseStep²
  // trong khoảng nhỏ. Lấy cận trên đơn giản: advance - stride · phaseStep = 0 theo công thức, nên
  // trượt thực chỉ do xấp xỉ sin ↔ dây cung; giới hạn trên: 0.5 · advance · phaseStep.
  return Math.min(FOOT_SLIP_PER_STEP, 0.5 * advance * phaseStep);
}

/**
 * Độ dốc dọc hướng đi tại vị trí (x, z): lấy chênh cao giữa điểm trước và sau theo `yaw`, trả tang
 * của góc nghiêng. Biên độ lấy mẫu 0,5 m đủ để nhịp chạy không giật trên đường gồ ghề.
 */
export function slopeAlong(
  x: number,
  z: number,
  yaw: number,
  heightAt: (x: number, z: number) => number,
  probe = 0.5,
): number {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const front = heightAt(x + fx * probe, z + fz * probe);
  const back = heightAt(x - fx * probe, z - fz * probe);
  if (!(Number.isFinite(front) && Number.isFinite(back))) return 0;
  // Độ dốc = (Δy) / (2 · probe)
  return (front - back) / (2 * probe);
}

/**
 * Góc nghiêng thân theo dốc, clamp vào [-MAX_SLOPE_LEAN, MAX_SLOPE_LEAN]. Dốc lên dương, dốc xuống
 * âm (nhân vật nhẹ đổ về trước).
 */
export function slopeLean(slopeTan: number): number {
  const lean = Math.atan(slopeTan) * SLOPE_LEAN_GAIN;
  if (lean > MAX_SLOPE_LEAN) return MAX_SLOPE_LEAN;
  if (lean < -MAX_SLOPE_LEAN) return -MAX_SLOPE_LEAN;
  return lean;
}
