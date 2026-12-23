import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { isRedKarma, karmaColor, KARMA_THRESHOLDS } from '../shared/karma';

describe('karma color', () => {
  // Feature: gameplay-polish-pre-deploy, Property 33: karma color follows thresholds
  it('classifies every finite karma value according to thresholds', () => {
    fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), karma => {
      const expected = karma >= KARMA_THRESHOLDS.red ? 'red'
        : karma >= KARMA_THRESHOLDS.orange ? 'orange'
        : karma > KARMA_THRESHOLDS.yellow ? 'yellow' : 'none';
      expect(karmaColor(karma)).toBe(expected);
      expect(isRedKarma(karma)).toBe(karma >= KARMA_THRESHOLDS.red);
    }), { numRuns: 100 });
  });
  it('handles threshold edges and non-finite values', () => {
    expect(karmaColor(0)).toBe('none');
    expect(karmaColor(0.5)).toBe('yellow');
    expect(karmaColor(KARMA_THRESHOLDS.orange)).toBe('orange');
    expect(karmaColor(KARMA_THRESHOLDS.red)).toBe('red');
    expect(karmaColor(Number.NaN)).toBe('none');
    expect(karmaColor(Number.POSITIVE_INFINITY)).toBe('none');
  });
});
