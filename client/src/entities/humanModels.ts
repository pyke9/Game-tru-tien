import type * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import { getSect, type SectDef } from '../../../shared/data/sects';
import { getNpc } from '../../../shared/data/npcs';
import type { NpcStyle as VillagerStyle } from './characterLooks';

/** Khách qua đường chỉ có model GLB: kỳ ngộ, hành thương, cốt truyện riêng. */
export type WayfarerStyle = 'beggar' | 'merchant' | 'trader' | 'wounded';
export type NpcStyle = VillagerStyle | WayfarerStyle;
/** File lỗi thì dùng tạm kiểu dân làng gần nhất. */
export const WAYFARER_FALLBACK: Readonly<Record<WayfarerStyle, VillagerStyle>> = { beggar: 'elder', merchant: 'smith', trader: 'healer', wounded: 'healer' };
const isWayfarer = (s: NpcStyle): s is WayfarerStyle => s in WAYFARER_FALLBACK;
export const villagerStyle = (s?: NpcStyle): VillagerStyle | undefined => (s && isWayfarer(s) ? WAYFARER_FALLBACK[s] : s);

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
  lao_an_xin: { url: '/models/lao_an_xin.glb', height: 1.72, sword: false, npc: 'beggar' },
  ho_phuc: { url: '/models/ho_phuc.glb', height: 1.74, sword: false, npc: 'merchant' },
  dan_lang: { url: '/models/dan_lang.glb', height: 1.76, sword: false, npc: 'wounded' },
  ngoc_thao: { url: '/models/ngoc_thao.glb', height: 1.68, sword: false, npc: 'trader' },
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
/** Ngoại hình riêng: phần lớn mỗi file một người; Tố Lam dùng chung file với Ngọc Thảo nhưng khác tóc, nẹp áo, trâm. */
export type HumanLook = HumanModelId | 'to_lam';
/** `who` là id NPC. Nhận người theo id, không theo màu áo: đổi màu hay hai người mặc trùng màu vẫn đúng. */
export const humanLook = (id: HumanModelId, who?: string): HumanLook => (id === 'ngoc_thao' && who === 'to_lam' ? 'to_lam' : id);
/** Tóc tách riêng cho người dùng chung file: chỉ có lưới, vật liệu mượn của mảnh tóc cùng ảnh. Lỗi file thì ai cũng giữ tóc gốc. */
export const HAIR_FILES: Readonly<Partial<Record<string, string>>> = { ngoc_thao: '/models/toc_ngoc_thao.glb' };
/** Nét mặt riêng, đẩy nhẹ da quanh mắt bằng shader (mét), và màu trang điểm. */
export interface FaceTrait {
  /** Nở hai bên hàm; cằm dài thêm; đuôi mắt và đuôi mày nhấc lên; má đầy ra. */
  jaw: number;
  chin: number;
  eye: number;
  cheek: number;
  lip: number;
  shadow: number;
  /** Xóa nốt ruồi vẽ sẵn trong ảnh da dùng chung. */
  clear?: boolean;
}
export const PERSONS: Readonly<Partial<Record<HumanLook, { hair: readonly string[]; face: FaceTrait }>>> = {
  // Hành thương hoạt bát: búi đôi cài trâm, tóc xõa, mặt tròn, mắt hơi cụp, nốt ruồi cạnh môi, môi và mí tông đào.
  ngoc_thao: { hair: ['Hair_Bun', 'Hair_Long', 'Hair_Front', 'Pin', 'Crown'], face: { jaw: 0.006, chin: -0.004, eye: -0.0012, cheek: 0.0035, lip: 0xd9604a, shadow: 0xe08a62 } },
  // Họa sư trầm tĩnh: búi cao, tóc buộc thấp sau gáy, mặt thon, đuôi mắt xếch, mí chàm.
  to_lam: { hair: ['Hair_Low', 'Hair_Top', 'Hair_Front', 'Crown'], face: { jaw: -0.002, chin: 0.005, eye: 0.003, cheek: -0.0015, lip: 0xa8324a, shadow: 0x5a62a8, clear: true } },
};
export const HUMAN_CLIPS_URL = '/models/dong_tac_nguoi.glb';
export const SWORD_URL = '/models/kiem.glb';
/** Trang phục tách phần: mỗi dáng người một file, chung bộ xương 65 khớp. */
export const OUTFIT_FILES: Readonly<Partial<Record<string, string>>> = { nam_lang_tieu: '/models/trang_phuc_nam.glb', nu_lang_tieu: '/models/trang_phuc_nu.glb' };
export const OUTFIT_SWORDS_URL = '/models/kiem_bo.glb';
/** Đe, kìm, phôi và búa của thợ rèn. */
export const FORGE_URL = '/models/de_ren.glb';
/** Bản đồ cuộn, nia thuốc (theo `CRAFTS`) và đèn lồng của Lý Tuần Sơn. */
export const CRAFT_URL = '/models/dao_cu_nghe.glb';
/** Vũ khí GLB của phái khác kiếm: kiểu dựng trong `shared/data/visuals.ts` → tên mảnh trong file. `worn`: món đeo lưng riêng (đàn), luôn hiện. */
export const WEAPON_MODELS: readonly { url: string; sect: string; parts: Readonly<Record<string, string>>; worn?: Readonly<Record<string, string>> }[] = [
  { url: '/models/truong.glb', sect: 'huyen_nham', parts: { staffBamboo: 'Staff_T1', staffRings: 'Staff_T2', staffVajra: 'Staff_T3' } },
  { url: '/models/la_ban.glb', sect: 'thien_co', parts: { talismanPaper: 'Charm_T1', talismanCompass: 'Disc_T2', talismanBagua: 'Disc_T3' } },
  { url: '/models/quat.glb', sect: 'bich_thuy', parts: { fanBamboo: 'Fan_T1', fanSilk: 'Fan_T2', fanJade: 'Fan_T3' }, worn: { fanSilk: 'Qin_T2', fanJade: 'Qin_T3' } },
  { url: '/models/phien.glb', sect: 'u_minh', parts: { bannerCloth: 'Banner_T1', bannerSoulOrb: 'Banner_T2', bannerNether: 'Banner_T3' } },
  { url: '/models/song_nhan.glb', sect: 'huyet_anh', parts: { daggersIron: 'Daggers_T1', daggersHook: 'Daggers_T2', daggersBlood: 'Daggers_T3' } },
];

/** Người này đã có file GLB chưa; chưa có thì trả null để dùng model dựng bằng code. */
export function humanModelId(sect: SectDef, ap?: Appearance, npc?: NpcStyle): HumanModelId | null {
  // Các kiểu dân làng còn dùng cho người lạ trong kỳ ngộ, nên nhận đúng người theo màu áo riêng.
  if (npc) {
    const id = (Object.keys(HUMAN_MODELS) as HumanModelId[]).find((k) => (HUMAN_MODELS[k] as HumanSpec).npc === npc);
    if (isWayfarer(npc)) return id ?? null;
    return id && (sect.color === getNpc(id)?.robe || (id === 'van_hac' && sect.color === getSect('lang_tieu')?.color)) ? id : null;
  }
  const id = `${ap?.gender === 'female' ? 'nu' : 'nam'}_${sect.id}`;
  return id in HUMAN_MODELS ? (id as HumanModelId) : null;
}

export interface HumanSource {
  scene: THREE.Object3D;
  clips: readonly THREE.AnimationClip[];
  sword: THREE.Object3D | null;
  forge?: THREE.Object3D | null;
  /** Đạo cụ nghề cầm tay của Tố Lam, Thanh Y. */
  craft?: THREE.Object3D | null;
  /** Kiểu tóc tách riêng (`HAIR_FILES`). */
  hair?: THREE.Object3D | null;
  /** Các bộ trang phục tách phần theo dáng người này, và kiếm đi cùng. */
  outfits?: THREE.Object3D | null;
  outfitSwords?: THREE.Object3D | null;
}
