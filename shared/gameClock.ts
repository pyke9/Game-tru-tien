/** Game_Clock và Weather_State thuần, tất định, dùng chung client/server. */
import { CLIMATES } from './data/climate';
import { clamp, hash2 } from './rng';

export const DEFAULT_DAY_MINUTES = 120;
export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';
export const WEATHER_SLOT_MS = 30 * 60_000;
export const WEATHER_JITTER_MS = 5 * 60_000;

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow';

export interface WeatherState {
  zoneId: string;
  kind: WeatherKind;
  /** Cường độ đợt thời tiết trong [0,3; 1]. */
  intensity: number;
  startMs: number;
  endMs: number;
}

export interface EnvView {
  serverMs: number;
  dayMinutes: number;
  tz: string;
  weather: WeatherState[];
}

function zonedEpochMs(serverMs: number, tz: string): number {
  const date = new Date(Number.isFinite(serverMs) ? serverMs : 0);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || DEFAULT_TZ,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'), date.getUTCMilliseconds());
  } catch {
    return zonedEpochMs(serverMs, DEFAULT_TZ);
  }
}

/** Giờ game [0,24); `dayMinutes=1440` trùng giờ dân sự trong `tz`. */
export function gameHours(serverMs: number, dayMinutes: number, tz = DEFAULT_TZ): number {
  const minutes = Number.isFinite(dayMinutes) && dayMinutes > 0 ? dayMinutes : DEFAULT_DAY_MINUTES;
  const dayMs = minutes * 60_000;
  const localMs = zonedEpochMs(serverMs, tz);
  const inDay = ((localMs % dayMs) + dayMs) % dayMs;
  return (inDay / dayMs) * 24;
}

export function dayPhase(hours: number): DayPhase {
  const h = ((Number.isFinite(hours) ? hours : 0) % 24 + 24) % 24;
  if (h >= 4 && h < 5) return 'dawn';
  if (h >= 5 && h < 18) return 'day';
  if (h >= 18 && h < 19) return 'dusk';
  return 'night';
}

/** Ranh giới đợt k: slot 30 phút với jitter tất định ±5 phút. */
export function weatherBoundary(zoneSeed: number, k: number): number {
  const slot = Math.trunc(k);
  const jitter = (hash2(slot, 0x57, zoneSeed) * 2 - 1) * WEATHER_JITTER_MS;
  return slot * WEATHER_SLOT_MS + jitter;
}

const KIND_ORDER: readonly WeatherKind[] = ['clear', 'cloudy', 'rain', 'fog', 'snow'];
const resolvedCache = new Map<string, { max: number; kinds: WeatherKind[] }>();

function weightedKind(zoneId: string, worldSeed: number, k: number, salt: number): WeatherKind {
  const climate = CLIMATES[zoneId] ?? CLIMATES.world;
  const allowed = KIND_ORDER.filter((kind) => kind !== 'snow' || climate.snow);
  const total = allowed.reduce((sum, kind) => sum + Math.max(0, climate.weights[kind]), 0);
  if (!(total > 0)) return 'clear';
  let roll = hash2(k, 0x91 + salt * 131, worldSeed ^ climate.seed) * total;
  for (const kind of allowed) {
    roll -= Math.max(0, climate.weights[kind]);
    if (roll <= 0) return kind;
  }
  return allowed[allowed.length - 1] ?? 'clear';
}

/** Resolve tuần tự có cache để bảo đảm không có ba WeatherKind giống nhau liên tiếp. */
function resolvedKind(zoneId: string, worldSeed: number, k: number): WeatherKind {
  if (k < 0) {
    // Thời gian trước epoch chỉ dùng trong test: neo mỗi block 256 slot nhưng vẫn giữ quy tắc trong block.
    const base = Math.floor(k / 256) * 256;
    let a: WeatherKind | null = null;
    let b: WeatherKind | null = null;
    for (let i = base; i <= k; i++) {
      let next = weightedKind(zoneId, worldSeed, i, 0);
      if (a === next && b === next) next = weightedKind(zoneId, worldSeed, i, 1);
      if (a === next && b === next) next = KIND_ORDER.find((x) => x !== next && (x !== 'snow' || (CLIMATES[zoneId] ?? CLIMATES.world).snow)) ?? 'clear';
      a = b;
      b = next;
    }
    return b ?? 'clear';
  }
  const key = `${zoneId}:${worldSeed | 0}`;
  let cache = resolvedCache.get(key);
  if (!cache) {
    cache = { max: -1, kinds: [] };
    resolvedCache.set(key, cache);
  }
  for (let i = cache.max + 1; i <= k; i++) {
    let next = weightedKind(zoneId, worldSeed, i, 0);
    const a = cache.kinds[i - 2];
    const b = cache.kinds[i - 1];
    if (a === next && b === next) next = weightedKind(zoneId, worldSeed, i, 1);
    if (a === next && b === next) next = KIND_ORDER.find((x) => x !== next && (x !== 'snow' || (CLIMATES[zoneId] ?? CLIMATES.world).snow)) ?? 'clear';
    cache.kinds[i] = next;
    cache.max = i;
  }
  return cache.kinds[k] ?? 'clear';
}

export function weatherAt(zoneId: string, serverMs: number, worldSeed: number): WeatherState {
  const now = Number.isFinite(serverMs) ? serverMs : 0;
  const climate = CLIMATES[zoneId] ?? CLIMATES.world;
  let k = Math.floor(now / WEATHER_SLOT_MS);
  while (now < weatherBoundary(climate.seed, k)) k--;
  while (now >= weatherBoundary(climate.seed, k + 1)) k++;
  const startMs = weatherBoundary(climate.seed, k);
  const endMs = weatherBoundary(climate.seed, k + 1);
  return {
    zoneId,
    kind: resolvedKind(zoneId, worldSeed, k),
    intensity: clamp(0.3 + hash2(k, 0xc3, worldSeed ^ climate.seed) * 0.7, 0.3, 1),
    startMs,
    endMs,
  };
}
