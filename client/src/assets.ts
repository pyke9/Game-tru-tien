/**
 * Danh sách file hình và model do họa sĩ giao, đặt trong `client/public`. Quy cách từng file: `ASSETS.md`.
 * Thêm file xong thì khai báo một dòng ở đây; mục nào chưa khai báo, game dùng hình tạm hoặc model dựng bằng code.
 */

/** Chân dung hội thoại theo id NPC (`shared/data/npcs.ts`). */
export const PORTRAITS: Readonly<Record<string, string>> = {
  van_hac: '/portraits/elder.png',
  thanh_y: '/portraits/alchemist.png',
};

export interface MonsterModelAsset {
  url: string;
  /** Chiều cao thật (mét) khi `scale` của quái là 1; game tự co file về cỡ này. */
  height: number;
  /** Xoay thêm (radian) nếu file không nhìn về +Z. */
  yaw?: number;
}

/** Model quái theo id (`shared/data/monsters.ts`), ví dụ `thanh_lang: { url: '/models/thanh_lang.glb', height: 1.2 }`. */
export const MONSTER_MODELS: Readonly<Record<string, MonsterModelAsset>> = {};
