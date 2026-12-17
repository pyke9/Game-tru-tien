/**
 * Wind_Field (Yêu cầu 2.12, 2.13): hướng và sức gió tại một Server_Time và Weather_State.
 * Hàm thuần, tất định, không import Three.js: mọi Game_Client cùng Server_Time thấy cùng gió.
 * Game_Server không dùng file này.
 */
import type { WeatherKind, WeatherState } from './gameClock';
import { clamp, hash2 } from './rng';

/** Sức gió nền theo loại thời tiết (bảng con số, 0 đến 1). */
export const WIND_STRENGTH: Record<WeatherKind, number> = {
  clear: 0.2,
  cloudy: 0.4,
  rain: 0.7,
  snow: 0.5,
  fog: 0.1,
};

/** Hướng gió đổi tối đa 30° mỗi phút Server_Time. */
export const MAX_WIND_TURN_PER_MIN = (30 * Math.PI) / 180;

/** Hệ số nhân sức gió khi nhân vật đứng dưới mái che (2.13). */
export const SHELTER_WIND = 0.2;

export interface Wind {
  /** Vector hướng gió đơn vị trên mặt phẳng XZ. */
  dirX: number;
  dirZ: number;
  /** Sức gió trong [0, 1]. */
  strength: number;
}

const MS_PER_MIN = 60_000;
const DEG = Math.PI / 180;

/**
 * Các tầng nhiễu giá trị 1 chiều theo phút: chu kỳ `period` phút, biên độ ±`amp` rad.
 * Nội suy smoothstep có độ dốc tối đa 1,5 nên tốc độ quay của tầng ≤ 2·amp·1,5/period mỗi phút:
 * 1 phút ±4° → 12°/phút; 8 phút ±20° → 7,5°/phút; 64 phút ±180° → 8,44°/phút. Tổng ≈ 27,9° < 30°.
 */
const OCTAVES: ReadonlyArray<{ period: number; amp: number }> = [
  { period: 1, amp: 4 * DEG },
  { period: 8, amp: 20 * DEG },
  { period: 64, amp: 180 * DEG },
];

/** Nhiễu giá trị trong [-1, 1] tại `u` (đơn vị: chu kỳ), nội suy smoothstep giữa hai nút nguyên. */
function valueNoise(u: number, octave: number, seed: number): number {
  const i = Math.floor(u);
  const f = u - i;
  const a = hash2(i, octave, seed) * 2 - 1;
  const b = hash2(i + 1, octave, seed) * 2 - 1;
  const s = f * f * (3 - 2 * f);
  return a + (b - a) * s;
}

/** Góc hướng gió (rad, liên tục theo thời gian) tại `serverMs` cho Zone có `zoneSeed`. */
export function windAngle(serverMs: number, zoneSeed: number): number {
  const minutes = serverMs / MS_PER_MIN;
  let angle = hash2(0, 99, zoneSeed) * Math.PI * 2; // hướng nền riêng mỗi Zone
  for (let o = 0; o < OCTAVES.length; o++) {
    const { period, amp } = OCTAVES[o];
    angle += amp * valueNoise(minutes / period, o, zoneSeed);
  }
  return angle;
}

/**
 * Gió tại `serverMs` theo Weather_State `w` của Zone có `zoneSeed`.
 * Sức gió = WIND_STRENGTH[kind] · (0,6 + 0,4 · intensity), kẹp trong [0, 1].
 */
export function windAt(serverMs: number, w: WeatherState, zoneSeed: number): Wind {
  const a = windAngle(serverMs, zoneSeed);
  const intensity = clamp(w.intensity, 0, 1);
  const strength = clamp(WIND_STRENGTH[w.kind] * (0.6 + 0.4 * intensity), 0, 1);
  return { dirX: Math.cos(a), dirZ: Math.sin(a), strength };
}
