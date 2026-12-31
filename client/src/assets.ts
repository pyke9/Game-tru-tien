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
  /** Độ cao lơ lửng (mét) cho loài không chạm đất; khi chết thì hạ xuống. */
  hover?: number;
  /** Cú lao: `run` chạy nước rút tới nơi; bỏ trống thì vồ, giữ thân vươn trong lúc bay. */
  dash?: 'run';
  /** Tốc độ đất (m/s) của clip Walk, Run trong file gốc; có thì nhịp chân chạy theo tốc độ thật, không trượt. */
  gait?: Readonly<{ Walk: number; Run: number }>;
  /** Loài rắn: clip chỉ lo đầu và cổ, thân sau bám vết đi trên địa hình (`serpentTail.ts`). */
  serpent?: true;
  /** Loài tám chân: chân bám dốc và đặt lại khi xoay (`spiderLegs.ts`). */
  spider?: true;
}

/** Thú cưỡi (`shared/data/mounts.ts`) và linh thú (`shared/data/spiritPets.ts`) theo id. */
export interface BeastModelAsset extends MonsterModelAsset {
  /** Thú cưỡi: độ nâng người cưỡi (mét) để ngồi đúng mặt yên. */
  seat?: number;
  /** Linh thú biết bay: lượn cạnh vai chủ, chủ đứng yên thì đáp xuống. */
  flies?: boolean;
}
export const BEAST_MODELS: Readonly<Record<string, BeastModelAsset>> = {
  van_ma: { url: '/models/van_ma.glb', height: 2.1, seat: 0.58, gait: { Walk: 1.15, Run: 8.76 } },
  ngoc_loc: { url: '/models/ngoc_loc.glb', height: 2.9, seat: 0.475, gait: { Walk: 1.15, Run: 8.72 } },
  tu_lan: { url: '/models/tu_lan.glb', height: 2.55, seat: 0.635, gait: { Walk: 1.19, Run: 9.03 } },
  tuyet_tho: { url: '/models/tuyet_tho.glb', height: 0.72, gait: { Walk: 0.3, Run: 1.6 } },
  linh_ho: { url: '/models/linh_ho.glb', height: 0.85, gait: { Walk: 0.27, Run: 1.95 } },
  thanh_dieu: { url: '/models/thanh_dieu.glb', height: 0.8, flies: true },
};

/** Loài mới chỉ có hình V2: thiếu file thì mượn con có dáng gần nhất trong bản phát hành. */
export const STAND_IN: Readonly<Record<string, string>> = {
  cu_chuong_hung: 'bach_nha', long_nhan_ngac: 'da_tru', tuyet_ung: 'ngan_linh', tuyet_ho: 'suong_lang', bang_long: 'xa_vuong', bach_ho: 'nguyet_lang', kinh_yeu: 'tinh_quan',
};

/** Model quái theo id (`shared/data/monsters.ts`), ví dụ `thanh_lang: { url: '/models/thanh_lang.glb', height: 1.2 }`. */
export const MONSTER_MODELS: Readonly<Record<string, MonsterModelAsset>> = {
  thanh_lang: { url: '/models/thanh_lang.glb', height: 1.3, gait: { Walk: 0.55, Run: 3.9 } },
  hac_lang: { url: '/models/hac_lang.glb', height: 1.36, gait: { Walk: 0.55, Run: 3.94 } },
  suong_lang: { url: '/models/suong_lang.glb', height: 1.34, gait: { Walk: 0.51, Run: 3.59 } },
  viem_lang: { url: '/models/viem_lang.glb', height: 1.6, gait: { Walk: 0.61, Run: 4.39 } },
  tich_lang: { url: '/models/tich_lang.glb', height: 1.42, gait: { Walk: 0.55, Run: 3.98 } },
  nguyet_lang: { url: '/models/nguyet_lang.glb', height: 1.34, gait: { Walk: 0.51, Run: 3.61 } },
  van_lang: { url: '/models/van_lang.glb', height: 1.42, gait: { Walk: 0.55, Run: 3.9 } },
  huyet_vuong: { url: '/models/huyet_vuong.glb', height: 1.75, gait: { Walk: 0.7, Run: 3.5 } },
  bach_nha: { url: '/models/bach_nha.glb', height: 1.6, gait: { Walk: 0.9, Run: 3.56 } },
  da_tru: { url: '/models/da_tru.glb', height: 1.12, dash: 'run', gait: { Walk: 0.5, Run: 3.7 } },
  hong_tru: { url: '/models/hong_tru.glb', height: 0.98, gait: { Walk: 0.56, Run: 4.1 } },
  kim_tru: { url: '/models/kim_tru.glb', height: 1.2, gait: { Walk: 0.5, Run: 3.7 } },
  co_tru: { url: '/models/co_tru.glb', height: 1.2, gait: { Walk: 0.51, Run: 3.8 } },
  xich_vuong: { url: '/models/xich_vuong.glb', height: 1.35, gait: { Walk: 0.98, Run: 6.9 } },
  liet_diem: { url: '/models/liet_diem.glb', height: 1.6, gait: { Walk: 0.77, Run: 3.45 } },
  moc_linh: { url: '/models/moc_linh.glb', height: 2.5, gait: { Walk: 0.43, Run: 2.45 } },
  diep_linh: { url: '/models/diep_linh.glb', height: 1.75, gait: { Walk: 0.55, Run: 3.1 } },
  am_linh: { url: '/models/am_linh.glb', height: 2.35, gait: { Walk: 0.81, Run: 3.55 } },
  tan_linh: { url: '/models/tan_linh.glb', height: 1.85, gait: { Walk: 0.76, Run: 2.97 } },
  ngan_linh: { url: '/models/ngan_linh.glb', height: 1.5, hover: 0.38 },
  thach_khoi: { url: '/models/thach_khoi.glb', height: 1.8, gait: { Walk: 0.43, Run: 2.26 } },
  loi_khoi: { url: '/models/loi_khoi.glb', height: 2.1, gait: { Walk: 0.43, Run: 2.26 } },
  ngoc_khoi: { url: '/models/ngoc_khoi.glb', height: 1.95, gait: { Walk: 0.43, Run: 2.26 } },
  bang_khoi: { url: '/models/bang_khoi.glb', height: 2.25, gait: { Walk: 0.65, Run: 2.52 } },
  thuc_khoi: { url: '/models/thuc_khoi.glb', height: 1.95, gait: { Walk: 0.70, Run: 2.97 } },
  tinh_quan: { url: '/models/tinh_quan.glb', height: 2.1, gait: { Walk: 0.72, Run: 2.84 } },
  quy_khu_chu: { url: '/models/quy_khu_chu.glb', height: 1.9, gait: { Walk: 0.64, Run: 3 } },
  ngan_ha: { url: '/models/ngan_ha.glb', height: 1.25, gait: { Walk: 0.55, Run: 4 } },
  vo_cuc_vuong: { url: '/models/vo_cuc_vuong.glb', height: 2.15, gait: { Walk: 0.58, Run: 2.6 } },
  tran_thien: { url: '/models/tran_thien.glb', height: 1.9, gait: { Walk: 0.87, Run: 3.31 } },
  hac_phong_vuong: { url: '/models/hac_phong_vuong.glb', height: 1.42, gait: { Walk: 0.75, Run: 5.26 } },
  nham_lang: { url: '/models/nham_lang.glb', height: 1.37, dash: 'run', gait: { Walk: 0.55, Run: 3.93 } },
  nham_giac_vuong: { url: '/models/nham_giac_vuong.glb', height: 1.88, dash: 'run', gait: { Walk: 0.55, Run: 3.98 } },
  loi_xa: { url: '/models/loi_xa.glb', height: 1.57, serpent: true, gait: { Walk: 1.21, Run: 2.43 } },
  xa_vuong: { url: '/models/xa_vuong.glb', height: 1.84, serpent: true, gait: { Walk: 1.21, Run: 2.43 } },
  ngan_ti_chu: { url: '/models/ngan_ti_chu.glb', height: 0.99, spider: true, gait: { Walk: 0.48, Run: 1.66 } },
};
