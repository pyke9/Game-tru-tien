import { getMonster } from './data/monsters';
import { SKETCHES } from './data/npcStory';

/** Bản phác họa yêu thú của Tố Lam, lưu theo nhân vật. Chỉ thêm tranh và lời kể: cách né đòn trong sổ quái luôn đọc được. */
export interface SketchSave {
  /** Loài đã nhìn thấy tận nơi. */
  met: string[];
  /** Loài Tố Lam đã vẽ xong. */
  drawn: string[];
}
export const SKETCH_NPC = 'to_lam';
/** Tới gần chừng này mét là nhìn rõ con vật. */
export const SKETCH_NEAR = 12;
export const SKETCH_IDS: readonly string[] = Object.keys(SKETCHES);

/** Hồ sơ cũ chưa có, hoặc có dữ liệu lạ: chỉ giữ loài còn trong danh sách, đã vẽ thì chắc chắn đã gặp. */
export function readSketch(raw?: Partial<SketchSave>): SketchSave {
  const has = (l: unknown, id: string) => Array.isArray(l) && l.includes(id);
  const drawn = SKETCH_IDS.filter((id) => has(raw?.drawn, id));
  return { met: SKETCH_IDS.filter((id) => has(raw?.met, id) || drawn.includes(id)), drawn };
}
/** Loài đã gặp mà chưa kể cho Tố Lam. */
export const toSketch = (s: SketchSave): string[] => s.met.filter((id) => !s.drawn.includes(id));
export const beastName = (id: string): string => getMonster(id)!.name;
export const sketchUrl = (id: string): string => `/sketches/${id}.webp`;
