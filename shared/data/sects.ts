/**
 * Dữ liệu 6 môn phái, theo docs/design/01-mon-phai.md.
 * Thêm môn phái mới: thêm một phần tử vào mảng SECTS, không cần sửa code khác.
 */

export type Faction = 'chinh' | 'ta' | 'trung_lap';
export type Role = 'melee_dps' | 'tank' | 'ranged_control' | 'healer' | 'magic_dps' | 'assassin';
export type DamageType = 'physical' | 'magic';

export interface AttributeSet {
  the: number;
  luc: number;
  linh: number;
  than: number;
}

export interface SectResourceDef {
  name: string;
  max: number;
  perGenerate: number;
  decayPerSecOutOfCombat: number;
  maxDeployables: number;
}

export interface DaoPathDef {
  id: string;
  name: string;
  skillIds: [string, string, string];
  skillNames: [string, string, string];
}

function path(id: string, name: string, skillNames: DaoPathDef['skillNames']): DaoPathDef {
  return { id, name, skillNames, skillIds: [id + '_6', id + '_7', id + '_8'] };
}

export interface SectDef {
  daoPaths: [DaoPathDef, DaoPathDef, DaoPathDef];
  resource: SectResourceDef;
  id: string;
  name: string;
  faction: Faction;
  role: Role;
  damageType: DamageType;
  weapon: string;
  /** Màu chủ đạo cho trang phục (hex). */
  color: number;
  /** Màu phụ (viền áo, vũ khí). */
  accent: number;
  /** Màu phát sáng vũ khí cường hóa (Enhance_Glow, Yêu cầu 3.2), hợp với màu phái. */
  glow: number;
  growthPerLevel: AttributeSet;
  hpMultiplier: number;
  mpMultiplier: number;
  attackRange: number;
  moveSpeed: number;
  description: string;
}

export const FACTION_NAMES: Record<Faction, string> = {
  chinh: 'Chính',
  ta: 'Tà',
  trung_lap: 'Trung lập',
};

export const ROLE_NAMES: Record<Role, string> = {
  melee_dps: 'Sát thương cận chiến',
  tank: 'Chịu đòn',
  ranged_control: 'Khống chế tầm xa',
  healer: 'Hồi máu, hỗ trợ',
  magic_dps: 'Sát thương phép',
  assassin: 'Sát thủ',
};

export const SECTS: readonly SectDef[] = [
  {
    id: 'lang_tieu',
    daoPaths: [
      path('pha_quan', 'Đạo Phá Quân', ['Nhất Kiếm Đoạn Hồn', 'Phá Giáp Kiếm', 'Thiên Ngoại Phi Tiên']),
      path('kiem_tran', 'Đạo Kiếm Trận', ['Kiếm Vũ', 'Tứ Tượng Kiếm Trận', 'Chu Thiên Kiếm Vực']),
      path('kiem_tam', 'Đạo Kiếm Tâm', ['Kiếm Thuẫn', 'Dĩ Kiếm Hóa Khí', 'Bất Động Kiếm Tâm']),
    ],
    resource: { name: 'Kiếm Ý', max: 5, perGenerate: 1, decayPerSecOutOfCombat: 0.25, maxDeployables: 0 },
    name: 'Lăng Tiêu Kiếm Tông',
    faction: 'chinh',
    role: 'melee_dps',
    damageType: 'physical',
    weapon: 'Kiếm',
    color: 0x4f7fd6,
    accent: 0xe8eef8,
    glow: 0x8fc4ff,
    growthPerLevel: { the: 2, luc: 3, linh: 1, than: 2 },
    hpMultiplier: 1.0,
    mpMultiplier: 0.8,
    attackRange: 3,
    moveSpeed: 6.0,
    description: 'Kiếm tu đánh nhanh, nối chiêu tích Kiếm Ý rồi tung đòn kết liễu.',
  },
  {
    id: 'huyen_nham',
    daoPaths: [
      path('bat_dong', 'Đạo Bất Động', ['Như Sơn', 'Hộ Pháp', 'Bất Diệt Kim Thân']),
      path('phuc_ma', 'Đạo Phục Ma', ['Phục Ma Côn Pháp', 'Phản Chấn', 'Thiên Long Thủ']),
      path('tu_bi', 'Đạo Từ Bi', ['Phật Quang Phổ Chiếu', 'Tịnh Tâm Chú', 'Vạn Phật Triều Tông']),
    ],
    resource: { name: 'Phật Lực', max: 100, perGenerate: 20, decayPerSecOutOfCombat: 4, maxDeployables: 0 },
    name: 'Huyền Nham Tự',
    faction: 'chinh',
    role: 'tank',
    damageType: 'physical',
    weapon: 'Trượng, chuông',
    color: 0xc98f2f,
    accent: 0x7a3b1e,
    glow: 0xffc861,
    growthPerLevel: { the: 4, luc: 2, linh: 1, than: 1 },
    hpMultiplier: 1.4,
    mpMultiplier: 0.8,
    attackRange: 3,
    moveSpeed: 5.6,
    description: 'Võ tăng chịu đòn, giữ quái, biến sát thương nhận vào thành khiên Kim Cang.',
  },
  {
    id: 'thien_co',
    daoPaths: [
      path('bat_quai', 'Đạo Bát Quái', ['Càn Khôn Tỏa', 'Phong Ấn Phù', 'Bát Môn Kim Tỏa Trận']),
      path('ngu_hanh', 'Đạo Ngũ Hành', ['Lôi Phù', 'Ngũ Hành Liên Hoàn', 'Thiên Lôi Đại Trận']),
      path('thien_dien', 'Đạo Thiên Diễn', ['Tụ Linh Trận', 'Hộ Thân Phù', 'Chu Thiên Tinh Đấu Trận']),
    ],
    resource: { name: 'Linh Phù', max: 6, perGenerate: 1, decayPerSecOutOfCombat: 0.2, maxDeployables: 3 },
    name: 'Thiên Cơ Các',
    faction: 'chinh',
    role: 'ranged_control',
    damageType: 'magic',
    weapon: 'Phù chú, la bàn',
    color: 0x7d5bd0,
    accent: 0xf0d77a,
    glow: 0xc6a2ff,
    growthPerLevel: { the: 2, luc: 0, linh: 4, than: 2 },
    hpMultiplier: 0.85,
    mpMultiplier: 1.2,
    attackRange: 18,
    moveSpeed: 6.0,
    description: 'Trận sư đặt trận pháp xuống đất để trói, làm chậm và chia cắt đội hình địch.',
  },
  {
    id: 'bich_thuy',
    daoPaths: [
      path('hoi_xuan', 'Đạo Hồi Xuân', ['Cam Lộ', 'Liên Hoa Khúc', 'Hồi Thiên Chi Âm']),
      path('co_vu', 'Đạo Cổ Vũ', ['Chiến Khúc', 'Tật Phong Khúc', 'Cửu Thiên Huyền Âm']),
      path('loan_am', 'Đạo Loạn Âm', ['Mê Hồn Khúc', 'Đoạn Huyền', 'Thập Diện Mai Phục']),
    ],
    resource: { name: 'Thủy Ý', max: 100, perGenerate: 20, decayPerSecOutOfCombat: 3, maxDeployables: 1 },
    name: 'Bích Thủy Cung',
    faction: 'trung_lap',
    role: 'healer',
    damageType: 'magic',
    weapon: 'Đàn, quạt',
    color: 0x35b3a8,
    accent: 0xdff5f1,
    glow: 0x7ff0e0,
    growthPerLevel: { the: 2, luc: 0, linh: 5, than: 1 },
    hpMultiplier: 0.9,
    mpMultiplier: 1.4,
    attackRange: 18,
    moveSpeed: 6.0,
    description: 'Nhạc tu dùng khúc điệu hồi máu, tăng sức mạnh và giải trạng thái cho đồng đội.',
  },
  {
    id: 'u_minh',
    daoPaths: [
      path('van_doc', 'Đạo Vạn Độc', ['Hủ Thi Độc', 'Lan Độc', 'Vạn Độc Phệ Tâm']),
      path('bach_quy', 'Đạo Bách Quỷ', ['Âm Binh Quá Cảnh', 'Hồn Khế', 'Quỷ Vương Giáng Thế']),
      path('huyet_te', 'Đạo Huyết Tế', ['Huyết Tế', 'Tàn Huyết Chú', 'Huyết Hải Vô Biên']),
    ],
    resource: { name: 'Hồn Lực', max: 10, perGenerate: 2, decayPerSecOutOfCombat: 0.4, maxDeployables: 0 },
    name: 'U Minh Điện',
    faction: 'ta',
    role: 'magic_dps',
    damageType: 'magic',
    weapon: 'Phiên, hồn châu',
    color: 0x3f5a3a,
    accent: 0x9be36a,
    glow: 0x9bff6a,
    growthPerLevel: { the: 2, luc: 0, linh: 5, than: 1 },
    hpMultiplier: 0.85,
    mpMultiplier: 1.3,
    attackRange: 20,
    moveSpeed: 6.0,
    description: 'Quỷ tu gây sát thương theo thời gian, triệu âm hồn và hút máu kẻ địch.',
  },
  {
    id: 'huyet_anh',
    daoPaths: [
      path('am_sat', 'Đạo Ám Sát', ['Đoạn Hầu', 'Tử Ấn', 'Huyết Nguyệt Nhất Sát']),
      path('lien_hoan', 'Đạo Liên Hoàn', ['Loạn Nhận', 'Phong Hành', 'Thiên Ảnh Loạn Vũ']),
      path('doc_nhan', 'Đạo Độc Nhận', ['Độc Thích', 'Tỏa Cân', 'Thất Bộ Đoạn Trường']),
    ],
    resource: { name: 'Huyết Khí', max: 100, perGenerate: 25, decayPerSecOutOfCombat: 5, maxDeployables: 0 },
    name: 'Huyết Ảnh Môn',
    faction: 'ta',
    role: 'assassin',
    damageType: 'physical',
    weapon: 'Song nhận',
    color: 0x9e1f33,
    accent: 0x1c1c22,
    glow: 0xff3a4e,
    growthPerLevel: { the: 1, luc: 3, linh: 0, than: 4 },
    hpMultiplier: 0.9,
    mpMultiplier: 0.7,
    attackRange: 2.5,
    moveSpeed: 6.6,
    description: 'Thích khách tàng hình, áp sát sau lưng và kết liễu bằng bạo kích.',
  },
];

export function getSect(id: string): SectDef | undefined {
  return SECTS.find((s) => s.id === id);
}
