import fc from 'fast-check';
import { nearShadowSet } from '../client/src/world/nearShadow';
import { describe, expect, it } from 'vitest';
import { LOD_LIMITS, assignLod } from '../client/src/entities/lod';
import { BuildQueue } from '../client/src/entities/buildQueue';

describe('assignLod', () => {
  it('gần trước được full, quá số lượng thì reduced, xa thì proxy, ngoài 200 m thì ẩn', () => {
    expect(assignLod([10, 50, 130, 250], 'high')).toEqual(['full', 'full', 'proxy', 'hidden']);
    // Thấp: fullDist 40 nên 50 m chỉ còn reduced.
    expect(assignLod([10, 50, 130, 250], 'low')).toEqual(['full', 'reduced', 'proxy', 'hidden']);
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
