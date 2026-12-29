import type { WeatherKind } from '../../../shared/gameClock';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SkyPalette {
  top: number;
  horizon: number;
  fog: number;
}

export interface SkyState extends SkyPalette {
  sunDir: Vec3;
  moonDir: Vec3;
  sunIntensity: number;
  ambient: number;
  fogDensity: number;
  stars: number;
  nightLights: boolean;
  /** 0..1 khi đang có thiên kiếp. */
  storm?: number;
}

export const SKY_DAY: Readonly<SkyPalette> = {
  top: 0x4a7ba6,
  horizon: 0xf0e4d3,
  fog: 0xccd8dc,
};

export const SKY_DUSK: Readonly<SkyPalette> = {
  top: 0x514b91,
  horizon: 0xf29a68,
  fog: 0xb9959e,
};

export const SKY_NIGHT: Readonly<SkyPalette> = {
  top: 0x07142f,
  horizon: 0x283451,
  fog: 0x35435b,
};

export const MIN_NIGHT_RATIO = 0.25;

const NOON_SUN = 1.15;
const NOON_AMBIENT = 0.35;
const MIN_NIGHT_LIGHT = (NOON_SUN + NOON_AMBIENT) * MIN_NIGHT_RATIO;
const FOG_EXTINCTION = -Math.log(0.05);

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function smoothstep(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mixColor(a: number, b: number, t: number): number {
  const f = smoothstep(t);
  const r = Math.round(mix((a >>> 16) & 0xff, (b >>> 16) & 0xff, f));
  const g = Math.round(mix((a >>> 8) & 0xff, (b >>> 8) & 0xff, f));
  const blue = Math.round(mix(a & 0xff, b & 0xff, f));
  return (r << 16) | (g << 8) | blue;
}

function mixPalette(a: SkyPalette, b: SkyPalette, t: number): SkyPalette {
  return {
    top: mixColor(a.top, b.top, t),
    horizon: mixColor(a.horizon, b.horizon, t),
    fog: mixColor(a.fog, b.fog, t),
  };
}

function basePalette(hours: number): SkyPalette {
  if (hours < 4) return { ...SKY_NIGHT };
  if (hours < 5) return mixPalette(SKY_NIGHT, SKY_DUSK, hours - 4);
  if (hours < 7) return mixPalette(SKY_DUSK, SKY_DAY, (hours - 5) / 2);
  if (hours < 17) return { ...SKY_DAY };
  if (hours < 18.5) return mixPalette(SKY_DAY, SKY_DUSK, (hours - 17) / 1.5);
  if (hours < 20) return mixPalette(SKY_DUSK, SKY_NIGHT, (hours - 18.5) / 1.5);
  return { ...SKY_NIGHT };
}

function weatherEffect(kind: WeatherKind, intensity: number): { dim: number; desaturate: number; fogTint: number } {
  switch (kind) {
    case 'cloudy': return { dim: 1 - 0.25 * intensity, desaturate: 0.22 * intensity, fogTint: 0.15 * intensity };
    case 'rain': return { dim: 1 - 0.42 * intensity, desaturate: 0.42 * intensity, fogTint: 0.35 * intensity };
    case 'fog': return { dim: 1 - 0.3 * intensity, desaturate: 0.5 * intensity, fogTint: 0.6 * intensity };
    case 'snow': return { dim: 1 - 0.18 * intensity, desaturate: 0.3 * intensity, fogTint: 0.45 * intensity };
    default: return { dim: 1, desaturate: 0, fogTint: 0 };
  }
}

/** Trời thiên kiếp: tối và ngả tím theo `storm` (0..1), sáng bật lên theo `flash` (0..1). Giữ đủ sáng để đọc được mặt đất. */
export function stormSky(sky: SkyState, storm: number, flash: number): SkyState {
  const k = clamp01(storm);
  const f = clamp01(flash);
  if (k < 0.01 && f < 0.01) return sky;
  return {
    ...sky,
    sunIntensity: sky.sunIntensity * (1 - 0.78 * k),
    ambient: mix(sky.ambient, Math.min(sky.ambient, 0.26), k) + 0.5 * f,
    top: mixColor(sky.top, 0x120d26, k),
    horizon: mixColor(sky.horizon, 0x3b2f5c, k),
    fog: mixColor(sky.fog, 0x2c2744, k),
    stars: sky.stars * (1 - k),
    storm: k * (1 - 0.6 * f),
  };
}

/** Pure sky parameters for a game hour and current weather. */
export function skyState(hours: number, weather: { kind: WeatherKind; intensity: number }): SkyState {
  const h = ((Number.isFinite(hours) ? hours : 0) % 24 + 24) % 24;
  const intensity = clamp01(weather.intensity);
  const effect = weatherEffect(weather.kind, intensity);
  const angle = ((h - 6) / 24) * Math.PI * 2;
  const sunDir = { x: Math.cos(angle) * 0.88, y: Math.sin(angle), z: Math.cos(angle) * 0.48 };
  const length = Math.hypot(sunDir.x, sunDir.y, sunDir.z) || 1;
  sunDir.x /= length;
  sunDir.y /= length;
  sunDir.z /= length;

  const daylight = smoothstep((sunDir.y + 0.12) / 0.32);
  let sunIntensity = mix(0.08, NOON_SUN, daylight) * effect.dim;
  let ambient = mix(MIN_NIGHT_LIGHT - 0.08, NOON_AMBIENT, daylight) * Math.sqrt(effect.dim);
  if (h < 4 || h >= 19) {
    const missing = MIN_NIGHT_LIGHT - sunIntensity - ambient;
    if (missing > 0) ambient += missing;
  }

  const palette = basePalette(h);
  const gray = 0x748092;
  const weatherTop = mixColor(palette.top, gray, effect.desaturate);
  const weatherHorizon = mixColor(palette.horizon, gray, effect.desaturate);
  const weatherFog = mixColor(palette.fog, 0xaeb7c2, effect.fogTint);
  const visibility = mix(120, 60, intensity);

  return {
    sunDir,
    moonDir: { x: -sunDir.x, y: -sunDir.y, z: -sunDir.z },
    sunIntensity,
    ambient,
    top: weatherTop,
    horizon: weatherHorizon,
    fog: weatherFog,
    fogDensity: weather.kind === 'fog' ? FOG_EXTINCTION / visibility : 0,
    stars: (1 - daylight) * (1 - 0.75 * intensity * (weather.kind === 'clear' ? 0 : 1)),
    nightLights: h < 5 || h >= 18,
  };
}
