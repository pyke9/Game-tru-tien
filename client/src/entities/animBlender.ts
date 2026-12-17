/**
 * Anim_Blender (Yêu cầu 4.1, 4.2): trộn tư thế khi Character_Model đổi Anim_State và giới hạn tốc độ quay khớp.
 * Thuần, không phụ thuộc Three.js, để kiểm thử bằng vitest.
 */

/** Tư thế của Character_Model: góc các khớp (radian), riêng `bob` là độ nhấc thân (m). */
export type Pose = {
  bob: number;
  lean: number;
  roll: number;
  twist: number;
  chestX: number;
  legLX: number;
  legLZ: number;
  kneeL: number;
  legRX: number;
  legRZ: number;
  kneeR: number;
  shLX: number;
  shLZ: number;
  elbL: number;
  wristL: number;
  shRX: number;
  shRZ: number;
  elbR: number;
  wristR: number;
  headX: number;
  headY: number;
};

export const ZERO_POSE: Readonly<Pose> = Object.freeze({
  bob: 0,
  lean: 0,
  roll: 0,
  twist: 0,
  chestX: 0,
  legLX: 0,
  legLZ: 0,
  kneeL: 0,
  legRX: 0,
  legRZ: 0,
  kneeR: 0,
  shLX: 0,
  shLZ: 0,
  elbL: 0,
  wristL: 0,
  shRX: 0,
  shRZ: 0,
  elbR: 0,
  wristR: 0,
  headX: 0,
  headY: 0,
});

export const POSE_KEYS = Object.keys(ZERO_POSE) as readonly (keyof Pose)[];

export type AnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'fly'
  | 'ride'
  | 'cast'
  | 'attack'
  | 'hit'
  | 'dead'
  | 'npcWork'
  | 'npcSit'
  | 'npcSleep';

/** Thời lượng trộn khi cặp trạng thái không có trong `BLEND_TIME`. */
export const DEFAULT_BLEND = 0.18;
export const BLEND_MIN = 0.12;
export const BLEND_MAX = 0.25;

/** Thời lượng trộn theo cặp (từ → tới), giây; mọi giá trị trong [0,12; 0,25] (4.1). */
export const BLEND_TIME: Partial<Record<AnimState, Partial<Record<AnimState, number>>>> = {
  idle: { run: 0.15, jump: 0.12, attack: 0.12, cast: 0.15, hit: 0.12, fly: 0.25, ride: 0.25, dead: 0.25 },
  run: { idle: 0.2, jump: 0.12, attack: 0.12, cast: 0.15, hit: 0.12, fly: 0.25, ride: 0.25, dead: 0.25 },
  jump: { fall: 0.2, idle: 0.15, run: 0.15, attack: 0.12, fly: 0.25 },
  fall: { idle: 0.15, run: 0.15, jump: 0.12, attack: 0.12, fly: 0.25 },
  fly: { idle: 0.25, run: 0.25, fall: 0.25, attack: 0.12, cast: 0.15, dead: 0.25 },
  ride: { idle: 0.25, run: 0.25, attack: 0.12, dead: 0.25 },
  cast: { idle: 0.2, run: 0.15, attack: 0.12, hit: 0.12, dead: 0.25 },
  attack: { idle: 0.22, run: 0.18, cast: 0.15, hit: 0.12, fly: 0.2, dead: 0.25 },
  hit: { idle: 0.2, run: 0.18, attack: 0.12, dead: 0.25 },
  dead: { idle: 0.25, run: 0.25 },
  npcWork: { idle: 0.2, npcSit: 0.25, npcSleep: 0.25 },
  npcSit: { idle: 0.25, npcWork: 0.25, npcSleep: 0.25 },
  npcSleep: { idle: 0.25, npcSit: 0.25, npcWork: 0.25 },
};

/** Thời lượng trộn cho cặp `from → to` (giá trị khai báo hoặc `DEFAULT_BLEND`). */
export function blendTime(from: AnimState, to: AnimState): number {
  return BLEND_TIME[from]?.[to] ?? DEFAULT_BLEND;
}

/** Mỗi khớp đổi tối đa 15° trong 1/60 giây (4.2). */
export const MAX_JOINT_STEP = (15 * Math.PI) / 180;

function smoothstep(x: number): number {
  const t = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return t * t * (3 - 2 * t);
}

export class AnimBlender {
  private _state: AnimState;
  /** Tư thế đã trộn hiện tại (đọc sau `step`/`snap`). */
  readonly pose: Pose;
  private from: Pose;
  private t = 0;
  private dur = 0;

  constructor(state: AnimState = 'idle', pose: Readonly<Pose> = ZERO_POSE) {
    this._state = state;
    this.pose = { ...pose };
    this.from = { ...pose };
  }

  get state(): AnimState {
    return this._state;
  }

  /** Đang trong thời gian trộn sang trạng thái mới. */
  get blending(): boolean {
    return this.t < this.dur;
  }

  /** Chụp tư thế hiện tại làm điểm bắt đầu, đặt thời lượng theo `BLEND_TIME`. Cùng trạng thái thì bỏ qua. */
  setState(next: AnimState): void {
    if (next === this._state) return;
    this.dur = blendTime(this._state, next);
    this._state = next;
    this.t = 0;
    Object.assign(this.from, this.pose);
  }

  /**
   * `target` = tư thế đích của trạng thái hiện tại tính ở khung này. Trộn `from → target` theo smoothstep,
   * bám theo bằng hệ số mũ `rate` (1/giây; Infinity = bám ngay), rồi giới hạn mỗi khớp đổi tối đa
   * `MAX_JOINT_STEP · dt · 60`. Trả tư thế đã trộn (chính `this.pose`).
   */
  step(target: Readonly<Pose>, dt: number, rate = Infinity): Pose {
    const P = this.pose;
    if (!(dt > 0)) return P;
    let s = 1;
    if (this.t < this.dur) {
      this.t = Math.min(this.dur, this.t + dt);
      s = smoothstep(this.t / this.dur);
    }
    const follow = Number.isFinite(rate) ? 1 - Math.exp(-rate * dt) : 1;
    const lim = MAX_JOINT_STEP * dt * 60;
    const F = this.from;
    for (const k of POSE_KEYS) {
      const want = s < 1 ? F[k] + (target[k] - F[k]) * s : target[k];
      let d = (want - P[k]) * follow;
      if (d > lim) d = lim;
      else if (d < -lim) d = -lim;
      P[k] += d;
    }
    return P;
  }

  /** Dịch chuyển tức thời do server (lệch trên 4 m): bỏ trộn, nhảy thẳng tới `target` (ngoại lệ của 4.2). */
  snap(target: Readonly<Pose>): void {
    Object.assign(this.pose, target);
    Object.assign(this.from, target);
    this.t = this.dur = 0;
  }
}
