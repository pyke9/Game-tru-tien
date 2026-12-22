import * as THREE from 'three';
import { getMonster, type MonsterDef } from '../../../shared/data/monsters';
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
  type MonsterView as MonsterModelView,
} from './modelApi';
import type { LookCandidates } from './motion/lookAt';
import type { Lod as LodLevel } from './lod';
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
  private tag: THREE.Sprite;
  private hpBar = new HpBar('#d9443a');

  constructor(
    public info: CharacterInfo,
    factory: ModelFactory = proceduralFactory,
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

  /** Bật PK thì tên đổi màu đỏ và ghi rõ, để người khác biết có thể bị tấn công. */
  setPk(on: boolean): void {
    if (on === this.pk) return;
    this.pk = on;
    this.setInfo(this.info);
  }

  /** Hình trang bị nhận qua `pvis` gần nhất (null = chưa nhận). */
  gear: GearVis | null = null;
  setGear(v: GearVis): void {
    this.gear = v;
    this.model.setGear(v);
  }

  playAttack(): void {
    this.model.playAttack();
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
    this.model.update(dt, { ...a, dead: this.dead }, time);
  }

  /** Mức chi tiết hiện tại (Yêu cầu 15.5). `hidden` ẩn cả bảng tên và bỏ cập nhật model. */
  lod: LodLevel = 'full';
  setLod(l: LodLevel): void {
    if (l === this.lod) return;
    this.lod = l;
    this.root.visible = l !== 'hidden';
    if (l !== 'hidden') this.model.setLod(l);
  }

  private makeTag(): THREE.Sprite {
    const t = createNameTag(
      this.info.name,
      `${this.pk ? '⚔ PK · ' : ''}${this.sect.name} · Cấp ${this.info.level}`,
      this.pk ? '#ff5a4a' : FACTION_COLORS[this.sect.faction],
      this.info.guild,
      this.warEnemy,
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
  hpPct = 100;
  dead = false;
  private tag: THREE.Sprite;
  protected hpBar: HpBar;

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
    const nameColor = this.def.boss ? '#ffb347' : this.def.aggressive ? '#ff7b6b' : '#f5e27a';
    this.tag = createNameTag(this.def.name, `${this.def.boss ? 'Thủ lĩnh · ' : ''}Cấp ${level}`, nameColor);
    this.tag.position.y = this.height + 0.55;
    this.hpBar = new HpBar(this.def.boss ? '#ff8c1a' : '#d9443a');
    this.hpBar.sprite.position.y = this.height + 0.1;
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
    this.model.playAttack();
  }

  charge(duration: number): void {
    this.model.charge(duration);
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

  update(dt: number, speed: number, time: number): void {
    this.model.update(dt, speed, this.dead, time);
    this.tag.visible = !this.dead;
    if (this.dead) this.hpBar.sprite.visible = false;
  }

  dispose(): void {
    disposeSprite(this.tag);
    this.hpBar.dispose();
    this.model.dispose();
    this.hitProxy.geometry.dispose();
  }
}

function disposeSprite(s: THREE.Sprite): void {
  s.material.map?.dispose();
  s.material.dispose();
}
