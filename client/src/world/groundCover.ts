import * as THREE from 'three';
import { WATERFALLS } from '../../../shared/data/waterfalls';
import type { Heightfield } from '../../../shared/terrain';
import { decorativeRocks } from '../../../shared/structures';
import { CLIFFS, CLIFF_RADIUS, OLD_TREE, shoreRocks } from '../../../shared/world/scenery';
import { SCORCHED, scorch } from '../../../shared/world/serpentDen';
import { TRAILS } from '../../../shared/world/trails';
import { computeVegetationSpots, type VegetationSpecies } from '../../../shared/world/vegetationLayout';

/**
 * Bản đồ lớp phủ mặt đất, 1 m mỗi điểm: đất, cỏ, hoa, đá và nước cùng đọc nên các lớp khớp nhau.
 * r = bóng tán cây và bụi, g = gần đường (1 ở mép đường, 0 cách 8 m), b = chân đá, a = đất cháy vì sét.
 */
export const COVER_SIZE = 1024;
/** Dải chuyển từ mép đường ra bãi cỏ (m). */
export const PATH_BAND = 8;

const CANOPY: Partial<Record<VegetationSpecies, readonly [radius: number, dark: number]>> = {
  pine: [2.6, 0.72], broad: [3.3, 0.9], blossom: [3, 0.85], maple: [2.9, 0.85], bamboo: [2.4, 0.7], bush: [1.25, 0.8],
};

export function groundCover(hf: Heightfield): Uint8Array {
  const n = COVER_SIZE;
  const d = new Uint8Array(n * n * 4);
  const half = hf.size / 2;
  const cell = hf.size / n;
  /** Ghi giá trị lớn nhất trong hình chữ nhật bao quanh. */
  const stamp = (ch: number, x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number) => number) => {
    const i = (v: number) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / cell)));
    for (let iz = i(z0); iz <= i(z1); iz++) for (let ix = i(x0); ix <= i(x1); ix++) {
      const k = (iz * n + ix) * 4 + ch;
      const v = f((ix + 0.5) * cell - half, (iz + 0.5) * cell - half) * 255;
      if (v > d[k]) d[k] = v;
    }
  };
  const disc = (ch: number, x: number, z: number, r: number, peak: number) =>
    stamp(ch, x - r, z - r, x + r, z + r, (px, pz) => peak * (1 - THREE.MathUtils.smoothstep(Math.hypot(px - x, pz - z), r * 0.35, r)));

  const spots = computeVegetationSpots(hf);
  for (const [kind, [r, dark]] of Object.entries(CANOPY) as [VegetationSpecies, readonly [number, number]][]) for (const s of spots[kind]) disc(0, s.x, s.z, r * s.s, dark);
  disc(0, OLD_TREE.x, OLD_TREE.z - 1.5, 4.6 * OLD_TREE.scale, 1);

  for (const t of TRAILS) for (let i = 1; i < t.pts.length; i++) {
    const [[ax, az], [bx, bz]] = [t.pts[i - 1], t.pts[i]];
    const out = t.width / 2 + PATH_BAND;
    const [dx, dz] = [bx - ax, bz - az];
    const len2 = dx * dx + dz * dz;
    stamp(1, Math.min(ax, bx) - out, Math.min(az, bz) - out, Math.max(ax, bx) + out, Math.max(az, bz) + out, (x, z) => {
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
      return 1 - Math.max(0, Math.min(1, (Math.hypot(ax + dx * k - x, az + dz * k - z) - t.width / 2) / PATH_BAND));
    });
  }

  // Đất cháy ở Khe Lôi Xà, ghi vào kênh a.
  for (const s of SCORCHED) stamp(3, s.x - s.r * 1.3, s.z - s.r * 1.3, s.x + s.r * 1.3, s.z + s.r * 1.3, scorch);
  for (const r of decorativeRocks(hf)) disc(2, r.x, r.z, r.scale * 1.7 + 0.6, 1);
  for (const r of spots.rock) disc(2, r.x, r.z, r.s * 1.8 + 0.6, 1);
  for (const r of shoreRocks(hf)) disc(2, r.x, r.z, r.scale * 1.5 + 0.9, 1);
  // Nước xáo trộn quanh chân thác.
  for (const w of WATERFALLS) disc(2, w.bottom.x, w.bottom.z, w.width * 1.15, 1);
  for (const r of CLIFFS) disc(2, r.x, r.z, r.scale * CLIFF_RADIUS * 1.7, 1);
  return d;
}

let cached: { hf: Heightfield; tex: THREE.DataTexture } | null = null;
export function coverTexture(hf: Heightfield): THREE.DataTexture {
  if (cached?.hf === hf) return cached.tex;
  const tex = new THREE.DataTexture(groundCover(hf), COVER_SIZE, COVER_SIZE);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cached = { hf, tex };
  return tex;
}

/** GLSL: đọc lớp phủ tại (x, z). Cần `GLSL_TERRAIN` đứng trước. */
export const GLSL_COVER = /* glsl */ `
uniform sampler2D uCover;
vec3 groundCover(vec2 p) { return texture2D(uCover, (p + uHalf) / (2.0 * uHalf)).rgb; }
float groundBurn(vec2 p) { return texture2D(uCover, (p + uHalf) / (2.0 * uHalf)).a; }
`;
