import * as THREE from 'three';

/**
 * Đưa bàn tay tới đúng một điểm trên nền clip đang phát (giải hai khớp vai và khuỷu).
 * Dùng cho chỗ mà mỗi vóc dáng một khác: chuôi kiếm đeo hông, cán búa trên đe. Clip chung giữ nguyên.
 */
export class ArmReach {
  private readonly chain: THREE.Object3D[];
  private readonly base: THREE.Quaternion[] = [];
  private saved = false;
  private readonly p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly q = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  private readonly v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  constructor(bones: ReadonlyMap<string, THREE.Object3D>, side: 'Left' | 'Right') {
    this.chain = ['Arm', 'ForeArm', 'Hand'].map((n) => bones.get(side + n)!).filter(Boolean);
    this.base = this.chain.map(() => new THREE.Quaternion());
  }

  /** Trả khớp về đúng clip; gọi trước `mixer.update` vì mixer bỏ qua khớp có giá trị không đổi. */
  restore(): void {
    if (this.saved) this.chain.forEach((b, i) => b.quaternion.copy(this.base[i]));
    this.saved = false;
  }

  /**
   * `wrist`: chỗ cổ tay cần tới; `pole`: hướng khuỷu tay chĩa ra; `hand`: góc bàn tay, đều theo thế giới.
   * `w` từ 0 (giữ nguyên clip) tới 1 (chạm đúng đích). Trả khoảng cách còn thiếu khi `w` = 1, do tay ngắn hơn đích.
   */
  apply(wrist: THREE.Vector3, pole: THREE.Vector3, hand: THREE.Quaternion | null, w: number): number {
    if (this.chain.length < 3 || w <= 0) return 0;
    if (!this.saved) this.chain.forEach((b, i) => this.base[i].copy(b.quaternion));
    this.saved = true;
    const [arm, fore, palm] = this.chain;
    const [a, b, c] = this.p;
    const [dir, side, elbow, goal] = this.v;
    arm.updateWorldMatrix(true, false);
    fore.updateWorldMatrix(false, false);
    palm.updateWorldMatrix(false, false);
    goal.copy(wrist);
    // Vóc dáng co giãn không đều làm phép xoay lệch chút ít: đo lại và sửa thêm một lượt.
    for (let pass = 0; pass < 3; pass++) {
      arm.getWorldPosition(a);
      fore.getWorldPosition(b);
      palm.getWorldPosition(c);
      const l1 = a.distanceTo(b);
      const l2 = b.distanceTo(c);
      dir.copy(goal).sub(a);
      const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) * 1.05 + 1e-3, (l1 + l2) * 0.995);
      dir.normalize();
      side.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
      elbow.copy(a).addScaledVector(dir, along).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
      this.aim(arm, b.sub(a).normalize(), side.copy(elbow).sub(a).normalize());
      fore.updateWorldMatrix(false, false);
      palm.updateWorldMatrix(false, false);
      fore.getWorldPosition(b);
      palm.getWorldPosition(c);
      this.aim(fore, c.sub(b).normalize(), side.copy(a).addScaledVector(dir, d).sub(b).normalize());
      palm.updateWorldMatrix(false, false);
      goal.add(wrist).sub(palm.getWorldPosition(c));
    }
    if (hand) {
      palm.quaternion.copy(fore.getWorldQuaternion(this.q[0]).invert().multiply(hand));
      palm.updateWorldMatrix(false, true);
    }
    const miss = palm.getWorldPosition(c).distanceTo(wrist);
    if (w < 1) {
      this.chain.forEach((o, i) => o.quaternion.copy(this.q[0].copy(this.base[i]).slerp(o.quaternion, w)));
      arm.updateWorldMatrix(false, true);
    }
    return miss;
  }

  /** Xoay khớp để hướng `from` (thế giới) thành `to`. */
  private aim(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    const [turn, world, parent] = this.q;
    turn.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(world);
    bone.parent!.getWorldQuaternion(parent).invert();
    bone.quaternion.copy(parent.multiply(turn.multiply(world)));
    bone.updateWorldMatrix(false, false);
  }
}
