/**
 * Gió của Zone hiện tại phía client (Yêu cầu 2.11 đến 2.13). Game đặt một lần mỗi khung hình từ `windAt`,
 * mọi Character_Model đọc chung (trừ khi model có gió riêng qua `setWind`).
 *
 * Tới khi có EnvironmentSystem (task 15), client dùng Weather_State `clear` và không có mái che.
 */
import type { WeatherState } from '../../../shared/gameClock';
import { windAt, type Wind } from '../../../shared/wind';

/** Tốc độ gió (m/s) ứng với sức gió 1. Trời quang ≈ 1,6 m/s, mưa ≈ 5,6 m/s. */
export const WIND_MS = 10;

/** Bản đồ hiện có một Zone; seed hướng gió của nó. */
export const WORLD_ZONE_ID = 'world';
export const WORLD_ZONE_SEED = 0x51a7;

/** Weather_State mặc định khi chưa có EnvironmentSystem. */
export const DEFAULT_WEATHER: Readonly<WeatherState> = {
  zoneId: WORLD_ZONE_ID,
  kind: 'clear',
  intensity: 0.5,
  startMs: 0,
  endMs: Number.MAX_SAFE_INTEGER,
};

/** Gió đang áp cho cảnh. Ghi đè tại chỗ, không tạo object mới mỗi khung hình. */
export const sceneWind: Wind = { dirX: 1, dirZ: 0, strength: 0 };

export function setSceneWind(w: Wind): void {
  sceneWind.dirX = w.dirX;
  sceneWind.dirZ = w.dirZ;
  sceneWind.strength = w.strength;
}

/** Tính lại gió cảnh từ giờ server (ms) theo Weather_State của Zone. */
export function updateSceneWind(serverMs: number, weather: WeatherState = DEFAULT_WEATHER, zoneSeed = WORLD_ZONE_SEED): void {
  setSceneWind(windAt(serverMs, weather, zoneSeed));
}

/**
 * Hệ số giật nhẹ quanh 1 (khoảng 0,68 đến 1,32) cộng ở client để vải không đứng im (thiết kế mục Wind_Field).
 * Hướng và sức chính vẫn lấy từ `windAt`, nên mọi client giống nhau.
 */
export function gust(time: number, phase: number): number {
  return 1 + 0.22 * Math.sin(1.1 * time + phase) + 0.1 * Math.sin(2.9 * time + 1.7 * phase);
}
