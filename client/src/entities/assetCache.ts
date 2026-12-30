/**
 * Bộ đệm asset đếm tham chiếu (Yêu cầu 14.6). Không phụ thuộc Three.js: giá trị chỉ cần `dispose()`
 * (hoặc truyền hàm giải phóng riêng), nên kiểm thử được bằng vitest không cần WebGL.
 *
 * - `acquire(key, make)`: lần đầu gọi `make()` rồi lưu; mỗi lần gọi tăng đếm 1 và trả cùng một giá trị.
 * - `release(key)`: giảm đếm 1; về 0 thì giải phóng và xóa khỏi bộ đệm. Khóa không có trong bộ đệm thì bỏ qua.
 */
export interface Disposable {
  dispose(): void;
}

export class RefCache<K, V extends Disposable> {
  private entries = new Map<K, { value: V; refs: number }>();

  constructor(private readonly free: (value: V, key: K) => void = (v) => v.dispose()) {}

  acquire(key: K, make: () => V): V {
    let e = this.entries.get(key);
    if (!e) {
      e = { value: make(), refs: 0 };
      this.entries.set(key, e);
    }
    e.refs++;
    return e.value;
  }

  release(key: K): void {
    const e = this.entries.get(key);
    if (!e) return;
    if (--e.refs > 0) return;
    this.entries.delete(key);
    this.free(e.value, key);
  }

  /** Số tham chiếu đang giữ của một khóa (0 nếu không có). */
  refs(key: K): number {
    return this.entries.get(key)?.refs ?? 0;
  }

  /** Số khóa đang có trong bộ đệm. */
  get size(): number {
    return this.entries.size;
  }

  /** Snapshot read-only các giá trị đang sống, dùng cho Debug Panel. */
  values(): readonly V[] {
    return [...this.entries.values()].map((entry) => entry.value);
  }
}

/**
 * Danh sách tham chiếu một chủ sở hữu (ví dụ một CharacterModel) đã lấy từ các RefCache.
 * `releaseAll()` trả đúng số lần đã lấy, nên nhiều model dùng chung asset không làm hỏng nhau.
 */
export class AssetLease {
  private held: { cache: RefCache<unknown, Disposable>; key: unknown }[] = [];
  private values = new Set<unknown>();

  acquire<K, V extends Disposable>(cache: RefCache<K, V>, key: K, make: () => V): V {
    const v = cache.acquire(key, make);
    this.held.push({ cache: cache as unknown as RefCache<unknown, Disposable>, key });
    this.values.add(v);
    return v;
  }

  /** Giá trị này có phải asset dùng chung lấy qua lease không (thì không được dispose thẳng). */
  holds(value: unknown): boolean {
    return this.values.has(value);
  }

  releaseAll(): void {
    const held = this.held;
    this.held = [];
    this.values.clear();
    for (const h of held) h.cache.release(h.key);
  }
}

/**
 * Việc bất đồng bộ làm một lần cho mỗi khóa: ai hỏi trong lúc đang làm hoặc sau khi xong đều nhận cùng kết quả.
 * Lần làm lỗi bị quên đi để lần hỏi sau thử lại.
 */
export class OnceCache<K, V> {
  private entries = new Map<K, Promise<V>>();
  /** Số lần thực sự làm, để kiểm tra không tải trùng. */
  made = 0;

  get(key: K, make: () => Promise<V>): Promise<V> {
    let p = this.entries.get(key);
    if (!p) {
      this.made++;
      p = make();
      this.entries.set(key, p);
      p.catch(() => this.entries.delete(key));
    }
    return p;
  }
}
