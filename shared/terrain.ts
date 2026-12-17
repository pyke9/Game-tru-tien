import {
  SPAWN_PLATEAU_HEIGHT,
  SPAWN_PLATEAU_RADIUS,
  TERRAIN_RES,
  TERRAIN_SEED,
  WORLD_SIZE,
} from './constants';
import { clamp, hash2, lerp, smoothstep } from './rng';

/**
 * Địa hình sinh tất định từ seed. Server dùng để tính va chạm mặt đất,
 * client dùng để dựng mesh: hai phía luôn khớp nhau mà không cần gửi dữ liệu bản đồ.
 */

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridged(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(valueNoise(x * freq, y * freq, seed + i * 131) * 2 - 1);
    n *= n;
    sum += amp * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum / norm;
}

/** Độ cao giải tích tại (x, z). Chỉ dùng khi dựng lưới; tra cứu dùng Heightfield. */
export function rawHeight(x: number, z: number): number {
  const half = WORLD_SIZE / 2;
  // Đồi thấp, có hồ ở chỗ trũng.
  let h = (fbm(x / 180, z / 180, 5, TERRAIN_SEED) - 0.38) * 50;
  // Dãy núi đá dựng đứng ở những vùng có mặt nạ cao.
  const mask = smoothstep(0.42, 0.7, fbm(x / 520 + 7.3, z / 520 - 3.1, 3, TERRAIN_SEED + 1));
  h += ridged(x / 260, z / 260, 4, TERRAIN_SEED + 2) * 170 * mask;
  // Quảng trường xuất phát bằng phẳng quanh gốc tọa độ.
  const d = Math.hypot(x, z);
  h = lerp(SPAWN_PLATEAU_HEIGHT, h, smoothstep(SPAWN_PLATEAU_RADIUS, SPAWN_PLATEAU_RADIUS + 55, d));
  // Biển bao quanh rìa bản đồ.
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h = lerp(h, -25, smoothstep(half - 140, half - 20, edge));
  return h;
}

export class Heightfield {
  readonly res: number;
  readonly size: number;
  readonly step: number;
  readonly half: number;
  /** Chỉ số [iz * (res + 1) + ix], ix theo trục X, iz theo trục Z, bắt đầu từ -half. */
  readonly data: Float32Array;

  constructor(res = TERRAIN_RES, size = WORLD_SIZE, sampler: (x: number, z: number) => number = rawHeight) {
    this.res = res;
    this.size = size;
    this.half = size / 2;
    this.step = size / res;
    this.data = new Float32Array((res + 1) * (res + 1));
    for (let iz = 0; iz <= res; iz++) {
      for (let ix = 0; ix <= res; ix++) {
        this.data[iz * (res + 1) + ix] = sampler(-this.half + ix * this.step, -this.half + iz * this.step);
      }
    }
  }

  /** Độ cao nội suy song tuyến tại (x, z). Ngoài bản đồ thì lấy mép gần nhất. */
  heightAt(x: number, z: number): number {
    const fx = clamp((x + this.half) / this.step, 0, this.res);
    const fz = clamp((z + this.half) / this.step, 0, this.res);
    const ix = Math.min(Math.floor(fx), this.res - 1);
    const iz = Math.min(Math.floor(fz), this.res - 1);
    const tx = fx - ix;
    const tz = fz - iz;
    const w = this.res + 1;
    const h00 = this.data[iz * w + ix];
    const h10 = this.data[iz * w + ix + 1];
    const h01 = this.data[(iz + 1) * w + ix];
    const h11 = this.data[(iz + 1) * w + ix + 1];
    return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
  }

  /** Độ dốc (tan góc) tại (x, z). */
  slopeAt(x: number, z: number): number {
    const e = this.step;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  }
}

let cached: Heightfield | null = null;
/** Bản đồ mặc định, tạo một lần rồi dùng lại (mất vài trăm ms lần đầu). */
export function getHeightfield(): Heightfield {
  if (!cached) cached = new Heightfield();
  return cached;
}
