import type { WeatherKind } from '../gameClock';

export interface ClimateDef {
  seed: number;
  weights: Record<WeatherKind, number>;
  snow: boolean;
  caveLight?: number;
}

/** Bản đồ hiện tại chưa có Zone catalog; dùng một Zone `world` rõ ràng cho tới khi spec gameplay bổ sung. */
export const CLIMATES: Readonly<Record<string, ClimateDef>> = {
  world: {
    seed: 0x51a7,
    weights: { clear: 42, cloudy: 24, rain: 20, fog: 14, snow: 0 },
    snow: false,
  },
};

export const CLIMATE_ZONE_IDS = Object.freeze(Object.keys(CLIMATES));
