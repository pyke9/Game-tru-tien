import type { Heightfield } from '../terrain';

/**
 * Bộ kiến trúc lắp ghép: công trình là danh sách mảnh, client dựng hình (`world/buildings.ts`) và `structures.ts` dựng
 * va chạm từ cùng danh sách này, nên lối đi nhìn thấy luôn là lối đi được.
 * Tọa độ mảnh tính theo công trình (x ngang, z dọc, mặt trước là +z), y tính từ `baseY`.
 */
export type Part =
  | { kind: 'column'; x: number; z: number; y: number; h: number; r: number }
  | { kind: 'slab'; x: number; z: number; w: number; d: number; top: number; bottom: number }
  | { kind: 'stairs'; x: number; z: number; w: number; top: number; steps: number }
  /** Lan can dọc theo trục x cục bộ, `turn` = 1 thì dọc theo trục z. */
  | { kind: 'rail'; x: number; z: number; y: number; w: number; turn: 0 | 1 }
  | { kind: 'beam'; x: number; z: number; y: number; w: number; d: number }
  | { kind: 'roof'; x: number; z: number; y: number; w: number; d: number; h: number }
  | { kind: 'lantern'; x: number; z: number; y: number };

export interface Building {
  id: string;
  name: string;
  x: number;
  z: number;
  rot: number;
  roofColor: number;
  baseY: number;
  parts: Part[];
}

export const STAIR_RISE = 0.4;
export const STAIR_RUN = 0.6;
export const RAIL_HEIGHT = 1;

/** Cổng lầu trên đường rẽ vào cửa động: đi xuyên bên dưới, hai tầng mái cao để thấy từ xa. */
export const CAVE_ARCH = { x: -96, z: -7.2, rot: Math.atan2(7, 16.5) } as const;
/** Đài đáp phi kiếm trên đồi bắc. */
export const LANDING = { x: -68, z: 198, rot: 0 } as const;

export function toWorldXZ(b: { x: number; z: number; rot: number }, lx: number, lz: number): { x: number; z: number } {
  const [c, s] = [Math.cos(b.rot), Math.sin(b.rot)];
  return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
}

function groundRange(hf: Heightfield, b: { x: number; z: number; rot: number }, hw: number, hd: number): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) {
    const p = toWorldXZ(b, (i / 4) * hw, (k / 4) * hd);
    const y = hf.heightAt(p.x, p.z);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return [lo, hi];
}

function caveArch(hf: Heightfield): Building {
  const [lo, hi] = groundRange(hf, CAVE_ARCH, 3.6, 1.6);
  const parts: Part[] = [];
  const foot = lo - hi - 0.6;
  for (const x of [-3.2, 3.2]) {
    for (const z of [-1.2, 1.2]) parts.push({ kind: 'column', x, z, y: foot, h: 6 - foot, r: 0.34 });
    parts.push({ kind: 'lantern', x: x * 0.62, z: 1.5, y: 4.9 }, { kind: 'lantern', x: x * 0.62, z: -1.5, y: 4.9 });
  }
  for (const z of [-1.2, 1.2]) parts.push({ kind: 'beam', x: 0, z, y: 5.7, w: 7.6, d: 0.34 });
  parts.push({ kind: 'roof', x: 0, z: 0, y: 6.1, w: 10, d: 5.2, h: 1.7 });
  for (const x of [-1.6, 1.6]) parts.push({ kind: 'column', x, z: 0, y: 7, h: 2.6, r: 0.22 });
  parts.push({ kind: 'beam', x: 0, z: 0, y: 9.5, w: 4.2, d: 0.3 }, { kind: 'roof', x: 0, z: 0, y: 9.8, w: 6, d: 3.6, h: 1.9 });
  return { ...CAVE_ARCH, id: 'cong_lau', name: 'Cổng lầu cửa động', roofColor: 0x274a52, baseY: hi, parts };
}

function landing(hf: Heightfield): Building {
  const half = 5;
  const [lo, hi] = groundRange(hf, LANDING, half, half);
  const top = 0.9;
  const parts: Part[] = [{ kind: 'slab', x: 0, z: 0, w: half * 2, d: half * 2, top, bottom: lo - hi - 1 }];
  // Cầu thang xuống tới đất thật ở chân thang, không để lơ lửng.
  let steps = 1;
  for (; steps < 14; steps++) {
    const p = toWorldXZ(LANDING, 0, half + steps * STAIR_RUN);
    if (hi + top - steps * STAIR_RISE <= hf.heightAt(p.x, p.z) + STAIR_RISE) break;
  }
  parts.push({ kind: 'stairs', x: 0, z: half, w: 3.2, top, steps });
  // Lan can ba mặt; phía trước chừa lối thang.
  parts.push(
    { kind: 'rail', x: 0, z: -half + 0.15, y: top, w: half * 2, turn: 0 },
    { kind: 'rail', x: half - 0.15, z: 0, y: top, w: half * 2, turn: 1 },
    { kind: 'rail', x: -half + 0.15, z: 0, y: top, w: half * 2, turn: 1 },
  );
  for (const s of [-1, 1]) {
    parts.push({ kind: 'rail', x: s * (half + 1.6) / 2, z: half - 0.15, y: top, w: half - 1.6, turn: 0 });
    parts.push({ kind: 'column', x: s * 2.2, z: -3.4, y: top, h: 3.2, r: 0.22 }, { kind: 'lantern', x: s * 2.2, z: -2.7, y: top + 2.5 });
  }
  parts.push({ kind: 'beam', x: 0, z: -3.4, y: top + 3.2, w: 5, d: 0.3 }, { kind: 'roof', x: 0, z: -3.4, y: top + 3.5, w: 6.6, d: 3, h: 1.5 });
  return { ...LANDING, id: 'dai_dap', name: 'Đài đáp Vọng Vân', roofColor: 0x5a3d2c, baseY: hi, parts };
}

const cache = new WeakMap<Heightfield, Building[]>();
export function buildings(hf: Heightfield): Building[] {
  let list = cache.get(hf);
  if (!list) cache.set(hf, (list = [caveArch(hf), landing(hf)]));
  return list;
}
