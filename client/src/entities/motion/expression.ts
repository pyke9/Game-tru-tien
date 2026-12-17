/**
 * Expression (Yêu cầu 4.18, 4.19): chọn nét mặt theo ưu tiên và lịch chớp mắt tất định theo seed.
 * File thuần, không import Three.js, để kiểm thử bằng vitest.
 */
import type { Expression } from '../faceLayout';

export type { Expression } from '../faceLayout';

/** Ưu tiên: trọng thương > đau > quát > tập trung > nhắm (chớp mắt) > bình thường. */
export const EXPRESSION_PRIORITY: Readonly<Record<Expression, number>> = {
  down: 5,
  pain: 4,
  shout: 3,
  focus: 2,
  blink: 1,
  neutral: 0,
};

/** Một lớp nét mặt; `until` tính bằng giây cùng mốc thời gian với `now`, Infinity = tới khi gỡ. */
export interface ExprLayer {
  e: Expression;
  until: number;
}

/** Thời lượng nét đau khi trúng đòn, giây (bảng con số). */
export const PAIN_TIME = 0.4;

/** Khoảng giữa hai lần chớp liên tiếp (tính từ lúc bắt đầu), giây. */
export const BLINK_GAP = { min: 2, max: 6 } as const;
/** Độ dài mỗi lần chớp, giây. */
export const BLINK_DUR = { min: 0.12, max: 0.18 } as const;

/** Chọn nét đang hiện: lớp chưa hết hạn (`until > now`) có ưu tiên cao nhất; không có thì 'neutral'. */
export function activeExpression(layers: readonly ExprLayer[], now: number): Expression {
  let best: Expression = 'neutral';
  for (const l of layers) {
    if (l.until > now && EXPRESSION_PRIORITY[l.e] > EXPRESSION_PRIORITY[best]) best = l.e;
  }
  return best;
}

/** Băm số nguyên 32 bit (kiểu mulberry32/splitmix) ra số trong [0, 1). */
function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Seed 32 bit từ id nhân vật (số hoặc chuỗi, ví dụ id NPC). */
export function seedFromId(id: number | string): number {
  if (typeof id === 'number') return id | 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h | 0;
}

const MID = (BLINK_GAP.min + BLINK_GAP.max) / 2; // 4 s
const JIT = (BLINK_GAP.max - BLINK_GAP.min) / 4; // ±1 s mỗi mốc → khoảng [2, 6]

/**
 * Lịch chớp mắt tất định theo seed (4.18): mốc bắt đầu (giây, tính từ 0) và độ dài của lần chớp thứ k ≥ 0.
 * `start = JIT + MID·k + lệch_k` với lệch_k trong [-JIT, JIT], nên hai mốc liên tiếp cách nhau trong [2, 6] giây
 * và tính được thẳng cho mọi k (không cộng dồn).
 */
export function blinkAt(seed: number, k: number): { start: number; dur: number } {
  const off = (hash01(seed, 2 * k) * 2 - 1) * JIT;
  const dur = BLINK_DUR.min + hash01(seed, 2 * k + 1) * (BLINK_DUR.max - BLINK_DUR.min);
  return { start: JIT + MID * k + off, dur };
}

/** Có đang nhắm mắt (trong một lần chớp) tại thời điểm `t` giây không. */
export function blinkingAt(seed: number, t: number): boolean {
  const k0 = Math.floor((t - JIT) / MID);
  for (let k = Math.max(0, k0 - 1); k <= k0 + 1; k++) {
    const b = blinkAt(seed, k);
    if (t >= b.start && t < b.start + b.dur) return true;
  }
  return false;
}
