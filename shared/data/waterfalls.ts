import { WATER_LEVEL } from '../constants';
import { getHeightfield } from '../terrain';

/**
 * Waterfall: thác nước chảy từ vách dốc xuống mặt nước.
 * Chỉ dùng cho hình ảnh và âm thanh (7.5, 7.6, 7.8) — server không dùng trong mô phỏng.
 * Tọa độ chọn bằng cách quét địa hình ở vách dốc cạnh nước; kiểm thử xác nhận hợp lệ.
 */

export interface WaterfallDef {
  id: string;
  top: { x: number; y: number; z: number };
  bottom: { x: number; y: number; z: number };
  width: number;
}

export const WATERFALLS: readonly WaterfallDef[] = [
  { id: 'thac_ho_an', top: { x: -160, y: 18.0, z: 196 }, bottom: { x: -171, y: WATER_LEVEL, z: 175 }, width: 5.5 },
  { id: 'thac_may_trang', top: { x: 66, y: 18.1, z: -304 }, bottom: { x: 53, y: WATER_LEVEL, z: -331 }, width: 5.0 },
  { id: 'thac_hac_thuy', top: { x: -86, y: 15.8, z: -204 }, bottom: { x: -90, y: WATER_LEVEL, z: -233 }, width: 4.5 },
  { id: 'thac_tuyet_linh', top: { x: -276, y: 13.2, z: 230 }, bottom: { x: -281, y: WATER_LEVEL, z: 202 }, width: 5.0 },
  { id: 'thac_nghich_thuy', top: { x: -16, y: 9.6, z: 268 }, bottom: { x: 12, y: WATER_LEVEL, z: 279 }, width: 4.5 },
  { id: 'thac_huong_phong', top: { x: -314, y: 9.7, z: 142 }, bottom: { x: -297, y: WATER_LEVEL, z: 163 }, width: 4.0 },
];

export function waterfallById(id: string): WaterfallDef | undefined {
  return WATERFALLS.find((w) => w.id === id);
}

/** Kiểm tra dữ liệu thác: đỉnh trên vách dốc, chân ở mặt nước. Dùng cho kiểm thử dữ liệu. */
export function validateWaterfalls(hf: ReturnType<typeof getHeightfield>): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const w of WATERFALLS) {
    if (ids.has(w.id)) errors.push(`${w.id}: trùng id`);
    ids.add(w.id);
    for (const [name, p] of [['top', w.top], ['bottom', w.bottom]] as const) {
      if (![p.x, p.y, p.z].every(Number.isFinite)) errors.push(`${w.id}.${name}: tọa độ không hữu hạn`);
    }
    if (!(w.width > 0)) errors.push(`${w.id}: bề rộng phải dương`);
    const groundTop = hf.heightAt(w.top.x, w.top.z);
    if (Math.abs(groundTop - w.top.y) > 3) errors.push(`${w.id}: đỉnh không sát mặt đất (${groundTop.toFixed(1)} vs ${w.top.y.toFixed(1)})`);
    const slope = (Math.atan(hf.slopeAt(w.top.x, w.top.z)) * 180) / Math.PI;
    if (slope < 15) errors.push(`${w.id}: đỉnh không ở vách dốc (${slope.toFixed(0)}°)`);
    const groundBottom = hf.heightAt(w.bottom.x, w.bottom.z);
    if (Math.abs(groundBottom - WATER_LEVEL) > 1.0) errors.push(`${w.id}: chân không ở mặt nước (${groundBottom.toFixed(1)})`);
    if (w.top.y <= w.bottom.y) errors.push(`${w.id}: đỉnh phải cao hơn chân`);
  }
  if (WATERFALLS.length < 3) errors.push('cần tối thiểu 3 thác');
  return errors;
}
