import { PLAZA_RADIUS, TERRAIN_SEED, WATER_LEVEL, WORLD_SIZE } from '../constants';
import { hash2 } from '../rng';
import type { Heightfield } from '../terrain';
import { trailMask } from './trails';

/**
 * Đá trang trí: vị trí tất định từ `TERRAIN_SEED` nên client và server dựng cùng một bộ.
 * Sinh theo lưới jitter (mỗi ô một viên tối đa) để ổn định và không phải thử ngẫu nhiên nhiều lần.
 */

export interface RockSpot {
  x: number;
  z: number;
  /** 0..5, sáu kiểu đá. */
  kind: number;
  scale: number;
  rot: number;
  /** Chiều cao thật của viên đá so với mặt đất (mét) — dùng để quyết định có Collider. */
  height: number;
}

/** Đá cao hơn mức này có Collider chặn đường (6.7). */
export const ROCK_COLLIDE_HEIGHT = 1.2;
export const ROCK_KINDS = 6;

const CELL = 16;
const EDGE_MARGIN = 24;
const MAX_ROCKS = 900;

/** Bán kính Collider của một viên đá theo tỉ lệ. */
export function rockColliderRadius(spot: RockSpot): number {
  return Math.max(0.3, spot.scale * 0.62);
}

/**
 * Tất định từ `TERRAIN_SEED` (6.6): bỏ chỗ trailMask > 0, trong PLAZA_RADIUS + 4, nước, vách quá dốc
 * và vùng do `exclude` chặn (Structure_Set, lối vào...).
 * Không truyền `exclude` thì kết quả được nhớ theo heightfield: client và server dùng chung một lần tính.
 */
const spotCache = new WeakMap<Heightfield, RockSpot[]>();

function scanRockSpots(hf: Heightfield, exclude?: (x: number, z: number) => boolean): RockSpot[] {
  const limit = WORLD_SIZE / 2 - EDGE_MARGIN;
  const out: RockSpot[] = [];
  const seed = TERRAIN_SEED ^ 0x5eed;
  const cells = Math.floor((limit * 2) / CELL);
  for (let gz = 0; gz <= cells; gz++) {
    for (let gx = 0; gx <= cells; gx++) {
      // Ba số ngẫu nhiên tất định theo ô, không phụ thuộc thứ tự duyệt.
      const r1 = hash2(gx, gz, seed);
      const r2 = hash2(gx, gz, seed + 1);
      const r3 = hash2(gx, gz, seed + 2);
      const x = -limit + (gx + r1) * CELL;
      const z = -limit + (gz + r2) * CELL;
      if (Math.hypot(x, z) < PLAZA_RADIUS + 4) continue;
      const h = hf.heightAt(x, z);
      if (h < WATER_LEVEL + 0.35) continue;
      const slopeDeg = (Math.atan(hf.slopeAt(x, z)) * 180) / Math.PI;
      if (slopeDeg > 58) continue;
      // Đá thưa ở đồng bằng, dày ở sườn dốc.
      const chance = 0.1 + Math.min(0.45, slopeDeg / 120);
      if (r3 > chance) continue;
      if (trailMask(x, z) > 0) continue;
      if (exclude?.(x, z)) continue;
      const big = r2 < 0.25 + slopeDeg / 200;
      const scale = big ? 0.9 + r1 * 1.5 : 0.32 + r1 * 0.75;
      out.push({
        x,
        z,
        kind: Math.floor(hash2(gx + 7, gz - 3, seed + 3) * ROCK_KINDS) % ROCK_KINDS,
        scale,
        rot: r3 * Math.PI * 2,
        height: scale * (0.75 + r1 * 0.55),
      });
      if (out.length >= MAX_ROCKS) return out;
    }
  }
  return out;
}

export function computeRockSpots(hf: Heightfield, exclude?: (x: number, z: number) => boolean): RockSpot[] {
  if (exclude) return scanRockSpots(hf, exclude);
  let spots = spotCache.get(hf);
  if (!spots) {
    spots = scanRockSpots(hf);
    spotCache.set(hf, spots);
  }
  return spots;
}
