import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { HAIRS, type Gender } from '../../../shared/data/appearance';
import type { Appearance } from '../../../shared/appearance';
import type { GearVis, VisualSlot } from '../../../shared/data/visuals';
import type { AnimInput } from './modelApi';
import { holdModel, wardrobePart } from './modelLibrary';
import { partKey, trial, wardrobeParts } from './jadeMode';
import type { Hold } from './modelQueue';
import { Layer } from './motion/layer';
import { localBounds } from './enhanceGlow';
import { slotVisual } from './gear';

/**
 * Người ghép từ các mảnh V2 (chỉ có ở bản dev, xem `jadeMode.ts`): thân gốc mang xương và động tác,
 * mặt, mũ hoặc tóc, áo, giày, vũ khí mỗi thứ một file nên thay riêng từng ô được.
 */
export type WearSlot = 'face' | 'head' | 'body' | 'feet' | 'weapon' | Extra;
/** Món đeo thêm khi ngắm thử (xem `trial`): mặt nạ, cánh, phi kiếm dưới chân. */
type Extra = 'mask' | 'wing' | 'ride';
const EXTRAS: readonly Extra[] = ['mask', 'wing', 'ride'];
export type Sex = Gender;
export type Pick = Readonly<Record<Exclude<WearSlot, Extra>, string> & Partial<Record<Extra, string>>>;

/** Đùi là con của Spine nên thân trên tính từ Spine1; kèm cả vạt sau lưng áo. */
const UPPER = /^(Bip01_(Spine[12]|Neck|Head|Ponytail|[LR]_(Clavicle|UpperArm|Fore[Aa]rm|Hand|Finger))|Bone_|wuqi_|Breast_)/;
/** Vũ khí to thêm khi đứng lên, để nhìn từ xa vẫn thấy. */
const FLY = 1.35, STAND = 0.95;

/** Thể hình của phái; đầu và tóc dùng chung theo thể hình. */
const BUILD: Readonly<Record<string, string>> = { bich_thuy: '-lon', huyet_anh: '-nho' };
/** Kiểu tóc của game (thứ tự `HAIRS`) đổi sang số mẫu tóc của từng thể hình. */
const HAIR: Readonly<Record<string, readonly number[]>> = {
  nam: [5, 14, 3, 2, 13, 7, 4, 12, 6, 11], nu: [4, 12, 1, 2, 9, 5, 10, 11, 6, 14],
  'nam-lon': [9, 2, 7, 3, 4, 8, 6, 5, 1, 10], 'nu-lon': [5, 3, 7, 2, 10, 4, 1, 6, 8, 9],
  'nam-nho': [2, 11, 5, 7, 10, 6, 4, 14, 1, 9], 'nu-nho': [8, 14, 4, 7, 10, 3, 1, 6, 2, 13],
};
const SHAPES = 8;

/** Mảnh của một ô theo món đang mặc: đúng bậc, không có thì bậc gần nhất bên dưới. `t0` là chưa mặc gì. */
function lookOf(slot: VisualSlot, id: string | null, sect: string, prefix: string, have: readonly string[]): string | null {
  const vis = id === null ? null : slotVisual(slot, id, sect).vis;
  const own = vis && !/_t\d$/.test(vis.id) ? `${prefix}${slot}-u` : null;
  if (own && have.includes(own)) return own;
  for (let t: number = vis?.tier ?? 0; t >= 0; t--) if (have.includes(`${prefix}${slot}-t${t}`)) return `${prefix}${slot}-t${t}`;
  return null;
}

/** Bộ mặc theo phái, dung mạo và trang bị; null khi thiếu mảnh bắt buộc thì giữ hình của game. */
export function wardrobeSet(sect: string, ap: Appearance, gear: GearVis | null, have: readonly string[] = wardrobeParts()): { base: string; pick: Pick } | null {
  const p = `${ap.gender}-${sect}-`, body = (ap.gender === 'male' ? 'nam' : 'nu') + (BUILD[sect] ?? '');
  const hat = gear?.h ? lookOf('head', gear.h, sect, p, have) : null;
  const pick = {
    face: `${body}-face-${(ap.face % SHAPES) + 1}`,
    // Mẫu mũ đã kèm sẵn tóc.
    head: hat ?? `${body}-hair-${HAIR[body][ap.hair] ?? 1}`,
    body: lookOf('body', gear?.b ?? null, sect, p, have), feet: lookOf('feet', gear?.f ?? null, sect, p, have), weapon: lookOf('weapon', gear?.w ?? null, sect, p, have),
  };
  // Thời trang phủ lên áo, giày, mũ đang mặc; thể hình thiếu mẫu nào thì ô đó giữ đồ thường.
  const suit = trial('mac');
  for (const s of ['head', 'body', 'feet'] as const) if (suit && have.includes(`${body}-mac-${suit}-${s}`)) pick[s] = `${body}-mac-${suit}-${s}`;
  const more = Object.entries({ mask: `${body}-matna-${trial('matna')}`, wing: `canh-${trial('canh')}`, ride: `phikiem-${trial('kiem')}` }).filter(([, n]) => have.includes(n));
  return [`${p}base`, ...Object.values(pick)].every((n) => n !== null && have.includes(n)) ? { base: `${p}base`, pick: { ...pick, ...Object.fromEntries(more) } as Pick } : null;
}

/** Phần dung mạo bộ V2 chưa thể hiện được, để màn tạo nhân vật báo rõ; lựa chọn vẫn được lưu nguyên. */
export function wardrobeGaps(sect: string, ap: Appearance, have: readonly string[] = wardrobeParts()): string | null {
  if (!wardrobeSet(sect, ap, null, have)) return null;
  const shape = HAIRS[ap.gender][ap.hair]?.shape;
  const hair = shape === 'bald' || shape === 'hood' ? ' Kiểu tóc này đang hiện bằng mẫu gần nhất.' : '';
  return `Bộ hình V2 chưa đổi được màu da và màu mắt.${hair} Lựa chọn của bạn vẫn được lưu.`;
}

/** Sắc trung bình của ảnh tóc, để nhuộm đúng phần tóc mà chừa trâm, hoa, dây buộc. */
const tones = new WeakMap<THREE.Texture, THREE.Color | null>();
function toneOf(map: THREE.Texture | null): THREE.Color | null {
  if (!map) return null;
  let t = tones.get(map);
  if (t === undefined) {
    const c = document.createElement('canvas'), n = (c.width = c.height = 48), g = c.getContext('2d', { willReadFrequently: true });
    g?.drawImage(map.image as CanvasImageSource, 0, 0, n, n);
    const d = g?.getImageData(0, 0, n, n)?.data;
    t = d ? new THREE.Color(0, 0, 0) : null;
    const px = new THREE.Color();
    let sum = 0;
    if (d) for (let i = 0; i < d.length; i += 4) {
      const w = d[i + 3] / 255;
      t!.add(px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).multiplyScalar(w));
      sum += w;
    }
    if (t) t = sum ? t.multiplyScalar(1 / sum) : null;
    tones.set(map, t);
  }
  return t;
}
const LUM = 'vec3(0.2126, 0.7152, 0.0722)';
function dyeHair(m: THREE.MeshStandardMaterial, color: THREE.Color): void {
  const tone = toneOf(m.map);
  if (!tone) return;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    Object.assign(sh.uniforms, { uHairTo: { value: color }, uHairFrom: { value: tone } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHairTo, uHairFrom;').replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 c = diffuseColor.rgb;
    float own = 1.0 - smoothstep(0.18, 0.42, distance(normalize(c + 0.004), normalize(uHairFrom + 0.004)));
    diffuseColor.rgb = mix(c, uHairTo * clamp(dot(c, ${LUM}) / max(dot(uHairFrom, ${LUM}), 0.004), 0.25, 2.8), own);
  }`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-hair-v2`;
}

/** Số đo đi kèm thân gốc, do bộ dựng ghi vào file. */
interface Measures {
  gait: Readonly<Record<'Walk' | 'Run' | 'CombatRun', number>>;
  /** Khung lưỡi đi nhanh nhất trong clip đánh, 0..1. */
  contact: Readonly<Record<string, number>>;
  /** Cao tới mắt; hông khi cưỡi thú: cao và lùi (mét). */
  eye: number;
  ride: readonly [number, number];
}
/** Đứng dậy sau hồi sinh trong bấy nhiêu giây, nhanh hơn clip gốc. */
const RISE = 1.6;
const MEASURES: Measures = { gait: { Walk: 2, Run: 5.2, CombatRun: 5.4 }, contact: {}, eye: 1.7, ride: [1.68, -0.48] };

interface Hooks {
  /** Bản vật liệu riêng của người này; người gọi lo chớp trúng đòn, ẩn thân. */
  adopt(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial;
  drop(m: THREE.MeshStandardMaterial): void;
  /** Vừa đủ mảnh để hiện, hoặc vừa đổi vũ khí. */
  changed(): void;
}
export interface WardrobePose {
  a: AnimInput;
  /** Thời gian đòn so với lúc trúng: 0..1 tới khung trúng, 1..2 là thu đòn; null khi không đánh. */
  attack: number | null;
  combo: number;
  /** Đòn hoặc cú giật vừa bắt đầu lại. */
  again: boolean;
  /** Phần còn lại của cú giật 0..1; 0 là không. */
  hurt: number;
  drawn: boolean;
  dash: boolean;
  dead: number;
  snap: boolean;
  yaw: number;
  pitch: number;
}
interface Worn { name: string; hold: Hold; nodes: THREE.Object3D[]; mats: THREE.MeshStandardMaterial[] }

export class Wardrobe {
  readonly group = new THREE.Group();
  /** Nhóm vũ khí, đổi chỗ giữa tay, lưng và dưới chân. */
  readonly weapon = new THREE.Group();
  /** Món thứ hai của vũ khí đôi. */
  private readonly other = new THREE.Group();
  private readonly fly = new THREE.Group();
  /** Pháp bảo không cầm: lơ lửng cạnh vai, lúc đánh bay tới trước tay. */
  private readonly aura = new THREE.Group();
  private float = false;
  private twin = false;
  private facts = MEASURES;
  private built: [number, number] = [1.8, 1];
  private clock = 0;
  /** Màu tóc đang chọn, dùng chung với shader nên đổi màu không phải dịch lại. */
  readonly hair = new THREE.Color(0x15110f);
  private readonly baseHold: Hold;
  private rig: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private up!: Layer;
  private low!: Layer;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly lengths = new Map<string, number>();
  private readonly shown = new Map<WearSlot, Worn>();
  /** Lần chọn mới nhất đang chờ file; file về cho lần chọn cũ thì bỏ qua. */
  private readonly pending = new Map<WearSlot, { name: string; hold: Hold }>();
  private dist = 0;
  private gone = false;
  private attack = 'Attack1';
  private idle = 0;
  private bow = 0;
  private landT = 0;
  /** Phần còn lại của lúc đứng dậy sau khi hồi sinh (giây). */
  private riseT = 0;
  private air = false;
  private readonly rideAt = new THREE.Matrix4();
  private wings: { mixer: THREE.AnimationMixer; root: THREE.Object3D; clips: readonly THREE.AnimationClip[]; now: string } | null = null;
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();

  constructor(base: string, private readonly on: Hooks) {
    this.group.name = 'v2';
    this.group.visible = false;
    this.weapon.name = 'weapon';
    this.fly.name = 'fly';
    this.aura.name = 'aura';
    this.baseHold = holdModel(partKey(base), 0, () => this.start(base));
    this.start(base);
  }

  get ready(): boolean {
    return !!this.rig && (['face', 'head', 'body', 'feet'] as const).every((s) => this.shown.has(s));
  }

  private start(base: string): void {
    const part = wardrobePart(base);
    if (!part || this.rig || this.gone) return;
    const rig = (this.rig = cloneRig(part.scene));
    rig.traverse((o) => void this.bones.set(o.name, o));
    this.facts = { ...MEASURES, ...(this.bones.get('mirror')?.userData as Partial<Measures>) };
    const spot = this.bones.get('rideAt');
    this.rideAt.identity();
    for (let o: THREE.Object3D | null | undefined = spot; o && o.name !== 'mirror'; o = o.parent) this.rideAt.premultiply(o.matrix.compose(o.position, o.quaternion, o.scale));
    this.mixer = new THREE.AnimationMixer(rig);
    this.up = new Layer(this.mixer, part.animations, 0, UPPER, this.facts.gait);
    this.low = new Layer(this.mixer, part.animations, 1, UPPER, this.facts.gait);
    for (const c of part.animations) this.lengths.set(c.name, c.duration);
    this.group.add(rig);
    this.group.add(this.fly, this.aura);
    this.size(...this.built);
    for (const [slot, p] of [...this.pending]) this.take(slot, p.name);
  }

  /** Bật bóng, tách vật liệu riêng cho người này. */
  private own(o: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const mine = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    o.traverse((x) => {
      if (!(x instanceof THREE.Mesh)) return;
      const src = x.material as THREE.MeshStandardMaterial;
      if (!mine.has(src)) mine.set(src, this.on.adopt(src));
      x.material = mine.get(src)!;
      x.castShadow = x.receiveShadow = true;
      x.frustumCulled = false;
    });
    return [...mine.values()];
  }

  /** Khoảng cách tới camera, để hàng tải lấy mảnh của người gần trước. */
  near(dist: number): void {
    if (dist === this.dist) return;
    this.dist = dist;
    for (const h of [this.baseHold, ...[...this.shown.values(), ...this.pending.values()].map((x) => x.hold)]) h.near(dist);
  }

  /** Đổi các ô khác với đang mặc; món cũ ở lại trên người tới khi món mới về. */
  wear(pick: Pick): void {
    for (const slot of EXTRAS) {
      if (pick[slot]) continue;
      this.pending.get(slot)?.hold.drop();
      this.pending.delete(slot);
      this.strip(slot);
    }
    for (const [slot, name] of Object.entries(pick) as [WearSlot, string][]) {
      if ((this.pending.get(slot) ?? this.shown.get(slot))?.name === name) continue;
      this.pending.get(slot)?.hold.drop();
      this.pending.delete(slot);
      if (this.shown.get(slot)?.name === name) continue;
      this.pending.set(slot, { name, hold: holdModel(partKey(name), this.dist, () => this.take(slot, name)) });
      this.take(slot, name);
    }
  }

  private take(slot: WearSlot, name: string): void {
    const want = this.pending.get(slot), part = wardrobePart(name);
    if (this.gone || want?.name !== name || !part || !this.rig) return;
    const src = cloneRig(part.scene), nodes: THREE.Object3D[] = [];
    const inner = src.getObjectByName('mirror') ?? src;
    if (slot === 'weapon' || slot === 'wing' || slot === 'ride') nodes.push(...inner.children);
    else src.traverse((o) => void (o instanceof THREE.SkinnedMesh && nodes.push(o)));
    for (const m of nodes) {
      if (!(m instanceof THREE.SkinnedMesh) || slot === 'wing') continue;
      const list = m.skeleton.bones.map((b) => this.bones.get(b.name));
      if (list.some((b) => !b)) return console.warn('[model] Mảnh không khớp bộ xương', { name });
    }
    this.pending.delete(slot);
    this.strip(slot);
    if (slot === 'weapon') [this.float, this.twin] = [!!inner.userData.float, !!inner.userData.twin];
    const holder = new THREE.Group();
    holder.add(...nodes);
    const mats = this.own(holder);
    if (name.includes('-hair-')) for (const m of mats) dyeHair(m, this.hair);
    if (slot === 'wing' || slot === 'ride') {
      // Cánh có xương riêng, phi kiếm là khối cứng: cả cụm treo vào điểm gắn của thân người.
      holder.visible = false;
      if (slot === 'wing') (this.bones.get('wingAt') ?? this.group).add(holder);
      else {
        // Clip bay của vài thể hình xoay cả xương gốc, nên phi kiếm đứng yên ở chỗ điểm gắn lúc chưa có động tác.
        this.bones.get('mirror')!.add(holder);
        this.rideAt.decompose(holder.position, holder.quaternion, holder.scale);
      }
      nodes.splice(0, nodes.length, holder);
      if (slot === 'wing') this.wings = { mixer: new THREE.AnimationMixer(holder), root: holder, clips: part.animations, now: '' };
    } else for (const m of nodes) {
      if (m instanceof THREE.SkinnedMesh) {
        m.bind(new THREE.Skeleton(m.skeleton.bones.map((b) => this.bones.get(b.name) as THREE.Bone), m.skeleton.boneInverses), m.bindMatrix);
        this.bones.get('mirror')!.add(m);
      } else this.weapon.add(m);
    }
    if (slot === 'weapon' && this.twin) {
      const copy = nodes.map((n) => n.clone());
      this.other.add(...copy);
      nodes.push(...copy);
    }
    if (slot === 'weapon') this.lay();
    this.shown.set(slot, { name, hold: want.hold, nodes, mats });
    this.on.changed();
  }

  /** Đặt vũ khí nằm ngang dưới hai bàn chân: mũi hướng trước, bản dẹt nằm ngửa, giữa thân ở giữa hai chân. */
  private lay(): void {
    const box = localBounds(this.weapon, this.weapon.children.filter((c) => c.name === 'folded')), size = box.getSize(new THREE.Vector3()).toArray(), mid = box.getCenter(new THREE.Vector3());
    const [thin, side, long] = [0, 1, 2].sort((a, b) => size[a] - size[b]);
    const axis = (k: number, s = 1) => new THREE.Vector3().setComponent(k, s);
    const z = axis(long, Math.sign(mid.getComponent(long)) || 1), y = axis(thin);
    const x = axis(side, y.clone().cross(z).getComponent(side));
    this.fly.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert();
    // Pháp bảo nhỏ phóng tới vừa hai bàn chân.
    const grow = Math.max(FLY, STAND / size[long]);
    this.fly.scale.setScalar(grow);
    this.fly.position.copy(mid).multiplyScalar(grow).applyQuaternion(this.fly.quaternion).negate().add(this.v.set(0, -0.03, -0.08));
  }

  private strip(slot: WearSlot): void {
    const w = this.shown.get(slot);
    if (!w) return;
    this.shown.delete(slot);
    w.hold.drop();
    if (slot === 'wing' && this.wings) {
      this.wings.mixer.stopAllAction();
      this.wings.root.traverse((o) => void (o instanceof THREE.SkinnedMesh && o.skeleton.dispose()));
      this.wings = null;
    }
    for (const n of w.nodes) {
      n.removeFromParent();
      if (n instanceof THREE.SkinnedMesh) n.skeleton.dispose();
    }
    for (const m of w.mats) {
      this.on.drop(m);
      m.dispose();
    }
  }

  /** Vật liệu vũ khí đang cầm, để ánh cường hóa đổi độ sáng. */
  get blades(): THREE.MeshStandardMaterial[] {
    return this.shown.get('weapon')?.mats ?? [];
  }
  /** Tên các mảnh đang mặc, theo ô. */
  get worn(): Partial<Record<WearSlot, string>> {
    return Object.fromEntries([...this.shown].map(([k, w]) => [k, w.name]));
  }

  /** Cao tới đỉnh đầu (mét) và độ rộng người. */
  size(height: number, wide: number): void {
    this.built = [height, wide];
    const k = (height - 0.09) / this.facts.eye;
    this.group.scale.set(k * wide, k, k * wide);
  }

  private choose(s: WardrobePose, dt: number): { up: string; low: string; speed: number; fade: number } {
    const a = s.a, all = (n: string, fade = 0.2, speed = 1) => ({ up: n, low: n, speed, fade });
    if (a.dead) return all('Death', 0.1);
    if ((a.seated ?? 0) > 0.4) return all(a.speed > 3 ? 'RideRun' : 'Ride', 0.3);
    if (a.flying) return all(a.speed > 1 ? 'Fly' : 'Hover', 0.35);
    if (!a.grounded) return a.vy > 0.5 ? all('Jump', 0.1, 1.4) : all('Fall', 0.2);
    if (s.dash) return all('Glide', 0.1);
    const sneak = !!a.stealth && this.lengths.has('Sneak');
    if (a.speed > 0.25) {
      // Clip rón rén đi chậm; chạy ẩn thân vẫn dùng dáng chạy khom.
      if (sneak && a.speed < 3.5) return all('SneakWalk', 0.18, THREE.MathUtils.clamp(a.speed / 1.6, 0.6, 1.9));
      const g = a.speed < 3 ? 'Walk' : s.drawn ? 'CombatRun' : 'Run';
      return all(g, 0.18, THREE.MathUtils.clamp(a.speed / (this.facts.gait[g] * this.group.scale.z), 0.6, 1.9));
    }
    if (a.casting) return all('Cast1', 0.15);
    if (a.meditation) return all('Meditate', 0.5);
    if (this.landT > 0) return all('Land', 0.06);
    if (sneak) return all('Sneak', 0.25);
    if (this.riseT > 0) return all('Revive', 0.12, (this.lengths.get('Revive') ?? 1) / RISE);
    if (s.drawn || a.combat) return all('CombatIdle', 0.25);
    if (a.turning) return { up: 'Idle', low: 'Walk', speed: 0.7, fade: 0.16 };
    if (a.talking) {
      this.bow = Math.max(0, this.bow - dt);
      return all(this.bow > 0 ? 'Greet' : 'Idle', 0.25);
    }
    this.bow = this.lengths.get('Greet') ?? 0;
    this.idle += dt;
    const len = this.lengths.get('Fidget') ?? 0;
    if (this.idle > 14 + len) this.idle = 0;
    return all(this.idle > 14 ? 'Fidget' : 'Idle', 0.35);
  }

  update(dt: number, s: WardrobePose): void {
    if (!this.mixer) return;
    const a = s.a;
    if (a.grounded && this.air && !a.flying) this.landT = 0.25;
    this.landT = Math.max(0, this.landT - dt);
    // Hồi sinh thì đứng dậy tại chỗ; vừa có việc khác là bỏ ngay, không giữ chân người chơi.
    const busy = a.speed > 0.25 || s.attack !== null || !!a.casting || !!a.combat || a.flying || !a.grounded;
    this.riseT = a.dead ? (this.lengths.has('Revive') ? RISE : 0) : busy ? 0 : Math.max(0, this.riseT - dt);
    this.air = !a.grounded && !a.flying;
    if (a.speed > 0.25 || s.attack !== null || a.talking || s.drawn) this.idle = 0;
    const c = this.choose(s, dt);
    let upAt: number | null = null, lowAt: number | null = null, fade = c.fade;
    const len = (n: string) => this.lengths.get(n) ?? 1;
    if (s.attack !== null && !a.dead) {
      if (s.again) this.attack = s.combo ? 'Attack2' : this.attack === 'Attack1' ? 'Attack3' : 'Attack1';
      const h = (this.facts.contact[this.attack] ?? 0.5);
      // Bỏ phần đứng chờ đầu clip; khung chém trúng rơi đúng lúc máy chủ tính trúng.
      upAt = (s.attack < 1 ? h * (0.35 + 0.65 * s.attack) : h + (s.attack - 1) * (0.88 - h)) * len(this.attack);
      c.up = this.attack;
      fade = 0.07;
      if (a.speed <= 0.25 && a.grounded && !a.flying && !(a.seated ?? 0)) [c.low, lowAt] = [this.attack, upAt];
    } else if (s.hurt > 0 && !a.dead) {
      c.up = 'Hurt';
      upAt = (1 - s.hurt) * 0.9 * len('Hurt');
      fade = 0.08;
    }
    if (a.dead) upAt = lowAt = Math.min(s.dead, len('Death') * 0.995);
    this.up.play(c.up, s.again && upAt !== null && !a.dead);
    this.low.play(c.low, s.again && lowAt !== null && !a.dead);
    this.up.update(dt, s.snap ? 0 : fade, c.speed, upAt);
    this.low.update(dt, s.snap ? 0 : lowAt !== null ? fade : c.fade, c.speed, lowAt);
    this.mixer.update(dt);
    this.turn(s.yaw, s.pitch);
    this.clock += dt;
    const flying = !!a.flying && !a.dead;
    this.flap(flying, a.speed > 1, dt);
    // Có phi kiếm riêng thì vũ khí vẫn ở trên người.
    const ride = this.shown.get('ride')?.nodes[0];
    if (ride) ride.visible = flying;
    this.carry(s, dt, flying && !ride);
  }

  /** Cánh chỉ mở khi bay, chạm đất là cất hẳn. */
  private flap(flying: boolean, fast: boolean, dt: number): void {
    const w = this.wings;
    if (!w) return;
    w.root.visible = flying;
    if (!flying) return void (w.now = '');
    const want = fast ? 'Fly' : 'Hover', clip = w.now === want ? null : w.clips.find((c) => c.name === want);
    if (clip) {
      const old = w.clips.find((c) => c.name === w.now), next = w.mixer.clipAction(clip).reset().play();
      if (old) next.crossFadeFrom(w.mixer.clipAction(old), 0.3, false);
      else w.mixer.stopAllAction(), next.play();
      w.now = want;
    }
    w.mixer.update(dt);
  }

  /** Dời nhóm theo thân người của game: ghế ngồi, cú đẩy, nhấp nhô khi bay. */
  place(body: THREE.Object3D, seatHeight: number, seat: number): void {
    this.group.position.copy(body.position);
    this.group.rotation.copy(body.rotation);
    if (seat <= 0) return;
    const [y, z] = this.facts.ride, k = this.group.scale.y;
    this.group.position.y = seatHeight + seat * (0.95 - y * k);
    this.group.position.z = -seat * z * k;
  }

  /** Quay đầu quanh trục đứng và trục ngang của thân. Nhóm trong bị lật gương nên góc ngang đổi dấu. */
  private turn(yaw: number, pitch: number): void {
    const head = this.bones.get('Bip01_Head');
    if (!head || Math.abs(yaw) + Math.abs(pitch) < 1e-3) return;
    this.q.identity();
    for (let o = head.parent; o && o.name !== 'mirror'; o = o.parent) this.q.premultiply(o.quaternion);
    this.q.invert();
    for (const [axis, angle] of [[Y, -yaw], [X, pitch]] as const) {
      this.v.copy(axis).applyQuaternion(this.q).normalize();
      head.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.v, angle));
    }
  }

  private carry(s: WardrobePose, dt: number, flying: boolean): void {
    const hand = s.drawn || s.attack !== null, under = flying && s.attack === null;
    const at = under ? this.fly : this.float ? this.aura : this.bones.get(hand ? 'grip' : 'back')!;
    const jump = this.weapon.parent !== at;
    if (jump) at.add(this.weapon);
    // Quạt có hai hình: xòe khi cầm hoặc đứng lên, gập khi giắt hông.
    const shut = at.name === 'back';
    for (const c of this.weapon.children) if (c.name === 'folded') c.visible = shut;
    if (this.weapon.children.some((c) => c.name === 'folded')) for (const c of this.weapon.children) if (c.name === 'open') c.visible = !shut;
    const left = this.bones.get(hand ? 'offhand' : 'back2');
    this.other.visible = this.twin && !under && !!left;
    if (left && this.other.parent !== left) left.add(this.other);
    if (!this.float || under) return;
    // Lấy chỗ của tay và vai trong hệ của nhóm (nhóm lật gương nằm bên trong).
    const spot = this.bones.get(hand ? 'grip' : 'back')!;
    this.group.updateWorldMatrix(true, false);
    spot.updateWorldMatrix(true, false);
    this.group.worldToLocal(spot.getWorldPosition(this.v));
    if (hand) this.v.add(HOLD);
    else this.v.add(REST).setY(this.v.y + Math.sin(this.clock * 1.6) * 0.04);
    this.aura.position.lerp(this.v, jump || s.snap ? 1 : 1 - Math.exp(-dt * (hand ? 22 : 7)));
    this.aura.rotation.y = hand ? 0 : Math.sin(this.clock * 0.7) * 0.5;
  }

  dispose(): void {
    this.gone = true;
    this.baseHold.drop();
    for (const p of this.pending.values()) p.hold.drop();
    this.pending.clear();
    for (const slot of [...this.shown.keys()]) this.strip(slot);
    this.mixer?.stopAllAction();
    if (this.rig) this.mixer?.uncacheRoot(this.rig);
    this.rig?.traverse((o) => void (o instanceof THREE.SkinnedMesh && o.skeleton.dispose()));
    this.group.removeFromParent();
  }
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
/** Pháp bảo so với bàn tay khi thi triển, và so với lưng khi thảnh thơi (bên vai phải). */
const HOLD = new THREE.Vector3(0, -0.14, 0.28), REST = new THREE.Vector3(-0.55, -0.12, 0.2);
