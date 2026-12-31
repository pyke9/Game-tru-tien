import * as THREE from 'three';
import { attachInRestPose, bindFrame } from '../garmentMotion';
import { ArmReach } from './armIk';

/** Việc nghề của NPC: đang làm thì có tay cầm đạo cụ, có người bắt chuyện thì dừng và cất. */
export interface WorkAct {
  /** Đồ đặt dưới đất (đe, nia), đứng yên khi người quay; không có thì null. */
  readonly station: THREE.Group | null;
  /** 0: tay buông theo clip; 1: đang làm. */
  readonly weight: number;
  /** Đang nghỉ tay giữa hai lượt: được đưa mắt nhìn khách. */
  readonly free: boolean;
  /** Số nhát búa đã chạm và lực nhát vừa rồi; việc không gõ thì luôn 0. */
  readonly strikes: number;
  readonly power: number;
  restore(): void;
  step(dt: number, on: boolean): void;
  apply(time: number): void;
  dispose(): void;
}

/** Khớp với `tools/models/npc-props.mjs` (mét). */
export const SCROLL = { closed: 0.034, open: 0.48 } as const;

type V3 = [number, number, number];
/** Một bàn tay: chỗ nắm, hướng ngón cái, hướng các ngón (theo thân người), sức kéo tay về đích, độ nắm. */
interface Grip { at: V3; thumb: V3; fingers: V3; w: number; fist: number }
interface Key {
  /** Giây để tới tư thế này. */
  dur: number;
  r?: Partial<Grip>;
  l?: Partial<Grip>;
  /** Cúi lưng, cúi đầu, quay đầu (sang trái dương). */
  lean?: number; pitch?: number; yaw?: number;
  /** Độ mở cuộn giấy. */
  open?: number;
  /** 1: tay trái bám trục trái của cuộn. */
  pair?: number;
  /** 1: tay phải tới đúng chỗ cất món đang làm. */
  home?: number;
  grab?: boolean;
  drop?: boolean;
  free?: boolean;
}

const OFF: Grip = { at: [0, 1.05, 0.3], thumb: [0, 0.78, 0.62], fingers: [0, -0.62, 0.78], w: 0, fist: 0 };
const SIZE = 27;
/** Vị trí từng số trong một tư thế: tay phải 0–10, tay trái 11–21. */
const LEAN = 22, PITCH = 23, YAW = 24, OPEN = 25, PAIR = 26;

/** Tư thế nối tiếp: chỗ nào không ghi thì giữ như bước trước. */
function build(keys: readonly Key[], start: readonly number[]): { k: Key; pose: number[] }[] {
  let last = [...start];
  return keys.map((k) => {
    const p = [...last];
    ([['r', 0], ['l', 11]] as const).forEach(([side, o]) => {
      const g = k[side];
      if (!g) return;
      g.at?.forEach((v, i) => (p[o + i] = v));
      g.thumb?.forEach((v, i) => (p[o + 3 + i] = v));
      g.fingers?.forEach((v, i) => (p[o + 6 + i] = v));
      if (g.w !== undefined) p[o + 9] = g.w;
      if (g.fist !== undefined) p[o + 10] = g.fist;
    });
    ([[LEAN, k.lean], [PITCH, k.pitch], [YAW, k.yaw], [OPEN, k.open], [PAIR, k.pair]] as const).forEach(([i, v]) => { if (v !== undefined) p[i] = v; });
    last = p;
    return { k, pose: p };
  });
}
const flat = (g: Grip) => [...g.at, ...g.thumb, ...g.fingers, g.w, g.fist];
const REST = [...flat(OFF), ...flat(OFF), 0, 0, 0, 0, 0];

interface Craft {
  /** Tên món trong file GLB; nhiều món thì mỗi lượt cầm một món. */
  items: readonly string[];
  station?: string;
  /** Chỗ cất: gắn vào hông, hay nằm trên đồ đặt dưới đất. */
  home: readonly { at: V3; thumb: V3; fingers: V3 }[];
  elbow: V3;
  cycle: readonly Key[];
  /** Cất món đang cầm khi bị ngắt. */
  stow: readonly Key[];
}

const LOW: Partial<Grip> = { at: [-0.03, 1.04, 0.33], thumb: [0, 0.78, 0.62], fingers: [0, -0.62, 0.78] };
const wide = (y = 1.05, z = 0.32): Partial<Grip> => ({ at: [-SCROLL.open / 2, y, z] });
export const CRAFTS: Readonly<Record<'to_lam' | 'thanh_y', Craft>> = {
  // Rút cuộn ở hông, mở ngang trước ngực, dò từ trái sang phải, ngẩng lên đối chiếu với cảnh thật rồi dò tiếp.
  to_lam: {
    items: ['Ban_do'],
    home: [{ at: [0.2, 0.97, 0.1], thumb: [-0.12, 0.86, 0.5], fingers: [0.95, 0.2, -0.12] }],
    elbow: [-0.8, -0.6, -0.15],
    cycle: [
      { dur: 0.7, r: { w: 1, fist: 0.3 }, home: 1, pitch: 0.2, yaw: 0.25, lean: 0.04 },
      { dur: 0.15, r: { fist: 1 }, home: 1, grab: true },
      { dur: 0.7, r: LOW, l: { w: 1, fist: 0.4 }, open: 0, pair: 1, yaw: 0, pitch: 0.3 },
      { dur: 0.12, l: { fist: 1 } },
      { dur: 1.1, r: wide(), open: 1, pitch: 0.34 },
      { dur: 0.8, yaw: 0.2 },
      { dur: 2.6, yaw: 0.02, pitch: 0.38 },
      { dur: 2.2, yaw: -0.2, pitch: 0.33 },
      { dur: 0.9, r: wide(0.97, 0.33), yaw: -0.32, pitch: -0.05 },
      { dur: 1.7, yaw: -0.24, pitch: -0.08 },
      { dur: 0.9, r: wide(1.1, 0.29), yaw: 0.06, pitch: 0.3, lean: 0.07 },
      { dur: 2.4, yaw: 0.14, pitch: 0.36 },
      { dur: 1, r: wide(0.98, 0.33), yaw: 0.34, pitch: -0.03, lean: 0.02 },
      { dur: 1.5, yaw: 0.28 },
      { dur: 0.9, r: wide(), yaw: 0, pitch: 0.36, lean: 0.04 },
      { dur: 2.2, yaw: -0.08 },
      { dur: 0.8, r: LOW, open: 0, pitch: 0.28 },
      { dur: 0.7, home: 1, l: { w: 0, fist: 0 }, pair: 0, yaw: 0.25, pitch: 0.2 },
      { dur: 0.12, home: 1, r: { fist: 0.2 }, drop: true },
      { dur: 0.6, r: { w: 0, fist: 0 }, yaw: 0, pitch: 0, lean: 0 },
      { dur: 8, free: true },
    ],
    stow: [
      { dur: 0.4, r: LOW, open: 0, yaw: 0, pitch: 0.1, lean: 0 },
      { dur: 0.4, home: 1, l: { w: 0, fist: 0 }, pair: 0 },
      { dur: 0.08, home: 1, r: { fist: 0.2 }, drop: true },
      { dur: 0.35, r: { w: 0, fist: 0 }, pitch: 0 },
    ],
  },
  // Nhấc một nhành khỏi nia, xoay xem mặt lá, đưa lên ngửi, đặt lại rồi xem nhành khác.
  thanh_y: {
    items: ['Nhanh_1', 'Nhanh_2', 'Nhanh_3'],
    station: 'Nia',
    home: [-0.15, -0.045, 0.06].map((x, i) => ({ at: [x, 0.876, 0.345 + 0.012 * i] as V3, thumb: [0.55, 0.06, 0.83] as V3, fingers: [0.3, -0.93, -0.13] as V3 })),
    elbow: [-0.35, -1, -0.1],
    cycle: [
      { dur: 0.9, r: { w: 1, fist: 0.25 }, home: 1, lean: 0.1, pitch: 0.34, yaw: -0.08 },
      { dur: 0.16, r: { fist: 0.85 }, home: 1, grab: true },
      { dur: 1, r: { at: [-0.12, 1.14, 0.37], thumb: [0.84, 0.5, -0.05], fingers: [0.15, -0.15, 0.95] }, l: { at: [0.1, 1.17, 0.37], thumb: [-0.75, 0.5, 0.2], fingers: [-0.45, -0.1, 0.9], w: 1, fist: 0.3 }, lean: 0.03, pitch: 0.24, yaw: 0.04 },
      { dur: 1.7, r: { thumb: [0.8, 0.58, 0.12], fingers: [0.1, 0.35, 0.92] }, yaw: 0.08, pitch: 0.27 },
      { dur: 1.7, r: { thumb: [0.88, 0.35, 0.1], fingers: [0.15, -0.6, 0.8] }, l: { at: [0.12, 1.14, 0.38] }, yaw: 0 },
      { dur: 0.9, r: { at: [-0.13, 1.31, 0.26], thumb: [0.72, 0.62, -0.25], fingers: [0.3, -0.05, 0.95] }, l: { at: [0.14, 1.12, 0.34], w: 0.6 }, pitch: 0.16, lean: 0.07, yaw: -0.03 },
      { dur: 1.3, r: { at: [-0.12, 1.33, 0.24] }, pitch: 0.21 },
      { dur: 0.8, r: { at: [-0.13, 1.14, 0.37], thumb: [0.84, 0.5, -0.05], fingers: [0.15, -0.15, 0.95] }, l: { w: 0, fist: 0 }, pitch: 0.2, lean: 0.03 },
      { dur: 1, home: 1, lean: 0.1, pitch: 0.34, yaw: -0.08 },
      { dur: 0.14, home: 1, r: { fist: 0.2 }, drop: true },
      { dur: 0.7, r: { w: 0, fist: 0 }, lean: 0, pitch: 0, yaw: 0 },
      { dur: 3.6, free: true },
    ],
    stow: [
      { dur: 0.6, home: 1, l: { w: 0, fist: 0 }, lean: 0.08, pitch: 0.2, yaw: 0 },
      { dur: 0.08, home: 1, r: { fist: 0.2 }, drop: true },
      { dur: 0.35, r: { w: 0, fist: 0 }, lean: 0, pitch: 0 },
    ],
  },
};
export type CraftId = keyof typeof CRAFTS;

interface Local { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }
const localOf = (o: THREE.Object3D): Local => ({ p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
/** Giây để món vừa cầm hoặc vừa đặt nằm hẳn vào chỗ: che phần lệch vài milimét do người thở. */
const SETTLE = 0.14;
/** Đích tay phải chuyển sang chỗ cất trong chừng này giây. */
const RELEASE = 0.3;

/** Việc làm bằng tay với đạo cụ cầm được. Mỗi món chỉ có một bản: lúc ở chỗ cất, lúc trong tay. */
export class HandWork implements WorkAct {
  readonly station: THREE.Group | null;
  readonly strikes = 0;
  readonly power = 0;
  readonly items: THREE.Object3D[];
  private readonly held: Local[] = [];
  private readonly stowed: Local[] = [];
  private readonly shelf: THREE.Object3D;
  private readonly palm: THREE.Object3D;
  private readonly rgrip = new THREE.Object3D();
  private readonly lgrip = new THREE.Object3D();
  private readonly right: ArmReach;
  private readonly left: ArmReach;
  private readonly fists: { bone: THREE.Object3D; to: THREE.Quaternion; q: THREE.Quaternion; o: 10 | 21 }[] = [];
  private readonly bent: { bone: THREE.Object3D; q: THREE.Quaternion }[];
  private saved = false;
  private readonly pose = [...REST];
  private from = [...REST];
  private readonly cycle: ReturnType<typeof build>;
  private plan: ReturnType<typeof build> = [];
  private at = 0;
  private t = 0;
  private mode: 'idle' | 'work' | 'stow' = 'idle';
  private pick = 0;
  /** Đang cầm món `pick` trong tay. */
  holding = false;
  private moved = false;
  private settle = 0;
  private homing = 0;
  private readonly far: THREE.Object3D | null;
  private readonly paper: THREE.Object3D[];
  private readonly maps: THREE.Texture[] = [];
  private readonly owned: { dispose(): void }[] = [];
  private readonly v = Array.from({ length: 6 }, () => new THREE.Vector3());
  private readonly q = Array.from({ length: 5 }, () => new THREE.Quaternion());
  private readonly m = new THREE.Matrix4();

  /** Gọi lúc xương còn ở tư thế nghỉ và gốc người chưa xoay, chưa dời. */
  constructor(private readonly root: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, props: THREE.Object3D, clips: readonly THREE.AnimationClip[], id: CraftId) {
    const craft = (this.craft = CRAFTS[id]);
    this.right = new ArmReach(bones, 'Right');
    this.left = new ArmReach(bones, 'Left');
    this.palm = bones.get('RightHand')!;
    const lh = bones.get('LeftHand')!;
    const take = (name: string) => {
      // Lưới nén mang sẵn phần dời riêng: bọc một lớp để gốc món đúng là chỗ cầm.
      const o = new THREE.Group().add(props.getObjectByName(name)!.clone(true));
      o.traverse((c) => { if (c instanceof THREE.Mesh) c.castShadow = c.receiveShadow = true; });
      o.name = name;
      return o;
    };
    this.station = craft.station ? new THREE.Group() : null;
    this.station?.add(take(craft.station!));
    this.shelf = this.station ?? bones.get('Hips')!;
    const hips = this.shelf.getWorldPosition(new THREE.Vector3());
    this.items = craft.items.map((name, i) => {
      const o = take(name), scale = o.scale.clone(), h = craft.home[i];
      attachInRestPose(o, this.palm, bindFrame(this.palm), [-0.09, -0.03, 0.012], [-0.42, 0, 0.91], [-0.91, 0, -0.42]);
      this.held.push(localOf(o));
      o.scale.copy(scale);
      attachInRestPose(o, this.shelf, bindFrame(this.shelf), [h.at[0] - hips.x, h.at[1] - hips.y, h.at[2] - hips.z], h.thumb, h.fingers);
      this.stowed.push(localOf(o));
      return o;
    });
    attachInRestPose(this.rgrip, this.palm, bindFrame(this.palm), [-0.09, -0.03, 0.012], [-0.42, 0, 0.91], [-0.91, 0, -0.42]);
    attachInRestPose(this.lgrip, lh, bindFrame(lh), [0.09, -0.03, 0.012], [0.42, 0, 0.91], [0.91, 0, -0.42]);
    const hold = clips.find((c) => c.name === 'Sword Idle');
    for (const t of hold?.tracks ?? []) {
      const m = /^Right(Hand(?:Thumb|Index|Middle|Ring|Pinky)\d)\.quaternion$/.exec(t.name);
      if (!m) continue;
      const to = new THREE.Quaternion().fromArray(t.values).normalize();
      for (const right of [true, false]) {
        const bone = bones.get((right ? 'Right' : 'Left') + m[1]);
        if (bone) this.fists.push({ bone, o: right ? 10 : 21, q: bone.quaternion.clone(), to: right ? to : new THREE.Quaternion(to.x, -to.y, -to.z, to.w) });
      }
    }
    this.bent = ['Spine', 'Spine1', 'Neck', 'Head'].map((n) => ({ bone: bones.get(n)!, q: new THREE.Quaternion() })).filter((b) => b.bone);
    const scroll = this.items[0];
    this.far = scroll.getObjectByName('Truc_trai') ?? null;
    this.paper = ['Giay', 'Lot'].map((n) => scroll.getObjectByName(n)!).filter(Boolean);
    for (const sheet of this.paper) {
      if (!(sheet instanceof THREE.Mesh)) continue;
      // Ảnh trượt theo độ mở, nên tranh không bị bóp méo khi cuộn lại.
      const mat = (sheet.material = (sheet.material as THREE.MeshStandardMaterial).clone());
      this.owned.push(mat);
      if (mat.map) this.owned.push((this.maps[this.maps.length] = mat.map = mat.map.clone()));
    }
    this.cycle = build(craft.cycle, REST);
    this.unroll(0);
  }
  private readonly craft: Craft;

  get weight(): number {
    return Math.max(this.pose[9], this.pose[20]);
  }
  get free(): boolean {
    return this.mode !== 'work' || !!this.plan[this.at]?.k.free;
  }

  restore(): void {
    this.right.restore();
    this.left.restore();
    if (this.saved) for (const b of this.bent) b.bone.quaternion.copy(b.q);
    this.saved = false;
    for (const f of this.fists) f.bone.quaternion.copy(f.q);
  }

  /** `on` tắt giữa chừng: món đang cầm được đem cất rồi tay mới buông. Bật lại lúc đang cất thì cất xong mới làm tiếp. */
  step(dt: number, on: boolean): void {
    this.settle = Math.max(0, this.settle - dt);
    if (!on && this.mode === 'work') this.go('stow');
    else if (on && this.mode === 'idle') this.go('work');
    if (this.mode === 'idle') return;
    this.t += dt;
    let cur = this.plan[this.at];
    while (this.t >= cur.k.dur) {
      this.t -= cur.k.dur;
      if (cur.k.grab) this.swap(true);
      if (cur.k.drop) this.swap(false);
      this.from = [...cur.pose];
      this.at++;
      if (this.at < this.plan.length) cur = this.plan[this.at];
      else if (this.mode === 'work') {
        this.at = 0;
        this.pick = (this.pick + 1) % this.items.length;
        cur = this.plan[0];
      } else {
        this.mode = 'idle';
        for (let i = 0; i < SIZE; i++) this.pose[i] = this.from[i];
        this.homing = 0;
        return;
      }
    }
    const u = THREE.MathUtils.smootherstep(this.t / cur.k.dur, 0, 1);
    for (let i = 0; i < SIZE; i++) this.pose[i] = this.from[i] + (cur.pose[i] - this.from[i]) * u;
    // Tới chỗ cất theo cùng nhịp với tay; rời chỗ cất thì nhả dần.
    this.homing = cur.k.home ? Math.max(this.homing, u) : Math.max(0, this.homing - dt / RELEASE);
  }

  private go(mode: 'work' | 'stow'): void {
    this.from = [...this.pose];
    this.mode = mode;
    this.t = this.at = 0;
    // Chưa cầm gì thì khỏi cất, chỉ buông tay.
    this.plan = mode === 'work' ? this.cycle : build(this.holding ? this.craft.stow : this.craft.stow.slice(-1), this.pose);
  }

  private swap(up: boolean): void {
    if (this.holding === up) return;
    this.holding = up;
    this.moved = true;
  }
  /** Đổi chỗ gắn sau khi tay đã tới nơi; lúc `step` chạy thì tay còn ở dáng của clip. */
  private rehang(): void {
    this.moved = false;
    const up = this.holding;
    const item = this.items[this.pick], to = up ? this.palm : this.shelf;
    to.updateWorldMatrix(true, false);
    item.updateWorldMatrix(true, false);
    to.attach(item);
    this.settle = SETTLE;
  }

  private unroll(open: number): void {
    if (!this.far) return;
    const w = SCROLL.closed + open * (SCROLL.open - SCROLL.closed);
    this.far.position.y = -w;
    const part = w / SCROLL.open;
    for (const s of this.paper) {
      // Lưới nén có sẵn hệ số phóng và dời riêng: chỉ nhân thêm bề ngang.
      const u = (s.userData.unit ??= [s.scale.y, s.position.y]) as [number, number];
      s.scale.y = u[0] * w;
      s.position.y = u[1] * w;
    }
    for (const m of this.maps) {
      m.repeat.x = part;
      m.offset.x = (1 - part) / 2;
    }
  }

  /** Gọi sau khi clip và hướng nhìn đã đặt xong. */
  apply(): void {
    const p = this.pose, item = this.items[this.pick];
    const [a, b] = this.v;
    const [rq, want, local, tmp, home] = this.q;
    if (this.settle > 0 || item.userData.loose) {
      const to = (this.holding ? this.held : this.stowed)[this.pick];
      const k = this.settle > 0 ? 0.35 : 1;
      item.position.lerp(to.p, k);
      item.quaternion.slerp(to.q, k);
      item.scale.copy(to.s);
      item.userData.loose = k < 1;
    }
    this.unroll(p[OPEN]);
    for (const x of this.fists) {
      x.q.copy(x.bone.quaternion);
      if (p[x.o] > 0) x.bone.quaternion.slerp(x.to, p[x.o]);
    }
    this.root.updateWorldMatrix(true, false);
    this.root.getWorldQuaternion(rq);
    if (Math.abs(p[LEAN]) + Math.abs(p[PITCH]) + Math.abs(p[YAW]) > 1e-4) {
      for (const x of this.bent) x.q.copy(x.bone.quaternion);
      this.saved = true;
      const pitch = [p[LEAN], p[LEAN], p[PITCH] * 0.4, p[PITCH] * 0.6], yaw = [0, p[YAW] * 0.15, p[YAW] * 0.35, p[YAW] * 0.5];
      this.bent.forEach(({ bone }, i) => {
        bone.parent!.getWorldQuaternion(tmp).invert().multiply(rq);
        bone.quaternion.premultiply(local.setFromAxisAngle(a.set(1, 0, 0).applyQuaternion(tmp).normalize(), pitch[i]));
        bone.quaternion.premultiply(local.setFromAxisAngle(a.set(0, 1, 0).applyQuaternion(tmp).normalize(), yaw[i]));
        bone.updateWorldMatrix(false, true);
      });
    }
    if (p[9] > 0) {
      this.root.localToWorld(a.set(p[0], p[1], p[2]));
      this.basis(3, want).premultiply(rq);
      if (this.homing > 0) {
        const s = this.stowed[this.pick];
        this.shelf.updateWorldMatrix(true, false);
        a.lerp(this.shelf.localToWorld(b.copy(s.p)), this.homing);
        want.slerp(this.shelf.getWorldQuaternion(home).multiply(s.q), this.homing);
      }
      this.reach(this.right, this.rgrip, a, want, b.set(...this.craft.elbow), p[9]);
    }
    if (p[20] > 0) {
      this.root.localToWorld(a.set(p[11], p[12], p[13]));
      this.basis(14, want).premultiply(rq);
      if (p[PAIR] > 0 && this.far) {
        item.updateWorldMatrix(true, true);
        a.lerp(item.localToWorld(b.set(0, this.far.position.y, 0)), p[PAIR]);
        want.slerp(item.getWorldQuaternion(home), p[PAIR]);
      }
      this.reach(this.left, this.lgrip, a, want, b.set(0.8, -0.6, -0.15), p[20]);
    }
    if (this.moved) this.rehang();
  }

  /** Trục +X theo ngón cái, +Z theo các ngón, đọc từ tư thế hiện tại. */
  private basis(o: number, out: THREE.Quaternion): THREE.Quaternion {
    const [, , x, y, z] = this.v;
    x.set(this.pose[o], this.pose[o + 1], this.pose[o + 2]).normalize();
    y.set(this.pose[o + 3], this.pose[o + 4], this.pose[o + 5]).cross(x).normalize();
    return out.setFromRotationMatrix(this.m.makeBasis(x, y, z.crossVectors(x, y)));
  }

  private reach(arm: ArmReach, grip: THREE.Object3D, at: THREE.Vector3, want: THREE.Quaternion, pole: THREE.Vector3, w: number): void {
    const hand = this.q[2].copy(grip.quaternion).invert().premultiply(want);
    const off = this.v[2].copy(grip.position).multiply(grip.parent!.getWorldScale(this.v[3])).applyQuaternion(hand);
    arm.apply(at.sub(off), pole.normalize().applyQuaternion(this.q[0]), hand, w);
  }

  dispose(): void {
    this.station?.removeFromParent();
    for (const i of this.items) i.removeFromParent();
    for (const o of this.owned) o.dispose();
  }
}
