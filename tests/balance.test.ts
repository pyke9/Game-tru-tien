import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getItem, ITEMS, TIER_LEVELS, weaponFor } from '../shared/data/items';
import { SPAWN_ZONES, TRIAL_ZONES, monsterExp } from '../shared/data/monsters';
import { expToNext, MAX_LEVEL, REALMS } from '../shared/progression';
import { enhanceCost, MAX_ENHANCE } from '../shared/forge';
import { SECTS } from '../shared/data/sects';
import { ENHANCEMENT_TABLES, EXP_TIME_TARGETS, FARM_MONSTER, levelEstimate, realmSeconds, tierForLevel, zoneBudget, validateBalanceData } from '../shared/balance';
import { PBT_PARAMS } from './arbitraries';

const fin = (min: number, max: number) => fc.double({ min, max, noNaN: true });

const validTargetsArb = fc.array(
  fc.record({ realmId: fc.constantFrom('luyen_khi', 'truc_co', 'kim_dan', 'nguyen_anh'), minSec: fin(0, 5000) }),
  { maxLength: 4 },
).map((rows) => {
  let level = 0;
  return rows.map((r) => {
    level += 1 + Math.floor(r.minSec) % 5;
    return { realmId: r.realmId, level, minSec: Math.floor(r.minSec), maxSec: Math.ceil(r.minSec) + 10 };
  });
});

const validBalanceArb = fc.record({
  expTimeTargets: validTargetsArb,
  karma: fc.record({
    karmaPerKill: fin(0, 100),
    expLossPct: fin(0, 80),
    goldDropPct: fin(0, 50),
    yellowThreshold: fin(0, 10),
    decaySeconds: fin(1, 120),
    orangeThreshold: fin(11, 40),
    redThreshold: fin(41, 100),
  }),
  dpsTolerance: fin(0, 1),
  GOLD_DROP_MULT: fin(Number.MIN_VALUE, 10),
  ITEM_DROP_MULT: fin(Number.MIN_VALUE, 10),
  QUEST_DROP_MULT: fin(Number.MIN_VALUE, 10),
});

type Balance = {
  expTimeTargets: { realmId: string; level: number; minSec: number; maxSec: number }[];
  karma: Record<string, number>;
  dpsTolerance: number;
  GOLD_DROP_MULT: number;
  ITEM_DROP_MULT: number;
  QUEST_DROP_MULT: number;
};

const BAD_NUM = fc.oneof(
  fc.double({ max: -Number.MIN_VALUE, noNaN: true }),
  fc.constant(Number.NaN),
  fc.constant(Number.POSITIVE_INFINITY),
  fc.constant(Number.NEGATIVE_INFINITY),
);

function corrupt(base: Balance, kind: number, index: number, bad: number): Balance {
  const copy: Balance = structuredClone(base);
  const target = copy.expTimeTargets.length ? index % copy.expTimeTargets.length : -1;
  switch (kind) {
    case 0: // giá trị âm / không hữu hạn ở một trường số
      copy.dpsTolerance = bad;
      break;
    case 1: // mốc thời gian trong bảng không tăng dần theo cấp
      copy.expTimeTargets = [{ realmId: 'truc_co', level: 2, minSec: 1, maxSec: 5 }, { realmId: 'luyen_khi', level: 1, minSec: 1, maxSec: 5 }];
      break;
    case 2: // minSec > maxSec
      copy.expTimeTargets = [{ realmId: 'luyen_khi', level: 1, minSec: 20, maxSec: 10 }];
      break;
    case 3: // ngưỡng karma không tăng
      copy.karma.orangeThreshold = copy.karma.yellowThreshold;
      break;
    case 4: // ngưỡng karma đỏ ≤ cam
      copy.karma.redThreshold = copy.karma.orangeThreshold - 1;
      break;
    case 5: // hệ số rơi bằng 0
      copy.ITEM_DROP_MULT = 0;
      break;
    case 6: // hệ số rơi không hữu hạn
      copy.GOLD_DROP_MULT = bad;
      break;
    case 7: // số âm trong bảng mục tiêu
      copy.expTimeTargets = target >= 0
        ? copy.expTimeTargets.map((r, i) => (i === target ? { ...r, minSec: -1 } : r))
        : [{ realmId: 'luyen_khi', level: 1, minSec: -1, maxSec: 1 }];
      break;
    default: // giá trị trong karma là NaN
      copy.karma.karmaPerKill = Number.NaN;
      break;
  }
  return copy;
}

describe('balance data validation', () => {
  // Feature: gameplay-polish-pre-deploy, Property 46: Dữ liệu cân bằng không hợp lệ luôn bị phát hiện
  it('accepts every valid balance table and reports at least one error for every corrupted table', () => {
    fc.assert(
      fc.property(validBalanceArb, (valid) => {
        expect(validateBalanceData(valid)).toEqual([]);
      }),
      PBT_PARAMS,
    );

    fc.assert(
      fc.property(validBalanceArb, fc.integer({ min: 0, max: 8 }), fc.nat(10), BAD_NUM, (valid, kind, index, bad) => {
        const broken = corrupt(valid, kind, index, bad);
        expect(validateBalanceData(broken).length).toBeGreaterThan(0);
      }),
      PBT_PARAMS,
    );
  });

  it('detects negative, non-finite, unordered target, and invalid drop values', () => {
    fc.assert(fc.property(BAD_NUM, bad => {
      expect(validateBalanceData({ value: bad }).length).toBeGreaterThan(0);
      expect(validateBalanceData({ expTimeTargets: [{ level: 3 }, { level: 2 }] }).length).toBeGreaterThan(0);
      expect(validateBalanceData({ ITEM_DROP_MULT: 0 }).length).toBeGreaterThan(0);
    }), PBT_PARAMS);
  });

  it('accepts valid empty targets and finite non-negative values', () => {
    expect(validateBalanceData()).toEqual([]);
    expect(validateBalanceData({ expTimeTargets: [], dpsTolerance: 0.25, GOLD_DROP_MULT: 2 })).toEqual([]);
  });
});

describe('giá vật phẩm', () => {
  // Feature: gameplay-polish-pre-deploy, Property 43: Giá bán không bao giờ vượt giá mua
  it('bán không vượt quá giá mua với mọi vật phẩm bán được', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ITEMS), (item) => {
        if (item.buy > 0 && item.sell > 0) expect(item.sell).toBeLessThanOrEqual(item.buy);
      }),
      PBT_PARAMS,
    );
    for (const item of ITEMS) {
      if (item.buy > 0 && item.sell > 0) expect(item.sell, item.id).toBeLessThanOrEqual(item.buy);
      if (item.kind === 'quest') {
        // Vật phẩm nhiệm vụ không bán tại shop và cũng không bán lấy vàng.
        expect(item.buy, item.id).toBe(0);
        expect(item.sell, item.id).toBe(0);
      }
      // buy = 0 nghĩa là không bán tại shop; vật phẩm không bán tại shop vẫn có thể bán lại lấy vàng.
      if (item.buy === 0) expect(item.sell, item.id).toBeGreaterThanOrEqual(0);
    }
  });
});

it('Property 41: same-level solo grinding fits the realm budgets',()=>{
  expect(EXP_TIME_TARGETS.map(t=>t.realmId)).toEqual(REALMS.map(r=>r.id));
  for (const t of EXP_TIME_TARGETS) {
    expect(realmSeconds(t.realmId)).toBeGreaterThanOrEqual(t.minSec);
    expect(realmSeconds(t.realmId)).toBeLessThanOrEqual(t.maxSec);
  }
  fc.assert(fc.property(fc.constantFrom(...EXP_TIME_TARGETS),fc.integer({min:90,max:110}),(t,pct)=>{
    const realm = REALMS.find(r=>r.id===t.realmId)!;
    let seconds = 0;
    for (let l=realm.minLevel;l<=realm.maxLevel;l++) {
      seconds += expToNext(l)*60/(monsterExp(FARM_MONSTER,l)*t.killsPerMinute);
    }
    expect(realmSeconds(t.realmId)).toBeCloseTo(seconds);
    expect(seconds*100/pct).toBeGreaterThanOrEqual(t.minSec*0.8);
    expect(seconds*100/pct).toBeLessThanOrEqual(t.maxSec*1.2);
  }),PBT_PARAMS);
  expect(levelEstimate(MAX_LEVEL).seconds).toBe(0);
});

it('Property 42: every zone covers 60% of the next entry level and basic supplies',()=>{
  const zones = SPAWN_ZONES.filter((z) => !TRIAL_ZONES.has(z.id));
  for (const z of zones) {
    const {exp,required,gold} = zoneBudget(z);
    expect(exp,z.id).toBeGreaterThanOrEqual(required*0.6);
    const tier = tierForLevel(z.minLevel);
    const potion = tier===1?1:2;
    const supplies = getItem('pot_hp_'+potion)!.buy+getItem('pot_mp_'+potion)!.buy;
    for (const s of SECTS) {
      const upgrade = enhanceCost(getItem(weaponFor(s.id,tier)),0)!;
      expect(gold,z.id).toBeGreaterThanOrEqual(supplies+upgrade.gold);
    }
  }
  fc.assert(fc.property(fc.constantFrom(...zones),fc.integer({min:0,max:100}),(z,pct)=>{
    const {exp,required} = zoneBudget(z);
    const initial = Math.floor(expToNext(z.minLevel)*pct/100);
    expect(exp).toBeGreaterThanOrEqual((required-initial)*0.6);
  }),PBT_PARAMS);
});

it('all tiers cover +1 through +10 with increasing cumulative costs including lost ranks',()=>{
  expect(ENHANCEMENT_TABLES).toHaveLength(TIER_LEVELS.length);
  ENHANCEMENT_TABLES.forEach((rows,i)=>{
    expect(rows).toHaveLength(MAX_ENHANCE);
    for (const [e,row] of rows.entries()) {
      expect(row.level).toBe(e+1);
      const cost = enhanceCost(getItem(weaponFor(SECTS[0].id,i+1)),e)!;
      expect(row.cost).toEqual(cost);
      for (const key of ['attempts','gold','stones'] as const) {
        const prev = rows[e-1]?.[key] ?? 0;
        const failed = cost.risky ? rows[e-2][key] : prev;
        const price = key==='attempts'?1:cost[key];
        expect(row[key]).toBeGreaterThan(prev);
        expect(row[key]*cost.rate).toBeCloseTo(price+prev-(1-cost.rate)*failed,6);
      }
    }
  });
  expect(validateBalanceData({curve:[{level:1,exp:100},{level:2,exp:90}]})).not.toEqual([]);
});
