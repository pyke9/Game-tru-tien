import { describe, expect, it } from 'vitest';
import { AssetLease, RefCache } from '../client/src/entities/assetCache';

class Res {
  disposed = 0;
  dispose(): void {
    this.disposed++;
  }
}

describe('RefCache', () => {
  it('tạo một lần, dùng chung, dispose đúng một lần khi đếm về 0', () => {
    const cache = new RefCache<string, Res>();
    let made = 0;
    const make = () => (made++, new Res());
    const a = cache.acquire('k', make);
    const b = cache.acquire('k', make);
    expect(a).toBe(b);
    expect(made).toBe(1);
    expect(cache.size).toBe(1);
    cache.release('k');
    expect(a.disposed).toBe(0);
    expect(cache.size).toBe(1);
    cache.release('k');
    expect(a.disposed).toBe(1);
    expect(cache.size).toBe(0);
    cache.release('k'); // thừa: bỏ qua
    expect(a.disposed).toBe(1);
    // Lấy lại sau khi đã giải phóng thì tạo mới
    expect(cache.acquire('k', make)).not.toBe(a);
    expect(made).toBe(2);
  });

  it('dùng hàm giải phóng truyền vào', () => {
    const freed: string[] = [];
    const cache = new RefCache<string, Res>((_, k) => freed.push(k));
    cache.acquire('x', () => new Res());
    cache.release('x');
    expect(freed).toEqual(['x']);
  });
});

describe('AssetLease', () => {
  it('hai chủ sở hữu dùng chung không làm hỏng nhau', () => {
    const cache = new RefCache<string, Res>();
    const l1 = new AssetLease();
    const l2 = new AssetLease();
    const r = l1.acquire(cache, 'k', () => new Res());
    l1.acquire(cache, 'k', () => new Res()); // cùng chủ lấy 2 lần
    expect(l2.acquire(cache, 'k', () => new Res())).toBe(r);
    expect(l1.holds(r)).toBe(true);
    expect(cache.refs('k')).toBe(3);
    l1.releaseAll();
    expect(r.disposed).toBe(0);
    expect(l1.holds(r)).toBe(false);
    l1.releaseAll(); // gọi lại không trả thừa
    expect(cache.refs('k')).toBe(1);
    l2.releaseAll();
    expect(r.disposed).toBe(1);
    expect(cache.size).toBe(0);
  });
});
