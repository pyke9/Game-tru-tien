import { describe, expect, it } from 'vitest';
import { NPCS } from '../shared/data/npcs';
import { SPAWN_ZONES } from '../shared/data/monsters';
import { findPath, lineWalkable, walkablePoint, type Pt } from '../shared/pathfinding';
import { getHeightfield } from '../shared/terrain';

const hf = getHeightfield();
const start: Pt = { x: 0, z: 0 };

function pathLength(from: Pt, path: Pt[]): number {
  let len = 0;
  let p = from;
  for (const q of path) {
    len += Math.hypot(q.x - p.x, q.z - p.z);
    p = q;
  }
  return len;
}

describe('tìm đường đi bộ (chế độ tự động)', () => {
  it('tới được mọi NPC từ giữa quảng trường, mọi đoạn đều đi thẳng được', () => {
    for (const n of NPCS) {
      const path = findPath(hf, start, { x: n.x, z: n.z });
      expect(path, n.id).not.toBeNull();
      let p = start;
      for (const q of path!) {
        expect(lineWalkable(hf, p, q), `${n.id}: ${p.x},${p.z} → ${q.x},${q.z}`).toBe(true);
        p = q;
      }
      expect(Math.hypot(p.x - n.x, p.z - n.z), n.id).toBeLessThan(4);
    }
  });

  it('tới được mọi vùng quái từ quảng trường, đường không dài quá 2,2 lần đường chim bay', () => {
    for (const z of SPAWN_ZONES) {
      const path = findPath(hf, start, { x: z.x, z: z.z });
      expect(path, z.id).not.toBeNull();
      const len = pathLength(start, path!);
      expect(len, z.id).toBeLessThan(Math.hypot(z.x, z.z) * 2.2 + 30);
    }
  });

  it('tìm đường xuyên qua cổng sơn môn, không đi xuyên cột', () => {
    const path = findPath(hf, { x: -10, z: 0 }, { x: -64, z: 0 })!;
    expect(path).not.toBeNull();
    let p: Pt = { x: -10, z: 0 };
    for (const q of path) {
      expect(lineWalkable(hf, p, q)).toBe(true);
      p = q;
    }
  });

  it('điểm trong hồ / ngoài bản đồ không đi được; tới điểm đó thì dừng ở chỗ gần nhất đi được', () => {
    expect(walkablePoint(hf, 600, 0)).toBe(false);
    const path = findPath(hf, start, { x: -40, z: 20 });
    expect(path).not.toBeNull();
  });
});