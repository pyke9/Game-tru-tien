import type { Heightfield } from '../terrain';
import { episodes } from '../journey';
import { CAVE_ARCH, LANDING } from './buildings';
import { CAVE_SPUR, TRAILS } from './trails';

/** Mốc dẫn đường bằng cảnh vật: cột đèn có dải lụa đỏ dọc đường từ cổng tây tới cửa động, và chuỗi đốm linh khí trên cao. */
export interface Post {
  x: number;
  z: number;
  /** Hướng đường tại cột (rad), để dải lụa chỉ về phía trước. */
  yaw: number;
}

const CAVE = episodes.seal[2];
export const POST_RADIUS = 0.35;
const POST_GAP = 13;

/** Tim đường từ cổng tây, theo đường Thảo Nguyên tới chỗ rẽ rồi vào cửa động. */
export function cavePath(): [number, number][] {
  const main = TRAILS.find((t) => t.id === 'trail_thao_nguyen')!.pts;
  return [main[0], main[1], ...CAVE_SPUR.pts];
}

/** Hai trụ ngọc đứng hai bên cửa động. */
export const CAVE_PILLARS = [-1, 1].map((s) => ({ x: CAVE.x - 3.2, z: CAVE.z + s * 5 }));
export const CAVE_PILLAR = { radius: 0.7, height: 8 } as const;

let posts: Post[] | null = null;
export function cavePosts(): Post[] {
  if (posts) return posts;
  const pts = cavePath();
  const busy = Object.values(episodes).map((e) => e[2]);
  const clear = (x: number, z: number) => Math.min(...busy.map((b) => Math.hypot(b.x - x, b.z - z)), Math.hypot(CAVE_ARCH.x - x, CAVE_ARCH.z - z) - 2);
  const out: Post[] = [];
  let next = 9;
  let gone = 0;
  let side = 1;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [dx, dz] = [pts[i][0] - ax, pts[i][1] - az];
    const len = Math.hypot(dx, dz);
    for (; next < gone + len; next += POST_GAP) {
      const t = (next - gone) / len;
      const spots = [3.7, -3.7, 6, -6].map((d) => d * side).map((d) => ({ x: ax + dx * t + (dz / len) * d, z: az + dz * t - (dx / len) * d, yaw: Math.atan2(dx, dz) }));
      // Đổi bên hoặc lùi xa đường khi bên này chắn chỗ diễn ra nhiệm vụ.
      const spot = spots.find((p) => clear(p.x, p.z) > 3.5);
      side = -side;
      if (spot) out.push(spot);
    }
    gone += len;
  }
  return (posts = out);
}

/** Đốm linh khí của tuyến bay: từ quảng trường lên đài đáp, rồi chúc xuống hang có rương. `up` là độ cao trên mặt đất (m). */
export interface Wisp {
  x: number;
  y: number;
  z: number;
  leg: 'out' | 'secret' | 'back';
}
const LEGS: readonly { leg: Wisp['leg']; n: number; pts: readonly (readonly [number, number, number])[] }[] = [
  { leg: 'out', n: 9, pts: [[-14, 24, 9], [-46, 88, 20], [-62, 150, 22], [LANDING.x, LANDING.z, 9]] },
  { leg: 'secret', n: 6, pts: [[LANDING.x - 12, LANDING.z - 1, 9], [-120, 192, 14], [-164, 181, 7]] },
  // Đường về không qua đài đáp: từ hang bay thẳng về cổng tây.
  { leg: 'back', n: 8, pts: [[-158, 168, 10], [-104, 96, 22], [-52, 26, 14]] },
];

const wisps = new WeakMap<Heightfield, Wisp[]>();
export function skyRoute(hf: Heightfield): Wisp[] {
  let list = wisps.get(hf);
  if (list) return list;
  list = [];
  for (const { leg, n, pts } of LEGS) {
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const total = seg.reduce((a, b) => a + b, 0);
    for (let k = 0; k < n; k++) {
      let left = (total * k) / (n - 1);
      let i = 0;
      while (i < seg.length - 1 && left > seg[i]) left -= seg[i++];
      const t = Math.min(1, left / seg[i]);
      const [x, z, up] = [0, 1, 2].map((a) => pts[i][a] + (pts[i + 1][a] - pts[i][a]) * t);
      list.push({ x, z, y: hf.heightAt(x, z) + up, leg });
    }
  }
  wisps.set(hf, list);
  return list;
}
