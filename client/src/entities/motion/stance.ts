/**
 * Thủ thế và vị trí vũ khí (Yêu cầu 4.16): sau khi rời giao tranh, giữ thủ thế thêm `STANCE_HOLD`
 * giây rồi cất vũ khí trong `SHEATHE_TIME` giây (vũ khí dời tay → lưng). Thuần toán.
 */

export const STANCE_HOLD = 6;
export const SHEATHE_TIME = 0.4;

export type WeaponHold = 'hand' | 'back' | 'fly';

export interface StanceState {
  /** Đang giữ thủ thế (chưa cất vũ khí). */
  stance: boolean;
  /** Tiến độ cất vũ khí [0, 1]; 0 = ở tay, 1 = đã về lưng. */
  sheathing: number;
}

/**
 * Trạng thái thủ thế tại thời điểm `now` (giây đồng hồ thế giới), `lastCombatAt` là lúc rời giao
 * tranh gần nhất (hoặc +Infinity nếu chưa từng). `inCombat = true` thì luôn giữ thủ thế.
 */
export function stanceAt(now: number, lastCombatAt: number, inCombat: boolean): StanceState {
  if (inCombat) return { stance: true, sheathing: 0 };
  if (!Number.isFinite(lastCombatAt)) return { stance: false, sheathing: 1 };
  const since = now - lastCombatAt;
  if (since <= STANCE_HOLD) return { stance: true, sheathing: 0 };
  const extra = since - STANCE_HOLD;
  const t = SHEATHE_TIME > 0 ? Math.min(1, extra / SHEATHE_TIME) : 1;
  return { stance: false, sheathing: t };
}

/** Vị trí vũ khí dựa vào trạng thái thủ thế. */
export function weaponHold(s: StanceState, flying: boolean): WeaponHold {
  if (flying) return 'fly';
  if (s.stance) return 'hand';
  return s.sheathing >= 1 ? 'back' : 'hand';
}

/** Lúc được đứng dáng nghỉ của phái: đứng yên trên đất, tay trống, không bận việc gì khác. */
export function restful(a: { speed: number; grounded: boolean; flying: boolean; busy: boolean; combat?: boolean; casting?: unknown; talking?: boolean; turning?: boolean; meditation?: boolean; dead?: boolean; seated?: number }): boolean {
  return a.grounded && !a.flying && a.speed < 0.2 && !a.busy && !a.combat && !a.casting && !a.talking && !a.turning && !a.meditation && !a.dead && !a.seated;
}
