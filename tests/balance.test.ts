import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../shared/data/items';
import { validateBalanceData } from '../shared/balance';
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
