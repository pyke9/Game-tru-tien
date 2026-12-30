import { PLAZA_RADIUS, SPAWN_PLATEAU_HEIGHT, STEP_UP } from './constants';
import { SECTS } from './data/sects';
import type { Heightfield } from './terrain';
import { ALTAR_PILLAR, altarPillars, nearAltar } from './world/altar';
import { RAIL_HEIGHT, STAIR_RISE, STAIR_RUN, buildings, toWorldXZ } from './world/buildings';
import { CAVE_PILLAR, CAVE_PILLARS, POST_RADIUS, cavePosts } from './world/routes';
import { CLIFFS, CLIFF_HEIGHT, CLIFF_RADIUS, OLD_TREE } from './world/scenery';
import { ROCK_COLLIDE_HEIGHT, computeRockSpots, rockColliderRadius, type RockSpot } from './world/rockLayout';

/**
 * Bố cục công trình quanh sơn môn và khối va chạm của chúng, dùng chung server / client.
 * Client dựng hình theo đúng các vị trí ở đây (world/architecture.ts); server và client cùng tính va chạm
 * trong stepMovement, nên dự đoán phía client khớp với server.
 *
 * Mỗi khối là một hình 2D (tròn hoặc chữ nhật xoay) kéo dài theo chiều đứng từ `bottom` tới `top`:
 * - Khối thường chặn đường đi ngang khi cơ thể (cao BODY_HEIGHT) chồng lên khoảng đứng đó.
 * - Khối `floor` (nền, bậc thang) đứng lên được: nếu mặt trên không cao quá chân + STEP_UP thì thành mặt đất;
 *   cao hơn thì chặn như tường (nhảy lên được nếu đủ cao).
 */

export { PLAZA_RADIUS, ROCK_COLLIDE_HEIGHT };
export const BODY_RADIUS = 0.35;
export const BODY_HEIGHT = 1.8;

export const CAULDRON_POS = { x: 9, z: -9 } as const;
export const GATE_X = -PLAZA_RADIUS - 1.5;
export const GATE_COLUMNS_Z = [-6.5, -2.6, 2.6, 6.5] as const;
export const PAVILIONS = [
  { x: 14, z: 38, rot: 0.3, size: 5.5 },
  { x: 14, z: -38, rot: -0.3, size: 5.5 },
] as const;
export const HALL = { x: 62, z: 0, rot: -Math.PI / 2, W: 22, D: 13 } as const;

/** Cột đèn đá quanh quảng trường (chừa lối ra cổng phía -X). */
export function lanternPostPositions(): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    if (Math.cos(a) < -0.9) continue;
    out.push({ x: Math.cos(a) * (PLAZA_RADIUS - 1.6), z: Math.sin(a) * (PLAZA_RADIUS - 1.6) });
  }
  return out;
}

/** Cờ sáu môn phái ở nửa vòng phía đông: vị trí và góc xoay. */
export function bannerPlacements(): { x: number; z: number; rot: number }[] {
  return SECTS.map((_, i) => {
    const a = -Math.PI / 2.6 + (i / (SECTS.length - 1)) * (Math.PI / 1.3);
    return { x: Math.cos(a) * (PLAZA_RADIUS + 2.5), z: Math.sin(a) * (PLAZA_RADIUS + 2.5), rot: -a + Math.PI };
  });
}

export function pavilionBaseY(hf: Heightfield, x: number, z: number): number {
  return Math.min(hf.heightAt(x, z), SPAWN_PLATEAU_HEIGHT + 2) - 0.3;
}

export function hallBaseY(hf: Heightfield): number {
  return hf.heightAt(HALL.x, HALL.z) - 0.8;
}

/** Độ cao bậc thang lên chính điện (≤ STEP_UP để đi bộ lên được). */
export const APPROACH_RISE = 0.5;
/** Nửa bề rộng cầu thang theo trục z. */
export const APPROACH_HALF_WIDTH = 3;

/**
 * Cầu thang đá từ mép quảng trường (phía đông) lên thẳng nền chính điện. Mỗi bậc: tâm x, nửa bề dài hw (theo x),
 * mặt trên và đáy (chôn xuống dưới địa hình). Dựng hình và va chạm cùng dùng.
 */
export function approachSteps(hf: Heightfield): { x: number; hw: number; top: number; bottom: number }[] {
  const x0 = PLAZA_RADIUS + 0.5;
  // Dừng ở mép ngoài bậc thấp nhất trước cửa chính điện (cục bộ +z quay về phía -x thế giới),
  // thấp hơn mặt bậc đó một chút để bước tiếp lên 5 bậc của điện.
  const x1 = HALL.x - ((HALL.D + 6) / 2 + 2.4 + 0.5);
  const y0 = SPAWN_PLATEAU_HEIGHT;
  const y1 = hallBaseY(hf) + 0.1;
  const n = Math.max(1, Math.ceil((y1 - y0) / APPROACH_RISE));
  const run = (x1 - x0) / n;
  const out: { x: number; hw: number; top: number; bottom: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * run;
    const hw = run / 2 + 0.02;
    let ground = Infinity;
    for (const dx of [-hw, hw]) for (const dz of [-APPROACH_HALF_WIDTH, 0, APPROACH_HALF_WIDTH]) ground = Math.min(ground, hf.heightAt(x + dx, dz));
    out.push({ x, hw, top: y0 + ((y1 - y0) * (i + 1)) / n, bottom: ground - 0.6 });
  }
  return out;
}

// ======================= Khối va chạm =======================

export interface Collider {
  shape: 'circle' | 'box';
  x: number;
  z: number;
  /** Bán kính (hình tròn). */
  r: number;
  /** Nửa rộng theo trục x / z cục bộ (hình chữ nhật). */
  hw: number;
  hd: number;
  /** cos / sin góc xoay quanh trục Y (theo quy ước Three.js rotation.y). */
  cos: number;
  sin: number;
  bottom: number;
  top: number;
  floor: boolean;
  /** Khối mái chỉ dùng truy vấn che mưa/gió, không chặn di chuyển. */
  roof?: boolean;
  /** Bán kính bao để loại nhanh. */
  reach: number;
  /** Tên để debug. */
  tag: string;
}

function circle(tag: string, x: number, z: number, r: number, bottom: number, top: number): Collider {
  return { shape: 'circle', x, z, r, hw: 0, hd: 0, cos: 1, sin: 0, bottom, top, floor: false, reach: r, tag };
}

function box(tag: string, x: number, z: number, hw: number, hd: number, rot: number, bottom: number, top: number, floor = false, roof = false): Collider {
  return { shape: 'box', x, z, r: 0, hw, hd, cos: Math.cos(rot), sin: Math.sin(rot), bottom, top, floor, roof, reach: Math.hypot(hw, hd), tag };
}

/** Đổi tọa độ cục bộ của một nhóm (đặt tại ox, oz, xoay rot) sang tọa độ thế giới — giống Object3D.rotation.y. */
function toWorld(ox: number, oz: number, rot: number, lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: ox + lx * c + lz * s, z: oz - lx * s + lz * c };
}

function buildStructureColliders(hf: Heightfield): Collider[] {
  const y = SPAWN_PLATEAU_HEIGHT;
  const out: Collider[] = [];

  out.push(circle('đỉnh hương', CAULDRON_POS.x, CAULDRON_POS.z, 2.6, y - 1, y + 3.2));
  for (const p of lanternPostPositions()) out.push(circle('cột đèn', p.x, p.z, 0.5, y - 1, y + 3.3));
  for (const b of bannerPlacements()) out.push(circle('cột cờ', b.x, b.z, 0.2, y - 2, y + 8.2));

  // Cổng tam quan: 4 cột (lối đi giữa rộng 5,2 m), hai tượng thú
  for (const z of GATE_COLUMNS_Z) out.push(circle('cột cổng', GATE_X, z, 0.72, y - 1, y + 9));
  for (const sz of [-1, 1]) out.push(circle('tượng thú', GATE_X - 2.4, sz * 4.3, 0.75, y - 1, y + 2.8));

  // Đình: nền đứng lên được, 4 cột, lan can hai bên mỗi mặt (giữa chừa lối vào)
  for (const pv of PAVILIONS) {
    const py = pavilionBaseY(hf, pv.x, pv.z);
    const s = pv.size;
    const half = s / 2;
    out.push(box('nền đình', pv.x, pv.z, (s + 2.2) / 2, (s + 2.2) / 2, pv.rot, py - 2, py + 0.25, true));
    out.push(box('nền đình', pv.x, pv.z, (s + 1.6) / 2, (s + 1.6) / 2, pv.rot, py - 2, py + 0.6, true));
    out.push(box('mái đình', pv.x, pv.z, (s + 3.2) / 2, (s + 3.2) / 2, pv.rot, py + 4.2, py + 5.8, false, true));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = toWorld(pv.x, pv.z, pv.rot, sx * half, sz * half);
        out.push(circle('cột đình', p.x, p.z, 0.3, py, py + 4.4));
      }
    }
    for (let i = 0; i < 4; i++) {
      const sideRot = pv.rot + (i * Math.PI) / 2;
      for (const sx of [-1, 1]) {
        const p = toWorld(pv.x, pv.z, sideRot, sx * (half / 2 + 0.55), half);
        out.push(box('lan can', p.x, p.z, (half - 1.1) / 2, 0.1, sideRot, py + 0.6, py + 1.45));
      }
    }
  }

  // Chính điện: hai tầng nền, 5 bậc trước cửa, tường, 14 cột
  {
    const hy = hallBaseY(hf);
    const { W, D, rot } = HALL;
    const at = (lx: number, lz: number) => toWorld(HALL.x, HALL.z, rot, lx, lz);
    out.push(box('nền điện', HALL.x, HALL.z, (W + 6) / 2, (D + 6) / 2, rot, hy - 1, hy + 1.6, true));
    out.push(box('nền điện', HALL.x, HALL.z, (W + 4) / 2, (D + 4) / 2, rot, hy + 1.6, hy + 2.6, true));
    for (let i = 0; i < 5; i++) {
      const p = at(0, (D + 6) / 2 + 2.4 - i * 0.8);
      out.push(box('bậc điện', p.x, p.z, 3.5, 0.5, rot, hy - 1, hy + 0.52 * (i + 1), true));
    }
    out.push(box('tường điện', HALL.x, HALL.z, (W - 2) / 2, (D - 2.4) / 2, rot, hy + 2.6, hy + 8.6));
    out.push(box('mái điện', HALL.x, HALL.z, (W + 6) / 2, (D + 6) / 2, rot, hy + 8.6, hy + 13.5, false, true));
    for (let i = 0; i <= 6; i++) {
      for (const sz of [-1, 1]) {
        const p = at(-W / 2 + (i * W) / 6, (sz * D) / 2);
        out.push(circle('cột điện', p.x, p.z, 0.45, hy + 2.6, hy + 8.6));
      }
    }
  }

  // Bậc đá từ quảng trường lên chính điện (rộng 6 m theo trục z)
  for (const st of approachSteps(hf)) out.push(box('bậc đá', st.x, 0, st.hw, APPROACH_HALF_WIDTH, 0, st.bottom, st.top, true));

  for (const b of buildings(hf)) {
    const Y = b.baseY;
    for (const p of b.parts) {
      const at = toWorldXZ(b, p.x, p.z);
      if (p.kind === 'column') out.push(circle('cột', at.x, at.z, p.r, Y + p.y, Y + p.y + p.h));
      else if (p.kind === 'slab') out.push(box('nền', at.x, at.z, p.w / 2, p.d / 2, b.rot, Y + p.bottom, Y + p.top, true));
      else if (p.kind === 'roof') out.push(box('mái', at.x, at.z, p.w / 2, p.d / 2, b.rot, Y + p.y, Y + p.y + p.h, false, true));
      else if (p.kind === 'rail') out.push(box('lan can', at.x, at.z, p.w / 2, 0.1, b.rot + (p.turn * Math.PI) / 2, Y + p.y, Y + p.y + RAIL_HEIGHT));
      else if (p.kind === 'stairs') {
        for (let i = 1; i <= p.steps; i++) {
          const s = toWorldXZ(b, p.x, p.z + (i - 0.5) * STAIR_RUN);
          const top = Y + p.top - i * STAIR_RISE;
          out.push(box('bậc', s.x, s.z, p.w / 2, STAIR_RUN / 2 + 0.01, b.rot, top - 2, top, true));
        }
      }
    }
  }
  for (const p of cavePosts()) {
    const g = hf.heightAt(p.x, p.z);
    out.push(circle('cột đèn', p.x, p.z, POST_RADIUS, g - 1, g + 3.2));
  }
  for (const p of CAVE_PILLARS) {
    const g = hf.heightAt(p.x, p.z);
    out.push(circle('trụ ngọc', p.x, p.z, CAVE_PILLAR.radius, g - 1, g + CAVE_PILLAR.height));
  }
  for (const c of CLIFFS) {
    const g = hf.heightAt(c.x, c.z);
    out.push(circle('vách đá', c.x, c.z, CLIFF_RADIUS * c.scale, g - 3, g + CLIFF_HEIGHT * c.scale));
  }
  {
    const g = hf.heightAt(OLD_TREE.x, OLD_TREE.z);
    out.push(circle('cổ thụ', OLD_TREE.x, OLD_TREE.z, OLD_TREE.trunk, g - 1, g + 5));
  }
  return out;
}

/**
 * Bố cục công trình đã dựng (chỉ công trình, chưa có đá) — dùng để chặn chỗ đặt đá trang trí.
 * Trả đúng mảng sẽ nằm trong `collidersFor`, nên không có vòng import với `rockLayout.ts`.
 */
const structureCache = new WeakMap<Heightfield, Collider[]>();

export function structureColliders(hf: Heightfield): Collider[] {
  let list = structureCache.get(hf);
  if (!list) {
    list = buildStructureColliders(hf);
    structureCache.set(hf, list);
  }
  return list;
}

/** Điểm (x, z) có nằm trong hình chiếu của một công trình (nới `pad`) không. */
export function onStructure(hf: Heightfield, x: number, z: number, pad: number): boolean {
  for (const c of structureColliders(hf)) {
    if (Math.abs(x - c.x) > c.reach + pad || Math.abs(z - c.z) > c.reach + pad) continue;
    if (contains(c, x, z, pad)) return true;
  }
  return false;
}

/** Đá trang trí: một bộ dùng chung cho client dựng hình và server tạo va chạm. */
const rockCache = new WeakMap<Heightfield, RockSpot[]>();

export function decorativeRocks(hf: Heightfield): RockSpot[] {
  let list = rockCache.get(hf);
  if (!list) {
    // Chừa lề bằng bán kính cơ thể để không viên đá nào chạm tường / cột.
    list = computeRockSpots(hf, (x, z) => nearAltar(x, z) || onStructure(hf, x, z, BODY_RADIUS + 0.4));
    rockCache.set(hf, list);
  }
  return list;
}

function buildColliders(hf: Heightfield): Collider[] {
  const out = structureColliders(hf).slice();
  for (const p of altarPillars()) {
    const y = hf.heightAt(p.x, p.z);
    out.push(circle('trụ lôi đài', p.x, p.z, ALTAR_PILLAR.radius, y - 1, y + ALTAR_PILLAR.height));
  }
  // Đá trang trí cao trên 1,2 m có Collider tròn (cùng dữ liệu với client).
  for (const r of decorativeRocks(hf)) {
    if (r.height <= ROCK_COLLIDE_HEIGHT) continue;
    const y = hf.heightAt(r.x, r.z);
    out.push(circle('đá', r.x, r.z, rockColliderRadius(r), y - 0.4, y + r.height));
  }
  return out;
}

const cache = new WeakMap<Heightfield, Collider[]>();

/** Mọi khối va chạm của bản đồ (tính một lần cho mỗi heightfield). */
export function collidersFor(hf: Heightfield): Collider[] {
  let list = cache.get(hf);
  if (!list) {
    list = buildColliders(hf);
    cache.set(hf, list);
  }
  return list;
}

// ---------- Chỉ mục lưới không gian cho truy vấn va chạm (giữ đúng thứ tự danh sách gốc) ----------

const GRID_CELL = 32;
const GRID_MIN = -1024;
const GRID_DIM = 64; // phủ [-1024, 1024)
const GRID_PAD = BODY_RADIUS + 0.5;

interface ColliderIndex {
  cells: (number[] | undefined)[];
  /** Mảng tạm gom kết quả truy vấn theo thứ tự gốc, tránh cấp phát mỗi lần gọi. */
  out: Collider[];
}

const indexCache = new WeakMap<Collider[], ColliderIndex>();

function cellOf(v: number): number {
  const c = Math.floor((v - GRID_MIN) / GRID_CELL);
  return c < 0 ? 0 : c >= GRID_DIM ? GRID_DIM - 1 : c;
}

function getIndex(hf: Heightfield): ColliderIndex {
  const list = collidersFor(hf);
  let idx = indexCache.get(list);
  if (idx) return idx;
  const cells: (number[] | undefined)[] = new Array(GRID_DIM * GRID_DIM);
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const r = c.reach + GRID_PAD;
    const x0 = cellOf(c.x - r);
    const x1 = cellOf(c.x + r);
    const z0 = cellOf(c.z - r);
    const z1 = cellOf(c.z + r);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = cz * GRID_DIM + cx;
        (cells[k] ??= []).push(i);
      }
    }
  }
  idx = { cells, out: [] };
  indexCache.set(list, idx);
  return idx;
}

/**
 * Các khối có bbox (đã nới `GRID_PAD` ≥ BODY_RADIUS) chứa (x, z), theo đúng thứ tự trong `collidersFor`.
 * Chỉ đọc ngay sau khi gọi: mảng trả về được tái dùng ở lần truy vấn sau.
 */
function collidersNear(hf: Heightfield, x: number, z: number): Collider[] {
  const idx = getIndex(hf);
  const list = collidersFor(hf);
  const out = idx.out;
  out.length = 0;
  const bucket = idx.cells[cellOf(z) * GRID_DIM + cellOf(x)];
  if (bucket) for (let i = 0; i < bucket.length; i++) out.push(list[bucket[i]]);
  return out;
}

/** Điểm (x, z) nằm trong hình chiếu của khối (mở rộng thêm `pad`). */
function contains(c: Collider, x: number, z: number, pad = 0): boolean {
  const dx = x - c.x;
  const dz = z - c.z;
  if (c.shape === 'circle') return dx * dx + dz * dz < (c.r + pad) ** 2;
  // Ngược phép xoay của toWorld
  const lx = dx * c.cos - dz * c.sin;
  const lz = dx * c.sin + dz * c.cos;
  return Math.abs(lx) < c.hw + pad && Math.abs(lz) < c.hd + pad;
}

/** Điểm nằm trên nền hay bậc của công trình (nới `pad`): cỏ không mọc ở đây. */
export function onFloor(hf: Heightfield, x: number, z: number, pad: number): boolean {
  return structureColliders(hf).some((c) => c.floor && Math.abs(x - c.x) <= c.reach + pad && Math.abs(z - c.z) <= c.reach + pad && contains(c, x, z, pad));
}

/** Vật mảnh hơn mức này không đẩy camera, nếu không camera sẽ giật mỗi khi lướt qua cột. */
const CAMERA_MIN_WIDTH = 0.6;

/** Quãng đường từ (x, y, z) theo hướng đơn vị (dx, dy, dz) tới vật chắn tầm nhìn đầu tiên, tối đa `max`. Tính cả mái. */
export function sightDistance(hf: Heightfield, x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number): number {
  let best = max;
  for (const c of collidersFor(hf)) {
    if ((c.shape === 'circle' ? c.r : Math.min(c.hw, c.hd)) < CAMERA_MIN_WIDTH) continue;
    if (Math.abs(x - c.x) > c.reach + max || Math.abs(z - c.z) > c.reach + max) continue;
    let t0 = 0;
    let t1 = best;
    const slab = (o: number, d: number, lo: number, hi: number) => {
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) t1 = -1;
        return;
      }
      const a = (lo - o) / d;
      const b = (hi - o) / d;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    };
    slab(y, dy, c.bottom, c.top);
    const ox = x - c.x;
    const oz = z - c.z;
    if (c.shape === 'box') {
      slab(ox * c.cos - oz * c.sin, dx * c.cos - dz * c.sin, -c.hw, c.hw);
      slab(ox * c.sin + oz * c.cos, dx * c.sin + dz * c.cos, -c.hd, c.hd);
    } else {
      const a = dx * dx + dz * dz;
      const b = ox * dx + oz * dz;
      const disc = b * b - a * (ox * ox + oz * oz - c.r * c.r);
      if (a < 1e-9 ? ox * ox + oz * oz > c.r * c.r : disc < 0) continue;
      if (a >= 1e-9) {
        t0 = Math.max(t0, (-b - Math.sqrt(disc)) / a);
        t1 = Math.min(t1, (-b + Math.sqrt(disc)) / a);
      }
    }
    // Đang đứng sẵn bên trong khối thì bỏ qua khối đó.
    if (t0 <= t1 && t0 > 0) best = Math.min(best, t0);
  }
  return best;
}

/** Nền công trình cao nhất dưới chân (đứng lên được từ độ cao `feetY`), hoặc -Infinity. */
export function floorAt(hf: Heightfield, x: number, z: number, feetY: number): number {
  let best = -Infinity;
  for (const c of collidersNear(hf, x, z)) {
    if (!c.floor || c.top > feetY + STEP_UP || c.top <= best) continue;
    if (Math.abs(x - c.x) > c.reach || Math.abs(z - c.z) > c.reach) continue;
    if (contains(c, x, z)) best = c.top;
  }
  return best;
}

/** Khối này có chặn cơ thể đứng ở độ cao chân `feetY` không. */
function blocks(c: Collider, feetY: number): boolean {
  if (c.roof) return false;
  if (c.floor && c.top <= feetY + STEP_UP) return false;
  return feetY < c.top && feetY + BODY_HEIGHT > c.bottom;
}

/** Điểm có một mái tĩnh nằm phía trên; phần Structure_Set động nối thêm ở task 19.1. */
export function isSheltered(hf: Heightfield, x: number, y: number, z: number): boolean {
  for (const c of collidersNear(hf, x, z)) {
    if (!c.roof || c.bottom <= y) continue;
    if (Math.abs(x - c.x) > c.reach || Math.abs(z - c.z) > c.reach) continue;
    if (contains(c, x, z)) return true;
  }
  return false;
}

/**
 * Đẩy cơ thể (tròn bán kính BODY_RADIUS) ra khỏi các khối đang chặn. Trả vị trí mới.
 * Đẩy theo pháp tuyến nên đi chéo vào tường thì trượt dọc tường.
 */
export function resolveCollisions(hf: Heightfield, x: number, z: number, feetY: number): { x: number; z: number } {
  const R = BODY_RADIUS;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const c of collidersNear(hf, x, z)) {
      const lim = c.reach + R;
      if (Math.abs(x - c.x) > lim || Math.abs(z - c.z) > lim) continue;
      if (!blocks(c, feetY)) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      if (c.shape === 'circle') {
        const d = Math.hypot(dx, dz);
        const min = c.r + R;
        if (d >= min) continue;
        // Đứng đúng tâm: đẩy về +x cho tất định
        const nx = d > 1e-6 ? dx / d : 1;
        const nz = d > 1e-6 ? dz / d : 0;
        x = c.x + nx * min;
        z = c.z + nz * min;
        moved = true;
      } else {
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const cx = Math.max(-c.hw, Math.min(c.hw, lx));
        const cz = Math.max(-c.hd, Math.min(c.hd, lz));
        let ox = lx - cx;
        let oz = lz - cz;
        const d = Math.hypot(ox, oz);
        if (d >= R) continue;
        let nlx: number;
        let nlz: number;
        if (d > 1e-6) {
          ox /= d;
          oz /= d;
          nlx = cx + ox * R;
          nlz = cz + oz * R;
        } else {
          // Tâm đã lọt vào trong: đẩy ra mặt gần nhất
          const ex = c.hw - Math.abs(lx);
          const ez = c.hd - Math.abs(lz);
          if (ex < ez) {
            nlx = Math.sign(lx || 1) * (c.hw + R);
            nlz = lz;
          } else {
            nlx = lx;
            nlz = Math.sign(lz || 1) * (c.hd + R);
          }
        }
        // Quay về tọa độ thế giới (nghịch đảo phép trên)
        x = c.x + nlx * c.cos + nlz * c.sin;
        z = c.z - nlx * c.sin + nlz * c.cos;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x, z };
}
