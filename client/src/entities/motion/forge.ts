import * as THREE from 'three';
import { attachInRestPose, bindFrame } from '../garmentMotion';
import { ArmReach } from './armIk';
import type { WorkAct } from './handWork';

/** Kích thước đe theo `tools/models/anvil.mjs`: thợ đứng ở gốc, đe trước mặt (+Z), mét. */
export const ANVIL = { z: 0.56, top: 0.862, tongs: [0.31, 0.92, 0.42] as const };
/** Búa: từ chỗ nắm tới giữa đầu búa, và từ trục cán tới mặt búa. */
export const HAMMER = { reach: 0.25, face: 0.07 } as const;
/** Nhịp gõ: lực từng nhát, rồi nghỉ tay ngắm phôi. */
export const BEATS = [1, 1, 1, 0.4, 1, 1, 0.4] as const;
export const REST_TIME = 2.2;
/** Nhát mạnh dài 0,92 giây, nhát nhẹ ngắn hơn. */
export const beatTime = (power: number): number => 0.46 + 0.46 * power;
/** Thời gian vào tư thế gõ và buông tay để nói chuyện. */
const TAKE = 0.55;
const LEAVE = 0.4;
const RAISED = 1.75;
const REST_LIFT = 0.2;

/** Độ nâng búa (0 chạm phôi, 1 cao nhất) trong một nhịp, `u` 0..1; nhịp nào cũng kết thúc đúng lúc chạm. */
export function lift(u: number, from: number, power: number): number {
  const top = 0.35 + 0.65 * power;
  if (u < 0.72) return THREE.MathUtils.lerp(from, top, THREE.MathUtils.smootherstep(u, from > 0.05 ? 0 : 0.02, 0.7));
  const k = Math.min(1, (u - 0.72) / 0.28);
  return top * (1 - k ** 2.2);
}

/**
 * Thợ rèn gõ đe. Hai bàn tay được đưa tới đúng chỗ (cán búa, kìm) trên nền clip đứng của mọi người, nên búa không rời tay
 * và mặt búa chạm đúng mặt phôi. Đang gõ mà có người bắt chuyện thì hạ búa, quay ra, nói xong mới gõ tiếp từ đầu nhịp.
 */
export class ForgeWork implements WorkAct {
  /** Đe, đứng yên khi thợ quay người nên cảnh giữ riêng. */
  readonly station = new THREE.Group();
  readonly hammer: THREE.Object3D;
  /** 0: tay buông theo clip; 1: đang làm. */
  weight = 0;
  /** Số nhát đã chạm và lực nhát vừa rồi, để phát tiếng và tia lửa. */
  strikes = 0;
  power = 0;
  /** Mặt búa cách mặt phôi bao nhiêu mét ở khung chạm gần nhất. */
  miss = 0;
  private beat = 0;
  private t = 0;
  private k = REST_LIFT;
  private from = REST_LIFT;
  private readonly right: ArmReach;
  private readonly left: ArmReach;
  private readonly grip = new THREE.Object3D();
  private readonly bent: { bone: THREE.Object3D; q: THREE.Quaternion }[];
  private saved = false;
  private readonly sparks: THREE.Points;
  private readonly bits: { p: THREE.Vector3; v: THREE.Vector3; life: number }[] = [];
  private billet: THREE.MeshStandardMaterial | null = null;
  /** Các ngón tay ở thế nắm; tay phải nắm búa suốt, tay trái chỉ nắm khi giữ kìm. */
  private readonly fists: { bone: THREE.Object3D; to: THREE.Quaternion; q: THREE.Quaternion; right: boolean }[] = [];
  private readonly v = Array.from({ length: 6 }, () => new THREE.Vector3());
  private readonly m = new THREE.Matrix4();
  private readonly q = Array.from({ length: 4 }, () => new THREE.Quaternion());

  /** Gọi lúc xương còn ở tư thế nghỉ. */
  constructor(private readonly root: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, props: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    const all = props.clone(true);
    this.hammer = all.getObjectByName('Bua')!;
    this.hammer.removeFromParent();
    this.station.add(all);
    all.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      if (o.name === 'Sat_nung') this.billet = o.material = (o.material as THREE.MeshStandardMaterial).clone();
    });
    this.hammer.traverse((o) => void (o.castShadow = true));
    this.right = new ArmReach(bones, 'Right');
    this.left = new ArmReach(bones, 'Left');
    const [rh, lh] = [bones.get('RightHand')!, bones.get('LeftHand')!];
    // Cán búa nằm chéo trong nắm tay, đầu búa hướng theo các ngón.
    attachInRestPose(this.hammer, rh, bindFrame(rh), [-0.09, -0.03, 0.012], [-0.42, 0, 0.91], [-0.91, 0, -0.42]);
    attachInRestPose(this.grip, lh, bindFrame(lh), [0.088, -0.03, 0.012], [0, 0, 1], [0, 1, 0]);
    // Dáng nắm lấy từ thế cầm kiếm có sẵn; tay trái là ảnh gương của tay phải.
    const hold = clips.find((c) => c.name === 'Sword Idle');
    for (const t of hold?.tracks ?? []) {
      const m = /^Right(Hand(?:Thumb|Index|Middle|Ring|Pinky)\d)\.quaternion$/.exec(t.name);
      if (!m) continue;
      const to = new THREE.Quaternion().fromArray(t.values).normalize();
      for (const right of [true, false]) {
        const bone = bones.get((right ? 'Right' : 'Left') + m[1]);
        if (bone) this.fists.push({ bone, right, q: new THREE.Quaternion(), to: right ? to : new THREE.Quaternion(to.x, -to.y, -to.z, to.w) });
      }
    }
    this.bent = ['Spine', 'Spine1', 'Head'].map((n) => ({ bone: bones.get(n)!, q: new THREE.Quaternion() })).filter((b) => b.bone);
    for (let i = 0; i < 18; i++) this.bits.push({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), life: 0 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.bits.length * 3).fill(-9), 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb04a, size: 0.035, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;
    this.station.add(this.sparks);
  }

  /** Nghỉ tay ngắm phôi giữa hai lượt gõ. */
  get free(): boolean {
    return this.weight <= 0 || this.beat >= BEATS.length;
  }

  restore(): void {
    this.right.restore();
    this.left.restore();
    if (this.saved) for (const b of this.bent) b.bone.quaternion.copy(b.q);
    this.saved = false;
    for (const f of this.fists) f.bone.quaternion.copy(f.q);
  }

  /** `on`: được làm việc. Tắt giữa nhịp thì búa dừng ngay chỗ đó rồi hạ xuống. */
  step(dt: number, on: boolean): void {
    this.weight = THREE.MathUtils.clamp(this.weight + (on ? dt / TAKE : -dt / LEAVE), 0, 1);
    this.fly(dt);
    if (!on || this.weight < 1) {
      // Bắt đầu lại từ đầu nhịp, búa đặt sẵn trên phôi.
      this.beat = 0;
      this.t = 0;
      if (this.weight <= 0) this.k = REST_LIFT;
      this.from = this.k;
      return;
    }
    this.t += dt;
    if (this.beat >= BEATS.length) {
      this.k = THREE.MathUtils.damp(this.k, REST_LIFT, 6, dt);
      if (this.t < REST_TIME) return;
      this.t -= REST_TIME;
      this.beat = 0;
      this.from = this.k;
    }
    const p = BEATS[this.beat];
    if (this.t >= beatTime(p)) {
      // Khung này vẽ đúng lúc chạm; phần thời gian lẻ để dành cho nhịp sau nên 30 và 60 FPS cùng nhịp.
      this.t -= beatTime(p);
      this.beat++;
      this.k = this.from = 0;
      this.power = p;
      this.strikes++;
      this.burst(p);
    } else this.k = lift(this.t / beatTime(p), this.from, p);
  }

  /** Gọi sau khi clip và hướng nhìn đã đặt xong. */
  apply(time: number): void {
    if (this.billet) this.billet.emissiveIntensity = 0.85 + 0.12 * Math.sin(time * 2.3) + this.heat * 0.5;
    const w = THREE.MathUtils.smootherstep(this.weight, 0, 1);
    for (const x of this.fists) {
      x.q.copy(x.bone.quaternion);
      x.bone.quaternion.slerp(x.to, x.right ? 1 : w);
    }
    if (w <= 0) return;
    const [h, f, g, pole, a, b] = this.v;
    const [rq, want, local, tmp] = this.q;
    const k = this.k;
    this.root.updateWorldMatrix(true, false);
    this.root.getWorldQuaternion(rq);
    // Cúi theo nhát búa, vai phải kéo ra sau lúc nâng; mắt nhìn phôi.
    for (const x of this.bent) x.q.copy(x.bone.quaternion);
    this.saved = true;
    const lean = [0.2 - 0.14 * k, 0.12 - 0.1 * k, 0.22 + 0.12 * k];
    this.bent.forEach(({ bone }, i) => {
      bone.parent!.getWorldQuaternion(tmp).invert().multiply(rq);
      bone.quaternion.premultiply(local.setFromAxisAngle(a.set(1, 0, 0).applyQuaternion(tmp).normalize(), lean[i] * w));
      if (i < 2) bone.quaternion.premultiply(local.setFromAxisAngle(a.set(0, 1, 0).applyQuaternion(tmp).normalize(), (0.1 - 0.24 * k) * w));
      bone.updateWorldMatrix(false, true);
    });
    // Búa quay quanh cổ tay từ nằm ngang (chạm) tới dựng đứng, hơi ngả ra sau.
    const turn = RAISED * k ** 0.85;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    a.set(0.2, 0, 0.98).normalize();
    h.copy(a).multiplyScalar(c).setY(s);
    f.copy(a).multiplyScalar(s).setY(-c);
    // Chỗ nắm đi theo cung từ phôi, ra trước, lên cạnh vai.
    g.set(0, ANVIL.top, ANVIL.z).addScaledVector(a, -HAMMER.reach).setY(ANVIL.top + HAMMER.face);
    const u = 1 - k;
    b.set(-0.24, 1.2, 0.5).multiplyScalar(2 * u * k);
    g.multiplyScalar(u * u).add(b).add(b.set(-0.31, 1.4, 0.2).multiplyScalar(k * k));
    this.basis(h, f, want).premultiply(rq);
    this.reach(this.right, this.hammer, g, want, pole.set(-0.85, -0.35, -0.4), w);
    if (k === 0) this.miss = this.hammer.localToWorld(a.set(HAMMER.reach, 0, HAMMER.face)).distanceTo(this.root.localToWorld(b.set(0, ANVIL.top, ANVIL.z)));
    // Tay trái giữ cán kìm.
    h.set(0.07 - ANVIL.tongs[0], ANVIL.top - 0.01 - ANVIL.tongs[1], ANVIL.z - ANVIL.tongs[2]).normalize();
    this.basis(h, f.set(0, 1, 0), want).premultiply(rq);
    this.reach(this.left, this.grip, g.set(...ANVIL.tongs), want, pole.set(0.8, -0.5, -0.4), w);
  }

  /** Trục +X của món theo `x`, +Z theo `z` (đã bỏ phần dọc `x`). */
  private basis(x: THREE.Vector3, z: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
    const y = this.v[4].crossVectors(z, x).normalize();
    return out.setFromRotationMatrix(this.m.makeBasis(x, y, this.v[5].crossVectors(x, y)));
  }

  /** Đưa tay sao cho món gắn trong tay nằm đúng chỗ `at` (theo gốc nhân vật) và góc `want` (thế giới). */
  private reach(arm: ArmReach, item: THREE.Object3D, at: THREE.Vector3, want: THREE.Quaternion, pole: THREE.Vector3, w: number): void {
    const [rq, , local, hand] = this.q;
    hand.copy(want).multiply(local.copy(item.quaternion).invert());
    const off = this.v[4].copy(item.position).multiply(item.parent!.getWorldScale(this.v[5])).applyQuaternion(hand);
    arm.apply(this.root.localToWorld(at).sub(off), pole.applyQuaternion(rq), hand, w);
  }

  private heat = 0;
  private burst(power: number): void {
    this.heat = power;
    this.bits.forEach((x, i) => {
      if (i > 6 + power * 12) return;
      const a = (i * 2.4 + this.strikes) % 6.283;
      const r = 0.7 + 0.9 * ((i * 0.618 + this.strikes * 0.37) % 1);
      x.p.set(0, ANVIL.top, ANVIL.z);
      x.v.set(Math.cos(a) * r, 0.7 + ((i * 0.73) % 1) * 1.3, Math.sin(a) * r).multiplyScalar(0.55 + 0.45 * power);
      x.life = 0.22 + ((i * 0.41) % 1) * 0.3;
    });
  }
  private fly(dt: number): void {
    this.heat = Math.max(0, this.heat - dt * 4);
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    let live = false;
    this.bits.forEach((x, i) => {
      if (x.life <= 0) return void pos.setXYZ(i, 0, -9, 0);
      live = true;
      x.life -= dt;
      x.v.y -= 6 * dt;
      x.p.addScaledVector(x.v, dt);
      pos.setXYZ(i, x.p.x, x.p.y, x.p.z);
    });
    this.sparks.visible = live;
    if (live) pos.needsUpdate = true;
  }

  dispose(): void {
    this.station.removeFromParent();
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.Material).dispose();
    this.billet?.dispose();
  }
}
