/** Thời gian kéo người lên kiếm trên hình (giây). Server nâng `FLY_TAKEOFF_LIFT` mét chỉ trong một tick. */
export const RISE_TIME = 0.4;

/**
 * Độ cao để vẽ lúc cất cánh: đi mượt từ chỗ đang đứng lên độ cao thật thay vì bật lên trong một khung hình.
 * Chỉ đổi hình và camera; vị trí mô phỏng giữ nguyên.
 */
export class Rise {
  private flying: boolean | null = null;
  /** Độ cao đang vẽ lúc rời đất. */
  private from = 0;
  private t = RISE_TIME;
  private last = 0;

  /** `y` là độ cao thật, trả độ cao để vẽ. */
  step(y: number, flying: boolean, dt: number): number {
    if (flying && this.flying === false) {
      this.from = this.last;
      this.t = Math.abs(y - this.last) > 4 ? RISE_TIME : 0; // xa hơn thế là dịch chuyển, không phải cất cánh
    }
    if (!flying) this.t = RISE_TIME;
    this.flying = flying;
    this.t = Math.min(RISE_TIME, this.t + Math.max(0, dt));
    const k = this.t / RISE_TIME;
    this.last = k < 1 ? this.from + (y - this.from) * k * k * (3 - 2 * k) : y;
    return this.last;
  }
}
