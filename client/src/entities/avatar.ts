import { MountView, PetView } from './petView';
import { slopeAlong } from './gait';
import { transitionProgress, MOUNT_ON, MOUNT_OFF, MOUNT_OFF_FAST } from './motion/transitions';
import * as THREE from 'three';
import { CREST_RISE } from './crests';
import { FORMS } from '../../../shared/path';
import { DharmaView } from './dharmaView';
import { attacksOnSight, getMonster, type MonsterDef, type BossPose } from '../../../shared/data/monsters';
import { FACTION_NAMES, getSect, type SectDef } from '../../../shared/data/sects';
import type { CharacterInfo } from '../../../shared/protocol';
import { appearanceError, decodeAppearance, defaultAppearance, type Appearance } from '../../../shared/appearance';
import {
  proceduralFactory,
  type AnimInput,
  type AttackState,
  type CharacterView,
  type GearVis,
  type ModelFactory,
  type MonsterHabit,
  type MonsterView as MonsterModelView,
} from './modelApi';
import { holdModel } from './modelLibrary';
import type { Hold } from './modelQueue';
import type { LookCandidates } from './motion/lookAt';
import type { Lod as LodLevel } from './lod';
import { ELEMENTS, monsterElement, type ElementId } from '../../../shared/elements';
import { HpBar, createNameTag } from './nameTag';
import { seedFromId } from './motion/expression';

const FACTION_COLORS = { chinh: '#a9d4ff', ta: '#ff9e9e', trung_lap: '#bff5cb' } as const;

/** Thứ hiển thị được trong thế giới và chọn làm mục tiêu: người chơi hoặc quái. */
export interface UnitView {
  readonly id: number;
  readonly kind: 'player' | 'monster';
  readonly root: THREE.Group;
  /** Khối vô hình để click chọn mục tiêu. */
  readonly hitProxy: THREE.Mesh;
  readonly height: number;
  readonly displayName: string;
  readonly level: number;
  hpPct: number;
  dead: boolean;
  setHp(pct: number): void;
  playAttack(): void;
  /** Đòn đang chạy của model (cho `scheduleImpact`), `null` khi không đánh. */
  attackTiming(): AttackState;
  /** Tua phần đòn còn lại tới khung trúng (4.4). */
  setTimeScale(s: number): void;
  flashHit(): void;
  /** Hit_Feedback đẩy thân trên khi trúng đòn (4.10). */
  knock(dirX: number, dirZ: number): void;
  dispose(): void;
}

const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

/** Appearance của người chơi từ `info.ap`; chuỗi sai hoặc ngoài miền thì dùng Default_Appearance của phái. */
function avatarAppearance(info: CharacterInfo, sectId: string): Appearance {
  const ap = decodeAppearance(info.ap);
  return ap && appearanceError(ap) === null ? ap : defaultAppearance(sectId);
}

function makeProxy(radius: number, height: number, owner: UnitView): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 8).translate(0, height / 2, 0), proxyMat);
  m.userData.unit = owner;
  return m;
}

/** Nhân vật người chơi: model + bảng tên + thanh máu. */
export class Avatar implements UnitView {
  readonly kind = 'player' as const;
  readonly root = new THREE.Group();
  readonly model: CharacterView;
  readonly hitProxy: THREE.Mesh;
  readonly height = 2.2;
  readonly sect: SectDef;
  hpPct = 100;
  dead = false;
  /** Trung lập đang bật PK (từ cờ snapshot). */
  pk = false;
  private ride?: MountView;
  private follower?: PetView;
  private dharma?: DharmaView;
  private seated = 0;
  private leaving = false;
  private fast = false;

  /** Độ cao mặt đất, để linh thú chạy đúng trên dốc. */
  heightAt?: (x: number, z: number) => number;

  companions(mount?:string,pet?:string,forced=false) {
    if (mount && this.ride?.id !== mount) {
      this.ride?.dispose();
      this.ride = new MountView(mount);
      this.ride.setLod(this.lod === 'hidden' ? 'proxy' : this.lod);
      this.root.add(this.ride.root);
    }
    if (!this.leaving && !mount) this.fast = forced;
    this.leaving = !mount;
    if (this.follower?.id !== pet) {
      this.follower?.dispose();
      this.follower = pet ? new PetView(pet,this.info.name) : undefined;
      this.follower?.setLod(this.lod === 'hidden' ? 'proxy' : this.lod);
      if (this.follower) this.root.add(this.follower.root);
    }
  }

  /** Thứ tự pháp tướng đang hiện trong FORMS (từ 1), 0 = không có. */
  setForm(n: number): void {
    const def = FORMS[n - 1];
    if (this.dharma && this.dharma.form !== def) this.dharma.leave();
    if (!def || this.dharma?.form === def) return;
    this.dharma?.dispose();
    this.dharma = new DharmaView(def, this.factory.character(this.sect, this.appearance), this.gear);
    this.root.add(this.dharma.root);
  }

  tag: THREE.Sprite;
  readonly hpBar = new HpBar('#d9443a');

  /** Lúc đông thì ẩn tên linh thú của người khác. */
  hidePetTag(hide: boolean): void {
    if (this.follower) this.follower.tag.visible = !hide;
  }

  constructor(
    public info: CharacterInfo,
    private factory: ModelFactory = proceduralFactory,
  ) {
    this.sect = getSect(info.sectId) ?? getSect('lang_tieu')!;
    this.model = factory.character(this.sect, avatarAppearance(info, this.sect.id));
    this.model.setBlinkSeed(seedFromId(info.id));
    this.root.add(this.model.root);
    this.tag = this.makeTag();
    this.root.add(this.tag);
    this.hpBar.sprite.position.y = 2.3;
    this.root.add(this.hpBar.sprite);
    this.hitProxy = makeProxy(0.6, 2.1, this);
    this.root.add(this.hitProxy);
  }

  get id(): number {
    return this.info.id;
  }
  get displayName(): string {
    return this.info.name;
  }
  get level(): number {
    return this.info.level;
  }

  setInfo(info: CharacterInfo): void {
    if (info.ap !== this.info.ap) this.model.setAppearance(avatarAppearance(info, this.sect.id));
    this.info = info;
    this.root.remove(this.tag);
    disposeSprite(this.tag);
    this.tag = this.makeTag();
    this.root.add(this.tag);
  }

  setHp(pct: number): void {
    this.hpPct = pct;
    this.hpBar.set(pct);
  }

  /** Bang của người này đang bang chiến với bang mình: dòng bang đỏ, có dấu kiếm. */
  warEnemy = false;
  setWarEnemy(on: boolean): void {
    if (on === this.warEnemy) return;
    this.warEnemy = on;
    this.setInfo(this.info);
  }

  private title?: string;
  setTitle(title?: string) {
    if (this.title === title) return;
    this.title = title;
    this.setInfo(this.info);
  }

  /** Bật PK thì tên đổi màu đỏ và ghi rõ, để người khác biết có thể bị tấn công. */
  setPk(on: boolean): void {
    if (on === this.pk) return;
    this.pk = on;
    this.setInfo(this.info);
  }

  get appearance(): Appearance {
    return avatarAppearance(this.info, this.sect.id);
  }

  /** Hình trang bị nhận qua `pvis` gần nhất (null = chưa nhận). */
  gear: GearVis | null = null;
  setGear(v: GearVis): void {
    this.gear = v;
    this.model.setGear(v);
    this.dharma?.setGear(v);
  }

  playAttack(): void {
    this.model.playAttack();
    this.dharma?.playAttack();
  }

  attackTiming(): AttackState {
    return this.model.attackTiming();
  }

  setTimeScale(s: number): void {
    this.model.setTimeScale(s);
  }

  flashHit(): void {
    this.model.flashHit();
  }

  knock(dirX: number, dirZ: number): void {
    this.model.knock(dirX, dirZ);
  }

  setLookCandidates(c: LookCandidates | null): void {
    this.model.setLookCandidates(c);
  }

  /** Server dịch chuyển tức thời trên 4 m: tư thế nhảy thẳng, không trộn (4.2). */
  snapPose(): void {
    this.model.snapPose();
  }

  update(dt: number, a: AnimInput, time: number): void {
    if (this.lod === 'hidden') return;
    const at = this.root.position;
    this.follower?.update(time, dt, { x: at.x, y: at.y, z: at.z, yaw: this.root.rotation.y, heightAt: this.heightAt });
    const off = this.fast ? MOUNT_OFF_FAST : MOUNT_OFF;
    this.seated = !this.ride ? 0 : this.leaving
      ? 1-transitionProgress(this.fast?'mountOffFast':'mountOff',(1-this.seated)*off+dt)
      : transitionProgress('mountOn',this.seated*MOUNT_ON+dt);
    if (this.ride && !this.seated && this.leaving) {
      this.ride.dispose();
      this.ride = undefined;
    }
    const yaw = this.root.rotation.y;
    const slope = this.ride && this.heightAt && a.grounded ? slopeAlong(at.x,at.z,yaw,this.heightAt,0.7) : 0;
    const lift = (this.ride?.update(dt,a.speed,slope) ?? 0)*this.seated;
    if (this.ride) this.ride.root.scale.setScalar(Math.max(0.001,this.seated));
    this.model.update(dt, { ...a, level:this.level, speed:a.speed*(1-this.seated), seated:this.seated, seatHeight:lift, dead:this.dead }, time);
    if (this.dharma && !this.dharma.update(dt, { ...a, level: this.level }, time)) {
      this.dharma.dispose();
      this.dharma = undefined;
    }
    this.tag.position.y = 2.75+lift;
    this.hpBar.sprite.position.y = 2.3+lift;
  }

  /** Mức chi tiết hiện tại (Yêu cầu 15.5). `hidden` ẩn cả bảng tên và bỏ cập nhật model. */
  lod: LodLevel = 'full';
  setLod(l: LodLevel): void {
    if (l === this.lod) return;
    this.lod = l;
    this.root.visible = l !== 'hidden';
    if (l === 'hidden') return;
    this.model.setLod(l);
    this.ride?.setLod(l);
    this.follower?.setLod(l);
  }

  private makeTag(): THREE.Sprite {
    const t = createNameTag(
      this.info.name,
      `${this.pk ? '⚔ PK · ' : ''}${this.sect.name} · Cấp ${this.info.level}`,
      this.pk ? '#ff5a4a' : FACTION_COLORS[this.sect.faction],
      this.info.guild,
      this.warEnemy,
      this.title,
    );
    t.position.y = 2.75;
    return t;
  }

  get factionName(): string {
    return FACTION_NAMES[this.sect.faction];
  }

  dispose(): void {
    disposeSprite(this.tag);
    this.hpBar.dispose();
    // Model tự trả texture / hình học dùng chung về RefCache, không dispose thẳng ở đây.
    this.ride?.dispose();
    this.follower?.dispose();
    this.dharma?.dispose();
    this.model.dispose();
    this.hitProxy.geometry.dispose();
  }
}

/** Quái vật: model + tên (đỏ nếu chủ động tấn công) + thanh máu. */
export class MonsterView implements UnitView {
  readonly kind = 'monster' as const;
  readonly root = new THREE.Group();
  readonly model: MonsterModelView;
  readonly hitProxy: THREE.Mesh;
  readonly height: number;
  readonly def: MonsterDef;
  readonly element: ElementId | null;
  hpPct = 100;
  dead = false;
  readonly tag: THREE.Sprite;
  readonly hpBar: HpBar;

  constructor(
    readonly id: number,
    defId: string | MonsterDef,
    readonly level: number,
    factory: ModelFactory = proceduralFactory,
  ) {
    this.def = typeof defId === 'string' ? getMonster(defId)! : defId;
    this.model = factory.monster(this.def);
    this.height = this.model.height;
    this.root.add(this.model.root);
    const nameColor = this.def.boss ? '#ffb347' : attacksOnSight(this.def, level) ? '#ff7b6b' : '#f5e27a';
    this.element = this.def.noElement ? null : monsterElement(this.def.id);
    const el = this.element && ELEMENTS[this.element];
    this.tag = createNameTag(this.def.name, `${this.def.boss ? 'Thủ lĩnh · ' : ''}Cấp ${level}`, nameColor, null, false, undefined, el ? { text: el.name, color: el.css } : undefined);
    const top = this.height + (CREST_RISE[this.def.id] ?? 0) * this.def.scale;
    this.tag.position.y = top + 0.55;
    this.hpBar = new HpBar(this.def.boss ? '#ff8c1a' : '#d9443a');
    this.hpBar.sprite.position.y = top + 0.1;
    this.root.add(this.tag, this.hpBar.sprite);
    this.hitProxy = makeProxy(0.8 * this.def.scale, this.height, this);
    this.root.add(this.hitProxy);
  }

  get displayName(): string {
    return this.def.name;
  }

  setHp(pct: number): void {
    this.hpPct = pct;
    this.hpBar.set(pct);
    // Quái chưa bị đánh thì ẩn thanh máu cho đỡ rối mắt.
    this.hpBar.sprite.visible = pct < 100 && !this.dead;
  }

  playAttack(): void {
    this.dashing = false;
    this.model.playAttack();
  }

  charge(duration: number, pose?: BossPose): void {
    this.dashing = false;
    this.model.charge(duration, pose);
  }

  setStance(on: boolean): void {
    this.model.setStance?.(on);
  }

  setHabit(h: MonsterHabit): void {
    this.model.setHabit?.(h);
  }

  /** Bộ giáp đầu đàn tải khi có con cần; bảng tên nhích lên để không lẫn vào gai. */
  private armor: Hold | null = null;
  setLeader(on: boolean): void {
    if (!on || this.armor) return;
    this.armor = holdModel(`giap:${this.def.id}`);
    this.model.setLeader?.(true);
    this.tag.position.y += 0.3 * this.def.scale;
    this.hpBar.sprite.position.y += 0.3 * this.def.scale;
  }

  /** Vầng gương dưới chân Kính Yêu thật; bóng giả không có. */
  private glass: THREE.Mesh | null = null;
  setDecoy(on: boolean): void {
    if (this.def.id !== 'kinh_yeu') return;
    if (!this.glass) {
      if (on) return;
      this.glass = mirrorPool(1.25 * this.def.scale);
      this.root.add(this.glass);
    }
    this.glass.visible = !on && !this.dead;
  }

  rise(sec: number): void {
    this.model.rise?.(sec);
  }

  /** Đang trong cú lao: đòn trúng tính theo chỗ thân quét qua, không theo khung của đòn đánh thường. */
  dashing = false;
  dash(): void {
    this.dashing = true;
    if (this.model.dash) this.model.dash();
    else this.model.playAttack();
  }

  attackTiming(): AttackState {
    return this.model.attackTiming();
  }

  setTimeScale(s: number): void {
    this.model.setTimeScale(s);
  }

  /** Đang dùng lưới đầy đủ hay lưới nhẹ. */
  fullDetail = true;
  setFullDetail(full: boolean): void {
    if (full === this.fullDetail) return;
    this.fullDetail = full;
    this.model.setLod?.(full ? 'full' : 'reduced');
  }

  flashHit(): void {
    this.model.flashHit();
  }

  knock(dirX: number, dirZ: number): void {
    this.model.knock(dirX, dirZ);
  }

  update(dt: number, speed: number, time: number): void {
    // Con ở ngoài tầm vẽ thì khỏi tính chuyển động.
    if (this.root.visible) this.model.update(dt, speed, this.dead, time);
  }

  dispose(): void {
    disposeSprite(this.tag);
    this.hpBar.dispose();
    this.armor?.drop();
    this.glass?.geometry.dispose();
    this.model.dispose();
    this.hitProxy.geometry.dispose();
  }
}

let glassMaterial: THREE.MeshBasicMaterial | null = null;
/** Đĩa gương nằm sát đất: viền bạc, trong loang ánh tím. Chất liệu dùng chung. */
function mirrorPool(radius: number): THREE.Mesh {
  if (!glassMaterial) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!, fill = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    for (const [at, color] of [[0, 'rgba(120,92,190,.75)'], [0.6, 'rgba(66,48,120,.6)'], [0.8, 'rgba(104,86,170,.55)'], [0.86, 'rgba(196,186,236,.95)'], [0.9, 'rgba(120,104,176,.8)'], [0.95, 'rgba(180,164,232,.9)'], [1, 'rgba(120,96,190,0)']] as const) fill.addColorStop(at, color);
    g.fillStyle = fill;
    g.fillRect(0, 0, 256, 256);
    // Hai vệt sáng chéo để đọc ra mặt gương, không lẫn với vòng báo đòn.
    g.lineCap = 'round';
    for (const [w, y, a] of [[16, 0, 0.34], [7, 26, 0.24]] as const) {
      g.strokeStyle = `rgba(214,206,255,${a})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(72, 150 + y);
      g.lineTo(156, 66 + y);
      g.stroke();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    glassMaterial = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), glassMaterial);
  pool.position.y = 0.12;
  pool.renderOrder = 2;
  return pool;
}

function disposeSprite(s: THREE.Sprite): void {
  s.material.map?.dispose();
  s.material.dispose();
}
