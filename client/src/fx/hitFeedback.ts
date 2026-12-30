/**
 * Hit_Feedback (Yêu cầu 4.6 đến 4.10, 4.13): dừng hình, rung camera, đẩy thân trên khi gây hoặc
 * nhận sát thương đáng kể. Thuần toán cho `planHitFeedback`, `shakeOffset`, `knockOffset` để
 * kiểm thử bằng vitest; lớp `HitFeedback` áp kết quả lên các model.
 *
 * - Dừng hình: trả `dt = 0` cho model trong 50 ms (đòn thường) hoặc 80 ms (crit) khi chính mình
 *   tham gia pha trúng. Không áp cho sát thương theo thời gian (`p`) hay trạng thái miss/heal.
 * - Rung camera: kích hoạt khi mình gây crit hoặc nhận đòn ≥ 10% máu tối đa; biên độ ≤ 0,15 m
 *   theo tỉ lệ sát thương, tắt sau 0,25 s. Người dùng có thể tắt bằng tùy chọn "Rung camera".
 * - Đẩy thân trên: dịch nhóm `chest` tối đa 0,1 m theo hướng kẻ đánh → nạn nhân, về 0 ở 0,2 s.
 *   Không đụng `root.position` (vị trí snapshot do server giữ).
 */
import type { CombatEvent, HitKind } from '../../../shared/protocol';
import type { HitReceiver } from '../entities/modelApi';

export interface HitEventIn {
  s: number;
  d: number;
  a: number;
  h: HitKind;
  c?: 1;
  p?: 1;
}

export interface HitFeedbackPlan {
  /** Giây dừng hình (0 = không dừng). */
  stop: number;
  /** Rung camera; null = không rung. */
  shake: { amp: number; dur: number } | null;
  /** Đẩy thân trên; null = không đẩy. */
  knock: { dirX: number; dirZ: number } | null;
  /** Ai cần dừng hình và nhận đẩy. */
  roles: {
    attackerStop: boolean;
    victimStop: boolean;
    victimKnock: boolean;
  };
}

/** Giới hạn biên độ rung camera (m) theo Yêu cầu 4.7. */
export const SHAKE_AMP_MAX = 0.15;
/** Thời lượng rung camera (giây) theo Yêu cầu 4.8. */
export const SHAKE_DUR = 0.25;
/** Giới hạn đẩy thân trên (m) theo Yêu cầu 4.10. */
export const KNOCK_MAX = 0.1;
/** Thời lượng đẩy thân trên về 0 (giây). */
export const KNOCK_DUR = 0.2;
/** Ngưỡng % máu tối đa để kích hoạt rung camera cho nạn nhân. */
export const SHAKE_VICTIM_RATIO = 0.1;

const STOP_NORMAL = 0.05;
const STOP_CRIT = 0.08;

/**
 * Lập kế hoạch Hit_Feedback cho một sự kiện 'hit'. Chỉ áp cho sát thương thực (không heal/miss/
 * absorb/immune và không phải sát thương theo thời gian).
 *
 * @param selfId      id nhân vật của người chơi hiện tại (để lọc "chính mình tham gia")
 * @param selfMaxHp   máu tối đa hiện tại để chuẩn hóa biên độ rung
 * @param shakeOn     tùy chọn "Rung camera" của người dùng
 */
export function planHitFeedback(
  ev: HitEventIn,
  selfId: number,
  selfMaxHp: number,
  shakeOn: boolean,
): HitFeedbackPlan {
  const isDmg = ev.h === 'dmg' && !ev.p;
  const mine = ev.s === selfId || ev.d === selfId;
  const crit = !!ev.c;

  // Dừng hình: chỉ khi mình tham gia và là sát thương trực tiếp.
  const stop = isDmg && mine ? (crit ? STOP_CRIT : STOP_NORMAL) : 0;

  // Rung camera: mình gây crit, hoặc mình nhận đòn ≥ 10% máu tối đa.
  let shake: HitFeedbackPlan['shake'] = null;
  const maxHp = selfMaxHp > 0 ? selfMaxHp : 1;
  if (shakeOn && isDmg) {
    const asAttackerCrit = ev.s === selfId && crit;
    const asVictimBig = ev.d === selfId && ev.a >= SHAKE_VICTIM_RATIO * maxHp;
    if (asAttackerCrit || asVictimBig) {
      const amp = Math.min(SHAKE_AMP_MAX, 0.06 + 0.09 * (ev.a / maxHp));
      shake = { amp, dur: SHAKE_DUR };
    }
  }

  // Đẩy thân trên của nạn nhân: ảnh hưởng tới mọi `hit` sát thương thực, không chỉ mình.
  const knock = isDmg
    ? { dirX: 0, dirZ: 0 } // hướng điền sau khi biết toạ độ hai bên (xem HitFeedback.apply)
    : null;

  return {
    stop,
    shake,
    knock,
    roles: {
      attackerStop: stop > 0 && ev.s === selfId,
      victimStop: stop > 0 && ev.d === selfId,
      victimKnock: !!knock,
    },
  };
}

/** Chữ, kiểu chữ và tiếng cho đòn không gây sát thương; mỗi kết quả một dấu hiệu, không dùng chung với đòn trúng. */
export const NO_DAMAGE: Readonly<Record<'miss' | 'absorb' | 'immune', { text: string; sfx: 'whiff' | 'block' }>> = {
  miss: { text: 'Trượt', sfx: 'whiff' },
  absorb: { text: 'Khiên đỡ', sfx: 'block' },
  immune: { text: 'Miễn thương', sfx: 'block' },
};

/** Gói tin này có đòn nào của `use` nhắm tới `self` không, kể cả bị khiên đỡ hay trượt; đòn kế tiếp của cùng kẻ địch không tính. */
export function reached(batch: readonly CombatEvent[], use: Extract<CombatEvent, { k: 'use' }>, self: number): boolean {
  for (let i = batch.indexOf(use) + 1; i < batch.length; i++) {
    const e = batch[i];
    if (e.k === 'use' && e.s === use.s) return false;
    if (e.k === 'hit' && e.s === use.s && e.d === self && !e.p) return true;
  }
  return false;
}

/** Kết quả cú lao. `hit` là loại của gói `hit` đi kèm: khiên đỡ hết cũng được server báo `miss`. */
export function chargeLabel(result: 'hit' | 'miss' | 'stun' | 'perfect', verb: 'Húc' | 'Vồ', hit?: HitKind): string {
  if (result === 'perfect') return 'Né hoàn hảo · +15 thể lực';
  if (result === 'stun') return 'Choáng · Phản công!';
  if (result === 'hit') return `${verb} trúng!`;
  return hit === 'absorb' ? `Khiên đỡ cú ${verb.toLowerCase()}` : `${verb} hụt`;
}

function hash32(x: number): number {
  let n = x | 0;
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) | 0;
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39) | 0;
  return (n ^ (n >>> 15)) >>> 0;
}

function noise(seed: number, k: number): number {
  // [-1, 1]
  return (hash32(seed + k) / 0xffffffff) * 2 - 1;
}

/**
 * Độ lệch camera tại thời điểm `t` giây sau khi rung bắt đầu; luôn 0 khi `t ≥ dur`. `|offset| ≤ amp`.
 * Noise có seed để các khung trong cùng một lần rung liền mạch.
 */
export function shakeOffset(
  t: number,
  amp: number,
  dur: number,
  seed: number,
): { x: number; y: number; z: number } {
  if (!(amp > 0) || !(dur > 0) || !(t >= 0) || t >= dur) return { x: 0, y: 0, z: 0 };
  const a = Math.min(SHAKE_AMP_MAX, amp);
  const k = 1 - t / dur; // suy giảm tuyến tính
  const phase = Math.floor(t * 60); // 60 Hz
  const x = noise(seed, phase * 3);
  const y = noise(seed, phase * 3 + 1) * 0.7;
  const z = noise(seed, phase * 3 + 2);
  const scale = a * k / Math.max(1, Math.hypot(x, y, z));
  return { x: x * scale, y: y * scale, z: z * scale };
}

/** Độ lệch thân trên tại `t` giây sau khi va, biên theo `KNOCK_MAX`, về 0 ở `KNOCK_DUR`. */
export function knockOffset(t: number): number {
  if (!(t >= 0) || t >= KNOCK_DUR) return 0;
  // Nhanh đi, chậm về: nửa đầu tăng tới max, nửa sau giảm.
  const n = t / KNOCK_DUR;
  const shape = n < 0.25 ? n / 0.25 : 1 - (n - 0.25) / 0.75;
  return KNOCK_MAX * Math.max(0, shape);
}

/**
 * Áp Hit_Feedback lên model: giữ hẹn dừng hình và rung camera. `HitReceiver.knock` được gọi với
 * hướng đẩy (đã chuẩn hoá), model tự nội suy biên độ theo `knockOffset`.
 */
export class HitFeedback {
  private stopUntil = 0;
  private shakeStart = -1;
  private shakeAmp = 0;
  private shakeDur = 0;
  private shakeSeed = 1;
  /** Mỗi đơn vị liên quan có cửa sổ dừng riêng để các hit đồng thời không ghi đè nhau. */
  private peerStops = new Map<number, number>();
  /** Đồng hồ thực (giây) do `tick` cộng; không phụ thuộc performance.now để kiểm thử. */
  private clock = 0;

  /** Cộng thời gian; gọi mỗi khung trước khi đọc `sample` hoặc `effectiveDt`. */
  tick(dt: number): void {
    if (dt > 0) this.clock += dt;
  }

  /**
   * Áp kế hoạch lên các đơn vị. `attacker`/`victim` có thể trùng (self-cast) hoặc thiếu.
   * `fromPos → toPos` dùng để tính hướng đẩy; khi thiếu thì bỏ đẩy.
   */
  apply(
    plan: HitFeedbackPlan,
    attacker: HitReceiver | null,
    victim: HitReceiver | null,
    fromPos: { x: number; z: number } | null,
    toPos: { x: number; z: number } | null,
    ids?: { self: number; src: number; dst: number },
  ): void {
    if (plan.stop > 0) {
      const until = this.clock + plan.stop;
      this.stopUntil = Math.max(this.stopUntil, until);
      if (ids) {
        if (ids.src !== ids.self) this.peerStops.set(ids.src, Math.max(this.peerStops.get(ids.src) ?? 0, until));
        if (ids.dst !== ids.self) this.peerStops.set(ids.dst, Math.max(this.peerStops.get(ids.dst) ?? 0, until));
      }
    }
    if (plan.shake) {
      this.shakeStart = this.clock;
      this.shakeAmp = plan.shake.amp;
      this.shakeDur = plan.shake.dur;
      this.shakeSeed = (hash32(Math.floor(this.clock * 1000)) % 65535) + 1;
    }
    if (plan.knock && victim && fromPos && toPos) {
      let dx = toPos.x - fromPos.x;
      let dz = toPos.z - fromPos.z;
      const len = Math.hypot(dx, dz);
      if (len > 1e-4) {
        dx /= len;
        dz /= len;
        victim.knock(dx, dz);
      }
    }
    // Dừng hình: `effectiveDt` trả 0 cho khung đang dừng (xem dưới).
    void attacker;
  }

  /**
   * Trả dt hiệu dụng cho model trong khi còn trong cửa sổ dừng hình. Caller gọi:
   * `const edt = hitFx.effectiveDt(dt, true)` cho chính mình, hoặc truyền `peerId` của entity khác.
   */
  effectiveDt(dt: number, isSelfParticipant: boolean): number {
    if (!isSelfParticipant) return dt;
    return this.clock < this.stopUntil ? 0 : dt;
  }

  /** Đơn vị đang bị dừng hình; game truyền id entity để kiểm tra. */
  isStoppedFor(id: number): boolean {
    const until = this.peerStops.get(id) ?? 0;
    if (until <= this.clock) {
      this.peerStops.delete(id);
      return false;
    }
    return true;
  }

  /** Độ lệch rung tại khung hiện tại; áp sau khi camera đã né Collider. */
  sample(): { x: number; y: number; z: number } {
    if (this.shakeStart < 0) return { x: 0, y: 0, z: 0 };
    const t = this.clock - this.shakeStart;
    return shakeOffset(t, this.shakeAmp, this.shakeDur, this.shakeSeed);
  }

  /** Tắt rung đang chạy ngay, không ảnh hưởng dừng hình và knock. */
  stopShake(): void {
    this.shakeStart = -1;
  }

  /** Dừng mọi hiệu ứng đang chạy (ví dụ khi thoát game). */
  reset(): void {
    this.stopUntil = 0;
    this.shakeStart = -1;
    this.peerStops.clear();
    this.clock = 0;
  }
}
