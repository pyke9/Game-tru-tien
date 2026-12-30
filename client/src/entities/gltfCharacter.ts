import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { defaultAppearance, type Appearance } from '../../../shared/appearance';
import { EYE_COLORS, HAIR_COLORS, SKIN_COLORS } from '../../../shared/data/appearance';
import type { SectDef } from '../../../shared/data/sects';
import { KNOCK_DUR, knockOffset } from '../fx/hitFeedback';
import { ATTACK_PHASES, advanceAttack, attackDuration, impactAt } from './attackTiming';
import { EnhanceGlow } from './enhanceGlow';
import { HUMAN_MODELS, type HumanModelId, type HumanSource, type HumanSpec } from './humanModels';
import type { AnimInput, AttackState, CharacterView, GearVis, Lod } from './modelApi';
import { blinkingAt, type Expression } from './motion/expression';
import { SECT_WEAPON_KIND, type WeaponKind } from '../../../shared/data/visuals';
import { slotVisual } from './gear';
import { handWeapon, type HandWeapon } from './handWeapon';
import { faceShape, hairParts, hasTopknot, outfitOf, wearsHat, wearsHood } from './humanOutfit';
import { Regalia } from './regalia';
import { cullSphere, mergeSameMaterial, shadowCaster, shareSkeleton } from './rig';
import { softLight, type Dye } from './softLight';
import { LOOK, lookAngles, pickLookTarget, stepAngle, type LookCandidates } from './motion/lookAt';

/** Tốc độ đất (m/s) mà clip đi, chạy khớp bàn chân; đo từ bàn chân trụ trong file. */
export const GAIT = { Walk: 1.52, Jog: 2.84, Run: 4.04, Sprint: 6.78 } as const;
type Gait = keyof typeof GAIT;
/** Thời điểm chém trúng trong clip, tỉ lệ 0..1. */
const HIT_AT: Record<string, number> = { 'Sword Slash': 0.38, 'Sword Thrust': 0.35, Punch: 0.48 };
/** Hông ngồi trong clip ghế thấp hơn hông đứng bấy nhiêu mét; dùng để đặt người lên yên. */
const SEAT_DROP = 0.45;
const DRAWN_TIME = 3;
const UPPER = /^(Spine|Neck|Head|Left(Shoulder|Arm|ForeArm|Hand)|Right(Shoulder|Arm|ForeArm|Hand))/;

/** Chiều cao đỉnh đầu trong file (mét); hai người nữ được phóng để hông cao bằng clip dùng chung. */
const FILE_HEIGHT: Record<HumanModelId, number> = {
  nam_lang_tieu: 1.79, nu_lang_tieu: 1.75, nam_huyen_nham: 1.79, nu_huyen_nham: 1.75, nam_thien_co: 1.79, nu_thien_co: 1.75,
  nam_bich_thuy: 1.79, nu_bich_thuy: 1.75, nam_u_minh: 1.79, nu_u_minh: 1.75, nam_huyet_anh: 1.79, nu_huyet_anh: 1.75,
   van_hac: 1.79, ly_tuan_son: 1.79, han_thiet: 1.79, ba_to: 1.75, thanh_y: 1.75,
  lao_an_xin: 1.79, ho_phuc: 1.79, dan_lang: 1.79, ngoc_thao: 1.75 };

/** Mảnh chỉ hiện theo lựa chọn (tóc, giáp); các mảnh khác luôn hiện. */
const OPTIONAL = /^(Hair_|Armor_|Headband$|Crown$|Hat|Hood$)/;
/** Vật liệu nhuộm được và độ sáng nền vải (tuyến tính) trong ảnh gốc. */
/** Vải của file mới ghi sẵn độ sáng nền và màu mặc định trong `extras.dye`. */
interface FileDye {
  level: number;
  base: number;
  trim: number;
}
const DYE_LEVEL: Record<string, number> = { Outfit: 0.042, Armor: 0.22, Boots: 0.05 };

/** Mỗi clip tách thân trên, thân dưới để vừa chạy vừa chém mà chân không khựng; tách một lần rồi dùng chung. */
const splitCache = new WeakMap<THREE.AnimationClip, [THREE.AnimationClip, THREE.AnimationClip]>();
function split(clip: THREE.AnimationClip): [THREE.AnimationClip, THREE.AnimationClip] {
  let r = splitCache.get(clip);
  if (!r) {
    const up = clip.tracks.filter((t) => UPPER.test(t.name));
    const low = clip.tracks.filter((t) => !UPPER.test(t.name));
    r = [new THREE.AnimationClip(`${clip.name}^`, clip.duration, up), new THREE.AnimationClip(`${clip.name}_`, clip.duration, low)];
    splitCache.set(clip, r);
  }
  return r;
}

/** Một tầng động tác (thân trên hoặc thân dưới): trộn mượt giữa các clip, tổng trọng số luôn bằng 1. */
class Layer {
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly weight = new Map<string, number>();
  current = '';
  constructor(mixer: THREE.AnimationMixer, clips: readonly THREE.AnimationClip[], half: 0 | 1) {
    for (const c of clips) this.actions.set(c.name, mixer.clipAction(split(c)[half]));
  }
  play(name: string, restart: boolean): void {
    if (name === this.current && !restart) return;
    const a = this.actions.get(name);
    if (!a) return;
    const old = this.actions.get(this.current);
    if (!a.isRunning() || !(this.weight.get(name)! > 0.01) || restart) {
      a.reset().play();
      // Đổi giữa các kiểu bước: giữ nguyên nhịp chân.
      if (old && name in GAIT && this.current in GAIT) a.time = (old.time / old.getClip().duration) * a.getClip().duration;
    }
    this.current = name;
    if (!this.weight.has(name)) this.weight.set(name, 0);
  }
  /** `at` khác null thì đặt clip hiện tại ở đúng giây đó, không tự chạy. */
  update(dt: number, fade: number, speed: number, at: number | null): void {
    const k = fade <= 0 ? 1 : 1 - Math.exp((-dt * 4) / fade);
    let sum = 0;
    for (const [n, w] of this.weight) {
      const v = w + ((n === this.current ? 1 : 0) - w) * k;
      this.weight.set(n, v < 0.004 ? 0 : v);
      sum += this.weight.get(n)!;
    }
    for (const [n, w] of this.weight) {
      const a = this.actions.get(n)!;
      if (w === 0 && n !== this.current) {
        a.stop();
        this.weight.delete(n);
        continue;
      }
      a.setEffectiveWeight(w / sum);
      if (n === this.current) {
        a.setEffectiveTimeScale(at === null ? speed : 0);
        if (at !== null) a.time = Math.min(at, a.getClip().duration - 1e-3);
      }
    }
  }
}

/** Người dựng từ file GLB: đầu, tóc, áo, vũ khí rời nhau, chung bộ xương 65 khớp. */
export class GltfCharacter implements CharacterView {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly up: Layer;
  private readonly low: Layer;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly meshes: { full: THREE.Mesh[]; far: THREE.Mesh[] } = { full: [], far: [] };
  private readonly faces: THREE.Mesh[] = [];
  private readonly mats: { m: THREE.MeshStandardMaterial; emissive: THREE.Color; color: THREE.Color; transparent: boolean }[] = [];
  private readonly skeletons: Set<THREE.Skeleton>;
  private readonly model: THREE.Object3D;
  /** Lưới đổ bóng và các lưới gộp cùng vật liệu của bộ đồ đang hiện. */
  private joined: THREE.Mesh[] = [];
  private joinedKey = '';
  private readonly glow: EnhanceGlow;
  private readonly rim: THREE.Color;
  /** Dân làng: hình cố định theo file, không nhuộm, không đổi trang bị. */
  private readonly fixed: boolean;
  private handSword: THREE.Object3D | null = null;
  private offSword: THREE.Object3D | null = null;
  private hipSword: THREE.Object3D | null = null;
  private flySword: THREE.Object3D | null = null;
  private lod: Lod = 'full';
  private readonly dyes = new Map<string, Dye>();
  private readonly iris = new THREE.Color(EYE_COLORS[0]);
  private readonly blade: { m: THREE.MeshStandardMaterial; name: string; rough: number }[] = [];
  private readonly tassels: THREE.Object3D[] = [];
  private readonly swordFit: THREE.Group[] = [];
  private readonly chest = new THREE.Group();
  private regalia: Regalia | null = null;
  private hair: readonly string[] = [];
  private hat = false;
  private hood = false;
  private cloth: FileDye | null = null;
  private readonly kind: WeaponKind | null;
  private weapon: HandWeapon | null = null;
  private gear: GearVis | null = null;
  private worn = new Set<string>();
  private snap = true;
  private attackE = -1;
  private attackScale = 1;
  private attackClip = 'Sword Slash';
  private combo = 0;
  private drawnT = 0;
  private hitT = 0;
  private hitClipT = 0;
  private flashing = false;
  private stealth = false;
  private knockT = KNOCK_DUR;
  private knockX = 0;
  private knockZ = 0;
  private look: LookCandidates | null = null;
  private yaw = 0;
  private pitch = 0;
  private seed = 1;
  private clock = 0;
  private shout = 0;
  private fidget = 0;
  private nextFidget = 9;
  private jumpT = 0;
  private bow = 0;
  private wasTalking = false;
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpP = new THREE.Quaternion();
  private readonly tmpV = new THREE.Vector3();

  constructor(private readonly sect: SectDef, private readonly id: HumanModelId, source: HumanSource, ap?: Appearance) {
    const spec: HumanSpec = HUMAN_MODELS[id];
    this.fixed = !!spec.npc;
    this.kind = this.fixed ? null : (SECT_WEAPON_KIND[sect.id] ?? 'sword');
    const model = (this.model = cloneRig(source.scene));
    this.skeletons = shareSkeleton(model);
    this.rim = new THREE.Color(sect.accent).multiplyScalar(0.05);
    this.glow = new EnhanceGlow(sect.accent, this.rim, this.root, (m, c) => {
      const s = this.mats.find((x) => x.m === m);
      if (s) s.emissive.copy(c);
      if (!this.flashing) m.emissive.copy(c);
    });
    this.body.add(model);
    this.root.add(this.body);
    this.root.updateMatrixWorld(true);
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    // Mảnh có biểu cảm dùng bản vật liệu riêng: chung với mảnh thường thì shader phải đổi qua lại mỗi lần vẽ.
    const lively = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    model.traverse((o) => {
      if (o instanceof THREE.Bone) {
        this.bones.set(o.name, o);
        this.rest.set(o, o.getWorldQuaternion(new THREE.Quaternion()));
      }
      if (!(o instanceof THREE.Mesh)) return;
      // Ống giày nhuộm theo ô giày, khác giáp thân, nên cần bản vật liệu riêng.
      const alone = o.name.startsWith('Armor_Shin') ? 'Shin' : o.name === 'Crown' ? 'Crown' : null;
      const mat = this.adopt(o.material as THREE.MeshStandardMaterial, alone ? new Map() : Object.keys(o.geometry.morphAttributes).length ? lively : own, alone ?? undefined);
      if (alone === 'Crown') this.crown = mat;
      o.material = mat;
      o.castShadow = true;
      o.receiveShadow = true;
      const far = o.name.endsWith('_LOD1');
      if (far) o.visible = false;
      (far ? this.meshes.far : this.meshes.full).push(o);
      if (o.morphTargetDictionary && 'blink' in o.morphTargetDictionary) this.faces.push(o);
    });
    // Khối bao nới rộng để không mất hình ở mép màn hình khi cúi, chém, ngã.
    cullSphere(this.root, [...this.meshes.full, ...this.meshes.far], new THREE.Vector3(0, 1, 0), 2.6);
    if (spec.sword && source.sword) this.mountSword(source.sword, own);
    this.mixer = new THREE.AnimationMixer(model);
    this.up = new Layer(this.mixer, source.clips, 0);
    this.low = new Layer(this.mixer, source.clips, 1);
    for (const c of source.clips) this.lengths.set(c.name, c.duration);
    if (!this.fixed) this.regalia = new Regalia(this.chest, this.root, sect, undefined, true);
    this.root.add(this.chest);
    this.setAppearance(ap ?? defaultAppearance(sect.id));
    this.dress();
  }

  private adopt(src: THREE.MeshStandardMaterial, own: Map<THREE.Material, THREE.MeshStandardMaterial>, key = src.name): THREE.MeshStandardMaterial {
    const old = own.get(src);
    if (old) return old;
    const m = src.clone();
    // Tóc nhiều lớp mỏng: viền sáng sẽ làm tóc bạc đi.
    const file = (src.userData as { dye?: FileDye }).dye;
    if (file) this.cloth = file;
    const level = this.fixed ? undefined : (file?.level ?? DYE_LEVEL[m.name]);
    // Mảnh áo và giáp dùng chung một vật liệu mỗi loại; ống giày nhuộm riêng nên có khóa riêng.
    const dye: Dye | undefined = level ? { base: new THREE.Color(), trim: new THREE.Color(), amount: { value: 0 }, level } : undefined;
    if (dye) this.dyes.set(key, dye);
    softLight(m, { rim: m.name === 'Hair' ? undefined : this.rim, dye, iris: m.name === 'Eye' && !this.fixed ? this.iris : undefined, skin: m.name === 'Skin' || m.name === 'Eye', hair: m.name === 'Hair' });
    own.set(src, m);
    this.mats.push({ m, emissive: m.emissive.clone(), color: m.color.clone(), transparent: m.transparent });
    return m;
  }

  private mountSword(src: THREE.Object3D, own: Map<THREE.Material, THREE.MeshStandardMaterial>): void {
    const part = (name: string) => {
      const g = new THREE.Group();
      // Tỉ lệ của mảnh trong file là phần giải nén tọa độ, không được ghi đè; độ dài kiếm chỉnh ở nhóm bọc ngoài.
      const fit = new THREE.Group();
      g.add(fit);
      if (name === 'Sword') this.swordFit.push(fit);
      const o = src.getObjectByName(name)?.clone(true);
      o?.traverse((x) => {
        if (!(x instanceof THREE.Mesh)) return;
        x.material = this.adopt(x.material as THREE.MeshStandardMaterial, own);
        x.castShadow = true;
        const m = x.material as THREE.MeshStandardMaterial;
        if (!this.blade.some((b) => b.m === m)) this.blade.push({ m, name: m.name, rough: m.roughness });
      });
      if (o) {
        fit.add(o);
        const pieces: THREE.Mesh[] = [];
        o.traverse((x) => void (x instanceof THREE.Mesh && pieces.push(x)));
        const caster = shadowCaster(pieces);
        if (caster) {
          for (const p of pieces) p.castShadow = false;
          pieces[0].parent!.add(caster);
        }
      }
      const t = name === 'Sword' ? src.getObjectByName('Tassel')?.clone(true) : undefined;
      t?.traverse((x) => {
        if (x instanceof THREE.Mesh) x.material = this.adopt(x.material as THREE.MeshStandardMaterial, own);
      });
      if (t) {
        fit.add(t);
        this.tassels.push(t);
      }
      return g;
    };
    const hand = this.bones.get('RightHand');
    const hips = this.bones.get('Hips');
    if (!hand || !hips) return;
    this.handSword = part('Sword');
    this.handSword.name = 'weapon';
    // Thế gốc là chữ T, lòng bàn tay úp: lưỡi hướng ra trước, bản kiếm dọc theo ngón tay.
    place(this.handSword, hand, [-0.09, -0.028, 0.012], [-0.76, 0, 0.65], [-0.65, 0, -0.76], 1);
    hand.add(this.handSword);
    // Vỏ kiếm luôn đeo bên hông trái; kiếm trong vỏ chỉ hiện khi chưa rút.
    const scabbard = part('Scabbard');
    this.hipSword = part('Sword');
    this.hipSword.position.x = -0.11;
    scabbard.add(this.hipSword);
    place(scabbard, hips, [0.205, 0.06, 0.12], [0.1, -0.44, -0.89], [0, 0.89, -0.44], 0.92);
    hips.add(scabbard);
    this.flySword = part('Sword');
    this.flySword.scale.set(1.5, 1.6, 2.6);
    this.flySword.rotation.set(0, -Math.PI / 2, 0);
    this.flySword.position.set(0, -0.03, -0.7);
    this.flySword.visible = false;
    this.root.add(this.flySword);
    this.glow.attach([this.handSword], this.flySword);
    const blades = new Set<THREE.MeshStandardMaterial>();
    this.handSword.traverse((o) => void (o instanceof THREE.Mesh && !o.name.startsWith('enhance') && o.material instanceof THREE.MeshStandardMaterial && blades.add(o.material)));
    this.glow.setTargets([...blades], (m) => this.mats.find((x) => x.m === m)?.emissive ?? m.emissive);
  }

  /** Vũ khí của phái khác kiếm: dựng theo món đang cầm, đổi món thì thay cả bản trên tay, sau lưng, dưới chân. */
  private holdWeapon(): void {
    const { vis } = slotVisual('weapon', this.gear?.w ?? null, this.sect.id);
    const hand = this.bones.get('RightHand');
    const back = this.bones.get('Spine2');
    if (!vis || !hand || !back || this.weapon?.visId === vis.id) return;
    if (this.weapon) {
      const old = new Set<THREE.Material>(this.weapon.mats);
      this.glow.detach();
      this.weapon.dispose();
      for (let i = this.mats.length - 1; i >= 0; i--) if (old.has(this.mats[i].m)) this.mats.splice(i, 1);
    }
    const w = (this.weapon = handWeapon(vis, this.sect.accent));
    for (const m of w.mats) {
      softLight(m, { rim: this.rim });
      this.mats.push({ m, emissive: m.emissive.clone(), color: m.color.clone(), transparent: m.transparent });
    }
    const disc = this.kind === 'talisman';
    w.hand.name = 'weapon';
    this.fix(w.hand, hand, [-0.09, -0.028, 0.012], disc ? [-0.76, 0, 0.65] : [-0.35, 0, 0.94], disc ? [0, 1, 0] : [-0.94, 0, -0.35]);
    if (w.worn) this.fix(w.back, back, [0, -0.06, -0.22], [-0.45, 0.89, 0], [0, 0, -1]);
    else if (w.off) this.fix(w.back, back, [0, -0.17, -0.2], [0, 1, 0], [0, 0, 1]);
    else this.fix(w.back, back, disc ? [0, 0.02, -0.24] : [0.16, -0.42, this.kind === 'banner' ? -0.31 : -0.23], disc ? [0, 1, 0] : [-0.36, 0.93, 0], disc ? [0, 0, -1] : [0, 0, 1]);
    const left = this.bones.get('LeftHand');
    if (w.off && left) {
      w.off.name = 'weapon';
      w.off.visible = false;
      this.fix(w.off, left, [0.09, -0.028, 0.012], [0.35, 0, 0.94], [0.94, 0, -0.35]);
    }
    if (!w.placed) {
      w.fly.scale.setScalar(disc ? 3.4 : 1.15);
      w.fly.rotation.set(disc ? Math.PI / 2 : 0, disc ? 0 : -Math.PI / 2, 0);
      if (!disc) w.fly.position.z = -0.5;
    }
    const fly = new THREE.Group();
    fly.add(w.fly);
    fly.visible = false;
    w.hand.visible = false;
    this.root.add(fly);
    w.onDispose(() => fly.removeFromParent());
    this.handSword = w.hand;
    this.hipSword = w.back;
    this.flySword = fly;
    this.offSword = left ? w.off : null;
    this.glow.attach(this.offSword ? [w.hand, this.offSword] : [w.hand], fly);
    this.glow.setTargets(w.mats, (m) => this.mats.find((x) => x.m === m)?.emissive ?? m.emissive);
  }
  private readonly rest = new Map<THREE.Object3D, THREE.Quaternion>();
  /** Như `place`, nhưng tính theo hướng xương lúc đứng chữ T (đã ghi khi tạo), không phụ thuộc tư thế hiện tại. */
  private fix(o: THREE.Object3D, bone: THREE.Object3D, at: Vec, blade: Vec, edge: Vec): void {
    const q = this.rest.get(bone) ?? new THREE.Quaternion();
    const x = new THREE.Vector3(...blade).normalize();
    const y = new THREE.Vector3(...edge).cross(x).normalize();
    const inv = q.clone().invert();
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))).premultiply(inv);
    o.position.set(...at).applyQuaternion(inv);
    bone.add(o);
  }

  setAppearance(ap: Appearance): void {
    const player = !this.fixed;
    const h = (player ? (ap.height / 100) * 1.8 : HUMAN_MODELS[this.id].height) / FILE_HEIGHT[this.id];
    const w = player ? 1 + (ap.build / 100 - 1) * 0.6 : 1;
    this.body.scale.set(h * w, h, h * w);
    if (!player) return;
    this.iris.setHex(EYE_COLORS[ap.eye] ?? EYE_COLORS[0]);
    this.hair = hairParts(ap);
    this.hat = wearsHat(ap);
    this.hood = wearsHood(ap);
    const shape = faceShape(ap);
    for (const m of this.faces) for (const k of ['jaw', 'eye', 'brow', 'nose'] as const) if (k in m.morphTargetDictionary!) m.morphTargetInfluences![m.morphTargetDictionary![k]] = shape[k];
    this.refreshParts();
    const def = new THREE.Color(SKIN_COLORS[0]);
    const skin = new THREE.Color(SKIN_COLORS[ap.skin] ?? SKIN_COLORS[0]);
    const hair = new THREE.Color(HAIR_COLORS[ap.hairColor] ?? HAIR_COLORS[0]);
    for (const { m, color } of this.mats) {
      if (m.name === 'Skin') m.color.setRGB((color.r * skin.r) / def.r, (color.g * skin.g) / def.g, (color.b * skin.b) / def.b);
      // Ảnh tóc màu xám nhạt; nhân bù để ra đúng màu đã chọn.
      else if (m.name === 'Hair') m.color.copy(hair).multiplyScalar(2.3);
    }
  }

  setGear(v: GearVis): void {
    this.gear = v;
    this.dress();
    this.setGlow(v.e);
  }
  /** Đổi màu áo, giáp, giày, kiếm và bật mảnh giáp theo món đang mặc. */
  private dress(): void {
    if (this.fixed) return;
    const o = outfitOf(this.gear, this.sect.id);
    this.worn = new Set(o.parts);
    if (this.kind && this.kind !== 'sword') this.holdWeapon();
    const dye = (key: string, c: { base: number; trim: number } | null, amount: number) => {
      const d = this.dyes.get(key);
      if (!d) return;
      d.amount.value = c ? amount : 0;
      if (c) {
        d.base.setHex(c.base);
        d.trim.setHex(c.trim);
      }
    };
    // Bậc thấp chỉ pha một phần vào sắc áo của phái.
    if (o.robe && o.robe.amount < 1) {
      const mixed = (this.cloth ? new THREE.Color(this.cloth.base) : new THREE.Color(this.sect.color).multiplyScalar(0.3)).lerp(new THREE.Color(o.robe.base), o.robe.amount);
      dye('Outfit', { base: mixed.getHex(), trim: o.robe.trim }, 1);
    } else dye('Outfit', o.robe ?? this.cloth, 1);
    dye('Armor', o.armor, 1);
    dye('Shin', o.shin, 1);
    dye('Boots', o.boots, 0.8);
    for (const s of this.mats) {
      if (s.m.name === 'Headband') s.m.color.setHex(o.headband);
      if (s.m.name === 'Tassel') s.m.color.setHex(o.sword.tassel ?? 0xffffff);
    }
    for (const { m, name, rough } of this.blade) {
      if (m.name === 'Tassel') continue;
      m.color.setHex(/Leather/.test(name) ? o.sword.grip : /Dark|Brass|Gold/.test(name) ? o.sword.guard : o.sword.blade);
      if (/Leather/.test(name)) m.color.multiplyScalar(2.2);
      m.roughness = o.sword.wood ? 0.85 : rough;
    }
    for (const t of this.tassels) t.visible = o.sword.tassel !== null;
    this.crown?.color.copy(o.crown !== null ? new THREE.Color(o.crown).lerp(new THREE.Color(0xffffff), 0.35) : new THREE.Color(0xffffff));
    for (const f of this.swordFit) f.scale.x = o.sword.size;
    this.refreshParts();
  }
  /** Mặt đai dùng chung vật liệu với quan tóc trong file, nên quan có bản riêng để đổi màu. */
  private crown: THREE.MeshStandardMaterial | null = null;

  /** Mảnh nào hiện: theo mức chi tiết, kiểu tóc và trang bị. */
  private refreshParts(): void {
    const full = this.lod === 'full';
    const hat = this.hat && this.meshes.full.some((m) => m.name === 'Hat');
    const hood = this.hood && this.meshes.full.some((m) => m.name === 'Hood');
    const far = new Set(this.meshes.far.map((m) => m.name.replace('_LOD1', '')));
    const chosen = (n: string) => {
      if (this.fixed || !OPTIONAL.test(n)) return true;
      if (n === 'Hood') return hood;
      // Trong mũ trùm chỉ còn mái và mai tóc; phần còn lại sẽ chọc qua vải.
      if (hood && (n === 'Headband' || (n.startsWith('Hair_') && n !== 'Hair_Front' && n !== 'Hair_Cap'))) return false;
      if (n.startsWith('Hat')) return hat;
      if (n === 'Hair_Cap') return this.hair.length > 0; // chân tóc, bỏ khi cạo trọc
      if (n === 'Crown') return hasTopknot(this.hair) && !hat;
      if (n === 'Hair_Bun' && hat) return false; // búi nằm gọn trong mũ
      return this.hair.includes(n) || this.worn.has(n);
    };
    // Mảnh nhỏ không có bản LOD1 (quan tóc, mặt đai) giữ nguyên ở mức giản lược, ẩn ở mức xa nhất.
    for (const m of this.meshes.full) m.visible = chosen(m.name) && (full || (this.lod === 'reduced' && !far.has(m.name)));
    for (const m of this.meshes.far) m.visible = !full && chosen(m.name.replace('_LOD1', ''));
    this.join(chosen, far);
  }

  /** Gộp các mảnh đang hiện để bớt lệnh vẽ; chỉ làm lại khi bộ mảnh thật sự đổi. */
  private join(chosen: (name: string) => boolean, far: ReadonlySet<string>): void {
    const all = [...this.meshes.full, ...this.meshes.far];
    const shown = all.filter((m) => m.visible);
    const key = `${this.lod}|${shown.map((m) => m.id).join()}`;
    if (key === this.joinedKey) return;
    this.joinedKey = key;
    for (const m of this.joined) m.removeFromParent();
    this.joined = [];
    for (const m of all) m.layers.set(0);
    for (const { mesh, from } of mergeSameMaterial(shown)) {
      for (const m of from) m.layers.disableAll();
      this.joined.push(mesh);
    }
    // Bóng luôn dùng bản nhẹ của từng mảnh, kể cả khi hình đang ở mức đầy đủ.
    const cast = this.lod === 'proxy' ? [] : [...this.meshes.full.filter((m) => !far.has(m.name)), ...this.meshes.far].filter((m) => chosen(m.name.replace('_LOD1', '')));
    const caster = shadowCaster(cast);
    if (caster) this.joined.push(caster);
    for (const m of all) m.castShadow = !caster && this.lod !== 'proxy';
    if (this.joined.length) this.model.add(...this.joined);
  }

  setGlow(e: number): void {
    this.glow.setLevel(e);
  }
  flashGlow(): void {
    this.glow.flash();
  }
  glowUp(): void {
    this.glow.burst();
  }

  setLod(l: Lod): void {
    if (l === this.lod) return;
    this.lod = l;
    this.refreshParts();
  }

  playAttack(variant?: 1 | 2): void {
    this.combo = variant ? variant - 1 : this.combo ^ 1;
    this.attackClip = !this.handSword || (this.kind === 'talisman' && this.combo) ? 'Punch' : this.combo ? 'Sword Slash' : 'Sword Thrust';
    this.attackE = 0;
    this.attackScale = 1;
    this.drawnT = DRAWN_TIME;
    this.hitClipT = 0;
  }
  private get phases() {
    return this.handSword ? ATTACK_PHASES[this.kind ?? 'sword'] : ATTACK_PHASES.npc;
  }
  attackTiming(): AttackState {
    return this.attackE >= 0 ? { elapsed: this.attackE, phases: this.phases } : null;
  }
  setTimeScale(s: number): void {
    if (this.attackE >= 0 && s > 0 && Number.isFinite(s)) this.attackScale = s;
  }
  flashHit(): void {
    this.hitT = 0.15;
    if (this.attackE < 0) this.hitClipT = 0.4;
  }
  knock(dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ);
    if (!(len > 1e-4)) return;
    const yaw = this.root.parent?.rotation.y ?? 0;
    this.knockX = (dirX * Math.cos(yaw) - dirZ * Math.sin(yaw)) / len;
    this.knockZ = (dirZ * Math.cos(yaw) + dirX * Math.sin(yaw)) / len;
    this.knockT = 0;
  }
  snapPose(): void {
    this.snap = true;
  }
  setLookCandidates(c: LookCandidates | null): void {
    this.look = c;
  }
  triggerFidget(): void {
    this.nextFidget = 0;
  }
  setGroundHeight(): void {}
  setWind(): void {}
  setBlinkSeed(seed: number): void {
    this.seed = seed;
    this.clock = (seed % 97) / 10;
  }
  pushExpression(e: Expression, dur: number): void {
    if (e === 'shout') this.shout = dur;
  }
  clearExpression(e: Expression): void {
    if (e === 'shout') this.shout = 0;
  }

  /** Chọn clip cho thân trên và thân dưới theo trạng thái game. */
  private choose(a: AnimInput, dt: number): { up: string; low: string; speed: number; fade: number } {
    const all = (n: string, fade = 0.25, speed = 1) => ({ up: n, low: n, speed, fade });
    if (a.dead) return all('Death Backward', 0.12, 1.6);
    if ((a.seated ?? 0) > 0.4) return all('Sitting Idle');
    if (a.flying) return all('Sword Idle', 0.35, 0.8);
    if (!a.grounded) return a.vy > 0.5 || this.jumpT < 0.25 ? all('Jump In Place', 0.1) : all('Fall Loop', 0.2);
    const armed = !!this.handSword && (this.drawnT > 0 || !!a.casting);
    if (a.speed > 0.25) {
      // Ngưỡng nằm giữa các tốc độ gốc để hệ số tua gần 1, chân đỡ trượt.
      const g: Gait = a.speed < 2.1 ? 'Walk' : a.speed < 3.4 ? 'Jog' : a.speed < 7.4 ? 'Run' : 'Sprint';
      return { ...all(g, 0.22, THREE.MathUtils.clamp(a.speed / (GAIT[g] * this.body.scale.z), 0.6, 1.8)) };
    }
    if (a.casting) return { up: armed && this.kind !== 'talisman' ? 'Sword Idle' : 'Talking 2', low: armed ? 'Sword Idle' : 'Idle', speed: 1, fade: 0.15 };
    if (a.meditation) return { ...all('Kneeling Idle', 0.7), up: 'Sitting Idle' };
    if (a.combat || this.drawnT > 0) return all(armed || this.handSword ? 'Sword Idle' : 'Fight Idle');
    if (a.talking) {
      if (!this.wasTalking) this.bow = 1.6;
      this.bow -= dt;
      return this.bow > 0 ? all('Nod', 0.3) : all('Talking 1', 0.4);
    }
    this.nextFidget -= dt;
    if (this.nextFidget <= 0) {
      this.nextFidget = 14 + ((this.seed * 7 + this.clock) % 9);
      this.fidget = 6;
    }
    this.fidget = Math.max(0, this.fidget - dt);
    return all(this.fidget > 0.4 ? 'Look Around' : 'Breathing Idle', 0.45);
  }

  update(dt: number, a: AnimInput, time: number): void {
    if (dt <= 0 && !this.snap) return;
    this.clock += dt;
    this.setStealth(!!a.stealth);
    this.hitT = Math.max(0, this.hitT - dt);
    this.hitClipT = Math.max(0, this.hitClipT - dt);
    this.drawnT = a.combat || a.casting ? Math.max(this.drawnT, a.combat ? 1 : 0.3) : Math.max(0, this.drawnT - dt);
    this.jumpT = a.grounded || a.flying ? 0 : this.jumpT + dt;
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const s of this.mats) flashing ? s.m.emissive.setRGB(0.28, 0.03, 0.02) : s.m.emissive.copy(s.emissive);
    }
    if (this.knockT < KNOCK_DUR) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const off = this.knockT < KNOCK_DUR ? knockOffset(this.knockT) : 0;
    const seat = a.seated ?? 0;
    this.body.position.set(this.knockX * off, (a.seatHeight ?? 0) + SEAT_DROP * seat, this.knockZ * off);

    const c = this.choose(a, dt);
    this.wasTalking = !!a.talking;
    let upAt: number | null = null;
    let lowAt: number | null = null;
    let fade = c.fade;
    if (a.dead) this.attackE = -1;
    if (this.attackE >= 0) {
      const ph = this.phases;
      const prev = this.attackE;
      this.attackE = advanceAttack(prev, dt, ph, this.attackScale);
      if (prev < ph.windup && this.attackE >= ph.windup) this.flashGlow();
      if (this.attackE >= attackDuration(ph)) {
        this.attackE = -1;
        this.attackScale = 1;
      } else {
        const hit = impactAt(ph);
        const len = this.clipLength(this.attackClip);
        const h = HIT_AT[this.attackClip] ?? 0.4;
        // Lấy đà bỏ phần đứng chờ đầu clip; khung chém trúng rơi đúng cuối pha ra đòn.
        const t = this.attackE < hit ? h * (0.35 + 0.65 * (this.attackE / hit)) : h + ((this.attackE - hit) / ph.recover) * (0.85 - h);
        upAt = t * len;
        c.up = this.attackClip;
        fade = 0.07;
        if (a.speed <= 0.25 && !a.flying && a.grounded && !seat) {
          c.low = this.attackClip;
          lowAt = upAt;
        }
      }
    } else if (this.hitClipT > 0 && !a.dead) {
      c.up = 'Hit Front';
      upAt = (1 - this.hitClipT / 0.4) * 0.6 * this.clipLength('Hit Front');
      fade = 0.08;
    }
    this.up.play(c.up, false);
    this.low.play(c.low, false);
    const f = this.snap ? 0 : fade;
    const dying = a.dead ? Math.min(this.deadT += dt * 1.6, this.clipLength('Death Backward') * 0.98) : ((this.deadT = 0), null);
    this.up.update(dt, f, c.speed, dying ?? upAt);
    this.low.update(dt, this.snap ? 0 : lowAt !== null ? fade : c.fade, c.speed, dying ?? lowAt);
    this.snap = false;
    this.mixer.update(dt);

    if (this.lod === 'full') {
      this.turnHead(a, dt);
      this.face(a, time, dt);
    }
    this.placeSword(a, time);
    if (this.regalia) {
      const spine = this.bones.get('Spine1');
      if (spine) this.chest.position.y = this.root.worldToLocal(spine.getWorldPosition(this.tmpV)).y - 0.3;
      this.regalia.update(dt, time, a.level ?? 1, this.lod === 'full' && !a.stealth && !a.dead, !!a.casting || !!a.meditation, a.grounded && !a.flying);
    }
    const drawn = !!this.handSword?.visible;
    const ph = this.phases;
    this.glow.update(dt, {
      lod: this.lod,
      stealth: this.stealth,
      swinging: drawn && this.attackE >= ph.windup && this.attackE <= impactAt(ph) + ph.recover * 0.3,
      hand: drawn ? this.handSword : null,
    });
  }
  private deadT = 0;
  private readonly lengths = new Map<string, number>();
  private clipLength(n: string): number {
    return this.lengths.get(n) ?? 1;
  }

  private placeSword(a: AnimInput, time: number): void {
    if (!this.handSword || !this.hipSword || !this.flySword) return;
    const drawn = this.drawnT > 0 && !a.dead && !a.flying;
    this.handSword.visible = drawn || (a.flying && this.attackE >= 0);
    if (this.offSword) this.offSword.visible = this.handSword.visible;
    this.hipSword.visible = (!this.handSword.visible || !!this.weapon?.worn) && !a.flying;
    this.flySword.visible = a.flying && !a.dead;
    this.flySword.position.y = -0.03 + Math.sin(time * 1.9) * 0.01;
  }

  private turnHead(a: AnimInput, dt: number): void {
    const head = this.bones.get('Head');
    if (!head?.parent) return;
    const pick = this.look && !a.dead && this.attackE < 0 ? pickLookTarget(this.look) : null;
    const want = this.look ? lookAngles(this.look.forwardYaw, this.look.self, pick) : { headYaw: 0, headPitch: 0 };
    this.yaw = stepAngle(this.yaw, want.headYaw * 0.8, dt, LOOK.maxSpeed);
    this.pitch = stepAngle(this.pitch, want.headPitch * 0.6, dt, LOOK.maxSpeed);
    if (Math.abs(this.yaw) + Math.abs(this.pitch) < 1e-3) return;
    // Xoay quanh trục đứng của thân, quy về hệ của xương cổ.
    head.parent.getWorldQuaternion(this.tmpP);
    this.root.getWorldQuaternion(this.tmpQ);
    const toParent = this.tmpP.invert().multiply(this.tmpQ);
    for (const [axis, angle] of [[AXIS_Y, this.yaw], [AXIS_X, this.pitch]] as const) {
      this.tmpV.copy(axis).applyQuaternion(toParent).normalize();
      head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.tmpV, angle));
    }
  }

  private face(a: AnimInput, time: number, dt: number): void {
    this.shout = Math.max(0, this.shout - dt);
    const blink = a.dead || a.meditation || blinkingAt(this.seed, this.clock) ? 1 : 0;
    const open = a.talking && !a.dead ? Math.max(0, Math.sin(time * 11) * 0.5 + Math.sin(time * 7.3) * 0.4) * 0.55 : this.attackE >= 0 || this.shout > 0 ? 0.35 : 0;
    const k = 1 - Math.exp(-dt * 26);
    for (const m of this.faces) {
      const d = m.morphTargetDictionary!;
      const w = m.morphTargetInfluences!;
      w[d.blink] += (blink - w[d.blink]) * k;
      w[d.mouthOpen] += (open - w[d.mouthOpen]) * k;
      w[d.smile] += ((a.talking ? 0.3 : 0) - w[d.smile]) * k * 0.4;
    }
  }

  private setStealth(on: boolean): void {
    if (on === this.stealth) return;
    this.stealth = on;
    for (const s of this.mats) {
      s.m.transparent = on || s.transparent;
      s.m.opacity = on ? 0.3 : 1;
      s.m.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    this.glow.dispose();
    this.weapon?.dispose();
    this.regalia?.dispose();
    for (const s of this.skeletons) s.dispose();
    for (const { m } of this.mats) m.dispose(); // hình khối và texture dùng chung, giữ lại
    this.root.removeFromParent();
  }
}
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);

/**
 * Gắn `o` vào xương theo hướng nhìn của tư thế gốc: `at` là khoảng lệch (m), `blade` hướng lưỡi (+X của file),
 * `edge` hướng bản kiếm (+Z của file), đều tính trong hệ nhân vật (nhìn về +Z).
 */
function place(o: THREE.Object3D, bone: THREE.Object3D, at: Vec, blade: Vec, edge: Vec, scale: number): void {
  const x = new THREE.Vector3(...blade).normalize();
  const y = new THREE.Vector3(...edge).cross(x).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  const toBone = bone.getWorldQuaternion(new THREE.Quaternion()).invert();
  const size = bone.getWorldScale(new THREE.Vector3()).x;
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).premultiply(toBone);
  o.position.set(...at).applyQuaternion(toBone).divideScalar(size);
  o.scale.setScalar(scale / size);
}
type Vec = [number, number, number];
