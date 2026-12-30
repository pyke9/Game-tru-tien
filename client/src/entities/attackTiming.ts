/**
 * Pha đòn đánh (Yêu cầu 4.3 đến 4.5): lấy đà → ra đòn → thu đòn, khung trúng đòn là điểm cuối pha ra đòn.
 * Thuần, không phụ thuộc Three.js, để kiểm thử bằng vitest.
 *
 * Server tính sát thương ngay khi nhận lệnh, nên sự kiện `hit` thường tới cùng gói với `use`. Client hẹn
 * hiển thị số sát thương và hiệu ứng trúng sau `delay` (tối đa 0,15 s) và tua nhanh phần đòn còn lại bằng
 * `timeScale` để khung trúng rơi đúng lúc hiển thị. Server không đổi gì (4.5).
 */
import type { WeaponKind } from '../../../shared/data/visuals';

/** Thời lượng các pha, giây. `windup` ∈ [0,08; 0,15]. */
export interface AttackPhases {
  windup: number;
  strike: number;
  recover: number;
}

export const WINDUP_MIN = 0.08;
export const WINDUP_MAX = 0.15;
/** Độ trễ tối đa từ lúc nhận `hit` tới lúc hiển thị số sát thương (4.4). */
export const IMPACT_MAX_DELAY = 0.15;

/**
 * Bảng pha theo loại vũ khí, cộng `npc` (tay không, búa thợ rèn) và `monster` (đòn cận chiến của quái).
 * Chọn `strike ≤ 0,875 · windup` để khi tua cho `hit` tới cùng `use` (elapsed = 0), lấy đà vẫn hiện ≥ 80 ms.
 */
export const ATTACK_PHASES: Readonly<Record<WeaponKind | 'npc' | 'monster', Readonly<AttackPhases>>> = {
  sword: { windup: 0.1, strike: 0.06, recover: 0.3 },
  staff: { windup: 0.14, strike: 0.08, recover: 0.36 },
  banner: { windup: 0.13, strike: 0.07, recover: 0.34 },
  fan: { windup: 0.11, strike: 0.07, recover: 0.3 },
  talisman: { windup: 0.12, strike: 0.06, recover: 0.3 },
  daggers: { windup: 0.08, strike: 0.05, recover: 0.34 },
  npc: { windup: 0.15, strike: 0.08, recover: 0.4 },
  monster: { windup: 0.15, strike: 0.08, recover: 0.32 },
};

/** Pha của loại vũ khí; loại không có trong bảng (tay không, búa) dùng `npc`. */
export function phasesFor(kind: string): Readonly<AttackPhases> {
  return (ATTACK_PHASES as Record<string, Readonly<AttackPhases>>)[kind] ?? ATTACK_PHASES.npc;
}

/** Thời điểm khung trúng đòn tính từ đầu đòn. */
export function impactAt(ph: Readonly<AttackPhases>): number {
  return ph.windup + ph.strike;
}

export function attackDuration(ph: Readonly<AttackPhases>): number {
  return ph.windup + ph.strike + ph.recover;
}

/**
 * Khung lưỡi vũ khí quét qua trước mặt, tỉ lệ 0..1 của clip; đo bằng mũi vũ khí thật trong file GLB
 * (`tests/attackContact.test.ts` đo lại mỗi lần chạy).
 */
export const CLIP_CONTACT: Readonly<Record<string, number>> = { 'Sword Slash': 0.392, 'Sword Thrust': 0.368, Punch: 0.48 };

/** Lúc hiện kết quả một đòn: theo giờ máy (`at`, ms), hoặc theo tick đang vẽ (`tick`) khi phải khớp chỗ đứng của quái. */
export type ImpactTime = { at: number } | { tick: number };

export function impactDue(p: ImpactTime, now: number, renderTick: number): boolean {
  return 'tick' in p ? renderTick >= p.tick : now >= p.at;
}

/**
 * Nhận `hit` lúc đòn đang ở `elapsed` (giây, thời gian của model): trả độ trễ hiển thị `delay ≤ maxDelay`
 * và hệ số tua `timeScale` sao cho `elapsed + delay · timeScale = impactAt(ph)`.
 * Đòn đã qua khung trúng (hit tới muộn): `delay = 0`, `timeScale = 1`.
 */
export function scheduleImpact(
  elapsed: number,
  ph: Readonly<AttackPhases>,
  maxDelay = IMPACT_MAX_DELAY,
): { delay: number; timeScale: number } {
  const remain = impactAt(ph) - Math.max(0, elapsed);
  if (!(remain > 0) || !(maxDelay > 0)) return { delay: 0, timeScale: 1 };
  if (remain <= maxDelay) return { delay: remain, timeScale: 1 };
  return { delay: maxDelay, timeScale: remain / maxDelay };
}

/** Backward-compatible scheduler for an Fx release plus travel duration. */
export function scheduleFxImpact(
  elapsed: number,
  releaseAndTravel: number,
  maxDelay = IMPACT_MAX_DELAY,
): { delay: number; timeScale: number } {
  const remain = Math.max(0, Number.isFinite(releaseAndTravel) ? releaseAndTravel : 0) -
    Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const limit = Math.max(0, Number.isFinite(maxDelay) ? maxDelay : 0);
  if (!(remain > 0) || !(limit > 0)) return { delay: 0, timeScale: 1 };
  if (remain <= limit) return { delay: remain, timeScale: 1 };
  return { delay: limit, timeScale: remain / limit };
}

/**
 * Tiến thời gian đòn thêm `dt` giây thực: trước khung trúng chạy nhanh `scale` lần, sau khung trúng chạy
 * thường (thu đòn không bị tua). Trả `elapsed` mới (có thể vượt `attackDuration`, nghĩa là đòn đã xong).
 */
export function advanceAttack(elapsed: number, dt: number, ph: Readonly<AttackPhases>, scale = 1): number {
  if (!(dt > 0)) return elapsed;
  const s = scale > 0 ? scale : 1;
  const hit = impactAt(ph);
  if (elapsed >= hit || s === 1) return elapsed + dt;
  const toHit = (hit - elapsed) / s;
  return dt <= toHit ? elapsed + dt * s : hit + (dt - toHit);
}

function smooth(a: number, b: number, x: number): number {
  const t = b > a ? Math.min(1, Math.max(0, (x - a) / (b - a))) : x >= b ? 1 : 0;
  return t * t * (3 - 2 * t);
}

/**
 * Trọng số tư thế tại `elapsed`: `wind` lên 1 hết pha lấy đà rồi về 0 hết pha ra đòn; `hit` lên 1 đúng
 * khung trúng, giữ một nhịp rồi về 0 hết pha thu đòn. `wind + hit ≤ 1` mọi lúc.
 * `follow`: nhịp phụ trong pha thu đòn (nhát thứ hai của song đao).
 */
export function attackWeights(elapsed: number, ph: Readonly<AttackPhases>): { wind: number; hit: number; follow: number } {
  const w = ph.windup;
  const h = w + ph.strike;
  const r = ph.recover;
  const strikeIn = smooth(w, h, elapsed);
  const wind = smooth(0, w, elapsed) * (1 - strikeIn);
  const hit = strikeIn * (1 - smooth(h + r * 0.3, h + r, elapsed));
  const follow = smooth(h + r * 0.05, h + r * 0.35, elapsed) * (1 - smooth(h + r * 0.6, h + r, elapsed));
  return { wind, hit, follow };
}
