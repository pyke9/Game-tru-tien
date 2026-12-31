import * as THREE from 'three';
import { turnAbout } from './restPose';
import type { Turn } from './idle';

/** Lúc trò chuyện: `speak` là đang nói câu vừa hiện, `listen` là nói xong, đợi người chơi chọn. */
export type Speech = 'speak' | 'listen';
type Mood = Speech | 'end';

/** Thời gian nói hết một câu (giây) theo độ dài, để miệng ngừng khi người chơi đọc gần xong. */
export const speechTime = (text: string): number => (text.trim() ? THREE.MathUtils.clamp(text.trim().length * 0.055, 1.2, 9) : 0);

interface MoodStyle {
  /** Dáng đầu và lưng (rad, trục của người như `RestStyle`). */
  head: Turn;
  chest: Turn;
  /** Nhịp thở (giây một nhịp) và biên độ ở ngực. */
  period: number;
  depth: number;
  /** Đưa mắt: sang trái, lên trên, theo phần bề rộng ảnh mắt (tròng mắt rộng 0,22). */
  gaze: readonly [number, number];
  /** Mi mắt khép 0..1. */
  lids: number;
  smile: number;
}
export interface MannerStyle {
  listen: MoodStyle;
  speak: MoodStyle;
  end: MoodStyle;
  /** Gật khi nghe: cứ `every` giây một lần, sâu `deep` rad. */
  nod: { every: number; deep: number };
  /** Đầu đưa theo lời khi nói: biên độ gật và quay (rad), nhịp (rad/s). */
  beat: { nod: number; turn: number; rate: number };
  /** Cử chỉ kết thúc kéo dài chừng này giây. */
  close: number;
}
export const MANNERS: Readonly<Record<string, MannerStyle>> = {
  // Trưởng lão: nghe thì hơi cúi, mắt lim dim, thở sâu; nói chậm, đầu gần như đứng yên; kết thúc bằng một cái gật dài.
  van_hac: {
    listen: { head: [0.07, 0, 0.06], chest: [0.02, 0, 0], period: 5.6, depth: 0.02, gaze: [0, -0.015], lids: 0.28, smile: 0.12 },
    speak: { head: [-0.03, 0, 0], chest: [-0.02, 0, 0], period: 3.8, depth: 0.012, gaze: [0, 0.01], lids: 0, smile: 0 },
    end: { head: [0.24, 0, 0], chest: [0.05, 0, 0], period: 5, depth: 0.026, gaze: [0, -0.05], lids: 0.55, smile: 0.25 },
    nod: { every: 4.6, deep: 0.09 }, beat: { nod: 0.035, turn: 0.05, rate: 1.7 }, close: 1.7,
  },
  // Họa sư: nghe thì nghiêng đầu, mắt đưa sang như đang hình dung; nói thì đầu linh hoạt; kết thúc cúi mắt, mỉm cười.
  to_lam: {
    listen: { head: [0.02, 0.05, -0.11], chest: [0.035, 0, 0], period: 4.2, depth: 0.014, gaze: [0.05, 0.035], lids: 0, smile: 0.2 },
    speak: { head: [-0.02, 0, 0.02], chest: [0, 0, 0], period: 2.9, depth: 0.012, gaze: [0, 0], lids: 0, smile: 0 },
    end: { head: [0.14, 0, -0.04], chest: [0.07, 0, 0], period: 3.6, depth: 0.018, gaze: [0, -0.06], lids: 0.35, smile: 0.5 },
    nod: { every: 3.1, deep: 0.05 }, beat: { nod: 0.05, turn: 0.09, rate: 2.5 }, close: 1.2,
  },
};
const MOODS: readonly Mood[] = ['listen', 'speak', 'end'];
/** Tốc độ chuyển qua lại giữa nghe, nói, kết thúc và nghỉ (1/s). */
const BLEND = 6;

/** Cách nghe, nói và kết thúc câu chuyện của một người, chồng lên động tác thân có sẵn. */
export class Manner {
  /** Phần cộng cho mắt và miệng ở khung này. */
  readonly gaze = new THREE.Vector2();
  lids = 0;
  smile = 0;
  private readonly weight: Record<Mood, number> = { listen: 0, speak: 0, end: 0 };
  private readonly parts: { bone: THREE.Object3D; base: THREE.Quaternion }[] = [];
  private saved = false;
  private breath = 0;
  private since = 0;
  private closing = 0;
  private talked = false;

  constructor(private readonly root: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, private readonly style: MannerStyle | null) {
    if (style) for (const n of ['Spine2', 'Head']) this.parts.push({ bone: bones.get(n)!, base: new THREE.Quaternion() });
  }
  /** Trạng thái đang trội, null là đã về nghỉ. */
  get mood(): Mood | null {
    const top = MOODS.reduce((a, b) => (this.weight[b] > this.weight[a] ? b : a));
    return this.weight[top] > 0.02 ? top : null;
  }
  restore(): void {
    if (this.saved) for (const p of this.parts) p.bone.quaternion.copy(p.base);
    this.saved = false;
  }
  /** `speech` null là không trò chuyện; `cut` bỏ cả cử chỉ kết thúc (chết, trúng đòn). */
  apply(dt: number, speech: Speech | null, cut: boolean): void {
    const st = this.style;
    if (!st) return;
    if (this.talked && !speech) this.closing = st.close;
    this.talked = !!speech;
    this.closing = speech || cut ? 0 : Math.max(0, this.closing - dt);
    const mood: Mood | null = cut ? null : (speech ?? (this.closing > 0 ? 'end' : null));
    this.since = mood === 'listen' ? this.since + dt : 0;
    let [sum, pace, depth] = [0, 0, 0];
    this.gaze.set(0, 0);
    this.lids = this.smile = 0;
    for (const m of MOODS) {
      const w = (this.weight[m] = THREE.MathUtils.damp(this.weight[m], m === mood ? 1 : 0, BLEND, dt)), s = st[m];
      sum += w;
      pace += w / s.period;
      depth += w * s.depth;
      this.gaze.x += w * s.gaze[0];
      this.gaze.y += w * s.gaze[1];
      this.lids += w * s.lids;
      this.smile += w * s.smile;
    }
    if (sum < 1e-3) return;
    // Cộng dồn pha nên đổi nhịp thở không làm ngực giật.
    this.breath += (dt * Math.PI * 2 * pace) / sum;
    const { nod, beat } = st, n = (this.since % nod.every) - (nod.every - 0.7);
    const dip = this.weight.listen * nod.deep * (n > 0 ? Math.sin((n / 0.7) * Math.PI) ** 2 : 0);
    const t = this.breath * beat.rate, say = this.weight.speak;
    const mix = (k: 'head' | 'chest', i: 0 | 1 | 2) => MOODS.reduce((v, m) => v + this.weight[m] * st[m][k][i], 0);
    const [chest, head] = this.parts, air = Math.sin(this.breath) * depth;
    for (const p of this.parts) p.base.copy(p.bone.quaternion);
    turnAbout(this.root, chest.bone, mix('chest', 0) - air, mix('chest', 1), mix('chest', 2));
    turnAbout(this.root, head.bone, mix('head', 0) + air * 0.5 + dip + say * beat.nod * Math.sin(t * 1.9), mix('head', 1) + say * beat.turn * Math.sin(t), mix('head', 2) + say * beat.turn * 0.3 * Math.sin(t * 0.7));
    this.saved = true;
  }
}
