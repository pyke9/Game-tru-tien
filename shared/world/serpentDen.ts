/** Cảnh Khe Lôi Xà và ổ Xà Vương. Chỉ để dựng hình: không có va chạm, không đổi vị trí quái. */
export interface DenSpot { x: number; z: number; r: number }

/** Nền đất cháy sém vì sét, cỏ không mọc. */
export const SCORCHED: readonly DenSpot[] = [
  { x: -282, z: 18, r: 5.2 }, { x: -289.5, z: 12.5, r: 2.8 }, { x: -274.5, z: 24, r: 3 }, { x: -277, z: 9.5, r: 2.4 },
  { x: -318, z: 20, r: 8.5 }, { x: -307.5, z: 21, r: 2.6 }, { x: -299, z: 19.5, r: 2.1 },
];

/** 1 giữa vết cháy, giảm về 0 ở mép; mép lượn sóng cho tự nhiên. */
export function scorch(x: number, z: number): number {
  let best = 0;
  for (const s of SCORCHED) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    if (d > s.r * 1.3) continue;
    const a = Math.atan2(dx, dz), edge = s.r * (1 + 0.14 * Math.sin(a * 3 + s.x) + 0.09 * Math.sin(a * 7 + s.z));
    best = Math.max(best, Math.min(1, Math.max(0, (edge - d) / 1.6)));
  }
  return best;
}

/** Vệt trườn dẫn từ đường mòn Thạch Cốc sang Khe Lôi Xà (T6). Chỉ là dấu trên đất: không va chạm, không gây sát thương. */
const TRACK: readonly (readonly [number, number])[] = [[-196, 41], [-212, 33], [-230, 27], [-250, 22], [-271, 19]];
export interface SlitherMark { x: number; z: number; /** Hướng bò, về phía ổ rắn. */ yaw: number; len: number; /** Có xác rắn lột nằm cạnh. */ skin: boolean }

/** Dấu càng gần ổ càng dày, để người lần theo biết mình đi đúng chiều. */
export const SLITHER: readonly SlitherMark[] = (() => {
  const legs = TRACK.slice(1).map((b, i) => ({ a: TRACK[i], b, d: Math.hypot(b[0] - TRACK[i][0], b[1] - TRACK[i][1]) }));
  const total = legs.reduce((s, l) => s + l.d, 0), out: SlitherMark[] = [];
  for (let s = 5; s < total; s += 12.5 - 6 * (s / total)) {
    let left = s, i = 0;
    while (left > legs[i].d) left -= legs[i++].d;
    const { a, b, d } = legs[i], t = left / d;
    out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), len: 5.4, skin: out.length % 3 === 1 });
  }
  return out;
})();

/** Điểm thứ `t` (0 đến 1) trên đường giữa của một vệt, uốn theo thân rắn. */
export function slitherPoint(m: SlitherMark, t: number): { x: number; z: number } {
  const along = (t - 0.5) * m.len, side = 0.62 * Math.sin(t * Math.PI * 3) * (0.55 + 0.45 * Math.sin(t * Math.PI));
  return { x: m.x + Math.sin(m.yaw) * along + Math.cos(m.yaw) * side, z: m.z + Math.cos(m.yaw) * along - Math.sin(m.yaw) * side };
}

/** 1 ở chỗ cỏ bị thân rắn đè rạp. */
export function slitherBare(x: number, z: number): number {
  let best = 0;
  for (const m of SLITHER) {
    if (Math.abs(x - m.x) > 5 || Math.abs(z - m.z) > 5) continue;
    for (let i = 0; i <= 18; i++) {
      const p = slitherPoint(m, i / 18);
      best = Math.max(best, 1 - (Math.hypot(x - p.x, z - p.z) - 0.7) / 0.6);
    }
  }
  return Math.min(1, Math.max(0, best));
}
