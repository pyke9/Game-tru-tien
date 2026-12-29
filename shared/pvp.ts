/**
 * Cân bằng người đánh người theo phái. Hệ số nhân sát thương gây ra và chia sát thương phải nhận,
 * nên không đụng tới việc đánh quái. Ba mức: Luyện Khí, Trúc Cơ, từ Kim Đan (có nhánh Đạo).
 * Chỉnh bằng `simulateDuels` trong server/balanceElements.ts.
 */
export const PVP_SECT: Record<string, [number, number, number]> = {
  lang_tieu: [1.1, 1, 0.89],
  huyen_nham: [1.01, 0.91, 0.93],
  thien_co: [1.03, 0.93, 0.9],
  bich_thuy: [0.88, 1.01, 0.98],
  u_minh: [0.97, 1.09, 1.14],
  huyet_anh: [1.03, 1.07, 1.2],
};

export const pvpBand = (level: number): 0 | 1 | 2 => (level <= 15 ? 0 : level <= 30 ? 1 : 2);
export const pvpPower = (sectId: string, level: number): number => PVP_SECT[sectId]?.[pvpBand(level)] ?? 1;
