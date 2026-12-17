import type { GfxQuality } from '../world/environment';

/**
 * Gán mức chi tiết (LOD) cho nhân vật, Yêu cầu 15.5. File thuần, không import Three.js (chỉ import kiểu),
 * để kiểm thử bằng vitest.
 */

/** Mức chi tiết của chính model: đầy đủ, giản lược (không biến dạng vải), khối đơn giản. */
export type ModelLod = 'full' | 'reduced' | 'proxy';
/** Mức chi tiết hiển thị: thêm `hidden` cho nhân vật ngoài `hideDist`. */
export type Lod = ModelLod | 'hidden';

export const LOD_LIMITS = {
  high: { full: 40, fullDist: 60 },
  low: { full: 20, fullDist: 40 },
  /** Trong tầm này mà không được `full` thì là `reduced`; xa hơn là `proxy`. */
  reducedDist: 120,
  hideDist: 200,
} as const;

/** Game gán lại LOD mỗi 0,25 giây (đổi Gfx_Quality áp ở lần gán kế tiếp). */
export const LOD_INTERVAL = 0.25;

/**
 * Gán mức chi tiết cho từng nhân vật theo khoảng cách tới camera (m), cùng thứ tự với `dists`.
 * Gần trước: tối đa `full` nhân vật trong `fullDist` được mức đầy đủ, còn lại trong `reducedDist` là giản lược,
 * xa hơn là khối đơn giản, ngoài `hideDist` (hoặc khoảng cách không hợp lệ) thì ẩn.
 */
export function assignLod(dists: readonly number[], q: GfxQuality): Lod[] {
  const lim = q === 'high' ? LOD_LIMITS.high : LOD_LIMITS.low;
  const out: Lod[] = new Array(dists.length);
  const key = dists.map((d) => (d >= 0 ? d : Infinity));
  const order = key.map((_, i) => i).sort((a, b) => key[a] - key[b] || a - b);
  let full = 0;
  for (const i of order) {
    const d = dists[i];
    if (!(d >= 0) || d > LOD_LIMITS.hideDist) out[i] = 'hidden';
    else if (d <= lim.fullDist && full < lim.full) {
      out[i] = 'full';
      full++;
    } else if (d <= LOD_LIMITS.reducedDist) out[i] = 'reduced';
    else out[i] = 'proxy';
  }
  return out;
}
