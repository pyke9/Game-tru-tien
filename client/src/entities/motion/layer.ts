import * as THREE from 'three';

/** Mỗi clip tách thân trên, thân dưới để vừa chạy vừa chém mà chân không khựng; tách một lần rồi dùng chung. */
const splitCache = new WeakMap<THREE.AnimationClip, [THREE.AnimationClip, THREE.AnimationClip]>();
function split(clip: THREE.AnimationClip, upper: RegExp): [THREE.AnimationClip, THREE.AnimationClip] {
  let r = splitCache.get(clip);
  if (!r) {
    const up = clip.tracks.filter((t) => upper.test(t.name));
    const low = clip.tracks.filter((t) => !upper.test(t.name));
    r = [new THREE.AnimationClip(`${clip.name}^`, clip.duration, up), new THREE.AnimationClip(`${clip.name}_`, clip.duration, low)];
    splitCache.set(clip, r);
  }
  return r;
}

/** Một tầng động tác (thân trên hoặc thân dưới): trộn mượt giữa các clip, tổng trọng số luôn bằng 1. */
export class Layer {
  private readonly actions = new Map<string, THREE.AnimationAction>();
  /** Trọng số và tốc độ đổi trọng số của từng clip đang trộn. */
  private readonly weight = new Map<string, { w: number; v: number }>();
  current = '';
  /** Khóa của clip hiện tại; bản đôi mang thêm dấu `'`. */
  private key = '';
  constructor(private readonly mixer: THREE.AnimationMixer, clips: readonly THREE.AnimationClip[], half: 0 | 1, upper: RegExp, private readonly gaits: Readonly<Record<string, unknown>>) {
    for (const c of clips) this.actions.set(c.name, mixer.clipAction(split(c, upper)[half]));
  }
  /** `restart`: phát lại từ đầu dù đang là clip này, trộn từ dáng cũ sang bằng bản đôi để không giật về đầu clip. */
  play(name: string, restart: boolean): void {
    if (name === this.current && !restart) return;
    const base = this.actions.get(name);
    if (!base) return;
    const key = name === this.current && this.key === name ? `${name}'` : name;
    let a = this.actions.get(key);
    if (!a) this.actions.set(key, (a = this.mixer.clipAction(base.getClip().clone())));
    const old = this.actions.get(this.key);
    if (!a.isRunning() || !((this.weight.get(key)?.w ?? 0) > 0.01) || restart) {
      a.reset().play();
      // Đổi giữa các kiểu bước: giữ nguyên nhịp chân.
      if (old && name in this.gaits && this.current in this.gaits) a.time = (old.time / old.getClip().duration) * a.getClip().duration;
    }
    this.current = name;
    this.key = key;
    if (!this.weight.has(key)) this.weight.set(key, { w: 0, v: 0 });
  }
  /** Nhịp hiện tại của clip đang phát, 0..1. */
  phase(): number {
    const a = this.actions.get(this.key);
    return a ? a.time / a.getClip().duration : 0;
  }
  /** `at` khác null thì đặt clip hiện tại ở đúng giây đó, không tự chạy. */
  update(dt: number, fade: number, speed: number, at: number | null): void {
    // Lò xo tắt dần tới hạn: khởi đầu êm, không bật mạnh ở khung đầu, và cho cùng kết quả ở 30 hay 60 FPS.
    const o = fade > 0 ? 5.8 / fade : 0;
    const e = Math.exp(-o * dt);
    let sum = 0;
    for (const [n, s] of this.weight) {
      const goal = n === this.key ? 1 : 0;
      if (fade <= 0) [s.w, s.v] = [goal, 0];
      else {
        const x = s.w - goal;
        const j = s.v + o * x;
        s.w = Math.max(0, goal + (x + j * dt) * e);
        s.v = (s.v - o * j * dt) * e;
      }
      sum += s.w;
    }
    // Clip duy nhất vừa bắt đầu (chưa có gì để trộn từ) thì hiện ngay.
    if (sum < 1e-6) sum = this.weight.get(this.key)!.w = 1;
    for (const [n, s] of this.weight) {
      const a = this.actions.get(n)!;
      if (n !== this.key && s.w < 0.004 && s.v <= 0) {
        a.stop();
        this.weight.delete(n);
        continue;
      }
      a.setEffectiveWeight(s.w / sum);
      if (n === this.key) {
        a.setEffectiveTimeScale(at === null ? speed : 0);
        if (at !== null) a.time = Math.min(at, a.getClip().duration - 1e-3);
      }
    }
  }
}
