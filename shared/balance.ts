import { GOLD_DROP_MULT, ITEM_DROP_MULT, QUEST_DROP_MULT } from './data/loot';
export { GOLD_DROP_MULT, ITEM_DROP_MULT, QUEST_DROP_MULT, dropChance, goldRange } from './data/loot';

export const KARMA_BALANCE = {
  karmaPerKill: 10,
  expLossPct: 0.1,
  goldDropPct: 0.1,
  yellowThreshold: 0,
  decaySeconds: 60,
  orangeThreshold: 30,
  redThreshold: 60,
} as const;

export const DPS_BALANCE_TOLERANCE = 0.25;

export interface LevelTargetSec {
  realmId: string;
  minSec: number;
  maxSec: number;
}

export const EXP_TIME_TARGETS: readonly LevelTargetSec[] = [];

export function validateBalanceData(data: unknown = {
  karma: KARMA_BALANCE,
  dpsTolerance: DPS_BALANCE_TOLERANCE,
  expTimeTargets: EXP_TIME_TARGETS,
  GOLD_DROP_MULT, ITEM_DROP_MULT, QUEST_DROP_MULT,
}): string[] {
  const errors: string[] = [];
  const visit = (value: unknown, path: string): void => {
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) errors.push(`${path} must be finite and non-negative`);
    else if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, `${path}[${index}]`));
      let previous: number | undefined;
      for (const row of value) {
        if (!row || typeof row !== 'object') continue;
        if ('level' in row) {
          if (typeof row.level !== 'number' || (previous !== undefined && row.level <= previous)) {
            errors.push(path + ' levels must increase');
          }
          previous = row.level;
        }
        if ('minSec' in row && row.maxSec < row.minSec) errors.push(path + ' invalid time range');
      }
    } else if (value && typeof value === 'object') {
      if ('yellowThreshold' in value && 'orangeThreshold' in value && 'redThreshold' in value) {
        const { yellowThreshold, orangeThreshold, redThreshold } = value;
        if (!(Number(yellowThreshold) < Number(orangeThreshold) && Number(orangeThreshold) < Number(redThreshold))) {
          errors.push(path + ' karma thresholds must increase');
        }
      }
      for (const [key, entry] of Object.entries(value)) visit(entry, `${path}.${key}`);
    }
  };
  visit(data, 'data');
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    for (const key of ['GOLD_DROP_MULT', 'ITEM_DROP_MULT', 'QUEST_DROP_MULT']) {
      const n = d[key];
      if (n !== undefined && (typeof n !== 'number' || !Number.isFinite(n) || n <= 0)) errors.push(`${key} must be finite and greater than zero`);
    }
  }
  return errors;
}
