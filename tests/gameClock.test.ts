import { describe, expect, it } from 'vitest';
import { CLIMATE_ZONE_IDS } from '../shared/data/climate';
import { MIN_NIGHT_RATIO, skyState } from '../client/src/world/skyState';
import { WEATHER_BLEND_SECONDS, particleBudget, weatherBlend } from '../client/src/world/weatherState';
import {
  DEFAULT_DAY_MINUTES,
  WEATHER_SLOT_MS,
  dayPhase,
  gameHours,
  weatherAt,
  weatherBoundary,
} from '../shared/gameClock';

describe('Game Clock and weather', () => {
  it('matches civil local time when a day is 1440 minutes', () => {
    const ms = Date.UTC(2026, 0, 2, 12, 30, 0);
    expect(gameHours(ms, 1440, 'UTC')).toBeCloseTo(12.5, 5);
    expect(gameHours(ms, DEFAULT_DAY_MINUTES, 'UTC')).toBeGreaterThanOrEqual(0);
    expect(gameHours(ms, DEFAULT_DAY_MINUTES, 'UTC')).toBeLessThan(24);
  });

  it('uses exact day phase boundaries', () => {
    expect(dayPhase(3.999)).toBe('night');
    expect(dayPhase(4)).toBe('dawn');
    expect(dayPhase(5)).toBe('day');
    expect(dayPhase(18)).toBe('dusk');
    expect(dayPhase(19)).toBe('night');
  });

  it('weather boundaries yield periods between 20 and 40 minutes', () => {
    for (let k = -100; k < 200; k++) {
      const duration = weatherBoundary(123, k + 1) - weatherBoundary(123, k);
      expect(duration).toBeGreaterThanOrEqual(20 * 60_000);
      expect(duration).toBeLessThanOrEqual(40 * 60_000);
      expect(Math.abs(duration - WEATHER_SLOT_MS)).toBeLessThanOrEqual(10 * 60_000);
    }
  });

  it('is deterministic, forbids snow and never repeats a kind three times', () => {
    for (const zone of CLIMATE_ZONE_IDS) {
      const states = Array.from({ length: 160 }, (_, k) => weatherAt(zone, weatherBoundary(0x51a7, k) + 1, 20261210));
      expect(states).toEqual(states.map((x) => weatherAt(zone, x.startMs + 1, 20261210)));
      expect(states.some((x) => x.kind === 'snow')).toBe(false);
      for (let i = 2; i < states.length; i++) {
        expect(states[i].kind === states[i - 1].kind && states[i].kind === states[i - 2].kind).toBe(false);
      }
    }
  });

  it('keeps total night lighting at least 25% of noon', () => {
    const noon = skyState(12, { kind: 'clear', intensity: 0 });
    const noonTotal = noon.sunIntensity + noon.ambient;
    for (const hour of [0, 1, 2, 3, 19, 20, 21, 22, 23]) {
      const night = skyState(hour, { kind: 'clear', intensity: 0 });
      expect(night.sunIntensity + night.ambient).toBeGreaterThanOrEqual(noonTotal * MIN_NIGHT_RATIO);
    }
  });

  it('maps fog intensity to 95% visibility between 60 and 120 metres', () => {
    for (let intensity = 0; intensity <= 1; intensity += 0.05) {
      const state = skyState(12, { kind: 'fog', intensity });
      const visibility = -Math.log(0.05) / state.fogDensity;
      expect(visibility).toBeGreaterThanOrEqual(60);
      expect(visibility).toBeLessThanOrEqual(120);
    }
  });

  it('blends weather monotonically over 30 seconds', () => {
    let previous = weatherBlend(-1);
    for (let t = 0; t <= WEATHER_BLEND_SECONDS + 1; t += 0.25) {
      const current = weatherBlend(t);
      expect(current).toBeGreaterThanOrEqual(previous);
      previous = current;
    }
    expect(weatherBlend(0)).toBe(0);
    expect(weatherBlend(WEATHER_BLEND_SECONDS)).toBe(1);
  });

  it('limits low-quality weather particles to 30% of high quality', () => {
    for (const kind of ['clear', 'cloudy', 'rain', 'fog', 'snow'] as const) {
      for (let intensity = 0; intensity <= 1; intensity += 0.05) {
        const high = particleBudget(kind, intensity, 'high');
        expect(particleBudget(kind, intensity, 'low')).toBeLessThanOrEqual(high * 0.3);
      }
    }
  });
});
