import * as THREE from 'three';
import { attachCrest, wolfIdle } from './crests';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { BossPose, MonsterDef } from '../../../shared/data/monsters';
import { ELEMENTS, monsterElement } from '../../../shared/elements';
import type { MonsterModelAsset } from '../assets';
import { KNOCK_DUR, knockOffset } from '../fx/hitFeedback';
import { ATTACK_PHASES, advanceAttack, attackDuration, impactAt, type AttackPhases } from './attackTiming';
import type { Lod, MonsterHabit, MonsterView } from './modelApi';
import { cullSphere, shadowCaster, shareSkeleton } from './rig';
import { SerpentTail } from './serpentTail';
import { SpiderLegs } from './spiderLegs';
import { softLight } from './softLight';
import { nightLevel } from '../world/shared';

/** Phần của file GLB mà game dùng. */
export interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

/** Clip bắt buộc phải có; các clip khác thiếu thì thay bằng clip gần nhất. */
export const REQUIRED_CLIPS = ['Idle', 'Attack'] as const;
const FALLBACK: Record<string, string> = { Run: 'Walk', Walk: 'Idle', Charge: 'Attack', Death: '', Hit: '' };

/** Lỗi khiến file chưa dùng được, bằng lời để ghi ra nhật ký; mảng rỗng là đạt. */
export function modelProblems(m: LoadedModel, clips: readonly string[] = REQUIRED_CLIPS): string[] {
  const out: string[] = [];
  let meshes = 0;
  m.scene.traverse((o) => void (o instanceof THREE.Mesh && meshes++));
  if (!meshes) out.push('không có mesh nào');
  for (const c of clips) if (!m.animations.some((a) => a.name === c)) out.push(`thiếu clip ${c}`);
  return out;
}

/** Tốc độ (m/s) coi là đã lao đi, giây chờ tối đa trước khi bỏ cú lao, và mức tua clip chạy cao nhất khi lao. */
const DASH_MOVE = 5;
const DASH_WAIT = 0.5;
const DASH_RATE = 4;
/** Giây thu đòn sau khung trúng (50% clip) của chiêu có clip riêng, và độ trễ hình tối đa để nhận gói ra đòn của chính chiêu đó. */
const POSE_END = 0.95;
const POSE_LATE = 0.35;
/** Vật liệu chỉ hiện ở một pha: giáp liền trước khi vỡ, lõi tinh thể sau khi vỡ. */
const STANCE_PARTS: Readonly<Record<string, boolean>> = { Shell: false, Core: true };
/** Độ sáng viền yêu khí. */
const RIM = 0.1;
/** Đêm viền sáng hơn và ngả màu trăng, nếu không quái xanh hoặc xám trùng độ sáng với cỏ. */
const NIGHT_RIM = new THREE.Color(0xb8c4d6).multiplyScalar(0.42);
/** Vật liệu của các mảnh nhỏ, không đổ bóng. */
const SMALL = new Set(['Whisker', 'Moon', 'Mark', 'Dot', 'Strap', 'Ring_Silver', 'Pad_Pink', 'Nose_Rose', 'Eye_Dark', 'Eye_Brown', 'Eye_Amber', 'Nose', 'Claw', 'Teeth', 'Tongue', 'Eye', 'Tooth_Old', 'Tooth_Glass', 'Eye_Wood', 'Eye_Deep', 'Glow_White', 'Glow_Lure', 'Star', 'Sap', 'Soulfire', 'Seal', 'Bolt', 'Seam', 'Corona', 'Ring', 'Disc', 'Gold', 'Glow_Core', 'Glow_Lava', 'Eye_Glow', 'Eye_Gold', 'Tooth', 'Glyph', 'Whirl', 'Spots', 'Eye_Amber', 'Pad', 'Leaf', 'Vein', 'Scar']);

/** Mép giáp nóng dần lúc chuyển pha; đá nguội (húc, giậm) không có màu này. */
const HEAT = new THREE.Color(1.5, 0.52, 0.1);
/** Đoạn của clip `Shift` lúc còn cuộn tròn, và chỗ bắt đầu bung dậy. */
const CURL = 0.18, UNCURL = 0.42;

/** Bộ sừng, gai của đầu đàn: mỗi nút mang tên khớp nó gắn vào, đặt theo tư thế nghỉ của file sói. */
const armors = new Map<string, THREE.Object3D>();
export const registerPackArmor = (id: string, scene: THREE.Object3D): void => void armors.set(id, scene);

/** Khối bao của mỗi file, đo một lần vì phải tính từng đỉnh theo xương. */
const boxes = new WeakMap<THREE.Object3D, THREE.Box3>();

/** Quái dựng từ file GLB: tự co về đúng chiều cao, chân chạm đất, pha đòn khớp với `attackTiming.ts`. */
export class GltfMonster implements MonsterView {
  readonly root = new THREE.Group();
  readonly height: number;
  private body = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private materials: { m: THREE.MeshStandardMaterial; base: THREE.Color; intensity: number }[] = [];
  /** Lưới đầy đủ và lưới nhẹ (nút tên `..._LOD1`) trong cùng file; file không có bản nhẹ thì luôn dùng bản đầy đủ. */
  private meshes = { full: [] as THREE.Object3D[], far: [] as THREE.Object3D[] };
  private skeletons = new Set<THREE.Skeleton>();
  private attackE = -1;
  private attackScale = 1;
  private chargeLeft = 0;
  private chargeDuration = 1;
  /** Đang lao: chờ thân bắt đầu dời chỗ (`moved` = 0), rồi tính giây đã lao. */
  private dashing: { wait: number; moved: number; top: number } | null = null;
  /** Đòn đang thu là phần cuối cú lao: tốc độ hiển thị còn đang tắt dần nên cho thu lâu hơn. */
  private landed = false;
  /** Chiêu có clip riêng: nửa đầu clip trải đúng thời gian báo đòn, nửa sau là thu đòn. */
  private special: { name: BossPose; e: number; dur: number } | null = null;
  /** Thế đứng server báo và thế đứng đang hiện; động tác chuyển pha phải tới khung vỡ giáp mới đổi. */
  private stance = { want: false, shown: false };
  private habit: MonsterHabit = null;
  private leader = { want: false, worn: false };
  private rising: { e: number; dur: number } | null = null;
  private shellRim = new THREE.Color();
  /** Giây từ lúc giáp vỡ. */
  private broken = Infinity;
  private flinch = -1;
  private hitT = 0;
  private flashing = false;
  private knockT = KNOCK_DUR;
  private knockX = 0;
  private knockZ = 0;
  private deadT = 0;
  private readonly crest: ReturnType<typeof attachCrest>;
  /** Tốc độ đất của clip sau khi co file về cỡ thật. */
  private gait: { Walk: number; Run: number } | null = null;

  private hover = 0;
  private readonly serpent: SerpentTail | null;
  private readonly spider: SpiderLegs | null;

  constructor(private readonly def: Pick<MonsterDef, 'id' | 'scale' | 'noElement'>, private readonly asset: MonsterModelAsset, private readonly source: LoadedModel) {
    this.hover = (asset.hover ?? 0) * def.scale;
    const model = cloneRig(source.scene);
    this.skeletons = shareSkeleton(model);
    model.traverse((o) => {
      if (o.name.endsWith('_LOD0')) this.meshes.full.push(o);
      if (o.name.endsWith('_LOD1')) this.meshes.far.push(o);
    });
    this.setLod('full');
    const size = asset.height * def.scale;
    this.height = size + this.hover;
    model.updateMatrixWorld(true);
    let box = boxes.get(source.scene);
    if (!box) boxes.set(source.scene, (box = new THREE.Box3().setFromObject(model)));
    const k = size / Math.max(1e-3, box.max.y - box.min.y);
    if (asset.gait) this.gait = { Walk: asset.gait.Walk * k, Run: asset.gait.Run * k };
    model.scale.multiplyScalar(k);
    model.position.y += model.position.y * (k - 1) - box.min.y * k;
    model.rotation.y += asset.yaw ?? 0;
    // Vật liệu tách riêng từng con để chớp đỏ không lan sang con khác; hình khối và texture dùng chung.
    // Viền yêu khí theo ngũ hành: lông sẫm vẫn tách khỏi nền tối ban đêm.
    const el = def.noElement ? null : monsterElement(def.id);
    const rim = this.rim;
    this.dayRim.set(el ? ELEMENTS[el].css : 0xb8c4d6).multiplyScalar(RIM);
    rim.copy(this.dayRim);
    const own = new Map<THREE.Material, THREE.Material>();
    const parts: THREE.Mesh[] = [];
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // Răng, mắt, lưỡi... quá nhỏ để bóng của chúng thấy được, bỏ cho nhẹ.
      o.castShadow = ![o.material].flat().every((m) => SMALL.has(m.name));
      o.receiveShadow = true;
      parts.push(o);
      const copy = (m: THREE.Material) => {
        let c = own.get(m);
        if (!c) {
          own.set(m, (c = m.clone()));
          if (c instanceof THREE.MeshStandardMaterial) softLight(c, { rim: c.name === 'Shell' ? this.shellRim : rim });
          if (c instanceof THREE.MeshStandardMaterial) this.materials.push({ m: c, base: c.emissive.clone(), intensity: c.emissiveIntensity });
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    this.body.add(model);
    this.root.add(this.body);
    // Nới rộng khối bao để vẫn hiện khi vươn mình, nhảy bổ ở mép màn hình.
    // Thân rắn có thể nằm về mọi phía quanh cổ nên khối bao lấy cả chiều dài.
    const mid = asset.serpent ? new THREE.Vector3(0, size / 2, 0) : box.getCenter(new THREE.Vector3()).multiplyScalar(k).setY(size / 2);
    cullSphere(this.root, parts, mid, asset.serpent ? 4 * k : box.getSize(new THREE.Vector3()).length() * k * 0.8);
    this.castOnce(model, parts);
    this.crest = attachCrest(model, def.id);
    if (this.crest) {
      const m = this.crest.material;
      softLight(m, { rim });
      this.materials.push({ m, base: m.emissive.clone(), intensity: m.emissiveIntensity });
    }
    this.showStance(false);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of source.animations) this.actions.set(clip.name, this.mixer.clipAction(wolfIdle(model, def.id, clip)));
    const death = this.actions.get('Death');
    if (death) {
      death.setLoop(THREE.LoopOnce, 1);
      death.clampWhenFinished = true;
    }
    this.serpent = asset.serpent ? new SerpentTail(this.root) : null;
    this.spider = asset.spider ? new SpiderLegs(this.root) : null;
    this.play('Idle');
  }

  /** Bóng của cả con vẽ một lần bằng lưới nhẹ; tấm lông trong suốt không tính vì thân đã che. */
  private castOnce(model: THREE.Object3D, parts: readonly THREE.Mesh[]): void {
    const under = (o: THREE.Object3D | null, end: string): boolean => !!o && (o.name.endsWith(end) || under(o.parent, end));
    const far = parts.filter((p) => under(p, '_LOD1'));
    const cast = (far.length ? far : parts).filter((p) => p.castShadow && [p.material].flat().every((m) => !(m.alphaTest > 0)));
    const caster = shadowCaster(cast);
    if (!caster) return;
    for (const p of parts) p.castShadow = false;
    model.add(caster);
  }

  private find(name: string): THREE.AnimationAction | null {
    for (let n = name; n; n = FALLBACK[n] ?? '') {
      const a = this.actions.get(n);
      if (a) return a;
    }
    return null;
  }

  private play(name: string, fade = 0.15): THREE.AnimationAction | null {
    const next = this.find(name);
    if (!next || next === this.current) return next;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (this.current) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
    return next;
  }

  /** Đặt clip ở đúng tỉ lệ `t` (0 đến 1) thay vì để tự chạy. */
  private pose(name: string, t: number): void {
    // Đang nằm mà phải ra thế đánh thì cho kịp chống chân dậy, không bật thẳng lên.
    const a = this.play(name, this.current?.getClip().name === 'Rest' ? 0.28 : 0.06);
    if (!a) return;
    a.setEffectiveTimeScale(0);
    a.time = Math.min(0.999, Math.max(0, t)) * a.getClip().duration;
  }

  /** Thế đứng pha hai: đổi dáng nghỉ và các mảng chỉ có ở một pha. */
  setStance(on: boolean): void {
    this.stance.want = on;
  }

  setHabit(h: MonsterHabit): void {
    this.habit = h;
  }

  setLeader(on: boolean): void {
    this.leader.want = on;
  }

  /** Gắn giáp theo tư thế nghỉ của file gốc nên gọi lúc đang chạy hay đứng đều đúng chỗ. */
  private wear(armor: THREE.Object3D): void {
    this.leader.worn = true;
    this.source.scene.updateMatrixWorld(true);
    armor.updateMatrixWorld(true);
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    armor.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const rest = this.source.scene.getObjectByName(o.name), bone = this.root.getObjectByName(o.name);
      if (!rest || !bone) return;
      const base = o.material as THREE.MeshStandardMaterial;
      let m = own.get(base);
      if (!m) {
        own.set(base, (m = base.clone()));
        softLight(m, { rim: this.rim });
        this.materials.push({ m, base: m.emissive.clone(), intensity: m.emissiveIntensity });
      }
      const part = new THREE.Mesh(o.geometry, m);
      part.name = `Giap_${o.name}`;
      part.castShadow = part.receiveShadow = true;
      rest.matrixWorld.clone().invert().multiply(o.matrixWorld).decompose(part.position, part.quaternion, part.scale);
      bone.add(part);
    });
  }

  rise(sec: number): void {
    if (this.actions.has('Shift')) this.rising = { e: 0, dur: Math.max(0.1, sec) };
  }

  private showStance(on: boolean): void {
    if (on && this.special?.name === 'Shift') this.broken = 0;
    this.stance.shown = on;
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
      const only = STANCE_PARTS[o.material.name];
      if (only !== undefined) o.visible = only === on;
    });
  }

  setLod(l: Lod): void {
    if (this.crest) this.crest.visible = l !== 'proxy';
    const far = l !== 'full' && this.meshes.far.length > 0;
    for (const o of this.meshes.full) o.visible = !far;
    for (const o of this.meshes.far) o.visible = far;
  }

  playAttack(): void {
    this.rising = null;
    const sp = this.special;
    if (sp && sp.e < sp.dur + POSE_LATE) {
      // Gói ra đòn của chính chiêu đang diễn: nhảy tới khung trúng rồi thu đòn.
      sp.e = Math.max(sp.e, sp.dur);
      return;
    }
    this.special = null;
    this.flinch = -1;
    this.dashing = null;
    this.landed = false;
    this.chargeLeft = 0;
    this.attackE = 0;
    this.attackScale = 1;
  }

  charge(duration: number, pose?: BossPose): void {
    this.rising = null;
    this.dashing = null;
    this.attackE = -1;
    this.flinch = -1;
    this.special = duration > 0 && pose && this.actions.has(pose) ? { name: pose, e: 0, dur: duration } : null;
    if (this.special) {
      this.chargeLeft = 0;
      return;
    }
    this.chargeDuration = Math.max(0.01, duration);
    this.chargeLeft = Math.max(0, duration);
  }

  dash(): void {
    this.rising = null;
    this.special = null;
    this.attackE = -1;
    this.chargeLeft = 0;
    this.dashing = { wait: 0, moved: 0, top: 0 };
  }

  /** Một nhịp của cú lao; trả false khi đã dừng để chuyển sang thu đòn hoặc đi lại bình thường. */
  private dashStep(d: { wait: number; moved: number; top: number }, dt: number, speed: number): boolean {
    d.top = Math.max(d.top, speed);
    if (speed > DASH_MOVE && speed > d.top * 0.7) {
      d.moved += dt;
      if (this.asset.dash === 'run') {
        const run = this.play('Run', 0.06);
        run?.setEffectiveTimeScale(this.gait ? THREE.MathUtils.clamp(speed / this.gait.Run, 1, DASH_RATE) : 2);
      } else this.pose('Attack', 0.3 + 0.18 * Math.min(1, d.moved / 0.3));
      return true;
    }
    if (d.moved > 0) {
      // Dừng lại ở đúng khung vươn tới rồi thu đòn.
      this.dashing = null;
      this.landed = true;
      this.attackE = impactAt(ATTACK_PHASES.monster);
      this.attackScale = 1;
      return false;
    }
    // Hình hiển thị trễ hơn server vài tick: giữ thế tụ lực tới khi thân thật sự lao đi.
    d.wait += dt;
    if (d.wait > DASH_WAIT) this.dashing = null;
    else this.pose(this.actions.has('Charge') ? 'Charge' : 'Attack', this.actions.has('Charge') ? 1 : 0.25);
    return !!this.dashing;
  }

  attackTiming(): { elapsed: number; phases: Readonly<AttackPhases> } | null {
    return this.attackE >= 0 ? { elapsed: this.attackE, phases: ATTACK_PHASES.monster } : null;
  }

  setTimeScale(s: number): void {
    if (this.attackE >= 0 && s > 0 && Number.isFinite(s)) this.attackScale = s;
  }

  flashHit(): void {
    this.hitT = 0.15;
    // Đang ra đòn thì chỉ chớp đỏ: giật mình sẽ che mất dấu hiệu báo đòn.
    if (this.actions.has('Hit') && this.attackE < 0 && this.chargeLeft <= 0 && !this.dashing && !this.special && !this.rising) this.flinch = 0;
  }

  knock(dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ);
    if (!(len > 1e-4)) return;
    const yaw = this.root.parent?.rotation.y ?? 0;
    this.knockX = (dirX * Math.cos(yaw) - dirZ * Math.sin(yaw)) / len;
    this.knockZ = (dirZ * Math.cos(yaw) + dirX * Math.sin(yaw)) / len;
    this.knockT = 0;
  }

  private readonly rim = new THREE.Color();
  private readonly dayRim = new THREE.Color();

  update(dt: number, speed: number, dead: boolean): void {
    if (dt <= 0) return;
    this.rim.copy(this.dayRim).lerp(NIGHT_RIM, nightLevel.value * 0.8);
    this.hitT = Math.max(0, this.hitT - dt);
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const { m, base, intensity } of this.materials) {
        if (flashing) m.emissive.setRGB(0.8, 0.1, 0.1);
        else m.emissive.copy(base);
        m.emissiveIntensity = flashing ? 0.13 : intensity; // vẫn thấy lông, giáp khi chớp đỏ
      }
    }
    if (this.leader.want && !this.leader.worn) {
      const armor = armors.get(this.def.id);
      if (armor) this.wear(armor);
    }
    if (this.knockT < KNOCK_DUR) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const off = this.knockT < KNOCK_DUR ? knockOffset(this.knockT) : 0;
    this.body.position.set(this.knockX * off, this.hover * (1 - this.deadT), this.knockZ * off);

    if (this.stance.want !== this.stance.shown && !(this.special?.name === 'Shift' && this.special.e < this.special.dur)) this.showStance(this.stance.want);

    this.armourSigns(dt);

    let sweep: { p: number; side: 1 | -1 } | null = null;
    if (dead) {
      this.special = this.rising = null;
      this.flinch = -1;
      this.attackE = -1;
      this.chargeLeft = 0;
      this.dashing = null;
      this.deadT = Math.min(1, this.deadT + dt * 3);
      // Không có clip gục thì ngả cả thân.
      if (!this.play('Death')) this.body.rotation.z = (Math.PI / 2) * this.deadT;
    } else {
      this.deadT = 0;
      this.body.rotation.z = 0;
      if (this.dashing && this.dashStep(this.dashing, dt, speed)) {
        // đang lao, tư thế đã đặt
      } else if (this.rising) {
        const r = this.rising;
        r.e += dt;
        this.pose('Shift', UNCURL + (1 - UNCURL) * Math.min(1, r.e / r.dur));
        if (r.e >= r.dur) this.rising = null;
      } else if (this.special) {
        const sp = this.special;
        sp.e += dt;
        const after = sp.e - sp.dur;
        if (sp.name === 'Sweep' || sp.name === 'SweepR') sweep = { p: after < 0 ? (sp.e / sp.dur) * 0.5 : Math.min(1, 0.5 + (after / POSE_END) * 0.5), side: sp.name === 'Sweep' ? 1 : -1 };
        if (after >= POSE_END || (after > 0.3 && speed > 1)) {
          this.special = null;
          this.stride(speed);
        } else this.pose(sp.name, after < 0 ? (sp.e / sp.dur) * 0.5 : 0.5 + (after / POSE_END) * 0.5);
      } else if (this.chargeLeft > 0) {
        this.chargeLeft = Math.max(0, this.chargeLeft - dt);
        const t = 1 - this.chargeLeft / this.chargeDuration;
        // Có clip tụ lực riêng thì chạy hết clip; không thì giữ dần tư thế lấy đà của đòn đánh.
        if (speed > 1) this.stride(speed); // còn đang dời chỗ thì chân vẫn bước, không lướt trong tư thế đứng
        else if (this.actions.has('Charge')) this.pose('Charge', t);
        else this.pose('Attack', t * 0.25);
      } else if (this.attackE >= 0) {
        const ph = ATTACK_PHASES.monster;
        this.attackE = advanceAttack(this.attackE, dt, ph, this.attackScale);
        // Ra đòn xong mà đã đuổi tiếp thì bỏ phần thu đòn, tránh trượt chân.
        if (this.attackE >= attackDuration(ph) || (speed > 1 && this.attackE > impactAt(ph) + (this.landed ? 0.25 : 0.12))) this.attackE = -1;
        // Khung trúng đòn của clip nằm ở giữa (50%), khớp với cuối pha ra đòn của game.
        else {
          const hit = impactAt(ph);
          this.pose('Attack', this.attackE < hit ? (this.attackE / hit) * 0.5 : 0.5 + ((this.attackE - hit) / (attackDuration(ph) - hit)) * 0.5);
        }
      } else if (this.flinch >= 0 && speed < 1) {
        const length = this.actions.get('Hit')!.getClip().duration;
        this.flinch += dt;
        if (this.flinch >= length) {
          this.flinch = -1;
          this.stride(speed);
        } else this.pose('Hit', this.flinch / length);
      } else {
        this.flinch = -1;
        this.stride(speed);
      }
    }
    this.serpent?.restore();
    this.spider?.restore();
    this.mixer.update(dt);
    this.serpent?.update(dt, dead ? null : sweep, !dead && speed < 0.3);
    this.spider?.update(dt, dead);
    if (this.crest?.visible) {
      const m = this.crest, t = this.mixer.time;
      const charge = !dead && this.chargeLeft > 0 ? 1 - this.chargeLeft / this.chargeDuration : 0;
      const target = dead ? 0 : m.name === 'Crest_van_lang'
        ? .09 * Math.sin(t * (speed > 1 ? 8 : 3)) - .32 * charge
        : -.14 * charge;
      m.rotation.x = THREE.MathUtils.damp(m.rotation.x, target, 12, dt);
    }
  }

  /** Dấu hiệu trên giáp theo pha server báo: mép giáp nóng dần lúc sắp vỡ, lõi loé lên khi vừa vỡ rồi đập theo nhịp suốt pha hai. */
  private armourSigns(dt: number): void {
    const sp = this.special, heat = sp?.name === 'Shift' && !this.stance.shown ? Math.min(1, sp.e / sp.dur) ** 1.4 : 0;
    this.broken += dt;
    this.shellRim.copy(this.rim).lerp(HEAT, heat);
    if (this.flashing) return;
    const beat = this.stance.shown ? 1 + 0.4 * Math.sin(this.mixer.time * 3.2) + 2.2 * Math.max(0, 1 - this.broken / 0.9) : 1;
    for (const { m, base, intensity } of this.materials) {
      if (m.name === 'Core') m.emissiveIntensity = intensity * beat;
      else if (m.name === 'Shell') {
        m.emissive.copy(base).lerp(HEAT, heat * 0.22);
        m.emissiveIntensity = Math.max(intensity, heat);
      }
    }
  }

  /** Đứng, đi hay chạy theo tốc độ; nhịp clip khớp tốc độ thật để chân không trượt. */
  private stride(speed: number): void {
    // Có số đo bước chân thì đổi sang chạy sớm hơn, vì đi bộ tua nhanh trông như giật.
    const name = speed > (this.gait ? this.gait.Walk * 2.6 : 4) ? 'Run' : speed > 0.3 ? 'Walk' : 'Idle';
    const life = this.habit === 'rest' ? 'Rest' : this.habit === 'forage' ? 'Forage' : null;
    if (name === 'Idle' && life && this.actions.has(life)) return void this.play(life, life === 'Rest' ? 0.9 : 0.5);
    if (name === 'Idle' && life === 'Rest' && this.actions.has('Shift')) {
      // Cuộn tròn như tảng đá, phập phồng rất chậm.
      const a = this.play('Shift', 0.9)!;
      a.setEffectiveTimeScale(0);
      a.time = (CURL + 0.012 * Math.sin(this.mixer.time * 1.1)) * a.getClip().duration;
      return;
    }
    const up = this.current?.getClip().name === 'Rest';
    const a = this.play(name === 'Idle' && this.stance.shown && this.actions.has('Idle2') ? 'Idle2' : name, up ? 0.45 : 0.15);
    if (a && this.gait && name !== 'Idle') a.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / this.gait[name], 0.45, 2.6));
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    for (const s of this.skeletons) s.dispose();
    const mats = new Set<THREE.Material>();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) mats.add(m);
    });
    // Chất bóng đổ dùng chung cho mọi nhân vật, không hủy theo từng con.
    for (const m of mats) if (m.name !== 'ShadowOnly') m.dispose();
    this.root.removeFromParent();
  }
}
