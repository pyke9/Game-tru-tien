import { getItem, TIER_LEVELS, weaponFor } from './data/items';
import { getMonster, monsterExp, SPAWN_ZONES, TRIAL_ZONES, type SpawnZone } from './data/monsters';
import { SECTS } from './data/sects';
import { enhanceCost, MAX_ENHANCE } from './forge';
import { expToNext, MAX_LEVEL, realmForLevel, REALMS } from './progression';
import { QUESTS } from './data/quests';
import { LOOT, goldRange, GOLD_DROP_MULT, ITEM_DROP_MULT, QUEST_DROP_MULT } from './data/loot';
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
  killsPerMinute: number;
  minSec: number;
  maxSec: number;
}

// Solo grinding against a same-level Thanh Lang, including travel and recovery.
export const EXP_TIME_TARGETS: readonly LevelTargetSec[] = [
  { realmId:'luyen_khi', killsPerMinute:6, minSec:15*60, maxSec:20*60 },
  { realmId:'truc_co', killsPerMinute:5, minSec:30*60, maxSec:40*60 },
  { realmId:'kim_dan', killsPerMinute:4, minSec:50*60, maxSec:65*60 },
  { realmId:'nguyen_anh', killsPerMinute:3, minSec:70*60, maxSec:90*60 },
  { realmId:'hoa_than', killsPerMinute:2.5, minSec:95*60, maxSec:120*60 },
];
export const FARM_MONSTER = getMonster('thanh_lang')!;
export function levelEstimate(level: number) {
  const realm = realmForLevel(level);
  const target = EXP_TIME_TARGETS.find(t=>t.realmId===realm.id)!;
  const exp = expToNext(level);
  const perKill = monsterExp(FARM_MONSTER,level);
  const kills = exp/perKill;
  return {level,exp,perKill,kills,seconds:kills*60/target.killsPerMinute};
}

export function realmSeconds(realmId: string) {
  const realm = REALMS.find(r=>r.id===realmId)!;
  let seconds = 0;
  for (let l=realm.minLevel;l<=realm.maxLevel;l++) seconds += levelEstimate(l).seconds;
  return seconds;
}

// Standard unenhanced equipment. The tank has a separate survival range.
export const COMBAT_TARGETS = [
  {level:10, kill:[3,10], survive:[9,23], tank:[22,37]},
  {level:20, kill:[3,11], survive:[9,24], tank:[22,39]},
  {level:30, kill:[4,13], survive:[8,22], tank:[20,36]},
  {level:40, kill:[4,14], survive:[9,23], tank:[21,38]},
  {level:50, kill:[5,15], survive:[9,24], tank:[21,39]},
  {level:60, kill:[5,17], survive:[9,23], tank:[21,38]},
  {level:70, kill:[5,18], survive:[9,24], tank:[21,39]},
] as const;

export const tierForLevel = (level:number) => TIER_LEVELS.filter(min=>min<=level).length;

// Parallel starting areas both lead to the next strictly higher entry level.
export function zoneBudget(z:SpawnZone) {
  const quests = QUESTS.filter(q=>q.zoneId===z.id);
  const next = Math.min(MAX_LEVEL,...SPAWN_ZONES.filter(n=>n.minLevel>z.minLevel && !TRIAL_ZONES.has(n.id)).map(n=>n.minLevel));
  let required = 0;
  for (let l=z.minLevel;l<next;l++) required += expToNext(l);
  const exp = quests.reduce((sum,q)=>sum+q.rewards.exp,0);
  // Only guaranteed gold from quests and mandatory kills, no resale or random drops.
  const gold = quests.reduce((sum,q)=>sum+q.rewards.gold+q.objectives.reduce((n,o)=>
    n+(o.type==='kill'?goldRange(LOOT[o.monster])[0]*o.count:0),0),0);
  return {exp,required,gold};
}

// One representative weapon per tier. No protection charm. A downgrade costs
// the expected work of gaining the preceding rank again before the next try.
export function enhancementTable(tier:number) {
  const item = getItem(weaponFor(SECTS[0].id,tier));
  let attempts = 0, gold = 0, stones = 0;
  let triesStep = 0, goldStep = 0, stonesStep = 0;
  return Array.from({length:MAX_ENHANCE},(_,e)=>{
    const cost = enhanceCost(item,e)!;
    const recover = cost.risky ? 1-cost.rate : 0;
    triesStep = (1+recover*triesStep)/cost.rate;
    goldStep = (cost.gold+recover*goldStep)/cost.rate;
    stonesStep = (cost.stones+recover*stonesStep)/cost.rate;
    attempts += triesStep;
    gold += goldStep;
    stones += stonesStep;
    return {level:e+1,cost,attempts,gold,stones};
  });
}

export const ENHANCEMENT_TABLES = TIER_LEVELS.map((_,i)=>enhancementTable(i+1));

export function validateBalanceData(data: unknown = {
  karma: KARMA_BALANCE,
  dpsTolerance: DPS_BALANCE_TOLERANCE,
  expTimeTargets: EXP_TIME_TARGETS,
  expCurve: Array.from({length:MAX_LEVEL-1},(_,i)=>levelEstimate(i+1)),
  combat: COMBAT_TARGETS,
  enhancement: ENHANCEMENT_TABLES,
  GOLD_DROP_MULT, ITEM_DROP_MULT, QUEST_DROP_MULT,
}): string[] {
  const errors: string[] = [];
  const visit = (value: unknown, path: string): void => {
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) errors.push(`${path} must be finite and non-negative`);
    else if (Array.isArray(value)) {
      value.forEach((entry, index) => visit(entry, `${path}[${index}]`));
      let previous: number | undefined;
      const last = new Map<string,number>();
      for (const row of value) {
        if (!row || typeof row !== 'object') continue;
        if ('level' in row) {
          if (typeof row.level !== 'number' || (previous !== undefined && row.level <= previous)) {
            errors.push(path + ' levels must increase');
          }
          previous = row.level;
        }
        for (const key of ['exp','attempts','gold','stones']) {
          if (typeof row[key] !== 'number') continue;
          if (row[key] <= (last.get(key) ?? -1)) errors.push(path+' '+key+' must increase');
          last.set(key,row[key]);
        }
        if ('killsPerMinute' in row && !(row.killsPerMinute > 0)) errors.push(path+' invalid farm rate');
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
