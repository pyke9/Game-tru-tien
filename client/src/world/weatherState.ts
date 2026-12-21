import type { WeatherKind } from '../../../shared/gameClock';

export type WeatherQuality = 'high' | 'low';

export const WEATHER_BLEND_SECONDS = 30;

/** Linear transition progress for seconds elapsed since the target changed. */
export function weatherBlend(t: number): number {
  if (!Number.isFinite(t)) return t === Number.POSITIVE_INFINITY ? 1 : 0;
  return Math.max(0, Math.min(1, t / WEATHER_BLEND_SECONDS));
}

/** Particle count for precipitation. Low quality never exceeds 30% of high. */
export function particleBudget(kind: WeatherKind, intensity: number, quality: WeatherQuality): number {
  const strength = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
  const cap = kind === 'rain' ? 1_200 : kind === 'snow' ? 800 : 0;
  const high = Math.round(cap * strength);
  return quality === 'low' ? Math.floor(high * 0.3) : high;
}
