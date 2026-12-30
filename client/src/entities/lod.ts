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
  high: { full: 8, fullDist: 20 },
  low: { full: 4, fullDist: 12 },
  /** Trong tầm này mà không được `full` thì là `reduced`; xa hơn là `proxy`. */
  reducedDist: 120,
  hideDist: 200,
  /** Phần nới cho mức đang giữ, để không nhấp nháy ở ranh giới. */
  keep: 1.12,
} as const;

/** Game gán lại LOD mỗi 0,25 giây (đổi Gfx_Quality áp ở lần gán kế tiếp). */
export const LOD_INTERVAL = 0.25;

/** Quái: chỉ vài con gần nhất dùng lưới đầy đủ, cả đàn dùng lưới nhẹ. `keep` là phần nới để không nhấp nháy ở ranh giới. */
export const MONSTER_LOD = { high: { full: 4, dist: 14 }, low: { full: 2, dist: 9 }, keep: 1.2 } as const;

/** Dân làng đứng yên: đầy đủ khi đứng gần nói chuyện, xa dần thì giản lược rồi ẩn hẳn. `was` là mức hiện tại, để nới ranh giới. */
export const NPC_LOD = { full: 9, reduced: 45, hide: 160, keep: 1.15 } as const;
export function npcLod(dist: number, was: Lod): Lod {
  const near = (limit: number, held: boolean) => dist <= limit * (held ? NPC_LOD.keep : 1);
  if (near(NPC_LOD.full, was === 'full')) return 'full';
  if (near(NPC_LOD.reduced, was === 'full' || was === 'reduced')) return 'reduced';
  return near(NPC_LOD.hide, was !== 'hidden') ? 'proxy' : 'hidden';
}

/** `true` là dùng lưới đầy đủ. `was` là mức hiện tại của từng con; `always` là con luôn đầy đủ khi trong tầm (boss, mục tiêu). */
export function assignMonsterLod(dists: readonly number[], was: readonly boolean[], always: readonly boolean[], q: GfxQuality): boolean[] {
  const lim = MONSTER_LOD[q === 'high' ? 'high' : 'low'];
  const score = dists.map((d, i) => (was[i] ? d / MONSTER_LOD.keep : d));
  const out = dists.map((_, i) => always[i] && score[i] <= lim.dist * 2);
  let left = lim.full;
  for (const i of score.map((_, k) => k).sort((a, b) => score[a] - score[b] || a - b)) {
    if (out[i]) continue;
    if (left <= 0 || !(score[i] <= lim.dist)) break;
    out[i] = true;
    left--;
  }
  return out;
}

/**
 * Gán mức chi tiết cho từng nhân vật theo khoảng cách tới camera (m), cùng thứ tự với `dists`.
 * Gần trước: tối đa `full` nhân vật trong `fullDist` được mức đầy đủ, còn lại trong `reducedDist` là giản lược,
 * xa hơn là khối đơn giản, ngoài `hideDist` (hoặc khoảng cách không hợp lệ) thì ẩn.
 */
export function assignLod(dists: readonly number[], q: GfxQuality, was: readonly Lod[] = []): Lod[] {
  const lim = q === 'high' ? LOD_LIMITS.high : LOD_LIMITS.low;
  const out: Lod[] = new Array(dists.length);
  const key = dists.map((d, i) => (d >= 0 ? (was[i] === 'full' ? d / LOD_LIMITS.keep : d) : Infinity));
  const rank = (l?: Lod) => (l ? ['full', 'reduced', 'proxy', 'hidden'].indexOf(l) : 9);
  const within = (i: number, limit: number, level: number) => dists[i] <= limit * (was[i] && rank(was[i]) <= level ? LOD_LIMITS.keep : 1);
  const order = key.map((_, i) => i).sort((a, b) => key[a] - key[b] || a - b);
  let full = 0;
  for (const i of order) {
    const d = dists[i];
    if (!(d >= 0) || !within(i, LOD_LIMITS.hideDist, 2)) out[i] = 'hidden';
    else if (within(i, lim.fullDist, 0) && full < lim.full) {
      out[i] = 'full';
      full++;
    } else if (within(i, LOD_LIMITS.reducedDist, 1)) out[i] = 'reduced';
    else out[i] = 'proxy';
  }
  return out;
}
