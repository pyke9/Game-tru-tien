import type { MonsterDef } from './data/monsters';

export type TgShape = 'circle' | 'cone' | 'line';

export interface TelegraphDef {
  shape: TgShape;
  r: number;
  angle?: number;
  width?: number;
  windup?: number;
}

export const TG_WINDUP = { monster: 1, boss: 1.5 } as const;

export function telegraphWindup(def: MonsterDef): number {
  const custom = def.special?.windup;
  if (Number.isFinite(custom) && custom! > 0) return custom!;
  return def.boss ? TG_WINDUP.boss : TG_WINDUP.monster;
}

/** Điểm có bán kính thân nằm trong vùng Telegraph tại thời điểm nổ. */
export function inTelegraph(
  t: TelegraphDef,
  cx: number,
  cz: number,
  yaw: number,
  px: number,
  pz: number,
  bodyR: number,
): boolean {
  const radius = Math.max(0, Number.isFinite(t.r) ? t.r : 0);
  const br = Math.max(0, Number.isFinite(bodyR) ? bodyR : 0);
  const dx = px - cx;
  const dz = pz - cz;
  if (t.shape === 'circle') return Math.hypot(dx, dz) <= radius + br;

  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const side = dx * c - dz * s;
  const forward = dx * s + dz * c;
  if (t.shape === 'line') {
    const width = Math.max(0, Number.isFinite(t.width) ? t.width! : radius * 0.4);
    return forward >= -br && forward <= radius + br && Math.abs(side) <= width * 0.5 + br;
  }

  const angle = Math.min(Math.PI * 2, Math.max(0, Number.isFinite(t.angle) ? t.angle! : Math.PI / 3));
  const dist = Math.hypot(dx, dz);
  if (dist <= br) return true;
  if (dist > radius + br) return false;
  const targetYaw = Math.atan2(dx, dz);
  let delta = targetYaw - yaw;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  // Bán kính thân mở rộng góc ở khoảng cách hiện tại.
  const angularPad = Math.asin(Math.min(1, br / Math.max(dist, br)));
  return Math.abs(delta) <= angle * 0.5 + angularPad;
}
