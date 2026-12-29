import type * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import { getSect, type SectDef } from '../../../shared/data/sects';
import { getNpc } from '../../../shared/data/npcs';
import type { NpcStyle } from './characterLooks';

/** File GLB của người, động tác dùng chung và vũ khí. Nguồn, giấy phép từng file: `CREDITS.md`. */
export const HUMAN_MODELS = {
  nam_lang_tieu: { url: '/models/nam_lang_tieu.glb', height: 1.8, sword: true },
  van_hac: { url: '/models/van_hac.glb', height: 1.83, sword: false },
} as const satisfies Record<string, { url: string; height: number; sword: boolean }>;
export type HumanModelId = keyof typeof HUMAN_MODELS;
export const HUMAN_CLIPS_URL = '/models/dong_tac_nguoi.glb';
export const SWORD_URL = '/models/kiem.glb';

/** Người này đã có file GLB chưa; chưa có thì trả null để dùng model dựng bằng code. */
export function humanModelId(sect: SectDef, ap?: Appearance, npc?: NpcStyle): HumanModelId | null {
  // Kiểu 'elder' còn dùng cho lão ăn xin trong kỳ ngộ, nên nhận Vân Hạc theo màu áo riêng (hoặc màu mặc định).
  if (npc) return npc === 'elder' && (sect.color === getNpc('van_hac')?.robe || sect.color === getSect('lang_tieu')?.color) ? 'van_hac' : null;
  return sect.id === 'lang_tieu' && ap?.gender !== 'female' ? 'nam_lang_tieu' : null;
}

export interface HumanSource {
  scene: THREE.Object3D;
  clips: readonly THREE.AnimationClip[];
  sword: THREE.Object3D | null;
}
