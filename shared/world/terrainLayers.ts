import { clamp, smoothstep } from '../rng';
import { WATER_LEVEL } from '../constants';

/** Năm Terrain_Layer và trọng số theo điểm ảnh (Yêu cầu 6.1, 6.3). */
export type LayerId = 'grass' | 'dirt' | 'rock' | 'sand' | 'snow';
export const LAYERS: readonly LayerId[] = ['grass', 'dirt', 'rock', 'sand', 'snow'];

export const ROCK_SLOPE_DEG = 35;
export const SAND_ABOVE_WATER = 1.4;
export const SNOW_HEIGHT = 105;
export const SNOW_MAX_SLOPE_DEG = 45;

/** Độ rộng chuyển tiếp của các ngưỡng (độ / mét). */
export const ROCK_SLOPE_FADE_DEG = 15;
export const SAND_FADE_M = 2.5;
export const SNOW_HEIGHT_FADE_M = 25;
export const SNOW_SLOPE_FADE_DEG = 10;
export const SNOW_COVER_MAX_SLOPE_DEG = 35;
export const SNOW_COVER_FADE_DEG = 10;

const D2R = Math.PI / 180;

/** Trọng số 5 lớp, tổng = 1 (6.1, 6.3). trail ∈ [0,1] từ trailMask. */
export function layerWeights(h: number, slopeDeg: number, trail: number, snowCover = 0): Record<LayerId, number> {
  const height = Number.isFinite(h) ? h : 0;
  const slope = Number.isFinite(slopeDeg) ? Math.max(0, slopeDeg) : 0;
  const t = clamp(Number.isFinite(trail) ? trail : 0, 0, 1);
  const cover = clamp(Number.isFinite(snowCover) ? snowCover : 0, 0, 1);

  // Cát: dải ven nước tới 1,4 m trên mực nước, mờ dần ở phía trên.
  const sand = 1 - smoothstep(WATER_LEVEL + SAND_ABOVE_WATER, WATER_LEVEL + SAND_ABOVE_WATER + SAND_FADE_M, height);
  // Đá: mặt dốc hơn 35°, đầy ở 50°.
  const rock = smoothstep(ROCK_SLOPE_DEG, ROCK_SLOPE_DEG + ROCK_SLOPE_FADE_DEG, slope);
  // Tuyết: trên 105 m và dốc dưới 45° (mờ dần từ 35° tới 45°).
  const snowH = smoothstep(SNOW_HEIGHT, SNOW_HEIGHT + SNOW_HEIGHT_FADE_M, height);
  const snowSlope = 1 - smoothstep(SNOW_MAX_SLOPE_DEG - SNOW_SLOPE_FADE_DEG, SNOW_MAX_SLOPE_DEG, slope);
  const snowNatural = snowH * snowSlope;
  // Tuyết phủ theo thời tiết (5.14): chỉ trên mặt phẳng.
  const flatFade = 1 - smoothstep(SNOW_COVER_MAX_SLOPE_DEG - SNOW_COVER_FADE_DEG, SNOW_COVER_MAX_SLOPE_DEG, slope);
  const snow = Math.max(snowNatural, cover * flatFade);

  // Xếp lớp: cỏ nền → cát → đá → tuyết → đất đường mòn ở trên cùng.
  let g = 1;
  let sa = 0;
  let r = 0;
  let sn = 0;

  g *= 1 - sand;
  sa = sand;

  g *= 1 - rock;
  sa *= 1 - rock;
  r = rock;

  g *= 1 - snow;
  sa *= 1 - snow;
  r *= 1 - snow;
  sn = snow;

  g *= 1 - t;
  sa *= 1 - t;
  r *= 1 - t;
  sn *= 1 - t;

  return { grass: g, dirt: t, rock: r, sand: sa, snow: sn };
}

/** Thấp (6.9): giữ k trọng số lớn nhất, chuẩn hóa lại; các lớp khác về 0. */
export function topLayers(w: Record<LayerId, number>, k: number): Record<LayerId, number> {
  const clean: Record<LayerId, number> = { grass: 0, dirt: 0, rock: 0, sand: 0, snow: 0 };
  for (const id of LAYERS) {
    const v = w[id];
    clean[id] = Number.isFinite(v) && v > 0 ? v : 0;
  }
  const keep = Number.isFinite(k) ? Math.max(0, Math.min(LAYERS.length, Math.floor(k))) : 0;
  const order = [...LAYERS].sort((a, b) => clean[b] - clean[a] || LAYERS.indexOf(a) - LAYERS.indexOf(b));
  const out: Record<LayerId, number> = { grass: 0, dirt: 0, rock: 0, sand: 0, snow: 0 };
  let sum = 0;
  for (let i = 0; i < keep; i++) {
    const id = order[i];
    out[id] = clean[id];
    sum += clean[id];
  }
  if (sum > 0) for (const id of LAYERS) out[id] /= sum;
  return out;
}

/** Đổi độ dốc (tan góc) sang độ. */
export function slopeDegOf(slopeTan: number): number {
  return Math.atan(Number.isFinite(slopeTan) ? Math.max(0, slopeTan) : 0) / D2R;
}
