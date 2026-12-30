import * as THREE from 'three';
import { ArmReach } from './armIk';

/** Rút: với tay 0,18 giây rồi kéo ra. Cất chậm hơn vì đã hết trận. */
export const DRAW = { reach: 0.18, back: 0.27 } as const;
export const SHEATHE = { reach: 0.32, back: 0.3 } as const;
/** Chỗ đeo: vỏ kiếm bên hông trái, món dài sau lưng, quạt giắt thắt lưng, dao hai bên hông, bùa ở đai trước. */
export type WornAt = 'sheath' | 'back' | 'waist' | 'side' | 'belt';
/** Chỗ với tay tính từ khớp hông, theo hướng người đứng. */
const HIP: Partial<Record<WornAt, [number, number, number]>> = { side: [-0.21, 0.02, -0.02], belt: [-0.1, 0.03, 0.17] };
/** Cổ tay chỉ được bẻ thêm chừng này (radian) so với cẳng tay để khớp hướng chuôi. */
const WRIST = 0.9;
/** Với chéo người sang hông trái: xoay vai và hơi cúi tới, để bắp tay đi trước ngực chứ không xuyên qua. */
const TWIST = 0.62;
const LEAN = 0.2;
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Rút và cất vũ khí: tay phải với tới đúng chỗ đeo của từng người rồi vũ khí mới đổi chỗ, thay vì nhảy thẳng vào tay.
 * Chỉ là hình: lúc ra đòn thì vũ khí có ngay trong tay, không chờ động tác này.
 */
export class WeaponDraw {
  /** Vũ khí đang ở trên tay. */
  held = false;
  private act: { t: number; out: boolean } | null = null;
  private readonly arm: ArmReach;
  private readonly spine: THREE.Object3D | undefined;
  private readonly spineBase = new THREE.Quaternion();
  private twisted = false;
  /** Vũ khí trên tay đang được xoay tạm theo hướng của bản đeo. */
  private swung: { o: THREE.Object3D; q: THREE.Quaternion } | null = null;
  /** Bàn tay cách chuôi bao nhiêu mét lúc chạm tới, để kiểm thử. */
  miss = 0;
  private readonly tmp = { p: new THREE.Vector3(), g: new THREE.Vector3(), pole: new THREE.Vector3(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), h: new THREE.Quaternion(), i: new THREE.Quaternion() };

  constructor(private readonly root: THREE.Object3D, private readonly bones: ReadonlyMap<string, THREE.Object3D>) {
    this.arm = new ArmReach(bones, 'Right');
    this.spine = bones.get('Spine1');
  }

  restore(): void {
    this.arm.restore();
    if (this.swung) this.swung.o.quaternion.copy(this.swung.q);
    this.swung = null;
    if (this.twisted) this.spine!.quaternion.copy(this.spineBase);
    this.twisted = false;
  }

  /** `now`: đổi ngay, không diễn (đang ra đòn, ngã, bay, ở xa). */
  step(dt: number, want: boolean, now: boolean): void {
    if (now) {
      this.held = want;
      this.act = null;
      return;
    }
    if (this.act && this.act.out !== want) this.act = this.held === want ? null : { t: 0, out: want };
    if (!this.act && this.held !== want) this.act = { t: 0, out: want };
    if (!this.act) return;
    const k = this.act.out ? DRAW : SHEATHE;
    this.act.t += dt;
    if (this.act.t >= k.reach) this.held = this.act.out;
    if (this.act.t >= k.reach + k.back) this.act = null;
  }

  /** Độ với tay 0..1 ở khung này. */
  get weight(): number {
    if (!this.act) return 0;
    const k = this.act.out ? DRAW : SHEATHE;
    const t = this.act.t;
    return t < k.reach ? THREE.MathUtils.smootherstep(t, 0, k.reach) : 1 - THREE.MathUtils.smootherstep(t, k.reach, k.reach + k.back);
  }

  /** `hand`: vũ khí gắn bàn tay; `worn`: bản đang đeo. */
  apply(hand: THREE.Object3D, worn: THREE.Object3D, at: WornAt): void {
    const hip = at === 'sheath';
    const w = this.weight;
    const palm = hand.parent;
    if (w <= 0 || !palm) return;
    const { p, g, pole, q, r, h, i } = this.tmp;
    this.root.getWorldQuaternion(r);
    if (this.spine) {
      // Vai phải đưa tới khi với sang hông trái, kéo ra sau khi với lên lưng.
      this.spineBase.copy(this.spine.quaternion);
      this.twisted = true;
      this.spine.parent!.getWorldQuaternion(q).invert().multiply(r);
      p.copy(UP).applyQuaternion(q).normalize();
      if (hip) this.spine.quaternion.premultiply(h.setFromAxisAngle(g.set(1, 0, 0).applyQuaternion(q).normalize(), LEAN * w));
      this.spine.quaternion.premultiply(q.setFromAxisAngle(p, w * (hip ? TWIST : at === 'belt' ? 0 : -0.19)));
      this.spine.updateWorldMatrix(true, true);
    }
    if (hip) {
      worn.getWorldPosition(p);
      worn.getWorldQuaternion(q);
      i.copy(hand.quaternion).invert();
      const now = palm.getWorldQuaternion(h);
      const a = q.clone().multiply(i);
      const b = q.clone().multiply(FLIP).multiply(i);
      const want = Math.abs(a.dot(now)) >= Math.abs(b.dot(now)) ? a : b;
      now.slerp(want, Math.min(1, WRIST / Math.max(1e-3, now.angleTo(want))));
      // Chỗ nắm trong lòng bàn tay phải trùng chuôi, nên cổ tay lùi lại một đoạn.
      g.copy(hand.position).multiply(palm.getWorldScale(pole)).applyQuaternion(now);
      p.sub(g);
      pole.set(-0.35, -0.1, 1).applyQuaternion(r);
      this.reached(this.arm.apply(p, pole, now, w), w);
      this.swing(hand, worn, w);
      return;
    }
    // Đeo lưng: với qua vai phải, hoặc xuống thắt lưng nếu món đó đeo thấp.
    const shoulder = this.bones.get('RightArm')!.getWorldPosition(g);
    worn.getWorldPosition(p);
    const near = HIP[at];
    if (near) {
      this.bones.get('Hips')!.getWorldPosition(p).add(pole.set(...near).applyQuaternion(r));
      pole.set(-0.8, 0, -0.6).applyQuaternion(r);
    } else if (at === 'waist') {
      p.add(pole.set(-0.1, 0.02, 0).applyQuaternion(r));
      pole.set(-0.8, 0, -0.6).applyQuaternion(r);
    } else {
      p.copy(shoulder).add(pole.set(0.05, 0.14, -0.13).applyQuaternion(r));
      pole.set(-0.45, 0.85, 0.3).applyQuaternion(r);
    }
    this.reached(this.arm.apply(p, pole, null, w), w);
    if (!near) this.swing(hand, worn, w);
  }

  private reached(miss: number, w: number): void {
    if (w > 0.97) this.miss = miss;
  }

  /** Vừa rời chỗ đeo thì vũ khí còn nằm theo hướng vỏ, rồi vung dần về thế cầm, nên không nhảy hướng ở khung đổi chỗ. */
  private swing(hand: THREE.Object3D, worn: THREE.Object3D, w: number): void {
    if (!this.held) return;
    const { q, r } = this.tmp;
    this.swung = { o: hand, q: hand.quaternion.clone() };
    worn.getWorldQuaternion(q);
    hand.quaternion.slerp(hand.parent!.getWorldQuaternion(r).invert().multiply(q), w);
    hand.updateWorldMatrix(false, true);
  }
}
