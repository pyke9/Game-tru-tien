import * as THREE from 'three';
import { attachInRestPose, bindFrame } from '../garmentMotion';
import { ArmReach } from './armIk';

/** Cán đèn dài bao nhiêu mét từ chỗ nắm tới đầu treo; khớp `tools/models/npc-props.mjs`. */
export const LANTERN = { reach: 0.42, drop: 0.3 } as const;
/** Giơ đèn lên và hạ đèn xuống (giây). */
const RAISE = 0.9;
const DOWN = 0.6;

let halo: THREE.Texture | null = null;
/** Quầng sáng tròn mờ dần, tính một lần. */
function haloTexture(): THREE.Texture {
  if (halo) return halo;
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2), k = Math.max(0, 1 - r) ** 2;
    d.set([255, 255, 255, Math.round(k * 255)], (y * n + x) * 4);
  }
  halo = new THREE.DataTexture(d, n, n);
  halo.needsUpdate = true;
  return halo;
}

/** Đèn lồng cầm tay trái khi trời tối: cán trong nắm tay, thân đèn luôn rủ thẳng và đung đưa theo bước chân. */
export class Lantern {
  readonly pole: THREE.Object3D;
  /** 0: chưa cầm; 1: đã giơ lên. */
  weight = 0;
  private readonly lamp: THREE.Object3D;
  private readonly glow: THREE.Sprite;
  private readonly pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly arm: ArmReach;
  private readonly fists: { bone: THREE.Object3D; to: THREE.Quaternion; q: THREE.Quaternion }[] = [];
  private readonly grip = new THREE.Object3D();
  private readonly swing = new THREE.Vector2();
  private readonly rate = new THREE.Vector2();
  private readonly last = new THREE.Vector3();
  private readonly lastV = new THREE.Vector3();
  private seen = false;
  private readonly v = Array.from({ length: 5 }, () => new THREE.Vector3());
  private readonly q = Array.from({ length: 4 }, () => new THREE.Quaternion());

  /** Gọi lúc xương còn ở tư thế nghỉ. */
  constructor(private readonly root: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, model: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.pole = new THREE.Group().add(model.clone(true));
    this.pole.name = 'Den_long';
    this.lamp = this.pole.getObjectByName('Den_than')!;
    this.pole.traverse((o) => void (o.castShadow = true));
    const hand = bones.get('LeftHand')!;
    attachInRestPose(this.pole, hand, bindFrame(hand), [0.09, -0.03, 0.012], [0.42, 0, 0.91], [0.91, 0, -0.42]);
    this.grip.position.copy(this.pole.position);
    this.grip.quaternion.copy(this.pole.quaternion);
    hand.add(this.grip);
    const light = { map: haloTexture(), color: 0xffb35c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, opacity: 0 }));
    this.glow.scale.setScalar(1.15);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...light, opacity: 0 }));
    root.add(this.glow, this.pool);
    this.arm = new ArmReach(bones, 'Left');
    for (const t of clips.find((c) => c.name === 'Sword Idle')?.tracks ?? []) {
      const m = /^Right(Hand(?:Thumb|Index|Middle|Ring|Pinky)\d)\.quaternion$/.exec(t.name), bone = m && bones.get('Left' + m[1]);
      if (!bone) continue;
      const q = new THREE.Quaternion().fromArray(t.values).normalize();
      this.fists.push({ bone, q: bone.quaternion.clone(), to: new THREE.Quaternion(q.x, -q.y, -q.z, q.w) });
    }
    this.show();
  }

  restore(): void {
    this.arm.restore();
    for (const f of this.fists) f.bone.quaternion.copy(f.q);
  }

  private show(): void {
    const on = this.weight > 0.05;
    this.pole.visible = this.glow.visible = this.pool.visible = on;
    if (!on) this.seen = false;
  }

  /** Gọi sau khi clip đã đặt xong. */
  update(dt: number, on: boolean, time: number): void {
    this.weight = THREE.MathUtils.clamp(this.weight + (on ? dt / RAISE : -dt / DOWN), 0, 1);
    this.show();
    const w = THREE.MathUtils.smootherstep(this.weight, 0, 1);
    for (const f of this.fists) {
      f.q.copy(f.bone.quaternion);
      f.bone.quaternion.slerp(f.to, w);
    }
    if (w <= 0) return;
    const [at, x, y, z, tip] = this.v, [rq, want, hand, tmp] = this.q;
    this.root.updateWorldMatrix(true, false);
    this.root.getWorldQuaternion(rq);
    // Cán chếch lên phía trước, lòng bàn tay quay vào người.
    x.set(0.12, 0.42, 0.9).normalize();
    y.set(-0.75, -0.55, 0.36).cross(x).normalize();
    want.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z.crossVectors(x, y))).premultiply(rq);
    hand.copy(want).multiply(tmp.copy(this.grip.quaternion).invert());
    at.copy(this.grip.position).multiply(this.grip.parent!.getWorldScale(z)).applyQuaternion(hand);
    this.root.localToWorld(x.set(0.25, 1.1, 0.24)).sub(at);
    this.arm.apply(x, y.set(0.7, -0.75, -0.2).normalize().applyQuaternion(rq), hand, w);
    this.pole.updateWorldMatrix(true, false);
    this.sway(dt, this.pole.localToWorld(tip.set(LANTERN.reach, 0, 0)));
    // Thân đèn rủ thẳng xuống đất dù cán nghiêng, cộng độ đung đưa.
    this.pole.getWorldQuaternion(tmp).invert();
    this.lamp.quaternion.copy(tmp).multiply(hand.setFromEuler(new THREE.Euler(this.swing.x, 0, this.swing.y)));
    const flick = 0.94 + 0.04 * Math.sin(time * 7.1) + 0.02 * Math.sin(time * 17.3);
    tip.y -= LANTERN.drop;
    this.root.worldToLocal(tip);
    this.glow.position.copy(tip);
    this.glow.material.opacity = 0.6 * w * flick;
    this.pool.position.set(tip.x, 0.04, tip.z);
    this.pool.material.opacity = 0.34 * w * flick;
  }

  /** Con lắc nhỏ: đầu cán tăng tốc về đâu thì đèn ngả về phía ngược lại. */
  private sway(dt: number, tip: THREE.Vector3): void {
    const v = this.v[1];
    if (!this.seen || dt <= 0) {
      this.last.copy(tip);
      this.lastV.set(0, 0, 0);
      this.seen = true;
      return;
    }
    v.copy(tip).sub(this.last).divideScalar(dt);
    // Bị đặt thẳng sang chỗ khác thì bỏ qua cú giật đó.
    if (v.length() > 12) v.set(0, 0, 0);
    const [ax, az] = [THREE.MathUtils.clamp((v.x - this.lastV.x) / dt, -9, 9), THREE.MathUtils.clamp((v.z - this.lastV.z) / dt, -9, 9)];
    this.last.copy(tip);
    this.lastV.copy(v);
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.rate.x += (-32 * this.swing.x - 3.2 * this.rate.x - az * 1.1) * h;
      this.rate.y += (-32 * this.swing.y - 3.2 * this.rate.y + ax * 1.1) * h;
      this.swing.x = THREE.MathUtils.clamp(this.swing.x + this.rate.x * h, -0.45, 0.45);
      this.swing.y = THREE.MathUtils.clamp(this.swing.y + this.rate.y * h, -0.45, 0.45);
    }
  }

  dispose(): void {
    this.pole.removeFromParent();
    this.glow.removeFromParent();
    this.pool.removeFromParent();
    this.glow.material.dispose();
    this.pool.geometry.dispose();
    this.pool.material.dispose();
  }
}
