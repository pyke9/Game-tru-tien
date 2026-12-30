/**
 * Trail_Network: đường mòn nối quảng trường với lối vào từng vùng quái.
 * Năm đường hiện có giữ nguyên tọa độ; khi spec lối chơi bổ sung Zone thì thêm đường tới lối vào Zone đó
 * (vạch một lần bằng `server/tools/planTrails.ts`, ghi tay kết quả vào đây).
 * Dữ liệu cố định trong mã nên client và server không phải tìm đường lúc khởi động.
 */

export interface Trail {
  id: string;
  /** Vùng quái mà đường này dẫn tới (null nếu là đường phụ). */
  zoneId: string | null;
  /** Bề rộng mặt đường (mét), trong khoảng 3..5. */
  width: number;
  pts: [number, number][];
}

/** Bề rộng dải viền chuyển dần từ mặt đường sang cỏ (mét). */
export const TRAIL_EDGE = 1.5;

/** Đường rẽ từ đường Thảo Nguyên vào cửa động. Thêm sau khi cây đã rải nên không được tham gia rải cây (xem vegetationLayout). */
export const CAVE_SPUR: Trail = { id: 'trail_cua_dong', zoneId: null, width: 3.4, pts: [[-92, 2.5], [-99, -14], [-104.5, -31]] };

export const TRAILS: readonly Trail[] = [
  { id: 'trail_thao_nguyen', zoneId: 'thao_nguyen_lang', width: 4.8, pts: [[-30, 0], [-70, 4], [-130, 0]] },
  { id: 'trail_moc_linh', zoneId: 'moc_linh_lam', width: 4.2, pts: [[-130, 0], [-175, -40], [-173, -100]] },
  { id: 'trail_thach_coc', zoneId: 'thach_coc', width: 3.8, pts: [[-130, 0], [-180, 30], [-222, 60]] },
  { id: 'trail_hac_phong', zoneId: 'hac_phong_coc', width: 3.6, pts: [[-175, -40], [-215, -95], [-234, -135]] },
  { id: 'trail_rung_truc', zoneId: 'rung_truc_dong', width: 4.4, pts: [[-24, 18], [-45, 45], [-64, 64]] },
  { id: 'trail_doi_bac', zoneId: 'doi_bac', width: 4.0, pts: [[-64, 64], [-40, 95], [-28, 106]] },
  { id: 'trail_bac', zoneId: null, width: 3.2, pts: [[0, -30], [0, -64]] },
  CAVE_SPUR,
];

/** Khoảng cách từ (x, z) tới đoạn thẳng a-b. */
function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** 0 = không phải đường, 1 = giữa mặt đường. Từ mép đường trở ra chuyển dần trong `TRAIL_EDGE` mét. */
export function trailMask(x: number, z: number, trails: readonly Trail[] = TRAILS): number {
  let best = 0;
  for (const trail of trails) {
    const half = trail.width / 2;
    const outer = half + TRAIL_EDGE;
    for (let i = 0; i < trail.pts.length - 1; i++) {
      const a = trail.pts[i];
      const b = trail.pts[i + 1];
      if (x < Math.min(a[0], b[0]) - outer || x > Math.max(a[0], b[0]) + outer) continue;
      if (z < Math.min(a[1], b[1]) - outer || z > Math.max(a[1], b[1]) + outer) continue;
      const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
      if (d >= outer) continue;
      const m = d <= half ? 1 : 1 - (d - half) / TRAIL_EDGE;
      if (m > best) {
        best = m;
        if (best >= 1) return 1;
      }
    }
  }
  return best;
}

/** Điểm gần nhất trên mạng đường và khoảng cách tới (x, z). */
export function nearestTrailPoint(x: number, z: number): { x: number; z: number; d: number } {
  let bx = x;
  let bz = z;
  let bd = Infinity;
  for (const trail of TRAILS) {
    for (let i = 0; i < trail.pts.length - 1; i++) {
      const a = trail.pts[i];
      const b = trail.pts[i + 1];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len2 = dx * dx + dz * dz;
      const s = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2));
      const px = a[0] + s * dx;
      const pz = a[1] + s * dz;
      const d = Math.hypot(x - px, z - pz);
      if (d < bd) {
        bd = d;
        bx = px;
        bz = pz;
      }
    }
  }
  return { x: bx, z: bz, d: bd };
}

/** Đường dẫn tới một vùng quái: theo `zoneId`, hoặc đường có đầu mút nằm trong vùng (vùng lồng nhau). */
export function trailForZone(zoneId: string, zones?: readonly { id: string; x: number; z: number; radius: number }[]): Trail | undefined {
  const direct = TRAILS.find((t) => t.zoneId === zoneId);
  if (direct) return direct;
  const zone = zones?.find((z) => z.id === zoneId);
  if (!zone) return undefined;
  let best: Trail | undefined;
  let bd = Infinity;
  for (const t of TRAILS) {
    const end = t.pts[t.pts.length - 1];
    const d = Math.hypot(end[0] - zone.x, end[1] - zone.z);
    if (d <= zone.radius && d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}
