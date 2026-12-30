import { WATER_LEVEL } from '../constants';
import { WATERFALLS } from '../data/waterfalls';
import { mulberry32 } from '../rng';
import type { Heightfield } from '../terrain';

/** Cảnh đặt tay từ cổng tây tới cửa động, và đá ven thác Hồ An. Client dựng hình, `structures.ts` lấy va chạm từ cùng danh sách. */

export interface CliffSpot {
  x: number;
  z: number;
  rot: number;
  scale: number;
}

/** Cổ thụ ngay trước khúc cua, đứng phía nam đường và ngả tán về lối đi. `lean` là hướng tán ngả (rad, 0 = +x, π/2 = +z). */
export const OLD_TREE = { x: -82, z: 9, scale: 1.45, lean: -Math.PI / 2 - 0.15, trunk: 0.95 } as const;

/** Vách đá xếp lớp trên sườn dốc bên phải lối vào động. */
export const CLIFFS: readonly CliffSpot[] = [
  { x: -89.6, z: -13.6, rot: 0.4, scale: 1.4 },
  { x: -91.8, z: -17.2, rot: 1.3, scale: 2.1 },
  { x: -92.6, z: -21.4, rot: 3.6, scale: 1.7 },
  { x: -94.2, z: -25, rot: 2.5, scale: 2.4 },
  { x: -94.8, z: -29.6, rot: 5.1, scale: 1.8 },
  { x: -96.4, z: -33.4, rot: 0.9, scale: 2.6 },
  { x: -97.4, z: -38, rot: 4.2, scale: 1.7 },
  { x: -99.4, z: -41.6, rot: 1.9, scale: 2.2 },
];
/** Khối đá phủ quanh tâm trong bán kính này nhân với `scale`. */
export const CLIFF_RADIUS = 1.25;
export const CLIFF_HEIGHT = 2.1;

export interface ShoreRock {
  x: number;
  y: number;
  z: number;
  rot: number;
  scale: number;
}

const shoreCache = new WeakMap<Heightfield, ShoreRock[]>();
/**
 * Đá thấp ở bờ hồ dưới thác Hồ An: chỉ đặt nơi mặt đất sát mực nước, viên nào cũng thấp hơn mức cần va chạm (1,2 m).
 * Chừa dòng nước đổ để thác không xuyên qua đá.
 */
export function shoreRocks(hf: Heightfield): ShoreRock[] {
  let out = shoreCache.get(hf);
  if (out) return out;
  out = [];
  const fall = WATERFALLS[0];
  const r = mulberry32(0x5403e);
  for (let i = 0; i < 6000 && out.length < 90; i++) {
    const a = r() * Math.PI * 2;
    const d = 2 + Math.sqrt(r()) * 46;
    const x = fall.bottom.x + Math.cos(a) * d;
    const z = fall.bottom.z + Math.sin(a) * d;
    const y = hf.heightAt(x, z);
    if (y < WATER_LEVEL - 0.45 || y > WATER_LEVEL + 0.55) continue;
    const scale = 0.3 + r() * r() * 0.62;
    if (distToFall(x, z) < fall.width * 0.55 + scale) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.scale + scale) * 0.9)) continue;
    out.push({ x, y, z, rot: r() * 6.283, scale });
  }
  shoreCache.set(hf, out);
  return out;

  function distToFall(x: number, z: number): number {
    const [dx, dz] = [fall.bottom.x - fall.top.x, fall.bottom.z - fall.top.z];
    const t = Math.max(0, Math.min(1, ((x - fall.top.x) * dx + (z - fall.top.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(fall.top.x + dx * t - x, fall.top.z + dz * t - z);
  }
}
