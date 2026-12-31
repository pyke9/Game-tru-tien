/** Quá số này thì thôi giữ thêm, để đổi đồ họa nhiều lần cũng không phình bộ nhớ. */
const MAX_KEPT = 400;

/**
 * Three.js xóa shader ngay khi vật liệu cuối cùng dùng nó bị hủy. Hiệu ứng chiêu bật tắt liên tục nên cùng một shader
 * bị biên dịch lại mỗi vài giây, mỗi lần đứng hình 30–40 ms. Giữ thêm một lượt dùng thì shader ở lại cho lần sau.
 */
export class ProgramKeeper {
  private readonly kept = new WeakSet<object>();
  private count = 0;
  private seen = 0;

  /** Gọi sau mỗi khung vẽ; chỉ duyệt khi có shader mới. */
  hold(programs: readonly { usedTimes: number }[] | null): void {
    if (!programs || programs.length === this.seen) return;
    for (const p of programs) {
      if (this.kept.has(p) || this.count >= MAX_KEPT) continue;
      this.kept.add(p);
      p.usedTimes++;
      this.count++;
    }
    this.seen = programs.length;
  }
}
