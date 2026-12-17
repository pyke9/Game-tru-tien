import { MAX_WALK_SLOPE, WATER_LEVEL, WORLD_SIZE } from './constants';
import { groundHeight } from './movement';
import { resolveCollisions } from './structures';
import type { Heightfield } from './terrain';

/**
 * Tìm đường đi bộ (A* trên lưới 2 m) cho chế độ tự động.
 * Tránh nước, vách dốc không leo được và công trình có va chạm (xem shared/structures.ts).
 * Hàm thuần: cùng đầu vào cho cùng kết quả, dùng được ở client lẫn kiểm thử.
 */

export interface Pt {
  x: number;
  z: number;
}

const CELL = 2;
const LIMIT = WORLD_SIZE / 2 - 6;
/** Độ dốc cho phép giữa hai điểm kề nhau; chặt hơn MAX_WALK_SLOPE để chừa lề an toàn. */
const SLOPE_OK = MAX_WALK_SLOPE * 0.7;
/** Lề an toàn quanh vật cản (cơ thể bán kính 0.35). */
const PAD = 0.6;
/** Các công trình có va chạm đều nằm trong bán kính này quanh gốc tọa độ. */
const STRUCTURE_RADIUS = 110;

/** Điểm (x, z) đi bộ được: trên cạn, trong bản đồ, không dính vật cản (kể cả lề). */
export function walkablePoint(hf: Heightfield, x: number, z: number): boolean {
  if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return false;
  if (hf.heightAt(x, z) < WATER_LEVEL + 0.15) return false;
  if (x * x + z * z > STRUCTURE_RADIUS * STRUCTURE_RADIUS) return true;
  const probes: [number, number][] = [
    [0, 0],
    [PAD, 0],
    [-PAD, 0],
    [0, PAD],
    [0, -PAD],
  ];
  for (const [dx, dz] of probes) {
    const px = x + dx;
    const pz = z + dz;
    const r = resolveCollisions(hf, px, pz, groundHeight(hf, px, pz));
    if (Math.abs(r.x - px) > 0.02 || Math.abs(r.z - pz) > 0.02) return false;
  }
  return true;
}

/** Đi thẳng từ a tới b được không (mọi điểm giữa đều đi bộ được và không có vách dốc). */
export function lineWalkable(hf: Heightfield, a: Pt, b: Pt): boolean {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(dist / 1));
  let px = a.x;
  let pz = a.z;
  let ph = hf.heightAt(px, pz);
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const z = a.z + ((b.z - a.z) * i) / n;
    if (!walkablePoint(hf, x, z)) return false;
    const h = hf.heightAt(x, z);
    const step = Math.hypot(x - px, z - pz);
    if (step > 1e-6 && Math.abs(h - ph) / step > SLOPE_OK) return false;
    px = x;
    pz = z;
    ph = h;
  }
  return true;
}

class MinHeap {
  private f: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.v.length;
  }
  push(value: number, priority: number): void {
    let i = this.v.length;
    this.v.push(value);
    this.f.push(priority);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p] <= this.f[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.v[0];
    const lastV = this.v.pop()!;
    const lastF = this.f.pop()!;
    if (this.v.length > 0) {
      this.v[0] = lastV;
      this.f[0] = lastF;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.v.length && this.f[l] < this.f[m]) m = l;
        if (r < this.v.length && this.f[r] < this.f[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
    [this.f[a], this.f[b]] = [this.f[b], this.f[a]];
  }
}

function search(hf: Heightfield, from: Pt, to: Pt, margin: number): Pt[] | null {
  const lo = (v: number) => Math.max(-LIMIT, v);
  const hi = (v: number) => Math.min(LIMIT, v);
  const x0 = Math.floor(lo(Math.min(from.x, to.x) - margin) / CELL) * CELL;
  const z0 = Math.floor(lo(Math.min(from.z, to.z) - margin) / CELL) * CELL;
  const x1 = hi(Math.max(from.x, to.x) + margin);
  const z1 = hi(Math.max(from.z, to.z) + margin);
  const W = Math.ceil((x1 - x0) / CELL) + 1;
  const H = Math.ceil((z1 - z0) / CELL) + 1;
  const cellX = (cx: number) => x0 + cx * CELL;
  const cellZ = (cz: number) => z0 + cz * CELL;

  // 0 chưa biết, 1 đi được, 2 bị chặn
  const walk = new Uint8Array(W * H);
  const ok = (cx: number, cz: number): boolean => {
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) return false;
    const i = cz * W + cx;
    if (walk[i] === 0) walk[i] = walkablePoint(hf, cellX(cx), cellZ(cz)) ? 1 : 2;
    return walk[i] === 1;
  };
  const nearest = (p: Pt): [number, number] | null => {
    const cx = Math.round((p.x - x0) / CELL);
    const cz = Math.round((p.z - z0) / CELL);
    for (let r = 0; r <= 10; r++) {
      let best: [number, number] | null = null;
      let bd = Infinity;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (!ok(cx + dx, cz + dz)) continue;
          const d = Math.hypot(cellX(cx + dx) - p.x, cellZ(cz + dz) - p.z);
          if (d < bd) [best, bd] = [[cx + dx, cz + dz], d];
        }
      }
      if (best) return best;
    }
    return null;
  };

  const s = nearest(from);
  const g = nearest(to);
  if (!s || !g) return null;
  const start = s[1] * W + s[0];
  const goal = g[1] * W + g[0];

  const gScore = new Float32Array(W * H).fill(Infinity);
  const parent = new Int32Array(W * H).fill(-1);
  const closed = new Uint8Array(W * H);
  const heap = new MinHeap();
  const heur = (i: number) => {
    const dx = Math.abs((i % W) - g[0]);
    const dz = Math.abs(Math.floor(i / W) - g[1]);
    return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * CELL;
  };
  gScore[start] = 0;
  heap.push(start, heur(start));
  const DIRS: [number, number][] = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];
  let found = false;
  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) {
      found = true;
      break;
    }
    const cx = cur % W;
    const cz = Math.floor(cur / W);
    const ch = hf.heightAt(cellX(cx), cellZ(cz));
    for (const [dx, dz] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!ok(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (!ok(cx + dx, cz) || !ok(cx, cz + dz))) continue; // không cắt góc
      const ni = nz * W + nx;
      if (closed[ni]) continue;
      const dist = Math.hypot(dx, dz) * CELL;
      const dh = hf.heightAt(cellX(nx), cellZ(nz)) - ch;
      if (Math.abs(dh) / dist > SLOPE_OK) continue;
      const ng = gScore[cur] + dist + Math.abs(dh) * 0.6;
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        parent[ni] = cur;
        heap.push(ni, ng + heur(ni));
      }
    }
  }
  if (!found) return null;

  const cells: Pt[] = [];
  for (let i = goal; i !== -1; i = parent[i]) cells.push({ x: cellX(i % W), z: cellZ(Math.floor(i / W)) });
  cells.reverse();
  return cells;
}

/**
 * Đường đi bộ từ `from` tới `to`: danh sách điểm cần đi qua (không gồm điểm xuất phát), hoặc null nếu không có đường
 * (bị hồ, vách núi chặn). Điểm cuối là `to` nếu đi được, nếu không là điểm đi được gần nhất.
 */
export function findPath(hf: Heightfield, from: Pt, to: Pt): Pt[] | null {
  for (const margin of [60, 240]) {
    const cells = search(hf, from, to, margin);
    if (!cells) continue;
    const end = walkablePoint(hf, to.x, to.z) ? { x: to.x, z: to.z } : cells[cells.length - 1];
    const pts = [{ x: from.x, z: from.z }, ...cells.slice(1), end];
    // Kéo thẳng đường: bỏ các điểm giữa nếu đi thẳng được.
    const out: Pt[] = [];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !lineWalkable(hf, pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }
  return null;
}