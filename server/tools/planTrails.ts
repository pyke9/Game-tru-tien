import { SPAWN_ZONES } from '../../shared/data/monsters';
import { findPath, type Pt } from '../../shared/pathfinding';
import { getHeightfield } from '../../shared/terrain';
import { nearestTrailPoint } from '../../shared/world/trails';

/**
 * Công cụ chạy một lần: vạch đường mòn từ mạng đường hiện có tới lối vào từng vùng quái.
 * Chạy `npx tsx server/tools/planTrails.ts` rồi chép tay kết quả vào `shared/world/trails.ts`.
 * Không chạy lúc khởi động server hay client.
 */

const round = (v: number) => Math.round(v * 10) / 10;

/** Giản lược polyline: bỏ điểm gần như thẳng hàng, sai số `tol` mét. */
function simplify(pts: Pt[], tol: number): [number, number][] {
  const out: Pt[] = [pts[0]];
  let anchor = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const n = pts[i + 1];
    const ax = n.x - anchor.x;
    const az = n.z - anchor.z;
    const len = Math.hypot(ax, az) || 1;
    const d = Math.abs((p.x - anchor.x) * az - (p.z - anchor.z) * ax) / len;
    if (d > tol) {
      out.push(p);
      anchor = p;
    }
  }
  out.push(pts[pts.length - 1]);
  // Bỏ điểm trùng nhau liên tiếp.
  const dedup: [number, number][] = [];
  let lx = NaN;
  let lz = NaN;
  for (const p of out) {
    const x = round(p.x);
    const z = round(p.z);
    if (x === lx && z === lz) continue;
    dedup.push([x, z]);
    lx = x;
    lz = z;
  }
  return dedup;
}

const hf = getHeightfield();
console.log('// Kết quả vạch đường — chép dòng cần dùng vào TRAILS trong shared/world/trails.ts\n');
for (const zone of SPAWN_ZONES) {
  // Điểm vào vùng: mép gần quảng trường nhất của vùng sinh quái.
  const d = Math.hypot(zone.x, zone.z) || 1;
  const entry: Pt = { x: zone.x - (zone.x / d) * zone.radius, z: zone.z - (zone.z / d) * zone.radius };
  const near = nearestTrailPoint(entry.x, entry.z);
  if (near.d <= 2) {
    console.log(`// ${zone.id}: lối vào đã nằm sát mạng đường (${near.d.toFixed(1)} m) — không cần đường mới`);
    continue;
  }
  // Nối từ điểm gần nhất trên mạng đường tới lối vào vùng.
  const from: Pt = { x: round(near.x), z: round(near.z) };
  const path = findPath(hf, from, entry);
  if (!path) {
    console.log(`// ${zone.id}: KHÔNG tìm được đường từ (${from.x}, ${from.z}) tới (${round(entry.x)}, ${round(entry.z)})`);
    continue;
  }
  const pts = simplify([from, ...path], 2.5);
  console.log(`// ${zone.id}: cách mạng đường ${near.d.toFixed(1)} m, ${path.length} điểm thô`);
  console.log(`{ id: 'trail_${zone.id}', zoneId: '${zone.id}', width: 4.0, pts: ${JSON.stringify(pts)} },\n`);
}
