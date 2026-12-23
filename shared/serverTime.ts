import { DEFAULT_TZ } from './gameClock';
export { DEFAULT_TZ };
export const DAILY_RESET = '05:00';
export const BOSS_CUE_OFFSETS_SEC = [600, 300, 60] as const;
const DAY = 86400000;
const formats = new Map<string, Intl.DateTimeFormat>();

// Encode the local calendar fields as UTC for date arithmetic only.
function wall(ms: number, tz: string): number {
  let fmt = formats.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    formats.set(tz, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(ms).map(p => [p.type, Number(p.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

function dayOf(ms: number, tz: string): number {
  return Math.floor(wall(ms, tz) / DAY) * DAY;
}

// At DST changes skip nonexistent local minutes and use only the first occurrence of a repeated one.
function occurrence(day: number, time: string, tz: string): number | undefined {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new RangeError('Invalid schedule time ' + time);
  const [h, m] = time.split(':').map(Number);
  const target = day + (60 * h + m) * 60000;
  const offsets = new Set([-DAY, 0, DAY].map(delta => wall(target + delta, tz) - (target + delta)));
  return [...offsets].map(off => target - off).sort((a, b) => a - b).find(ms => wall(ms, tz) === target);
}

function adjacent(now: number, time: string, tz: string, direction: 1 | -1): number {
  const day = dayOf(now, tz);
  for (let i = 0; i <= 3; i++) {
    const ms = occurrence(day + direction * i * DAY, time, tz);
    if (ms !== undefined && (direction === 1 ? ms > now : ms <= now)) return ms;
  }
  throw new RangeError('Cannot resolve schedule in ' + tz);
}

export function nextBossSpawns(now: number, times: readonly string[], tz = DEFAULT_TZ): number[] {
  return times.map(t => adjacent(now, t, tz, 1)).sort((a, b) => a - b);
}

export function lastDailyReset(now: number, hhmm = DAILY_RESET, tz = DEFAULT_TZ): number {
  return adjacent(now, hhmm, tz, -1);
}

export function activeBossWindow(now: number, times: readonly string[], durationSec: number, tz = DEFAULT_TZ): number | null {
  const spawn = Math.max(...times.map(t => adjacent(now, t, tz, -1)));
  return now - spawn < durationSec * 1000 ? spawn : null;
}

export interface BossCue { at: number; spawnMs: number; offsetSec: number }

export function bossCuesBetween(prevMs: number, nowMs: number, times: readonly string[], tz = DEFAULT_TZ): BossCue[] {
  const cues: BossCue[] = [];
  if (nowMs <= prevMs) return cues;
  const end = dayOf(nowMs + BOSS_CUE_OFFSETS_SEC[0] * 1000, tz);
  for (let day = dayOf(prevMs, tz); day <= end; day += DAY) {
    for (const time of times) {
      const spawnMs = occurrence(day, time, tz);
      if (spawnMs === undefined) continue;
      for (const offsetSec of BOSS_CUE_OFFSETS_SEC) {
        const at = spawnMs - offsetSec * 1000;
        if (prevMs < at && at <= nowMs) cues.push({ at, spawnMs, offsetSec });
      }
    }
  }
  return cues.sort((a, b) => a.at - b.at);
}
