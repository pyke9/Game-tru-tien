import * as THREE from 'three';
import { habitAt, type RestStyle, type Turn } from './idle';

/** Giây để vào dáng nghỉ và để buông ra: ra nhanh nhường tay cho động tác khác mà vẫn không giật. */
const IN = 0.9, OUT = 0.35;
/** Ra đòn từ dáng nghỉ: buông hết trước lúc đòn chạm (sớm nhất 0,15 giây), để hình khớp lúc hiện sát thương. */
const OUT_ATTACK = 0.11;

const [q, e] = [new THREE.Quaternion(), new THREE.Euler()];
const toParent = new THREE.Quaternion();
/** Xoay khớp thêm một góc quanh trục của người `root` (X sang trái, Y lên, Z ra trước), chồng lên động tác đang có. */
export function turnAbout(root: THREE.Object3D, bone: THREE.Object3D, x: number, y: number, z: number): void {
  bone.parent!.getWorldQuaternion(toParent).invert().multiply(root.getWorldQuaternion(q));
  q.copy(toParent).multiply(TURN.setFromEuler(e.set(x, y, z))).multiply(toParent.invert());
  bone.quaternion.premultiply(q);
}
const TURN = new THREE.Quaternion();

/**
 * Dáng nghỉ riêng của phái, chồng lên clip đứng thở. Chỉ xoay lưng, đầu, tay; không đụng hông và chân nên bàn chân đứng yên.
 * Góc tính theo trục của người (X sang trái, Y lên, Z ra trước) nên dùng chung cho mọi vóc dáng.
 */
export class RestPose {
  private readonly parts: { bone: THREE.Object3D; base: THREE.Quaternion; pose: Turn; breath: Turn; habit: Turn }[] = [];
  private saved = false;
  private clock = 0;
  private blend = 0;
  weight = 0;
  /** Độ hiện của thói quen ở khung này, để công cụ chụp đúng lúc. */
  habitNow = 0;

  constructor(private readonly root: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, private readonly style: RestStyle | null) {
    if (!style) return;
    const zero: Turn = [0, 0, 0];
    // Khớp cha trước, khớp con sau: góc của con cộng thêm trên cha đã xoay.
    for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']) {
      const bone = bones.get(n), [pose, breath, habit] = [style.pose[n], style.breath[n], style.habit.pose[n]];
      if (bone && (pose || breath || habit)) this.parts.push({ bone, base: new THREE.Quaternion(), pose: pose ?? zero, breath: breath ?? zero, habit: habit ?? zero });
    }
  }

  restore(): void {
    if (this.saved) for (const p of this.parts) p.bone.quaternion.copy(p.base);
    this.saved = false;
  }

  /** `seed` để nhiều người cùng phái không thở và làm thói quen cùng lúc. */
  apply(dt: number, active: boolean, seed: number, attacking = false): void {
    if (!this.style) return;
    this.blend = THREE.MathUtils.clamp(this.blend + (active ? dt / IN : -dt / (attacking ? OUT_ATTACK : OUT)), 0, 1);
    this.weight = THREE.MathUtils.smoothstep(this.blend, 0, 1);
    // Chỉ đếm khi đang nghỉ, nên vừa dừng chân không rơi vào giữa thói quen.
    this.clock = active ? this.clock + dt : 0;
    if (this.weight < 0.001) return;
    const inhale = Math.sin(((this.clock + (seed % 7) * 0.3) / this.style.period) * Math.PI * 2);
    const habit = (this.habitNow = habitAt(this.style, this.clock, seed));
    for (const { bone, base, pose, breath, habit: more } of this.parts) {
      base.copy(bone.quaternion);
      const angle = (i: 0 | 1 | 2) => (pose[i] + breath[i] * inhale + more[i] * habit) * this.weight;
      turnAbout(this.root, bone, angle(0), angle(1), angle(2));
    }
    this.saved = true;
  }
}
