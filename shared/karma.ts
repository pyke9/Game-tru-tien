import { KARMA_BALANCE } from './balance';

export const KARMA_THRESHOLDS = {
  yellow: KARMA_BALANCE.yellowThreshold,
  orange: KARMA_BALANCE.orangeThreshold,
  red: KARMA_BALANCE.redThreshold,
} as const;
export type KarmaColor = 'none' | 'yellow' | 'orange' | 'red';

export function karmaColor(karma: number): KarmaColor {
  if (!Number.isFinite(karma) || karma <= KARMA_THRESHOLDS.yellow) return 'none';
  if (karma >= KARMA_THRESHOLDS.red) return 'red';
  if (karma >= KARMA_THRESHOLDS.orange) return 'orange';
  return 'yellow';
}

export function isRedKarma(karma: number): boolean {
  return karmaColor(karma) === 'red';
}

export function karmaDecayPerSec(): number {
  return 1 / KARMA_BALANCE.decaySeconds;
}
