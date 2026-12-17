/**
 * Hàng dựng model (Yêu cầu 15.7): chia việc dựng nhiều model qua nhiều khung hình, mỗi khung tối đa `budgetMs`.
 * File thuần, không import Three.js; đồng hồ truyền qua constructor để kiểm thử bằng đồng hồ giả.
 */
export class BuildQueue {
  private jobs: (() => void)[] = [];

  constructor(
    readonly budgetMs = 8,
    private now: () => number = () => performance.now(),
  ) {}

  /** Một job = dựng một phần model (đầu, thân, một ô trang bị, khối proxy). */
  push(job: () => void): void {
    this.jobs.push(job);
  }

  get pending(): number {
    return this.jobs.length;
  }

  /**
   * Gọi mỗi khung: chạy job theo thứ tự tới khi hết hàng hoặc đã dùng hết ngân sách; job còn lại để khung sau.
   * Job đầu tiên luôn chạy để hàng không bị kẹt. Trả số job đã chạy.
   */
  run(): number {
    const start = this.now();
    let n = 0;
    while (this.jobs.length > 0) {
      if (n > 0 && this.now() - start >= this.budgetMs) break;
      const job = this.jobs.shift()!;
      n++;
      try {
        job();
      } catch (e) {
        console.error('BuildQueue: job lỗi', e);
      }
    }
    return n;
  }
}

/** Hàng dùng chung của client; `Game` gọi `run()` mỗi khung. */
export const buildQueue = new BuildQueue();
