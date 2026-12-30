import * as THREE from 'three';

type Side = 1 | -1;
interface Leg {
  side: Side;
  up: THREE.Object3D;
  low: THREE.Object3D;
  foot: THREE.Object3D;
  base: THREE.Quaternion[];
}

const [a, b, c, goal, pole, dir, axis, to] = Array.from({ length: 8 }, () => new THREE.Vector3());
const [q, parent, root, rootInv, spin] = Array.from({ length: 5 }, () => new THREE.Quaternion());
const UP = new THREE.Vector3(0, 1, 0);

/** Xoay khớp để hướng `from` thành `want` (hệ thế giới). */
function aim(bone: THREE.Object3D, from: THREE.Vector3, want: THREE.Vector3): void {
  q.setFromUnitVectors(from.normalize(), want.normalize());
  bone.parent!.getWorldQuaternion(parent);
  bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
  bone.updateMatrixWorld(true);
}

/**
 * Chỗ đặt hai chân khi đứng trên kiếm hoặc ngồi yên: clip có sẵn đứng dang chân và ngồi khép gối,
 * nên bẻ lại hông, gối bằng IK hai khớp rồi trả bàn chân về đúng hướng.
 */
export class LegPose {
  private readonly legs: Leg[] = [];
  private saved = false;
  constructor(private readonly space: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>) {
    for (const [name, side] of [['Left', 1], ['Right', -1]] as const) {
      const [up, low, foot] = [bones.get(`${name}UpLeg`), bones.get(`${name}Leg`), bones.get(`${name}Foot`)];
      if (up && low && foot) this.legs.push({ side, up, low, foot, base: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] });
    }
  }

  /** Trả khớp về giá trị của clip; mixer bỏ qua khớp không đổi nên phải gọi trước mỗi lần chạy mixer. */
  restore(): void {
    if (this.saved) for (const l of this.legs) [l.up, l.low, l.foot].forEach((o, i) => o.quaternion.copy(l.base[i]));
    this.saved = false;
  }

  /**
   * `place` ghi vị trí cổ chân và hướng gối mong muốn (hệ của `space`) cho từng bên, trả góc xoay bàn chân
   * quanh trục đứng. `w` là phần trộn 0..1.
   */
  apply(w: number, place: (side: Side, ankle: THREE.Vector3, knee: THREE.Vector3) => number): void {
    if (w < 0.001 || !this.legs.length) return;
    this.space.updateWorldMatrix(true, true);
    this.space.getWorldQuaternion(root);
    rootInv.copy(root).invert();
    for (const l of this.legs) {
      [l.up, l.low, l.foot].forEach((o, i) => l.base[i].copy(o.quaternion));
      const flat = l.foot.getWorldQuaternion(new THREE.Quaternion());
      l.up.getWorldPosition(a);
      l.low.getWorldPosition(b);
      l.foot.getWorldPosition(c);
      this.space.worldToLocal(goal.copy(c));
      const yaw = place(l.side, to.copy(goal), pole) * w;
      goal.lerp(to, w);
      this.space.localToWorld(goal);
      pole.applyQuaternion(root);
      const thigh = a.distanceTo(b);
      const shin = b.distanceTo(c);
      dir.copy(goal).sub(a);
      const reach = Math.min(dir.length(), (thigh + shin) * 0.995);
      dir.normalize();
      goal.copy(a).addScaledVector(dir, reach);
      // Gối: trộn từ hướng gối của clip sang hướng mong muốn rồi bỏ phần dọc theo chân.
      axis.copy(b).sub(a);
      axis.addScaledVector(dir, -axis.dot(dir)).normalize();
      pole.addScaledVector(dir, -pole.dot(dir)).normalize().lerp(axis, 1 - w);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
      const out = Math.sqrt(Math.max(0, thigh * thigh - along * along));
      const knee = a.clone().addScaledVector(dir, along).addScaledVector(pole, out);
      aim(l.up, b.sub(a), knee.clone().sub(a));
      l.low.getWorldPosition(b);
      l.foot.getWorldPosition(c);
      aim(l.low, c.sub(b), goal.clone().sub(b));
      // Bàn chân giữ mặt phẳng của clip, chỉ xoay quanh trục đứng của thân.
      spin.setFromAxisAngle(UP, yaw);
      flat.premultiply(rootInv).premultiply(spin).premultiply(root);
      l.foot.parent!.getWorldQuaternion(parent);
      l.foot.quaternion.copy(parent.invert().multiply(flat));
    }
    this.saved = true;
  }
}

/** Đứng xuôi theo thân kiếm: hai bàn chân trước sau, mũi hơi mở. */
export function swordStance(side: Side, ankle: THREE.Vector3, knee: THREE.Vector3): number {
  ankle.x = 0;
  ankle.z = side > 0 ? 0.15 : -0.21;
  knee.set(side * 0.35, 0, 1);
  return -side * 0.12;
}
