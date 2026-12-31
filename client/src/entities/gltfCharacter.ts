import { attachInRestPose, bindFrame, CLOTH, GarmentWind, GuardPose, grip, type Cloth, type Vec } from './garmentMotion';
import type { Wind } from '../../../shared/wind';
import * as THREE from 'three';
import { sleepHidden } from './sleepHidden';
import { attachCrest } from './crests';
import { attachMantle } from './mantle';
import { bladeFinish } from './surfaceFinish';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { defaultAppearance, type Appearance } from '../../../shared/appearance';
import { EYE_COLORS, HAIR_COLORS, SKIN_COLORS } from '../../../shared/data/appearance';
import type { SectDef } from '../../../shared/data/sects';
import { KNOCK_DUR, knockOffset } from '../fx/hitFeedback';
import { ATTACK_PHASES, CLIP_CONTACT, advanceAttack, attackDuration, impactAt } from './attackTiming';
import { EnhanceGlow, glowQuality } from './enhanceGlow';
import { WeaponEdge } from './weaponEdge';
import { RARITY_COLORS, rarityOfTier, type Rarity } from '../../../shared/data/items';
import { qualityRim } from '../../../shared/glow';
import { HUMAN_MODELS, PERSONS, type HumanLook, type HumanModelId, type HumanSource, type HumanSpec } from './humanModels';
import type { AnimInput, AttackState, CharacterView, GearVis, Lod } from './modelApi';
import { blinkingAt, type Expression } from './motion/expression';
import { SECT_WEAPON_KIND, type WeaponKind } from '../../../shared/data/visuals';
import { slotVisual } from './gear';
import { handWeapon, type HandWeapon } from './handWeapon';
import { PLAIN, faceShape, hairParts, hasTopknot, outfitOf, outfitShows, wholeOutfit, type OutfitPick, wearsHat, wearsHood } from './humanOutfit';
import { Regalia } from './regalia';
import { cullSphere, mergeSameMaterial, shadowCaster, shareSkeleton } from './rig';
import { REST_STYLES } from './motion/idle';
import { RestPose } from './motion/restPose';
import { restful } from './motion/stance';
import { Manner, MANNERS } from './motion/manner';
import { NpcSkin } from './npcSkin';
import { Wardrobe, wardrobeSet } from './wardrobeLocal';
import { Layer } from './motion/layer';
import { LegPose, swordStance } from './motion/legPose';
import { ForgeWork } from './motion/forge';
import { Lantern } from './motion/lantern';
import { CRAFTS, HandWork, type CraftId, type WorkAct } from './motion/handWork';
import { WeaponDraw, type WornAt } from './motion/drawWeapon';
import { SALUTE, SALUTE_TIME } from './motion/salute';
import { softLight, type Dye } from './softLight';
import { LOOK, easeAngle, lookAngles, pickLookTarget, stepAngle, type LookCandidates } from './motion/lookAt';

/** Tốc độ đất (m/s) mà clip đi, chạy khớp bàn chân; đo từ bàn chân trụ trong file. */
export const GAIT = { Walk: 1.52, Jog: 2.84, Run: 4.04, Sprint: 6.78 } as const;
type Gait = keyof typeof GAIT;
/** Hông ngồi trong clip ghế thấp hơn hông đứng bấy nhiêu mét; dùng để đặt người lên yên. */
const SEAT_DROP = 0.45;
/** Clip ngồi ghế để hông lùi sau gốc; đẩy người lên đúng giữa yên. */
const SEAT_FORWARD = 0.36;
/** Nhanh hơn mức này (m/s) chỉ có thể là đang né (18 m/s). */
const DASH_SPEED_MIN = 12.5;
/** Dáng lướt khi né: khung sải chân rộng nhất của Sprint, đổ người về trước, chân rời đất. */
const DASH_FRAME = 0.28;
const DASH_LEAN = 0.2;
const DASH_LIFT = 0.2;
/** Các điểm đế giày dọc thân kiếm khi đứng ngự kiếm. */
const SOLES = [0.23, 0.13, -0.15, -0.25];
const DRAWN_TIME = 3;
const WORN_AT: Record<WeaponKind, WornAt> = { sword: 'sheath', staff: 'back', banner: 'back', fan: 'waist', daggers: 'side', talisman: 'belt' };
const UPPER = /^(Spine|Neck|Head|Left(Shoulder|Arm|ForeArm|Hand)|Right(Shoulder|Arm|ForeArm|Hand))/;

/** Chiều cao đỉnh đầu trong file (mét); hai người nữ được phóng để hông cao bằng clip dùng chung. */
const FILE_HEIGHT: Record<HumanModelId, number> = {
  nam_lang_tieu: 1.79, nu_lang_tieu: 1.75, nam_huyen_nham: 1.79, nu_huyen_nham: 1.75, nam_thien_co: 1.79, nu_thien_co: 1.75,
  nam_bich_thuy: 1.79, nu_bich_thuy: 1.75, nam_u_minh: 1.79, nu_u_minh: 1.75, nam_huyet_anh: 1.79, nu_huyet_anh: 1.75,
   van_hac: 1.79, ly_tuan_son: 1.79, han_thiet: 1.79, ba_to: 1.75, thanh_y: 1.75,
  lao_an_xin: 1.79, ho_phuc: 1.79, dan_lang: 1.79, ngoc_thao: 1.75 };

/** Mảnh chỉ hiện theo lựa chọn (tóc, giáp); các mảnh khác luôn hiện. */
/** Vật liệu của trang phục tách phần; loại vải mềm thì bay theo gió. */
const SET = /^(Van|Nhac)_/;
const CLOTHS = /^(Van_(ao|vat|lot|ta|dai)|Nhac_(ao|vat|lot))$/;
const OPTIONAL = /^(Hair_|Armor_|Headband$|Crown$|Hat|Hood$)/;
/** Vật liệu nhuộm được và độ sáng nền vải (tuyến tính) trong ảnh gốc. */
/** Vải của file mới ghi sẵn độ sáng nền và màu mặc định trong `extras.dye`. */
interface FileDye {
  level: number;
  base: number;
  trim: number;
}
const DYE_LEVEL: Record<string, number> = { Outfit: 0.042, Armor: 0.22, Boots: 0.05 };

/** Người dựng từ file GLB: đầu, tóc, áo, vũ khí rời nhau, chung bộ xương 65 khớp. */
export class GltfCharacter implements CharacterView {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  /** Bộ tháo rời V2 (chỉ bản dev); đủ mảnh thì thay hẳn hình của game, bộ xương cũ ngừng chạy. */
  private readonly v2: Wardrobe | null = null;
  private v2On = false;
  /** Thân mới của dân làng (chỉ bản dev), chép tư thế từ bộ xương của game. */
  private readonly skin: NpcSkin | null = null;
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
  private readonly edge = new WeaponEdge();
  /** Phẩm chất vũ khí đang cầm. */
  private rarity: Rarity = 'common';
  private readonly rim: THREE.Color;
  /** Dân làng: hình cố định theo file, không nhuộm, không đổi trang bị. */
  private readonly fixed: boolean;
  /** Tố Lam: tóc, nẹp áo, trâm và nhịp nói riêng trên file dùng chung. */
  private readonly cartographer: boolean;
  /** Tóc và nét mặt riêng của người dùng chung file. */
  private readonly person: (typeof PERSONS)[HumanLook];
  private ownHair = false;
  private readonly faceAnchor?: THREE.Vector4;
  private handSword: THREE.Object3D | null = null;
  private offSword: THREE.Object3D | null = null;
  private hipSword: THREE.Object3D | null = null;
  private flySword: THREE.Object3D | null = null;
  private lod: Lod = 'full';
  private readonly crest: ReturnType<typeof attachCrest>;
  private readonly mantle: ReturnType<typeof attachMantle>;
  private readonly dyes = new Map<string, Dye>();
  private readonly iris = new THREE.Color(EYE_COLORS[0]);
  private readonly blade: { m: THREE.MeshStandardMaterial; name: string; rough: number; metal: number }[] = [];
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
  private readonly drawing: WeaponDraw;
  readonly work: WorkAct | null = null;
  readonly lantern: Lantern | null = null;
  private hitT = 0;
  private hitClipT = 0;
  /** Đòn đánh hoặc cú giật người vừa bắt đầu lại từ đầu. */
  private swung = false;
  private flinched = false;
  private dash = 0;
  private dashing = false;
  private dashAt = DASH_FRAME;
  private flyW = 0;
  private flyGrow = 0;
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

  constructor(private readonly sect: SectDef, private readonly id: HumanModelId, source: HumanSource, ap?: Appearance, look: HumanLook = id) {
    const spec: HumanSpec = HUMAN_MODELS[id];
    this.fixed = !!spec.npc;
    this.cartographer = look === 'to_lam';
    this.person = PERSONS[look];
    this.kind = this.fixed ? null : (SECT_WEAPON_KIND[sect.id] ?? 'sword');
    const model = (this.model = cloneRig(source.scene));
    const eyes = model.getObjectByName('Eyes');
    if (eyes instanceof THREE.Mesh) {
      const g = eyes.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const center = g.boundingBox.getCenter(new THREE.Vector3());
      // Độ nở hai bên hàm theo mét, giữ nguyên khuôn mặt tùy chỉnh của người chơi.
      const jaw: Partial<Record<HumanModelId, number>> = {
        thanh_y: .003, ly_tuan_son: .005, han_thiet: .007, van_hac: -.002, ho_phuc: .006,
      };
      this.faceAnchor = new THREE.Vector4(center.x,center.y,center.z,this.person?.face.jaw ?? jaw[id] ?? 0);
    }
    if (source.outfits) this.hasOutfits = this.graft(source.outfits);
    if (source.hair && this.person) this.ownHair = this.graft(source.hair, true);
    this.skeletons = shareSkeleton(model);
    this.rim = new THREE.Color(sect.accent).multiplyScalar(0.05);
    this.glow = new EnhanceGlow(sect.accent, this.rim, this.root, (m, c) => {
      const s = this.mats.find((x) => x.m === m);
      if (s) s.emissive.copy(c);
      if (!this.flashing) m.emissive.copy(c);
    });
    this.body.add(model);
    this.root.add(sleepHidden(this.body));
    this.root.updateMatrixWorld(true);
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    // Mảnh có biểu cảm dùng bản vật liệu riêng: chung với mảnh thường thì shader phải đổi qua lại mỗi lần vẽ.
    const lively = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    model.traverse((o) => {
      if (o instanceof THREE.Bone) {
        this.bones.set(o.name, o);
        if (['RightHand','LeftHand','Spine2','Hips'].includes(o.name)) this.rest.set(o, bindFrame(o));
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
    this.guard = new GuardPose(this.kind, this.bones);
    this.relax = new RestPose(this.root, this.bones, this.fixed ? null : (REST_STYLES[sect.id] ?? null));
    this.manner = new Manner(this.root, this.bones, this.fixed ? (MANNERS[look] ?? null) : null);
    this.legs = new LegPose(this.root, this.bones);
    this.drawing = new WeaponDraw(this.root, this.bones);
    if (source.forge) {
      this.work = new ForgeWork(this.root, this.bones, source.forge, source.clips);
      for (const m of this.meshes.full) if (m.name.startsWith('Bua')) m.visible = false;
    } else if (source.craft && look in CRAFTS) this.work = new HandWork(this.root, this.bones, source.craft, source.clips, look as CraftId);
    const lamp = id === 'ly_tuan_son' ? source.craft?.getObjectByName('Den') : null;
    if (lamp) this.lantern = new Lantern(this.root, this.bones, lamp, source.clips);
    if (spec.sword && source.sword) this.mountSword(source.sword, own, source.outfitSwords ?? null);
    this.mixer = new THREE.AnimationMixer(model);
    this.up = new Layer(this.mixer, source.clips, 0, UPPER, GAIT);
    this.low = new Layer(this.mixer, source.clips, 1, UPPER, GAIT);
    for (const c of source.clips) this.lengths.set(c.name, c.duration);
    if (!this.fixed) this.regalia = new Regalia(this.chest, this.root, sect, undefined, true);
    this.root.add(this.chest);
    this.crest = attachCrest(model, look);
    this.mantle = attachMantle(model, look);
    for (const item of [this.mantle, this.crest]) if (item) {
      const m = item.material;
      this.mats.push({ m, emissive: m.emissive.clone(), color: m.color.clone(), transparent: m.transparent });
    }
    if (this.fixed) this.skin = NpcSkin.of(look, this.body, this.bones, (m) => this.adoptV2(m), () => this.refreshParts());
    this.looks = ap ?? defaultAppearance(sect.id);
    const set = this.fixed ? null : wardrobeSet(sect.id, this.looks, null);
    if (set) {
      this.v2 = new Wardrobe(set.base, {
        adopt: (src) => this.adoptV2(src),
        drop: (m) => {
          const i = this.mats.findIndex((x) => x.m === m);
          if (i >= 0) this.mats.splice(i, 1);
        },
        changed: () => this.showV2(),
      });
      this.root.add(sleepHidden(this.v2.group));
    }
    this.setAppearance(this.looks);
    this.dress();
    this.dressV2();
    if (this.fixed) this.refreshParts();
  }

  /** Bản vật liệu riêng của một mảnh V2. */
  private adoptV2(src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const m = src.clone();
    // Tua tóc và diềm mỏng: ngưỡng cao hơn để ở xa ảnh thu nhỏ không lấp kín kẽ hở.
    if (src.alphaTest) Object.assign(m, { alphaTest: 0.62, alphaToCoverage: true });
    softLight(m, { rim: this.rim });
    this.mats.push({ m, emissive: m.emissive.clone(), color: m.color.clone(), transparent: m.transparent });
    if (this.stealth) this.fade(m, m.transparent);
    return m;
  }

  /** Bộ V2 vừa đủ mảnh hoặc vừa đổi vũ khí: hiện nó và chuyển ánh cường hóa sang vũ khí mới. */
  private showV2(): void {
    const v = this.v2;
    if (!v?.ready) return;
    if (!this.v2On) {
      this.v2On = this.snap = true;
      this.body.visible = false;
      v.group.visible = true;
      this.mixer.stopAllAction();
    }
    this.glow.detach();
    this.edge.detach();
    this.glow.attach([v.weapon], null);
    this.edge.attach([v.weapon]);
    this.glow.setTargets(v.blades, (m) => this.mats.find((x) => x.m === m)?.emissive ?? m.emissive);
  }

  private adopt(src: THREE.MeshStandardMaterial, own: Map<THREE.Material, THREE.MeshStandardMaterial>, key = src.name): THREE.MeshStandardMaterial {
    const old = own.get(src);
    if (old) return old;
    const m = src.clone();
    // Tóc nhiều lớp mỏng: viền sáng sẽ làm tóc bạc đi.
    const file = (src.userData as { dye?: FileDye }).dye;
    if (file && !SET.test(m.name)) this.cloth = file;
    if (file) this.fileDyes.set(m.name, file);
    if (this.cartographer) {
      if (/^Outfit(_\d+)?$/.test(m.name)) {
        const base = m.name === 'Outfit' ? 0x344678 : m.name === 'Outfit_2' ? 0x7795bc : 0x233455;
        const ink = { base: new THREE.Color(base), trim: new THREE.Color(m.name === 'Outfit_2' ? 0xb9cdea : this.sect.accent), amount: { value: 1 }, level: .18 };
        softLight(m, { dye: ink, rim: this.rim, flutter: 'hem', motion: this.wind.offset, axis: this.wind.root, legs: this.wind.legs });
        own.set(src,m);
        this.mats.push({ m, emissive:m.emissive.clone(), color:m.color.clone(), transparent:m.transparent });
        return m;
      }
      if (m.name === 'Hair') m.color.setHex(0x29213a);
      if (m.name === 'Sash') m.color.setHex(0x99bcff);
    }
    const level = this.fixed ? undefined : (file?.level ?? DYE_LEVEL[m.name]);
    // Mảnh áo và giáp dùng chung một vật liệu mỗi loại; ống giày nhuộm riêng nên có khóa riêng.
    const dye: Dye | undefined = level ? { base: new THREE.Color(), trim: new THREE.Color(), amount: { value: 0 }, level } : undefined;
    if (dye) this.dyes.set(key, dye);
    const flutter: Cloth | undefined = m.name === 'Hair' ? 'hair' : m.name === 'Ribbon' ? 'ribbon' : /^(Rope|Sash)$/.test(m.name) ? 'cord' : /^Outfit(_\d+)?$/.test(m.name) || CLOTHS.test(m.name) ? 'hem' : undefined;
    softLight(m, { flutter, motion: flutter && this.wind.layers[CLOTH[flutter].layer], axis: this.wind.root, legs: this.wind.legs, rim: m.name === 'Hair' ? undefined : this.rim, dye,
      iris: m.name === 'Eye' && !this.fixed ? this.iris : undefined, gaze: m.name === 'Eye' && this.fixed ? this.gaze : undefined, skin: m.name === 'Skin' || m.name === 'Eye',
      hair: m.name === 'Hair', face: m.name === 'Skin' ? this.faceAnchor : undefined, trait: m.name === 'Skin' ? this.person?.face : undefined });
    own.set(src, m);
    this.mats.push({ m, emissive: m.emissive.clone(), color: m.color.clone(), transparent: m.transparent });
    return m;
  }

  private hasOutfits = false;
  private pick: OutfitPick = PLAIN;
  private forced: OutfitPick | null = null;
  private readonly fileDyes = new Map<string, FileDye>();
  private readonly swordSets: { o: THREE.Object3D; set: string | null }[] = [];

  /** Gắn các mảnh của file riêng vào đúng bộ xương này (khớp theo tên). `borrow`: vật liệu lấy của mảnh có tên trùng tên vật liệu. */
  private graft(src: THREE.Object3D, borrow = false): boolean {
    let any = false;
    const bones = new Map<string, THREE.Bone>();
    this.model.traverse((o) => void (o instanceof THREE.Bone && bones.set(o.name, o)));
    const parts: THREE.SkinnedMesh[] = [];
    cloneRig(src).traverse((o) => void (o instanceof THREE.SkinnedMesh && parts.push(o)));
    for (const m of parts) {
      const list = m.skeleton.bones.map((b) => bones.get(b.name));
      if (list.some((b) => !b)) continue;
      m.bind(new THREE.Skeleton(list as THREE.Bone[], m.skeleton.boneInverses), m.bindMatrix);
      if (borrow) {
        const lender = this.model.getObjectByName((m.material as THREE.Material).name);
        if (!(lender instanceof THREE.Mesh)) continue;
        m.material = lender.material;
      }
      this.model.add(m);
      any = true;
    }
    return any;
  }

  /** Chọn riêng từng phần trang phục, đè lên lựa chọn theo món đang mặc; null để trả về theo món. */
  wearOutfit(pick: OutfitPick | null): void {
    this.forced = pick;
    this.dress();
  }

  private mountSword(src: THREE.Object3D, own: Map<THREE.Material, THREE.MeshStandardMaterial>, sets: THREE.Object3D | null): void {
    const part = (name: string) => {
      const g = new THREE.Group();
      // Tỉ lệ của mảnh trong file là phần giải nén tọa độ, không được ghi đè; độ dài kiếm chỉnh ở nhóm bọc ngoài.
      const fit = new THREE.Group();
      g.add(fit);
      if (name === 'Sword') this.swordFit.push(fit);
      for (const set of sets ? [null, 'Van', 'Nhac'] : [null]) {
      const o = (set ? sets!.getObjectByName(`${set}_${name === 'Sword' ? 'kiem' : 'vo'}`) : src.getObjectByName(name))?.clone(true);
      if (o) this.swordSets.push({ o, set });
      o?.traverse((x) => {
        if (!(x instanceof THREE.Mesh)) return;
        x.material = this.adopt(x.material as THREE.MeshStandardMaterial, own);
        x.castShadow = true;
        const m = x.material as THREE.MeshStandardMaterial;
        if (!this.blade.some((b) => b.m === m)) this.blade.push({ m, name: m.name, rough: m.roughness, metal: m.metalness });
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
    this.fix(this.handSword, hand, grip, [-0.76, 0, 0.65], [-0.65, 0, -0.76], 1);
    // Keep the hand-held silhouette readable at the far camera distance.
    // Local X runs along the blade. The sheathed and flying copies stay unchanged.
    this.handSword.scale.y *= 1.22;
    this.handSword.scale.z *= 1.22;
    // Vỏ kiếm luôn đeo bên hông trái; kiếm trong vỏ chỉ hiện khi chưa rút.
    const scabbard = part('Scabbard');
    this.hipSword = part('Sword');
    this.hipSword.position.x = -0.11;
    scabbard.add(this.hipSword);
    this.fix(scabbard, hips, [0.205, 0.06, 0.12], [0.1, -0.44, -0.89], [0, 0.89, -0.44], 0.92);
    const under = part('Sword');
    under.scale.set(1.5, 1.6, 2.6);
    under.rotation.set(0, -Math.PI / 2, 0);
    under.position.set(0, 0, -0.7);
    this.flySword = new THREE.Group();
    this.flySword.add(under);
    this.flySword.visible = false;
    this.root.add(this.flySword);
    this.deck = this.deckOf(this.flySword);
    this.glow.attach([this.handSword], this.flySword);
    this.edge.attach([this.handSword]);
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
    const drawn = this.handSword?.visible ?? false;
    const airborne = this.flySword?.visible ?? false;
    if (this.weapon) {
      const old = new Set<THREE.Material>(this.weapon.mats);
      this.glow.detach();
      this.edge.detach();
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
    this.fix(w.hand, hand, grip, disc ? [-0.76, 0, 0.65] : [-0.35, 0, 0.94], disc ? [0, 1, 0] : [-0.94, 0, -0.35]);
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
    fly.visible = airborne;
    w.hand.visible = drawn;
    if (w.off) w.off.visible = drawn;
    w.back.visible = (!drawn || w.worn) && !airborne;
    this.root.add(fly);
    this.deck = this.deckOf(fly);
    w.onDispose(() => fly.removeFromParent());
    this.handSword = w.hand;
    this.hipSword = w.back;
    this.flySword = fly;
    this.offSword = left ? w.off : null;
    this.glow.attach(this.offSword ? [w.hand, this.offSword] : [w.hand], fly);
    this.edge.attach(this.offSword ? [w.hand, this.offSword] : [w.hand]);
    this.glow.setTargets(w.mats, (m) => this.mats.find((x) => x.m === m)?.emissive ?? m.emissive);
  }
  /** Độ cao mặt trên của phi kiếm dưới hai bàn chân, đo thẳng trên lưới vì mỗi món dày mỏng khác nhau. */
  private deckOf(fly: THREE.Object3D): number {
    fly.position.y = 0;
    fly.scale.setScalar(1);
    this.root.updateWorldMatrix(true, true);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0).transformDirection(this.root.matrixWorld);
    const tops: number[] = [];
    for (const z of SOLES) {
      ray.set(this.root.localToWorld(new THREE.Vector3(0, 1, z)), down);
      const hit = ray.intersectObject(fly, true)[0];
      if (hit) tops.push(this.root.worldToLocal(hit.point.clone()).y);
    }
    return tops.length ? tops.reduce((x, y) => x + y, 0) / tops.length : 0;
  }
  private readonly rest = new Map<THREE.Object3D, ReturnType<typeof bindFrame>>();
  private readonly guard: GuardPose;
  /** Dáng nghỉ theo phái của người chơi. */
  private readonly relax: RestPose;
  /** Cách nghe, nói, kết thúc của NPC có nét riêng. */
  private readonly manner: Manner;
  private readonly gaze = new THREE.Vector2();
  private readonly legs: LegPose;
  /** Mặt trên của vũ khí dưới chân, tính từ gốc nhóm phi kiếm. */
  private deck = 0;
  private stepDt = 0;
  private readonly wind = new GarmentWind();
  private avatarHeight = 1.8;
  private fix(o: THREE.Object3D, bone: THREE.Object3D, at: Vec, blade: Vec, edge: Vec, scale = 1): void {
    attachInRestPose(o, bone, this.rest.get(bone)!, at, blade, edge, scale);
  }

  /** Dung mạo đang mặc; bộ V2 chọn mặt và tóc theo đây. */
  private looks: Appearance;
  /** Đưa trang bị và dung mạo hiện tại sang bộ V2; ô nào không đổi thì giữ nguyên. */
  private dressV2(): void {
    const set = this.v2 && wardrobeSet(this.sect.id, this.looks, this.gear);
    if (!set) return;
    this.v2!.hair.setHex(HAIR_COLORS[this.looks.hairColor] ?? HAIR_COLORS[0]).multiplyScalar(1.3);
    this.v2!.wear(set.pick);
  }

  setAppearance(ap: Appearance): void {
    this.looks = ap;
    const player = !this.fixed;
    const h = (player ? (ap.height / 100) * 1.8 : HUMAN_MODELS[this.id].height) / FILE_HEIGHT[this.id];
    const w = player ? 1 + (ap.build / 100 - 1) * 0.6 : 1;
    this.avatarHeight = h * FILE_HEIGHT[this.id];
    this.body.scale.set(h * w, h, h * w);
    this.v2?.size(this.avatarHeight, w);
    if (!player) return;
    this.dressV2();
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
    this.dressV2();
    this.setGlow(v.e);
  }
  /** Đổi màu áo, giáp, giày, kiếm và bật mảnh giáp theo món đang mặc. */
  private dress(): void {
    if (this.fixed) return;
    const o = outfitOf(this.gear, this.sect.id);
    this.rarity = this.gear?.w ? rarityOfTier(slotVisual('weapon', this.gear.w, this.sect.id).vis?.tier ?? 1) : 'common';
    this.pick = !this.hasOutfits ? PLAIN : (this.forced ?? (o.set ? wholeOutfit(o.set) : PLAIN));
    for (const s of this.swordSets) s.o.visible = s.set === this.pick.kiem;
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
    // Áo của bộ theo màu chính của món; vai và tà theo màu phụ. Chưa mặc món có màu riêng thì giữ màu của bộ.
    const high = o.robe?.amount === 1;
    for (const [name, own] of this.fileDyes) {
      if (!SET.test(name)) continue;
      const c = /_(ao|vat)$/.test(name) ? { base: o.robe?.base ?? 0, trim: o.armor.trim } : /^Van/.test(name) ? { base: o.robe?.trim ?? 0, trim: o.armor.trim } : { base: 0x79869c, trim: o.robe?.trim ?? 0 };
      dye(name, high ? c : own, 1);
    }
    dye('Shin', o.shin, 1);
    dye('Boots', o.boots, 0.8);
    for (const s of this.mats) {
      if (s.m.name === 'Headband') s.m.color.setHex(o.headband);
      if (s.m.name === 'Tassel') s.m.color.setHex(o.sword.tassel ?? 0xffffff);
    }
    for (const { m, name, rough, metal } of this.blade) {
      if (m.name === 'Tassel') continue;
      m.color.setHex(/Leather/.test(name) ? o.sword.grip : /Dark|Brass|Gold/.test(name) ? o.sword.guard : o.sword.blade);
      if (/Leather/.test(name)) m.color.multiplyScalar(2.2);
      bladeFinish(m, o.sword.wood, rough, metal);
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
    if (this.skin?.ready) {
      // Thân mới đã thay toàn bộ người; đạo cụ trên tay không nằm trong các danh sách này.
      for (const o of [...this.meshes.full, ...this.meshes.far, ...this.joined, this.mantle, this.crest]) if (o) o.visible = false;
      return;
    }
    const full = this.lod === 'full';
    const hat = this.hat && this.meshes.full.some((m) => m.name === 'Hat');
    const hood = this.hood && this.meshes.full.some((m) => m.name === 'Hood');
    if (this.mantle) this.mantle.visible = full && !hood && this.pick.vai === PLAIN.vai;
    // Tóc cắt ngắn và đầu trọc không có chỗ cài trâm.
    if (this.crest) this.crest.visible = full && !hat && !hood && (this.fixed || (this.hair.length > 0 && !this.hair.includes('Hair_Crop')));
    const far = new Set(this.meshes.far.map((m) => m.name.replace('_LOD1', '')));
    const chosen = (n: string) => {
      const set = outfitShows(n, this.pick);
      if (set !== null) return set;
      if (this.ownHair && /^(Hair_(?!Cap)|Pin$|Crown$)/.test(n)) return this.person!.hair.includes(n);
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
    if (l !== 'full') this.wind.reset();
    this.refreshParts();
  }

  playAttack(variant?: 1 | 2): void {
    this.combo = variant ? variant - 1 : this.combo ^ 1;
    this.attackClip = !this.handSword || (this.kind === 'talisman' && this.combo) ? 'Punch' : this.combo ? 'Sword Slash' : 'Sword Thrust';
    this.attackE = 0;
    this.swung = true;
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
    if (this.attackE < 0) {
      this.hitClipT = 0.4;
      this.flinched = true;
    }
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
    this.wind.reset();
  }
  setLookCandidates(c: LookCandidates | null): void {
    this.look = c;
  }
  triggerFidget(): void {
    this.nextFidget = 0;
  }
  setGroundHeight(): void {}
  setWind(w: Wind | null, sheltered = false): void {
    this.wind.own = w && { ...w };
    this.wind.sheltered = sheltered;
  }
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
    // Né: nhanh hơn mọi kiểu chạy nên giữ một dáng lướt, không guồng chân.
    if (a.speed > DASH_SPEED_MIN) return all('Sprint', 0.12, 0);
    if (a.speed > 0.25) {
      // Ngưỡng nằm giữa các tốc độ gốc để hệ số tua gần 1, chân đỡ trượt.
      const g: Gait = a.speed < 2.1 ? 'Walk' : a.speed < 3.4 ? 'Jog' : a.speed < 7.4 ? 'Run' : 'Sprint';
      return { ...all(g, 0.22, THREE.MathUtils.clamp(a.speed / (GAIT[g] * this.body.scale.z), 0.6, 1.8)) };
    }
    if (a.casting) return { up: armed && this.kind !== 'talisman' ? 'Sword Idle' : 'Talking 2', low: armed ? 'Sword Idle' : 'Idle', speed: 1, fade: 0.15 };
    if (a.meditation) return { ...all('Kneeling Idle', 0.7), up: 'Sitting Idle' };
    if (a.combat || this.drawnT > 0) return all(armed || this.handSword ? 'Sword Idle' : 'Fight Idle');
    if (a.talking) {
      // Quay mặt xong mới chào.
      if (a.turning) return { up: 'Breathing Idle', low: 'Walk', speed: 0.85, fade: 0.16 };
      if (!this.wasTalking) this.bow = SALUTE_TIME - 0.15;
      this.bow -= dt;
      // Tay cầm búa thì gật đầu, không chắp tay.
      return this.bow > 0 ? all(this.lengths.has(SALUTE) && !(this.work instanceof ForgeWork) && !this.lantern?.weight ? SALUTE : 'Nod', 0.2) : a.speech === 'listen' ? all('Breathing Idle', 0.5) : all('Talking 1', 0.4);
    }
    if (a.working && this.work instanceof HandWork) return all('Breathing Idle', 0.4);
    if (a.working && this.work) return { up: 'Breathing Idle', low: 'Sword Idle', speed: 0.8, fade: 0.4 };
    // Xoay người tại chỗ: chân nhấc bước theo, không trượt đế giày.
    if (a.turning) return { up: 'Breathing Idle', low: 'Walk', speed: 0.85, fade: 0.16 };
    this.nextFidget -= dt;
    if (this.nextFidget <= 0) {
      this.nextFidget = 14 + ((this.seed * 7 + this.clock) % 9);
      this.fidget = 6;
    }
    this.fidget = Math.max(0, this.fidget - dt);
    // Đang nhìn khách thì thôi ngó quanh, kẻo hai lần quay cổ cộng vào nhau.
    if (this.fixed && this.look?.npcDialog) [this.fidget, this.nextFidget] = [0, Math.max(this.nextFidget, 3)];
    // Phái đã có thói quen riêng thì không ngó quanh kiểu chung.
    const own = this.fixed ? undefined : REST_STYLES[this.sect.id];
    return own ? all('Breathing Idle', 0.45, own.pace) : all(this.fidget > 0.4 ? 'Look Around' : 'Breathing Idle', 0.45);
  }

  update(dt: number, a: AnimInput, time: number): void {
    if (dt <= 0 && !this.snap) return;
    this.clock += dt;
    this.stepDt = dt;
    this.setStealth(!!a.stealth);
    this.hitT = Math.max(0, this.hitT - dt);
    this.hitClipT = Math.max(0, this.hitClipT - dt);
    this.drawnT = a.combat || a.casting ? Math.max(this.drawnT, a.combat ? 1 : 0.3) : Math.max(0, this.drawnT - dt);
    // Xuống kiếm là rơi, không phải bật nhảy.
    this.jumpT = a.grounded ? 0 : a.flying ? 1 : this.jumpT + dt;
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const s of this.mats) flashing ? s.m.emissive.setRGB(0.28, 0.03, 0.02) : s.m.emissive.copy(s.emissive);
    }
    if (this.knockT < KNOCK_DUR) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const off = this.knockT < KNOCK_DUR ? knockOffset(this.knockT) : 0;
    const seat = a.seated ?? 0;
    const dashing = !a.dead && a.grounded && !a.flying && !seat && a.speed > DASH_SPEED_MIN;
    this.dash = THREE.MathUtils.damp(this.dash, dashing ? 1 : 0, 22, dt);
    this.body.rotation.x = DASH_LEAN * this.dash;
    this.body.position.set(this.knockX * off, (a.seatHeight ?? 0) + SEAT_DROP * seat + DASH_LIFT * this.dash, this.knockZ * off + SEAT_FORWARD * seat);

    const c = this.choose(a, dt);
    this.wasTalking = !!a.talking && !a.turning;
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
        const h = CLIP_CONTACT[this.attackClip] ?? 0.4;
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
    if (this.v2On) return this.updateV2(dt, a, time, dashing, seat);
    if (dashing) {
      // Hai khung cách nhau nửa vòng là hai chân đổi chỗ: chọn khung gần nhịp chân đang chạy hơn.
      if (!this.dashing) this.dashAt = DASH_FRAME + (this.low.phase() > 0.53 ? 0.5 : 0);
      lowAt = this.dashAt * this.clipLength('Sprint');
      upAt ??= lowAt;
    }
    this.dashing = dashing;
    const again = this.attackE >= 0 ? this.swung : this.flinched;
    this.up.play(c.up, again && upAt !== null && !dashing);
    this.low.play(c.low, this.swung && this.attackE >= 0 && lowAt !== null && !dashing);
    this.swung = this.flinched = false;
    const f = this.snap ? 0 : fade;
    const dying = a.dead ? Math.min(this.deadT += dt * 1.6, this.clipLength('Death Backward') * 0.98) : ((this.deadT = 0), null);
    this.up.update(dt, f, c.speed, dying ?? upAt);
    this.low.update(dt, this.snap ? 0 : lowAt !== null ? fade : c.fade, c.speed, dying ?? lowAt);
    this.snap = false;
    // Gỡ ngược thứ tự đặt: lớp chồng sau cùng trả về trước.
    this.skin?.restore();
    this.lantern?.restore();
    this.work?.restore();
    this.drawing.restore();
    this.legs.restore();
    this.manner.restore();
    this.relax.restore();
    this.guard.restore();
    this.mixer.update(dt);
    this.guard.apply(dt, this.drawnT > 0 && a.speed < .2 && a.grounded,
      this.attackE >= 0 || !!a.casting || a.dead || a.flying || !!seat || this.hitClipT > 0);
    this.relax.apply(dt, this.lod !== 'proxy' && restful({ ...a, seated: seat, busy: this.attackE >= 0 || this.hitClipT > 0 || this.drawnT > 0 || this.drawing.weight > 0 || !!this.handSword?.visible }), this.seed, this.attackE >= 0);
    // Đang chắp tay chào thì để nguyên động tác chào, chào xong mới nghe và nói theo nết riêng.
    if (this.lod === 'full') this.manner.apply(dt, a.talking && this.bow <= 0 ? (a.turning ? 'listen' : (a.speech ?? 'speak')) : null, !!a.dead || a.speed > 0.2 || !!a.meditation || this.hitClipT > 0);
    this.gaze.copy(this.manner.gaze);
    this.flyW = a.flying && !a.dead ? Math.min(1, this.flyW + dt / 0.3) : Math.max(0, this.flyW - dt / 0.12);
    if (this.lod !== 'proxy') {
      if (seat > 0) this.legs.apply(seat, this.straddle);
      else this.legs.apply(this.flyW, swordStance);
    }
    if (this.lod === 'full' && !a.dead && !seat && !(a.working && this.work instanceof ForgeWork)) {
      const p = this.root.getWorldPosition(this.tmpV);
      const e = this.root.matrixWorld.elements;
      this.wind.step(p, Math.atan2(e[8], e[10]), this.avatarHeight, a.speed, a.flying || !a.grounded, dt, time, this.fixed ? .65 : 1);
      this.wind.trackLegs(this.bones, this.avatarHeight / 1.8);
    } else this.wind.reset();

    // Camera đứng sau lưng người chơi nên NPC cách vài mét đã ở mức giảm: vẫn phải quay đầu nhìn khách.
    if (this.lod === 'full' || (this.fixed && this.lod === 'reduced')) this.turnHead(a, dt);
    if (this.lod === 'full') this.face(a, time, dt);
    this.placeSword(a, time);
    if (this.handSword && this.hipSword) this.drawing.apply(this.handSword, this.hipSword, this.kind ? WORN_AT[this.kind] : 'sheath');
    if (this.work) {
      this.work.step(dt, !!a.working && !a.dead);
      if (this.lod !== 'proxy' || this.work instanceof HandWork) this.work.apply(time);
    }
    this.lantern?.update(dt, !!a.lantern && !a.dead, time);
    this.skin?.pose();
    if (this.regalia) {
      const spine = this.bones.get('Spine1');
      if (spine) this.chest.position.y = this.root.worldToLocal(spine.getWorldPosition(this.tmpV)).y - 0.3;
      this.regalia.update(dt, time, a.level ?? 1, this.lod === 'full' && !a.stealth && !a.dead, !!a.casting || !!a.meditation, a.grounded && !a.flying);
    }
    const drawn = !!this.handSword?.visible;
    const ph = this.phases;
    this.edge.set(RARITY_COLORS[this.rarity], this.stealth ? 0 : qualityRim(this.rarity, glowQuality.edge, this.lod));
    this.glow.update(dt, {
      lod: this.lod,
      stealth: this.stealth,
      swinging: drawn && this.attackE >= ph.windup && this.attackE <= impactAt(ph) + ph.recover * 0.3,
      hand: drawn ? this.handSword : null,
    });
  }
  /** Phần cuối của `update` khi mặc bộ V2: chỉ một bộ xương chạy, nhịp đòn và trạng thái vẫn lấy của game. */
  private updateV2(dt: number, a: AnimInput, time: number, dashing: boolean, seat: number): void {
    const v = this.v2!, ph = this.phases, hit = impactAt(ph);
    this.deadT = a.dead ? this.deadT + dt * 1.6 : 0;
    this.flyW = a.flying && !a.dead ? Math.min(1, this.flyW + dt / 0.3) : Math.max(0, this.flyW - dt / 0.12);
    this.body.position.y += Math.sin(time * 1.9) * 0.01 * this.flyW;
    this.lookAround(a, dt);
    v.place(this.body, a.seatHeight ?? 0, seat);
    v.update(dt, {
      a, dash: dashing, combo: this.combo, drawn: this.drawnT > 0, dead: this.deadT, snap: this.snap, yaw: this.yaw, pitch: this.pitch,
      attack: this.attackE < 0 ? null : this.attackE < hit ? this.attackE / hit : 1 + (this.attackE - hit) / ph.recover,
      again: this.attackE >= 0 ? this.swung : this.flinched,
      hurt: this.hitClipT / 0.4,
    });
    this.swung = this.flinched = this.snap = false;
    if (this.flySword) this.flySword.visible = false;
    this.regalia?.update(dt, time, a.level ?? 1, this.lod === 'full' && !a.stealth && !a.dead, !!a.casting || !!a.meditation, a.grounded && !a.flying);
    const armed = this.drawnT > 0 || this.attackE >= 0;
    this.edge.set(RARITY_COLORS[this.rarity], this.stealth ? 0 : qualityRim(this.rarity, glowQuality.edge, this.lod));
    this.glow.update(dt, {
      lod: this.lod,
      stealth: this.stealth,
      swinging: this.attackE >= ph.windup && this.attackE <= hit + ph.recover * 0.3,
      hand: armed ? v.weapon : null,
    });
  }
  /** Hai chân kẹp hai bên lưng thú, gối mở ra ngoài. */
  private readonly straddle = (side: 1 | -1, ankle: THREE.Vector3, knee: THREE.Vector3): number => {
    const h = this.root.worldToLocal(this.bones.get('Hips')!.getWorldPosition(this.tmpV));
    ankle.set(side * 0.37, h.y - 0.6, h.z + 0.16);
    knee.set(side * 0.55, 0.25, 1);
    return side * 0.2;
  };
  private deadT = 0;
  private first = true;
  private readonly lengths = new Map<string, number>();
  private clipLength(n: string): number {
    return this.lengths.get(n) ?? 1;
  }

  private placeSword(a: AnimInput, time: number): void {
    if (!this.handSword || !this.hipSword || !this.flySword) return;
    const want = this.drawnT > 0 && !a.dead && !a.flying;
    // Đang ra đòn, trúng đòn, né, ngồi yên hay ở xa thì đổi ngay, không diễn động tác rút.
    this.drawing.step(this.stepDt, want, this.first || this.lod !== 'full' || this.attackE >= 0 || this.hitClipT > 0 || this.dashing || !a.grounded || a.flying || !!a.dead || !!a.seated);
    this.first = false;
    const drawn = this.drawing.held && !a.dead && !a.flying;
    this.handSword.visible = drawn || (a.flying && this.attackE >= 0);
    if (this.offSword) this.offSword.visible = this.handSword.visible;
    this.hipSword.visible = (!this.handSword.visible || !!this.weapon?.worn) && !a.flying;
    this.flySword.visible = a.flying && !a.dead;
    // Kiếm lớn dần dưới chân, mặt trên sát đế giày; người và kiếm cùng nhấp nhô nên chân không rời kiếm.
    this.flyGrow = this.flySword.visible ? Math.min(1, this.flyGrow + this.stepDt / 0.25) : 0;
    this.flySword.scale.setScalar(Math.max(0.05, this.flyGrow * (2 - this.flyGrow)));
    const bob = Math.sin(time * 1.9) * 0.01 * this.flyW;
    this.flySword.position.y = bob - this.deck * this.flySword.scale.y;
    this.body.position.y += bob;
  }

  /** Góc đầu mượt dần tới chỗ đang nhìn. */
  private lookAround(a: AnimInput, dt: number): void {
    const pick = this.look && !a.dead && !a.meditation && this.attackE < 0 ? pickLookTarget(this.look) : null;
    const want = this.look ? lookAngles(this.look.forwardYaw, this.look.self, pick) : { headYaw: 0, headPitch: 0 };
    const [yaw, pitch] = [want.headYaw * 0.8, want.headPitch * 0.6];
    if (this.fixed) {
      this.yaw = easeAngle(this.yaw, yaw, dt);
      this.pitch = easeAngle(this.pitch, pitch, dt);
      // Mắt liếc trước, đầu quay theo sau.
      this.gaze.x += THREE.MathUtils.clamp((want.headYaw - this.yaw) * 0.14, -0.07, 0.07);
    } else {
      this.yaw = stepAngle(this.yaw, yaw, dt, LOOK.maxSpeed);
      this.pitch = stepAngle(this.pitch, pitch, dt, LOOK.maxSpeed);
    }
  }

  private turnHead(a: AnimInput, dt: number): void {
    const head = this.bones.get('Head');
    if (!head?.parent) return;
    this.lookAround(a, dt);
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
    const blink = a.dead || a.meditation || blinkingAt(this.seed, this.clock) ? 1 : this.manner.lids;
    const speaking = a.talking && a.speech !== 'listen' && !a.dead && !a.turning && !a.meditation;
    const tempo = this.id === 'van_hac' || this.id === 'ba_to' ? .82 : this.cartographer ? .95 : this.id === 'ngoc_thao' ? 1.12 : 1;
    const phase = time * tempo;
    const open = speaking ? Math.max(0, Math.sin(phase * 11) * .5 + Math.sin(phase * 7.3) * .4) * .55
      : !a.dead && (this.attackE >= 0 || this.shout > 0) ? .35 : 0;
    const warm = this.id === 'thanh_y' || this.id === 'ngoc_thao';
    const stern = this.id === 'ly_tuan_son' || this.id === 'han_thiet';
    const smile = speaking ? (warm ? .48 : stern ? .09 : .3) * (.88 + .12 * Math.sin(phase * 3))
      : warm && !a.dead && !a.meditation && !a.working ? .1 + this.manner.smile : a.dead ? 0 : this.manner.smile;
    const k = 1 - Math.exp(-dt * 26);
    for (const m of this.faces) {
      const d = m.morphTargetDictionary!;
      const w = m.morphTargetInfluences!;
      w[d.blink] += (blink - w[d.blink]) * k;
      w[d.mouthOpen] += (open - w[d.mouthOpen]) * k;
      w[d.smile] += (smile - w[d.smile]) * k * 0.4;
    }
  }

  private setStealth(on: boolean): void {
    if (on === this.stealth) return;
    this.stealth = on;
    for (const s of this.mats) this.fade(s.m, s.transparent);
  }
  private fade(m: THREE.MeshStandardMaterial, transparent: boolean): void {
    m.transparent = this.stealth || transparent;
    m.opacity = this.stealth ? 0.3 : 1;
    // Ngưỡng cắt so với độ mờ đã nhân vào, nên phải hạ theo, nếu không mảnh có tua biến mất hẳn.
    if (m.alphaTest) {
      m.userData.cut ??= { at: m.alphaTest, cover: m.alphaToCoverage };
      m.alphaTest = m.userData.cut.at * m.opacity;
      m.alphaToCoverage = !this.stealth && m.userData.cut.cover;
    }
    m.needsUpdate = true;
  }

  /** Bộ V2 tải từng mảnh nên vẫn cần biết khoảng cách sau khi hình của game đã xong. */
  near(dist: number): void {
    this.v2?.near(dist);
    this.skin?.near(dist);
  }
  dispose(): void {
    this.v2?.dispose();
    this.skin?.dispose();
    this.work?.dispose();
    this.lantern?.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    this.glow.dispose();
    this.edge.dispose();
    this.weapon?.dispose();
    this.regalia?.dispose();
    for (const s of this.skeletons) s.dispose();
    for (const { m } of this.mats) m.dispose(); // hình khối và texture dùng chung, giữ lại
    this.root.removeFromParent();
  }
}
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
