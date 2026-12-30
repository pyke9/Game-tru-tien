import { PLAZA_RADIUS, WATER_LEVEL, WORLD_SIZE } from '../constants';
import { mulberry32, smoothstep } from '../rng';
import type { Heightfield } from '../terrain';
import { nearAltar } from './altar';
import { scorch } from './serpentDen';
import { onStructure } from '../structures';
import { LANDING } from './buildings';
import { CAVE_SPUR, TRAILS, trailMask } from './trails';

const FIRST_TRAILS = TRAILS.filter((t) => t !== CAVE_SPUR);
/** Chỗ trống quanh công trình: gốc cây không mọc xuyên nền, tán không trùm cửa. */
const STRUCTURE_GAP = 1.6;
/** Bãi trống quanh đài đáp để nhìn thấy đài khi bay tới và nhìn ra xa khi đứng trên đài. */
const LANDING_CLEAR = 17;

export type VegetationSpecies = 'pine' | 'broad' | 'blossom' | 'maple' | 'bamboo' | 'rock' | 'bush';

export interface VegetationSpot {
  x: number;
  y: number;
  z: number;
  s: number;
  rot: number;
}

export type VegetationSpots = Record<VegetationSpecies, VegetationSpot[]>;

const PLACEMENT_ATTEMPTS = 60_000;

const ZONES = {
  bambooGrove: { x: -64, z: 64, r: 55 },
  blossomRing: { min: PLAZA_RADIUS + 8, max: 110 },
};

/** Deterministic vegetation layout shared by client rendering and server tree colliders. */
export function computeVegetationSpots(hf: Heightfield, attempts = PLACEMENT_ATTEMPTS): VegetationSpots {
  const rand = mulberry32(777);
  const spots: VegetationSpots = { pine: [], broad: [], blossom: [], maple: [], bamboo: [], rock: [], bush: [] };
  const half = WORLD_SIZE / 2 - 20;
  for (let tries = 0; tries < attempts; tries++) {
    const x = (rand() - 0.5) * 2 * half;
    const z = (rand() - 0.5) * 2 * half;
    const h = hf.heightAt(x, z);
    const slope = hf.slopeAt(x, z);
    const d0 = Math.hypot(x, z);
    if (h < WATER_LEVEL + 1.2 || d0 < PLAZA_RADIUS + 4 || trailMask(x, z, FIRST_TRAILS) > 0.05) continue;
    const pick = rand();
    const spot: VegetationSpot = { x, y: h, z, s: 0.75 + rand() * 0.6, rot: rand() * Math.PI * 2 };
    if (slope > 0.75) {
      if (pick < 0.25 && spots.rock.length < 900) spots.rock.push({ ...spot, s: 0.8 + rand() * 2.2 });
      continue;
    }
    if (pick < 0.07 && spots.rock.length < 900) {
      spots.rock.push({ ...spot, s: 0.4 + rand() * 1.4 });
      continue;
    }
    if (pick < 0.16 && spots.bush.length < 1400 && h < 70) {
      spots.bush.push(spot);
      continue;
    }
    if (slope > 0.55) continue;
    const db = Math.hypot(x - ZONES.bambooGrove.x, z - ZONES.bambooGrove.z);
    if (db < ZONES.bambooGrove.r) {
      if (rand() < 0.55 && spots.bamboo.length < 260) spots.bamboo.push({ ...spot, s: 0.8 + rand() * 0.5 });
      continue;
    }
    if (d0 > ZONES.blossomRing.min && d0 < ZONES.blossomRing.max && rand() < 0.12) {
      if (spots.blossom.length < 160) spots.blossom.push(spot);
      continue;
    }
    if (rand() > smoothstep(50, 160, d0) * 0.9 + 0.1) continue;
    if (h > 48) {
      if (spots.pine.length < 1700) spots.pine.push(spot);
    } else if (rand() < 0.08) {
      if (spots.maple.length < 220) spots.maple.push(spot);
    } else if (rand() < 0.45) {
      if (spots.pine.length < 1700) spots.pine.push(spot);
    } else if (spots.broad.length < 1500) spots.broad.push(spot);
  }
  // Dọn lôi đài, công trình và đường vào động sau khi rải để cây ở mọi nơi khác giữ nguyên chỗ.
  for (const k of Object.keys(spots) as VegetationSpecies[]) spots[k] = spots[k].filter((s) => !nearAltar(s.x, s.z) && trailMask(s.x, s.z, [CAVE_SPUR]) <= 0.05 && Math.hypot(s.x - LANDING.x, s.z - LANDING.z) > LANDING_CLEAR && scorch(s.x, s.z) <= 0 && !onStructure(hf, s.x, s.z, STRUCTURE_GAP));
  return spots;
}
