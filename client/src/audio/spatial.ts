/**
 * Độ suy giảm âm thanh theo khoảng cách (thuần, không phụ thuộc WebAudio).
 * Dùng cho tiếng thác (7.7) và bất kỳ nguồn âm vị trí nào khác.
 */

export const WATERFALL_AUDIO_RANGE = 60;

/** 1 tại nguồn, giảm dần rồi tắt hẳn ở 60 m (Property 38): (1 - d/60)². */
export function waterfallGain(d: number): number {
  if (!(d >= 0) || d >= WATERFALL_AUDIO_RANGE) return 0;
  const t = 1 - d / WATERFALL_AUDIO_RANGE;
  return t * t;
}
