import { describe, expect, it } from 'vitest';
import { WATER_LEVEL } from '../shared/constants';
import { WATERFALLS, validateWaterfalls, waterfallById } from '../shared/data/waterfalls';
import { getHeightfield } from '../shared/terrain';
import { WATERFALL_AUDIO_RANGE, waterfallGain } from '../client/src/audio/spatial';

describe('Waterfalls and spatial audio', () => {
  it('waterfallGain: in [0,1], non-increasing and silent at 60 m (Property 38)', () => {
    let prev = Infinity;
    for (let d = 0; d <= 200; d += 0.25) {
      const g = waterfallGain(d);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      expect(g).toBeLessThanOrEqual(prev + 1e-12);
      prev = g;
      if (d >= WATERFALL_AUDIO_RANGE) expect(g).toBe(0);
    }
    expect(waterfallGain(0)).toBe(1);
    expect(waterfallGain(30)).toBeCloseTo(0.25, 10);
    expect(waterfallGain(-5)).toBe(0);
    expect(waterfallGain(Number.NaN)).toBe(0);
    expect(waterfallGain(Infinity)).toBe(0);
  });

  it('declares at least 3 waterfalls at cliffs next to water with valid data', () => {
    expect(WATERFALLS.length).toBeGreaterThanOrEqual(3);
    const hf = getHeightfield();
    const errors = validateWaterfalls(hf);
    expect(errors).toEqual([]);
    // Each waterfall: top on a steep slope, bottom near water level, descending.
    for (const w of WATERFALLS) {
      expect(w.id).toBeTruthy();
      expect(waterfallById(w.id)).toBe(w);
      const slope = (Math.atan(hf.slopeAt(w.top.x, w.top.z)) * 180) / Math.PI;
      expect(slope).toBeGreaterThanOrEqual(15);
      expect(w.top.y).toBeGreaterThan(w.bottom.y);
      expect(Math.abs(w.bottom.y - WATER_LEVEL)).toBeLessThan(0.5);
    }
    // Ids are unique.
    expect(new Set(WATERFALLS.map((w) => w.id)).size).toBe(WATERFALLS.length);
  });
});
