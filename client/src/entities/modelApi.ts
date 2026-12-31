import type { WorkAct } from './motion/handWork';
import type * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { BossPose, MonsterDef } from '../../../shared/data/monsters';
import type { SectDef } from '../../../shared/data/sects';
import type { GearVis as SharedGearVis } from '../../../shared/data/visuals';
import { CharacterModel, type AnimInput } from './characterModel';
import { MonsterModel } from './monsterModel';
import { humanSource, modelState, monsterFromFile } from './modelLibrary';
import { MONSTER_MODELS, STAND_IN } from '../assets';
import { monsterV2 } from './jadeMode';
import { humanLook, humanModelId, villagerStyle, type NpcStyle } from './humanModels';
import { GltfCharacter } from './gltfCharacter';
import { LazyCharacter } from './lazyCharacter';
import { LazyMonster } from './lazyMonster';
import type { ModelLod } from './lod';
import type { Expression } from './motion/expression';
import type { Wind } from '../../../shared/wind';
import type { AttackPhases } from './attackTiming';

/**
 * Giao diện model (Yêu cầu 14.3 đến 14.5): Avatar, NpcView, Showroom chỉ làm việc qua các giao diện này,
 * nên thay model dựng bằng code bằng bản glTF chỉ cần viết một `ModelFactory` mới.
 */

export type { AnimInput } from './characterModel';
export type { NpcStyle } from './humanModels';

/** Ngoại hình nhân vật (Appearance_Catalog, `shared/appearance.ts`). */
export type { Appearance };

/** Hình trang bị gửi từ server (`pvis`), xem `shared/data/visuals.ts`. */
export type GearVis = Readonly<SharedGearVis>;

/** Mức chi tiết model (Yêu cầu 15.5): đầy đủ, giản lược, khối đơn giản. Mức `hidden` do Avatar xử lý (xem `lod.ts`). */
export type Lod = ModelLod;

/** Thứ nhận phản hồi trúng đòn: chớp, bị đẩy, dừng hình. */
export interface HitReceiver {
  flashHit(): void;
  knock(dirX: number, dirZ: number): void;
  /** Tua phần còn lại của lấy đà và ra đòn của đòn đang chạy theo `scheduleImpact` (4.4); không đánh thì bỏ qua. */
  setTimeScale(s: number): void;
}

/** Đòn đang chạy của model: thời gian đã qua (giây, thời gian model) và bảng pha (`attackTiming.ts`). */
export type AttackState = { elapsed: number; phases: Readonly<AttackPhases> } | null;

export interface CharacterView extends HitReceiver {
  readonly root: THREE.Object3D;
  /** Việc đang làm tại chỗ (thợ rèn): đồ nghề đứng yên trong cảnh, độ bận tay 0..1, số nhát đã gõ. Không có việc thì null. */
  readonly work?: WorkAct | null;
  update(dt: number, a: AnimInput, time: number): void;
  /** Bắt đầu đòn: lấy đà → ra đòn → thu đòn (4.3). */
  playAttack(variant?: 1 | 2): void;
  attackTiming(): AttackState;
  /** Server dịch chuyển tức thời (trên 4 m): Anim_Blender bỏ trộn ở khung kế tiếp (ngoại lệ của 4.2). */
  snapPose(): void;
  /** Ứng viên Look_At (4.17): mỗi khung game truyền từ context; null = không nhìn ai. */
  setLookCandidates(c: import('./motion/lookAt').LookCandidates | null): void;
  /** Công cụ Showroom yêu cầu phát fidget ở lần cập nhật idle kế tiếp. */
  triggerFidget(): void;
  /** Height sampler riêng cho Showroom/Foot_IK; null dùng Heightfield thế giới. */
  setGroundHeight(fn: ((x: number, z: number) => number) | null): void;
  setAppearance(ap: Appearance): void;
  setGear(v: GearVis): void;
  /** Mốc Enhance_Glow theo cấp cường hóa vũ khí (Yêu cầu 3); `setGear` tự gọi với `GearVis.e`. */
  setGlow(e: number): void;
  /** Bùng sáng Enhance_Glow khi vào pha phóng (3.10); đòn của `playAttack` tự gọi lúc vào pha ra đòn. */
  flashGlow(): void;
  /** Hiệu ứng lên mốc Enhance_Glow mới (3.8). */
  glowUp(): void;
  setLod(l: Lod): void;
  /**
   * Gió riêng cho model (2.11, 2.13); `null` dùng gió cảnh `sceneWind` (`windState.ts`) do game đặt mỗi khung hình.
   * `sheltered` = đứng dưới mái che, sức gió nhân `SHELTER_WIND`.
   */
  setWind(w: Wind | null, sheltered?: boolean): void;
  /** Treo lớp Expression `dur` giây (Infinity = tới khi gỡ), Yêu cầu 4.19. `flashHit` tự treo `pain`, `dead` tự treo `down`. */
  pushExpression(e: Expression, dur: number): void;
  clearExpression(e: Expression): void;
  /** Seed lịch chớp mắt theo id nhân vật (4.18), dùng `seedFromId` trong `motion/expression.ts`. */
  setBlinkSeed(seed: number): void;
  /** Khoảng cách tới camera khi file còn đang chờ tải: gần tải trước, `Infinity` là chưa cần. Model đã có thì không có hàm này. */
  near?(dist: number): void;
  dispose(): void;
}

export type MonsterHabit = 'forage' | 'rest' | null;

/** Giao diện model quái. Khác lớp hiển thị `MonsterView` trong `avatar.ts` (model + tên + thanh máu). */
export interface MonsterView extends HitReceiver {
  readonly root: THREE.Object3D;
  readonly height: number;
  update(dt: number, speed: number, dead: boolean, time: number): void;
  playAttack(): void;
  /** Telegraph: phát tư thế tụ lực trong số giây còn lại; 0 để hủy. `pose` là clip riêng của chiêu, model không có thì dùng thế chung. */
  charge(duration: number, pose?: BossPose): void;
  /** Boss vào pha hai: đổi thế đứng và ngoại hình; model một pha thì bỏ qua. */
  setStance?(on: boolean): void;
  /** Lúc rảnh: đang ủi đất hay nằm nghỉ; model không có clip thì đứng như thường. */
  setHabit?(h: MonsterHabit): void;
  /** Đầu đàn: đeo thêm sừng và gai lưng. */
  setLeader?(on: boolean): void;
  /** Đang cuộn mình ngủ thì bung dậy trong `sec` giây. */
  rise?(sec: number): void;
  /** Báo đòn xong, lao đi: chạy hoặc vồ cho tới khi thân dừng dời chỗ. Model không có thì dùng `playAttack`. */
  dash?(): void;
  /** Đổi giữa lưới đầy đủ và lưới nhẹ; model không có bản nhẹ thì bỏ qua. */
  setLod?(l: Lod): void;
  attackTiming(): AttackState;
  /** Khoảng cách tới camera khi file còn đang chờ tải: gần tải trước, `Infinity` là chưa cần. Model đã có thì không có hàm này. */
  near?(dist: number): void;
  dispose(): void;
}

export interface ModelFactory {
  /** `ap` bỏ trống thì dùng ngoại hình mặc định của phái/kiểu NPC. `who` là id NPC, để người dùng chung file vẫn có nét riêng. */
  character(sect: SectDef, ap?: Appearance, npc?: NpcStyle, who?: string): CharacterView;
  monster(def: MonsterDef): MonsterView;
}

/** Người và quái đã có file GLB (`humanModels.ts`, `assets.ts`) thì dùng file; còn lại dựng bằng code. */
export const proceduralFactory: ModelFactory = {
  character(sect, ap, npc, who) {
    const old = () => new CharacterModel(sect, villagerStyle(npc), ap);
    const id = humanModelId(sect, ap, npc);
    if (!id) return old();
    const now = () => {
      const src = humanSource(id);
      return src ? new GltfCharacter(sect, id, src, ap, humanLook(id, who)) : old();
    };
    const state = modelState(`nguoi:${id}`);
    return state ? new LazyCharacter(`nguoi:${id}`, now, state === 'poor') : now();
  },
  monster(def) {
    const now = () => monsterFromFile(def) ?? new MonsterModel(def);
    const state = modelState(`quai:${def.id}`), asset = monsterV2()[def.id] ?? MONSTER_MODELS[def.id] ?? MONSTER_MODELS[STAND_IN[def.id]];
    return state && asset ? new LazyMonster(`quai:${def.id}`, (asset.height + (asset.hover ?? 0)) * def.scale, now, state === 'poor') : now();
  },
};
