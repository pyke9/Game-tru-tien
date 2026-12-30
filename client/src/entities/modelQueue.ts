/**
 * Hàng tải model theo nhu cầu (I2). File thuần, không import Three.js.
 * Mỗi `key` (một người, một loài) cần vài file; ai đang cần thì giữ một `Hold` với khoảng cách tới camera.
 * File của key gần nhất được tải trước; không còn ai giữ thì bỏ khỏi hàng, đang tải dở thì ngắt.
 */

/** Khoảng cách dành cho nhân vật của mình: xong hết phần này mới tới người khác. */
export const SELF = -1;
/** Số file xử lý cùng lúc. */
const LIMIT = 6;
/** Giãn cách các đợt tự thử lại (giây). Hết danh sách thì dừng, chờ mạng báo có lại hoặc người chơi bấm Thử lại. */
export const RETRY_ROUNDS = [5, 15, 30, 60, 120] as const;

export interface Task {
  /** `full`: đủ cả; `part`: dùng được nhưng còn thiếu ảnh. Ném lỗi nếu không dùng được. */
  run(signal: AbortSignal): Promise<'full' | 'part'>;
}
interface Job extends Task {
  name: string;
  keys: string[];
  state: 'idle' | 'busy' | 'full' | 'part' | 'fail';
  round: number;
  /** Lần tải gần nhất không trọn vẹn; đang thử lại vẫn giữ, để dòng báo không chớp tắt. */
  failed: boolean;
  stop: AbortController | null;
}
/** `loading`: chưa có gì để hiện; `poor`: đang dùng hình tạm hoặc thiếu ảnh, sẽ thử lại; `null`: xong hoặc không có file. */
export type ModelState = 'loading' | 'poor' | null;
export interface Hold {
  /** Đổi khoảng cách; `Infinity` là tạm thời không cần. */
  near(dist: number): void;
  drop(): void;
}
/** `retrying` sai nghĩa là đã hết lượt tự thử. */
export interface ModelHealth { missing: number; retrying: boolean }

export class ModelQueue {
  private jobs = new Map<string, Job>();
  private needs = new Map<string, { jobs: Job[]; state: ModelState; changed: boolean }>();
  private holds = new Map<string, Set<{ dist: number; cb?: () => void }>>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queued = false;
  private busy = 0;
  private health: ModelHealth = { missing: 0, retrying: false };
  private readonly watchers = new Set<(h: ModelHealth) => void>();

  /** `ready(key)` chạy trước khi báo cho người chờ, để ghép các file lại thành model. */
  constructor(private readonly ready: (key: string) => void = () => {}) {}

  /** Khai báo một file; nhiều key có thể cần chung một file. */
  add(name: string, task: Task): void {
    this.jobs.set(name, { ...task, name, keys: [], state: 'idle', round: 0, failed: false, stop: null });
  }
  /** Khai báo các file của một key, file cần trước đứng trước. */
  need(key: string, files: readonly string[]): void {
    const jobs = files.map((f) => this.jobs.get(f)!);
    for (const j of jobs) j.keys.push(key);
    this.needs.set(key, { jobs, state: 'loading', changed: false });
  }
  /** Mọi key đã khai báo. */
  get keys(): string[] {
    return [...this.needs.keys()];
  }
  state(key: string): ModelState {
    return this.needs.get(key)?.state ?? null;
  }

  /** Giữ một key; `cb` chạy mỗi khi model của nó có bản tốt hơn, kể cả lần đầu thất bại (để hiện hình tạm). */
  hold(key: string, dist = 0, cb?: () => void): Hold {
    let set = this.holds.get(key);
    if (!set) this.holds.set(key, (set = new Set()));
    const h = { dist, cb };
    set.add(h);
    this.poke();
    return {
      near: (d) => {
        if (h.dist === d) return;
        h.dist = d;
        this.poke();
      },
      drop: () => {
        if (set.delete(h)) this.poke();
      },
    };
  }

  onHealth(cb: (h: ModelHealth) => void): () => void {
    this.watchers.add(cb);
    cb(this.health);
    return () => void this.watchers.delete(cb);
  }

  /** Thử lại ngay mọi file còn thiếu và bắt đầu lại lượt tự thử. */
  retry(): void {
    for (const j of this.jobs.values()) {
      j.round = 0;
      if (j.state === 'fail' || j.state === 'part') j.state = 'idle';
    }
    this.poke();
  }

  private dist(j: Job): number {
    let best = Infinity;
    for (const k of j.keys) for (const h of this.holds.get(k) ?? []) best = Math.min(best, h.dist);
    return best;
  }

  /** Gộp nhiều thay đổi trong cùng một nhịp thành một lần xếp lại hàng. */
  private poke(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.pump();
    });
  }

  private pump(): void {
    const wait: { j: Job; d: number }[] = [];
    let mine = false;
    for (const j of this.jobs.values()) {
      if (j.state !== 'idle' && j.state !== 'busy') continue;
      const d = this.dist(j);
      if (j.state === 'busy') {
        if (d === Infinity) j.stop?.abort();
      } else if (d < Infinity) wait.push({ j, d });
      if (d === SELF) mine = true;
    }
    wait.sort((a, b) => a.d - b.d);
    for (const { j, d } of wait) {
      if (this.busy >= LIMIT || (mine && d !== SELF)) break;
      void this.start(j);
    }
    this.plan();
  }

  private async start(j: Job): Promise<void> {
    const stop = (j.stop = new AbortController());
    const had = j.keys.map((k) => this.needs.get(k)!);
    j.state = 'busy';
    this.busy++;
    try {
      j.state = await j.run(stop.signal);
      for (const n of had) n.changed = true;
    } catch (e) {
      j.state = stop.signal.aborted ? 'idle' : 'fail';
      if (!stop.signal.aborted) console.warn('[model] Không tải được file', { url: j.name, error: String(e) });
    }
    this.busy--;
    j.stop = null;
    if (j.state !== 'idle') {
      j.failed = j.state !== 'full';
      // Lỗi mới không phải chờ chung giờ hẹn dài của những file đã lỗi nhiều lần.
      if (j.failed && j.round === 0) {
        clearTimeout(this.timer);
        this.timer = undefined;
      }
    }
    for (const k of j.keys) this.settle(k);
    this.pump();
  }

  /** Key đã thử đủ mọi file thì báo một lần, không báo theo từng file. */
  private settle(key: string): void {
    const n = this.needs.get(key)!;
    if (n.jobs.some((j) => j.state === 'idle' || j.state === 'busy')) return;
    const first = n.state === 'loading';
    n.state = n.jobs.every((j) => j.state === 'full') ? null : 'poor';
    if (!first && !n.changed) return;
    n.changed = false;
    this.ready(key);
    for (const h of [...(this.holds.get(key) ?? [])]) {
      try {
        h.cb?.();
      } catch (e) {
        console.error('[model] Không dựng được hình', { key, error: String(e) });
      }
    }
  }

  /** Đặt giờ thử lại cho file lỗi còn người cần, và báo tình trạng. */
  private plan(): void {
    const bad = [...this.jobs.values()].filter((j) => (j.state === 'fail' || j.state === 'part') && this.dist(j) < Infinity);
    const next = Math.min(...bad.filter((j) => j.round < RETRY_ROUNDS.length).map((j) => j.round));
    if (next === Infinity) {
      clearTimeout(this.timer);
      this.timer = undefined;
    } else this.timer ??= setTimeout(() => this.again(), RETRY_ROUNDS[next] * 1000);
    const trying = [...this.jobs.values()].filter((j) => j.failed && (j.state === 'idle' || j.state === 'busy') && this.dist(j) < Infinity).length;
    this.report({ missing: bad.length + trying, retrying: next !== Infinity || trying > 0 });
  }
  private again(): void {
    this.timer = undefined;
    for (const j of this.jobs.values()) {
      if ((j.state !== 'fail' && j.state !== 'part') || j.round >= RETRY_ROUNDS.length || this.dist(j) === Infinity) continue;
      j.round++;
      j.state = 'idle';
    }
    this.pump();
  }
  private report(h: ModelHealth): void {
    if (h.missing === this.health.missing && h.retrying === this.health.retrying) return;
    this.health = h;
    for (const cb of this.watchers) cb(h);
  }

  /** Đang tải hoặc sắp xếp lại hàng. */
  get active(): boolean {
    return this.queued || this.busy > 0;
  }
  stop(): void {
    clearTimeout(this.timer);
    for (const j of this.jobs.values()) j.stop?.abort();
    this.holds.clear();
    this.report({ missing: 0, retrying: false });
  }
}
