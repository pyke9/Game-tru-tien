import { SIM_HZ } from './constants';

export interface GroundDrop {
  readonly id: number;
  x: number;
  z: number;
  item: { id: string; n: number } | { gold: number };
  createdAtTick: number;
  ownerIds: number[];
  questOnly: number[];
}

export const PICKUP_PRIORITY_SEC = 30;
export const DROP_LIFETIME_SEC = 120;
export const PICKUP_RANGE = 4;
export const DROP_AOI = 60;

export function canSee(drop: GroundDrop, playerId: number): boolean {
  return drop.questOnly.length === 0 || drop.questOnly.includes(playerId);
}

export function canPickup(
  drop: GroundDrop,
  playerId: number,
  nowTick: number,
  createdTick = drop.createdAtTick,
): boolean {
  if (!canSee(drop, playerId)) return false;
  return drop.ownerIds.length === 0 || drop.ownerIds.includes(playerId) ||
    nowTick - createdTick > PICKUP_PRIORITY_SEC * SIM_HZ;
}

export function splitGold(total: number, n: number): number[] {
  if (!Number.isInteger(total) || total < 0) throw new RangeError('total must be a non-negative integer');
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
  if (n === 0) return [];
  const each = Math.floor(total / n);
  const remainder = total % n;
  return Array.from({ length: n }, (_, i) => each + (i < remainder ? 1 : 0));
}

export function nextRoundRobin<T>(members: readonly T[], cursor: number): { member: T; cursor: number } | undefined {
  if (members.length === 0) return undefined;
  const index = ((Math.trunc(cursor) % members.length) + members.length) % members.length;
  return { member: members[index]!, cursor: (index + 1) % members.length };
}
