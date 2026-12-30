import fc from 'fast-check';
import { nearShadowSet } from '../client/src/world/nearShadow';
import { describe, expect, it } from 'vitest';
import { LOD_LIMITS, assignLod, assignMonsterLod } from '../client/src/entities/lod';
import { BuildQueue } from '../client/src/entities/buildQueue';

describe('assignLod', () => {
  it('gần trước được full, quá số lượng thì reduced, xa thì proxy, ngoài 200 m thì ẩn', () => {
    expect(assignLod([10, 15, 50, 130, 250], 'high')).toEqual(['full', 'full', 'reduced', 'proxy', 'hidden']);
    // Thấp: fullDist 12 nên 15 m chỉ còn reduced.
    expect(assignLod([10, 15, 50, 130, 250], 'low')).toEqual(['full', 'reduced', 'reduced', 'proxy', 'hidden']);
  });

  it('giới hạn số full theo chế độ, ưu tiên người gần', () => {
    const n = LOD_LIMITS.low.full + 5;
    const dists = Array.from({ length: n }, (_, i) => n - i); // xa tới gần
    const lv = assignLod(dists, 'low');
    expect(lv.filter((l) => l === 'full')).toHaveLength(LOD_LIMITS.low.full);
    // 5 người xa nhất (chỉ số đầu) không được full.
    expect(lv.slice(0, 5).every((l) => l === 'reduced')).toBe(true);
  });

  it('mảng rỗng và khoảng cách không hợp lệ', () => {
    expect(assignLod([], 'high')).toEqual([]);
    expect(assignLod([NaN], 'high')).toEqual(['hidden']);
  });
});

describe('BuildQueue', () => {
  it('dừng khi hết ngân sách, phần còn lại chạy ở khung sau', () => {
    let t = 0;
    const q = new BuildQueue(8, () => t);
    const done: number[] = [];
    for (let i = 0; i < 5; i++) q.push(() => (done.push(i), (t += 3)));
    expect(q.run()).toBe(3); // 3 + 3 = 6 < 8 nên chạy job thứ ba, sau đó 9 ≥ 8 thì dừng
    expect(q.pending).toBe(2);
    expect(q.run()).toBe(2);
    expect(done).toEqual([0, 1, 2, 3, 4]);
  });

  it('job đầu luôn chạy dù vượt ngân sách', () => {
    let t = 0;
    const q = new BuildQueue(8, () => t);
    q.push(() => (t += 20));
    q.push(() => (t += 1));
    expect(q.run()).toBe(1);
    expect(q.run()).toBe(1);
    expect(q.run()).toBe(0);
  });
});

describe('Near shadows', () => {
  const unit = fc.integer({ min: 0, max: 1000 }).map(n => n / 1000);
  it('62 selects the nearest eligible casters within budget', () => {
    fc.assert(fc.property(fc.array(unit), fc.integer({min:0,max:8}), (values,budget) => {
      const ds = values.map(x => x * 20);
      const selected = nearShadowSet(ds,'high',budget);
      expect(nearShadowSet(ds,'low',budget).some(Boolean)).toBe(false);
      expect(ds.filter((_,i)=>selected[i]).sort((a,b)=>a-b))
        .toEqual(ds.filter(d=>d<=15).sort((a,b)=>a-b).slice(0,budget));
    }));
  });
});

describe('Mức chi tiết của quái', () => {
  const none = (n: number) => new Array<boolean>(n).fill(false);
  it('chỉ vài con gần nhất trong tầm dùng lưới đầy đủ', () => {
    const d = [30, 5, 6, 7, 8, 9, 13];
    expect(assignMonsterLod(d, none(7), none(7), 'high')).toEqual([false, true, true, true, true, false, false]);
    expect(assignMonsterLod(d, none(7), none(7), 'low')).toEqual([false, true, true, false, false, false, false]);
  });
  it('boss và mục tiêu giữ lưới đầy đủ xa hơn, không chiếm suất của con khác', () => {
    expect(assignMonsterLod([20, 5, 6, 7, 8], none(5), [true, false, false, false, false], 'high')).toEqual([true, true, true, true, true]);
    expect(assignMonsterLod([40], none(1), [true], 'high')).toEqual([false]);
  });
  it('đứng ở ranh giới không đổi qua đổi lại', () => {
    expect(assignMonsterLod([15], [true], [false], 'high')).toEqual([true]);
    expect(assignMonsterLod([15], [false], [false], 'high')).toEqual([false]);
  });
});
