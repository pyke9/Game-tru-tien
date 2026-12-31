import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { holdModel, wardrobePart } from './modelLibrary';
import type { HumanLook } from './humanModels';
import type { Hold } from './modelQueue';
import { partKey, wardrobeParts } from './jadeMode';

/**
 * Dân làng V2 (chỉ bản dev, xem `jadeMode.ts`): bộ xương của game vẫn chạy mọi việc (rèn, vẽ, sàng thuốc, cầm đèn, nói chuyện),
 * thân mới chép lại tư thế ấy mỗi khung hình. Nhờ vậy không việc nào phải quay về khuôn mặt cũ.
 */
const SIDES = [['Left', 'L'], ['Right', 'R']] as const;
/** Xương của thân mới → xương của game cầm trịch, và xương kế tiếp để biết hướng của khúc tay, khúc chân. */
const PAIRS: readonly (readonly [own: string, lead: string, next?: readonly [string, string]])[] = [
  ['bip01', 'Hips'], ['bip01_pelvis', 'Hips'], ['bip01_spine', 'Spine'], ['bip01_spine1', 'Spine1'], ['bip01_spine2', 'Spine2'],
  ['bip01_neck', 'Neck'], ['bip01_head', 'Head'],
  ...SIDES.flatMap(([long, s]) => {
    const p = `bip01_${s.toLowerCase()}_`;
    return [
      [`${p}clavicle`, `${long}Shoulder`], [`${p}upperarm`, `${long}Arm`, [`${p}forearm`, `${long}ForeArm`]], [`${p}forearm`, `${long}ForeArm`, [`${p}hand`, `${long}Hand`]],
      [`${p}hand`, `${long}Hand`], [`${p}thigh`, `${long}UpLeg`, [`${p}calf`, `${long}Leg`]], [`${p}calf`, `${long}Leg`, [`${p}foot`, `${long}Foot`]],
      [`${p}foot`, `${long}Foot`], [`${p}toe0`, `${long}ToeBase`],
    ] as const;
  }),
];
interface Rest { q: THREE.Quaternion; p: THREE.Vector3 }
interface Driven { bone: THREE.Object3D; parent: THREE.Object3D; lead: THREE.Object3D; from: THREE.Quaternion; rest: THREE.Quaternion }
const X = new THREE.Vector3(1, 0, 0);
/** Nhóm trong bị lật gương theo trục ngang. */
const mirror = (q: THREE.Quaternion): THREE.Quaternion => q.set(q.x, -q.y, -q.z, q.w);

export class NpcSkin {
  readonly group = new THREE.Group();
  private readonly hold: Hold;
  private gone = false;
  private readonly start = new Map<string, Rest>();
  private readonly driven: Driven[] = [];
  private readonly world = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly palms: { lead: THREE.Object3D; own: THREE.Object3D; home: THREE.Vector3 }[] = [];
  /** Gối, cổ chân, mũi chân của hai bộ xương và độ cao lúc nghỉ, để chân chạm đất như nhau. */
  private readonly soles: { lead: THREE.Object3D; own: THREE.Object3D; up: number; high: number }[] = [];
  private floor: [number, number] = [0, 0];
  private hips: { lead: THREE.Object3D; own: THREE.Object3D; arm: THREE.Vector3; ratio: number; up: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  readonly mats: THREE.MeshStandardMaterial[] = [];
  private skeleton: THREE.Skeleton[] = [];
  private readonly q = new THREE.Quaternion();
  private readonly inv = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();

  /** Gọi lúc xương của game còn ở tư thế nghỉ. null khi máy này không có thân mới cho người ấy. */
  static of(look: HumanLook, body: THREE.Object3D, bones: ReadonlyMap<string, THREE.Object3D>, adopt: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial, shown: () => void): NpcSkin | null {
    return wardrobeParts().includes(`npc-${look}`) ? new NpcSkin(`npc-${look}`, body, bones, adopt, shown) : null;
  }

  private constructor(name: string, private readonly body: THREE.Object3D, private readonly bones: ReadonlyMap<string, THREE.Object3D>,
    private readonly adopt: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial, private readonly shown: () => void) {
    this.group.name = 'npc-v2';
    this.group.visible = false;
    body.updateWorldMatrix(true, true);
    for (const [n, b] of bones) this.start.set(n, { q: this.turnOf(b, new THREE.Quaternion()), p: this.spotOf(b, new THREE.Vector3()) });
    body.add(this.group);
    this.hold = holdModel(partKey(name), 0, () => this.dress(name));
    this.dress(name);
  }

  get ready(): boolean {
    return this.driven.length > 0;
  }
  near(dist: number): void {
    this.hold.near(dist);
  }

  /** Hướng và chỗ của một xương so với thân người. */
  private turnOf(o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
    this.body.getWorldQuaternion(this.inv).invert();
    return out.setFromRotationMatrix(this.m.extractRotation(o.matrixWorld)).premultiply(this.inv);
  }
  private spotOf(o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
    return this.body.worldToLocal(out.setFromMatrixPosition(o.matrixWorld));
  }

  private dress(name: string): void {
    const part = wardrobePart(name);
    if (!part || this.ready || this.gone) return;
    const rig = cloneRig(part.scene), inner = rig.getObjectByName('mirror')!;
    const own = new Map<string, THREE.Object3D>(), rest = new Map<THREE.Object3D, Rest>();
    // Tư thế nghỉ tính trong nhóm lật gương, nơi mọi xương chỉ có xoay và dời.
    const walk = (o: THREE.Object3D, up: THREE.Matrix4) => {
      o.updateMatrix();
      const at = up.clone().multiply(o.matrix), r = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
      at.decompose(r.p, r.q, new THREE.Vector3());
      // Xương gốc không kéo lưới nào nên trong file chỉ là một điểm thường.
      if (!(o instanceof THREE.Mesh)) {
        own.set(o.name.toLowerCase(), o);
        rest.set(o, r);
      }
      for (const c of o.children) walk(c, at);
    };
    for (const c of inner.children) walk(c, new THREE.Matrix4());
    const head = own.get('bip01_head'), pelvis = own.get('bip01_pelvis'), root = own.get('bip01');
    const [lh, lp] = [this.start.get('Head'), this.start.get('Hips')];
    if (!head || !pelvis || !root || !lh || !lp) return console.warn('[model] Thân dân làng thiếu xương', { name });
    const k = (lh.p.y / rest.get(head)!.p.y) * ((inner.userData.size as number | undefined) ?? 1);
    this.group.scale.setScalar(k);
    const lead = (n: string) => this.bones.get(n), flip = (p: THREE.Vector3) => p.clone().setX(-p.x);
    let bent = new THREE.Quaternion();
    for (const [a, b, next] of PAIRS) {
      const bone = own.get(a), by = lead(b), r = bone && rest.get(bone), s = this.start.get(b);
      if (!bone || !by || !r || !s) continue;
      const to = next && own.get(next[0]), far = next && this.start.get(next[1]);
      // Hai bộ xương nghỉ khác dáng tay: xoay trước khúc tay, khúc chân cho cùng hướng. Bàn tay đi theo cẳng tay; cột sống giữ dáng riêng (còng lưng).
      if (to && far) bent = new THREE.Quaternion().setFromUnitVectors(rest.get(to)!.p.clone().sub(r.p).normalize(), flip(far.p.clone().sub(s.p)).normalize());
      else if (!a.endsWith('_hand')) bent = new THREE.Quaternion();
      this.driven.push({ bone, parent: bone.parent!, lead: by, from: mirror(s.q.clone()).invert(), rest: bent.clone().multiply(r.q) });
      if (a === 'bip01_head' && inner.userData.lift) this.driven.at(-1)!.rest.premultiply(new THREE.Quaternion().setFromAxisAngle(X, -(inner.userData.lift as number)));
      if (/_(calf|foot|toe0)$/.test(a)) this.soles.push({ lead: by, own: bone, up: s.p.y, high: r.p.y * k });
      if (a.endsWith('_hand')) this.palms.push({ lead: by, own: bone, home: by.position.clone() });
    }
    const over = rest.get(root.parent!) ?? { q: new THREE.Quaternion(), p: new THREE.Vector3() };
    this.floor = [Math.min(...this.soles.map((f) => f.up)), Math.min(...this.soles.map((f) => f.high))];
    this.hips = { up: over.p, turn: over.q.clone().invert(), lead: lead('Hips')!, own: root, arm: rest.get(root)!.p.clone().sub(rest.get(pelvis)!.p), ratio: rest.get(pelvis)!.p.y / lp.p.y };
    // Xương cha không có người cầm trịch (gốc, khớp phụ) giữ nguyên hướng nghỉ.
    for (const [o, r] of rest) this.world.set(o, r.q.clone());
    this.world.set(inner, new THREE.Quaternion());
    const mine = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    rig.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const src = o.material as THREE.MeshStandardMaterial;
      if (!mine.has(src)) mine.set(src, this.adopt(src));
      o.material = mine.get(src)!;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      if (o instanceof THREE.SkinnedMesh) this.skeleton.push(o.skeleton);
    });
    this.mats.push(...mine.values());
    this.group.add(rig);
    this.group.visible = true;
    this.shown();
  }

  /** Trả bàn tay của game về chỗ cũ trước khi động tác của khung mới chạy. */
  restore(): void {
    for (const p of this.palms) p.lead.position.copy(p.home);
  }

  /** Chép tư thế; gọi sau khi mọi lớp động tác của game đã đặt xong. */
  pose(): void {
    if (!this.ready || !this.hips) return;
    this.body.updateWorldMatrix(true, true);
    for (const d of this.driven) {
      const now = this.world.get(d.bone)!;
      mirror(this.turnOf(d.lead, now)).multiply(d.from).multiply(d.rest);
      this.follow(d.parent);
      d.bone.quaternion.copy(this.q.copy(this.world.get(d.parent)!).invert().multiply(now));
    }
    const h = this.hips, first = this.driven[0];
    this.spotOf(h.lead, this.v).multiplyScalar(h.ratio);
    this.v.x = -this.v.x;
    // Gốc nằm lệch hông một đoạn, đoạn ấy xoay theo hông.
    this.q.copy(this.world.get(first.bone)!).multiply(this.inv.copy(first.rest).invert());
    this.v.add(h.arm.clone().applyQuaternion(this.q));
    h.own.position.copy(this.v.sub(h.up)).applyQuaternion(h.turn);
    this.reach();
  }

  /** Khớp phụ giữa hai xương được cầm trịch quay cứng theo khớp trên nó. */
  private follow(o: THREE.Object3D): void {
    if (!o.parent || this.driven.some((d) => d.bone === o) || !this.world.has(o.parent)) return;
    this.follow(o.parent);
    this.world.get(o)?.copy(this.world.get(o.parent)!).multiply(o.quaternion);
  }

  /** Tay hai bộ xương dài ngắn khác nhau: dời bàn tay của game tới bàn tay đang thấy để búa, bút, đèn nằm đúng trong nắm. */
  private reach(): void {
    this.group.position.y = 0;
    this.group.updateWorldMatrix(false, true);
    let lead = Infinity, own = Infinity;
    for (const f of this.soles) {
      lead = Math.min(lead, this.spotOf(f.lead, this.v).y);
      own = Math.min(own, this.spotOf(f.own, this.v).y);
    }
    if (this.soles.length) {
      this.group.position.y = lead - this.floor[0] - (own - this.floor[1]);
      this.group.updateWorldMatrix(false, true);
    }
    for (const p of this.palms) {
      this.v.setFromMatrixPosition(p.own.matrixWorld);
      p.lead.position.copy(p.lead.parent!.worldToLocal(this.v));
      p.lead.updateMatrixWorld(true);
    }
  }

  dispose(): void {
    this.gone = true;
    this.hold.drop();
    for (const s of this.skeleton) s.dispose();
    this.group.removeFromParent();
  }
}
