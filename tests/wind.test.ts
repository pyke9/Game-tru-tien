import { describe, expect, it } from 'vitest';
import type { WeatherKind, WeatherState } from '../shared/gameClock';
import { MAX_WIND_TURN_PER_MIN, SHELTER_WIND, WIND_STRENGTH, windAt } from '../shared/wind';

const weather = (kind: WeatherKind, intensity = 1): WeatherState => ({
  zoneId: 'thanh_van', kind, intensity, startMs: 0, endMs: 30 * 60_000,
});

const angleBetween = (ax: number, az: number, bx: number, bz: number) =>
  Math.acos(Math.min(1, Math.max(-1, ax * bx + az * bz)));

describe('Wind_Field', () => {
  it('bảng sức gió và hằng số đúng bảng con số', () => {
    expect(WIND_STRENGTH).toEqual({ clear: 0.2, cloudy: 0.4, rain: 0.7, snow: 0.5, fog: 0.1 });
    expect(MAX_WIND_TURN_PER_MIN).toBeCloseTo(Math.PI / 6, 12);
    expect(SHELTER_WIND).toBe(0.2);
  });

  it('tất định: cùng đầu vào cho cùng kết quả', () => {
    const t = 1_765_000_000_000;
    expect(windAt(t, weather('rain', 0.6), 42)).toEqual(windAt(t, weather('rain', 0.6), 42));
  });

  it('hướng là vector đơn vị, sức gió theo loại và cường độ', () => {
    const t = 1_765_000_123_456;
    for (const kind of Object.keys(WIND_STRENGTH) as WeatherKind[]) {
      const full = windAt(t, weather(kind, 1), 7);
      expect(Math.hypot(full.dirX, full.dirZ)).toBeCloseTo(1, 9);
      expect(full.strength).toBeCloseTo(WIND_STRENGTH[kind], 12);
      const weak = windAt(t, weather(kind, 0.3), 7);
      expect(weak.strength).toBeCloseTo(WIND_STRENGTH[kind] * 0.72, 12);
      expect(weak.strength).toBeGreaterThanOrEqual(0);
      expect(full.strength).toBeLessThanOrEqual(1);
    }
  });

  it('hướng đổi không quá 30° mỗi phút và có thay đổi theo thời gian', () => {
    const w = weather('cloudy');
    const start = 1_765_000_000_000;
    let maxStep = 0;
    let totalTurn = 0;
    for (let i = 0; i < 2000; i++) {
      const t = start + i * 17_777;
      const a = windAt(t, w, 123);
      const b = windAt(t + 60_000, w, 123);
      const d = angleBetween(a.dirX, a.dirZ, b.dirX, b.dirZ);
      maxStep = Math.max(maxStep, d);
      totalTurn += d;
    }
    expect(maxStep).toBeLessThanOrEqual(MAX_WIND_TURN_PER_MIN + 1e-9);
    expect(totalTurn).toBeGreaterThan(0);
  });

  it('Zone khác seed có hướng khác nhau', () => {
    const t = 1_765_000_000_000;
    const a = windAt(t, weather('clear'), 1);
    const b = windAt(t, weather('clear'), 2);
    expect(a.dirX === b.dirX && a.dirZ === b.dirZ).toBe(false);
  });
});
