/**
 * Game_Clock và Weather_State (Yêu cầu 5). Hàm thuần, tất định, dùng chung client và server.
 * Hiện mới khai báo kiểu thời tiết cho Wind_Field (`shared/wind.ts`); `gameHours`, `dayPhase`,
 * `weatherBoundary`, `weatherAt` viết ở task 15.1.
 */

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow';

export interface WeatherState {
  zoneId: string;
  kind: WeatherKind;
  /** Cường độ đợt thời tiết trong [0,3; 1]. */
  intensity: number;
  startMs: number;
  endMs: number;
}
