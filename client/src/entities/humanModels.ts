import type * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import { getSect, type SectDef } from '../../../shared/data/sects';
import { getNpc } from '../../../shared/data/npcs';
import type { NpcStyle } from './characterLooks';

/** File GLB của người, động tác dùng chung và vũ khí. Nguồn, giấy phép từng file: `CREDITS.md`. */
export const HUMAN_MODELS = {
  nam_lang_tieu: { url: '/models/nam_lang_tieu.glb', height: 1.8, sword: true },
  nu_lang_tieu: { url: '/models/nu_lang_tieu.glb', height: 1.68, sword: true },
  nam_huyen_nham: { url: '/models/nam_huyen_nham.glb', height: 1.8, sword: false },
  nu_huyen_nham: { url: '/models/nu_huyen_nham.glb', height: 1.68, sword: false },
  nam_thien_co: { url: '/models/nam_thien_co.glb', height: 1.8, sword: false },
  nu_thien_co: { url: '/models/nu_thien_co.glb', height: 1.68, sword: false },
  nam_bich_thuy: { url: '/models/nam_bich_thuy.glb', height: 1.8, sword: false },
  nu_bich_thuy: { url: '/models/nu_bich_thuy.glb', height: 1.68, sword: false },
  nam_u_minh: { url: '/models/nam_u_minh.glb', height: 1.8, sword: false },
  nu_u_minh: { url: '/models/nu_u_minh.glb', height: 1.68, sword: false },
  nam_huyet_anh: { url: '/models/nam_huyet_anh.glb', height: 1.8, sword: false },
  nu_huyet_anh: { url: '/models/nu_huyet_anh.glb', height: 1.68, sword: false },
  van_hac: { url: '/models/van_hac.glb', height: 1.83, sword: false, npc: 'elder' },
  ly_tuan_son: { url: '/models/ly_tuan_son.glb', height: 1.84, sword: false, npc: 'guard' },
  han_thiet: { url: '/models/han_thiet.glb', height: 1.85, sword: false, npc: 'smith' },
  ba_to: { url: '/models/ba_to.glb', height: 1.61, sword: false, npc: 'granny' },
  thanh_y: { url: '/models/thanh_y.glb', height: 1.7, sword: false, npc: 'healer' },
} as const satisfies Record<string, HumanSpec>;
/** `height` là chiều cao đỉnh đầu (mét); `npc` là kiểu dân làng dùng file này, hình cố định, không nhuộm. */
export interface HumanSpec {
  url: string;
  height: number;
  /** Dùng kiếm GLB; phái khác cầm vũ khí theo trang bị (`WEAPON_MODELS`). */
  sword: boolean;
  npc?: NpcStyle;
}
export type HumanModelId = keyof typeof HUMAN_MODELS;
export const HUMAN_CLIPS_URL = '/models/dong_tac_nguoi.glb';
export const SWORD_URL = '/models/kiem.glb';
/** Vũ khí GLB của phái khác kiếm: kiểu dựng trong `shared/data/visuals.ts` → tên mảnh trong file. `worn`: món đeo lưng riêng (đàn), luôn hiện. */
export const WEAPON_MODELS: readonly { url: string; parts: Readonly<Record<string, string>>; worn?: Readonly<Record<string, string>> }[] = [
  { url: '/models/truong.glb', parts: { staffBamboo: 'Staff_T1', staffRings: 'Staff_T2', staffVajra: 'Staff_T3' } },
  { url: '/models/la_ban.glb', parts: { talismanPaper: 'Charm_T1', talismanCompass: 'Disc_T2', talismanBagua: 'Disc_T3' } },
  { url: '/models/quat.glb', parts: { fanBamboo: 'Fan_T1', fanSilk: 'Fan_T2', fanJade: 'Fan_T3' }, worn: { fanSilk: 'Qin_T2', fanJade: 'Qin_T3' } },
  { url: '/models/phien.glb', parts: { bannerCloth: 'Banner_T1', bannerSoulOrb: 'Banner_T2', bannerNether: 'Banner_T3' } },
  { url: '/models/song_nhan.glb', parts: { daggersIron: 'Daggers_T1', daggersHook: 'Daggers_T2', daggersBlood: 'Daggers_T3' } },
];

/** Người này đã có file GLB chưa; chưa có thì trả null để dùng model dựng bằng code. */
export function humanModelId(sect: SectDef, ap?: Appearance, npc?: NpcStyle): HumanModelId | null {
  // Các kiểu dân làng còn dùng cho người lạ trong kỳ ngộ, nên nhận đúng người theo màu áo riêng.
  if (npc) {
    const id = (Object.keys(HUMAN_MODELS) as HumanModelId[]).find((k) => (HUMAN_MODELS[k] as HumanSpec).npc === npc);
    return id && (sect.color === getNpc(id)?.robe || (id === 'van_hac' && sect.color === getSect('lang_tieu')?.color)) ? id : null;
  }
  const id = `${ap?.gender === 'female' ? 'nu' : 'nam'}_${sect.id}`;
  return id in HUMAN_MODELS ? (id as HumanModelId) : null;
}

export interface HumanSource {
  scene: THREE.Object3D;
  clips: readonly THREE.AnimationClip[];
  sword: THREE.Object3D | null;
}
