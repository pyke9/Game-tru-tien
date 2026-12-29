import { DAO_SKILLS } from './daoSkills';
import { getSect } from './sects';
import type { DamageType, EffectDef } from '../combat';

/**
 * Kỹ năng theo môn phái: mỗi phái 1 đòn đánh thường (slot 0, tự lặp) + 5 kỹ năng cơ bản (slot 1–5) và 3 kỹ năng Đạo (slot 6–8).
 * Tên theo docs/design/01-mon-phai.md. Thêm kỹ năng = thêm dữ liệu, server xử lý theo khối hiệu ứng.
 *
 */

export type SkillTarget = 'enemy' | 'ally' | 'self' | 'enemy_area' | 'self_area' | 'ally_area';
export type SkillFx = 'slash' | 'heavy_slash' | 'bolt' | 'ring' | 'heal' | 'shield' | 'dash' | 'buff' | 'stun';

export interface SkillDef {
  id: string;
  sectId: string;
  name: string;
  /** 0 = đánh thường, 1–5 = kỹ năng cơ bản, 6–8 = kỹ năng Đạo. */
  slot: number;
  daoId?: string;
  ultimate?: boolean;
  unlockLevel: number;
  /** Giây. Với đánh thường là chu kỳ đánh. */
  cooldown: number;
  mpCost: number;
  /** Giây vận công; di chuyển sẽ cắt ngang. 0 = tức thì. */
  castTime: number;
  range: number;
  target: SkillTarget;
  radius?: number;
  damageType: DamageType;
  effects: EffectDef[];
  fx: SkillFx;
  /** Cộng thêm % bạo kích khi đánh từ sau lưng hoặc từ trạng thái tàng hình. */
  backstabCrit?: number;
  /** Do linh căn thêm vào khi ra chiêu (`harmonize`), không khai trong dữ liệu gốc. */
  crit?: number;
  hpCost?: number;
  description: string;
  note?: string;
}

const S = (d: Omit<SkillDef, 'damageType'> & { damageType?: DamageType }, dt: DamageType): SkillDef => {
  const resource = getSect(d.sectId)!.resource;
  if (d.slot <= 1 || d.id === 'bt_xuan_phong') {
    d.effects.push({ type: 'resource_gen', amount: resource.perGenerate });
  }
  return { damageType: dt, ...d };
};

// ---------------- Lăng Tiêu Kiếm Tông ----------------
const P = 'physical' as const;
const M = 'magic' as const;

const LANG_TIEU: SkillDef[] = [
  S({ id: 'lt_basic', sectId: 'lang_tieu', name: 'Kiếm Kích', slot: 0, unlockLevel: 1, cooldown: 1.5, mpCost: 0, castTime: 0, range: 3, target: 'enemy', effects: [{ type: 'damage', coef: 1 }], fx: 'slash', description: 'Đánh thường bằng kiếm, tự lặp lại.' }, P),
  S({ id: 'lt_luu_van', sectId: 'lang_tieu', name: 'Lưu Vân Trảm', slot: 1, unlockLevel: 1, cooldown: 4, mpCost: 8, castTime: 0, range: 3, target: 'enemy', effects: [{ type: 'damage', coef: 0.55, hits: 3 }], fx: 'slash', description: 'Chém liền 3 nhát, mỗi nhát 55% công.' }, P),
  S({ id: 'lt_phi_kiem', sectId: 'lang_tieu', name: 'Phi Kiếm Thuật', slot: 2, unlockLevel: 5, cooldown: 10, mpCost: 12, castTime: 0, range: 12, target: 'enemy', effects: [{ type: 'damage', coef: 1.2 }, { type: 'dash', mode: 'to_target' }], fx: 'bolt', description: 'Phóng kiếm trúng địch cách 12 m rồi lướt tới sát mục tiêu. Từ cấp 10, đánh trúng quái thường hoặc tinh anh sẽ đặt Kiếm Ấn trong 6 giây. Dùng tiếp Lưu Vân Trảm rồi Kiếm Khí Hoàn.' }, P),
  S({ id: 'lt_kiem_khi', sectId: 'lang_tieu', name: 'Kiếm Khí Hoàn', slot: 3, unlockLevel: 10, cooldown: 8, mpCost: 18, castTime: 0, range: 0, target: 'self_area', radius: 5, effects: [{ type: 'damage', coef: 1.3 }], fx: 'ring', description: 'Kiếm khí quét vòng tròn 5 m quanh mình. Sau Phi Kiếm Thuật và Lưu Vân Trảm, kích nổ Kiếm Ấn gây thêm một đòn 150% công.' }, P),
  S({ id: 'lt_lang_khong', sectId: 'lang_tieu', name: 'Lăng Không Bộ', slot: 4, unlockLevel: 16, cooldown: 15, mpCost: 10, castTime: 0, range: 0, target: 'self', effects: [{ type: 'dash', mode: 'forward', distance: 8 }, { type: 'buff', stat: 'moveSpeed', pct: 30, duration: 3, name: 'Lăng Không' }], fx: 'dash', description: 'Lướt tới 8 m, tăng 30% tốc chạy trong 3 giây.' }, P),
  S({ id: 'lt_van_kiem', sectId: 'lang_tieu', name: 'Vạn Kiếm Quy Tông', slot: 5, unlockLevel: 20, cooldown: 20, mpCost: 30, castTime: 0, range: 4, target: 'enemy', effects: [{ type: 'damage', coef: 3.5 }, { type: 'resource_cost', amount: 3, thenBonus: { type: 'damage', coef: 1.5 } }], fx: 'heavy_slash', description: 'Đòn kết liễu 350% công.' }, P),
];

const HUYEN_NHAM: SkillDef[] = [
  S({ id: 'hn_basic', sectId: 'huyen_nham', name: 'Trượng Kích', slot: 0, unlockLevel: 1, cooldown: 1.7, mpCost: 0, castTime: 0, range: 3, target: 'enemy', effects: [{ type: 'damage', coef: 1.4 }], fx: 'slash', description: 'Đánh thường bằng trượng, tự lặp lại.' }, P),
  S({ id: 'hn_hang_ma', sectId: 'huyen_nham', name: 'Hàng Ma Trượng', slot: 1, unlockLevel: 1, cooldown: 5, mpCost: 8, castTime: 0, range: 3, target: 'enemy', effects: [{ type: 'damage', coef: 1.4 }, { type: 'taunt' }], fx: 'heavy_slash', description: 'Đòn trượng nặng 140% công, kéo quái về phía mình.' }, P),
  S({ id: 'hn_hong_chung', sectId: 'huyen_nham', name: 'Hồng Chung Hống', slot: 2, unlockLevel: 5, cooldown: 12, mpCost: 15, castTime: 0, range: 0, target: 'self_area', radius: 8, effects: [{ type: 'damage', coef: 0.6 }, { type: 'taunt' }], fx: 'ring', description: 'Tiếng chuông khiêu khích mọi quái trong 8 m.' }, P),
  S({ id: 'hn_kim_cang', sectId: 'huyen_nham', name: 'Kim Cang Thuẫn', slot: 3, unlockLevel: 10, cooldown: 20, mpCost: 20, castTime: 0, range: 0, target: 'self', effects: [{ type: 'shield', pctMaxHp: 20, duration: 10 }], fx: 'shield', description: 'Khiên hấp thụ sát thương bằng 20% HP tối đa trong 10 giây.' }, P),
  S({ id: 'hn_thiet_bo', sectId: 'huyen_nham', name: 'Thiết Bố Sam', slot: 4, unlockLevel: 16, cooldown: 30, mpCost: 15, castTime: 0, range: 0, target: 'self', effects: [{ type: 'buff', stat: 'damageTaken', pct: -30, duration: 6, name: 'Thiết Bố Sam' }, { type: 'resource_cost', amount: 40, thenBonus: { type: 'shield', pctMaxHp: 15, duration: 6 } }], fx: 'buff', description: 'Giảm 30% sát thương nhận vào trong 6 giây.' }, P),
  S({ id: 'hn_dinh_than', sectId: 'huyen_nham', name: 'Định Thân Ấn', slot: 5, unlockLevel: 20, cooldown: 18, mpCost: 15, castTime: 0, range: 3, target: 'enemy', effects: [{ type: 'damage', coef: 0.8 }, { type: 'stun', duration: 1.5 }], fx: 'stun', description: 'Ấn phật làm choáng mục tiêu 1.5 giây.' }, P),
];

const THIEN_CO: SkillDef[] = [
  S({ id: 'tc_basic', sectId: 'thien_co', name: 'Phù Kích', slot: 0, unlockLevel: 1, cooldown: 1.6, mpCost: 0, castTime: 0, range: 18, target: 'enemy', effects: [{ type: 'damage', coef: 0.9 }], fx: 'bolt', description: 'Bắn phù chú, tự lặp lại.' }, M),
  S({ id: 'tc_hoa_phu', sectId: 'thien_co', name: 'Hỏa Phù', slot: 1, unlockLevel: 1, cooldown: 3, mpCost: 10, castTime: 0, range: 18, target: 'enemy', effects: [{ type: 'damage', coef: 1.3 }, { type: 'dot', coef: 0.15, duration: 4 }], fx: 'bolt', description: 'Phù lửa 130% công, đốt thêm 15% công mỗi giây trong 4 giây.' }, M),
  S({ id: 'tc_khon_tran', sectId: 'thien_co', name: 'Khốn Trận', slot: 2, unlockLevel: 5, cooldown: 14, mpCost: 18, castTime: 0, range: 18, target: 'enemy_area', radius: 5, effects: [{ type: 'damage', coef: 0.5 }, { type: 'root', duration: 2 }, { type: 'deploy', radius: 5, tickSec: 2, duration: 16, effect: { type: 'damage', coef: 0.12 } }], fx: 'ring', description: 'Trận pháp trói chân mọi địch trong 5 m quanh mục tiêu trong 2 giây.' }, M),
  S({ id: 'tc_me_tran', sectId: 'thien_co', name: 'Mê Trận', slot: 3, unlockLevel: 10, cooldown: 12, mpCost: 15, castTime: 0, range: 18, target: 'enemy_area', radius: 6, effects: [{ type: 'damage', coef: 0.4 }, { type: 'slow', pct: 40, duration: 5 }, { type: 'deploy', radius: 6, tickSec: 2, duration: 16, effect: { type: 'damage', coef: 0.15 } }], fx: 'ring', description: 'Làm chậm 40% mọi địch trong 6 m quanh mục tiêu trong 5 giây.' }, M),
  S({ id: 'tc_don_phu', sectId: 'thien_co', name: 'Độn Phù', slot: 4, unlockLevel: 16, cooldown: 15, mpCost: 10, castTime: 0, range: 0, target: 'self', effects: [{ type: 'dash', mode: 'forward', distance: 10 }], fx: 'dash', description: 'Dịch chuyển tức thời 10 m về phía trước.' }, M),
  S({ id: 'tc_pha_tran', sectId: 'thien_co', name: 'Phá Trận Chỉ', slot: 5, unlockLevel: 20, cooldown: 20, mpCost: 30, castTime: 1, range: 18, target: 'enemy_area', radius: 6, effects: [{ type: 'damage', coef: 2.2 }, { type: 'resource_cost', amount: 3, thenBonus: { type: 'damage', coef: 0.8 } }], fx: 'ring', description: 'Vận công 1 giây, nổ trận 220% công trong 6 m quanh mục tiêu.', note: 'Chưa kích nổ trận đang đặt; làm cùng cơ chế trận pháp.' }, M),
];

const BICH_THUY: SkillDef[] = [
  S({ id: 'bt_basic', sectId: 'bich_thuy', name: 'Âm Ba', slot: 0, unlockLevel: 1, cooldown: 1.6, mpCost: 0, castTime: 0, range: 18, target: 'enemy', effects: [{ type: 'damage', coef: 0.8 }], fx: 'bolt', description: 'Sóng âm đánh thường, tự lặp lại.' }, M),
  S({ id: 'bt_thanh_am', sectId: 'bich_thuy', name: 'Thanh Âm Nhận', slot: 1, unlockLevel: 1, cooldown: 3, mpCost: 8, castTime: 0, range: 18, target: 'enemy', effects: [{ type: 'damage', coef: 1.2 }], fx: 'bolt', description: 'Lưỡi âm thanh 120% công.' }, M),
  S({ id: 'bt_xuan_phong', sectId: 'bich_thuy', name: 'Xuân Phong Khúc', slot: 2, unlockLevel: 1, cooldown: 2, mpCost: 15, castTime: 1.2, range: 20, target: 'ally', effects: [{ type: 'heal', coef: 2 }], fx: 'heal', description: 'Vận công 1.2 giây, hồi máu bằng 200% công phép cho mình hoặc đồng minh đang chọn.' }, M),
  S({ id: 'bt_luu_thuy', sectId: 'bich_thuy', name: 'Lưu Thủy Khúc', slot: 3, unlockLevel: 10, cooldown: 15, mpCost: 25, castTime: 0, range: 0, target: 'ally_area', radius: 10, effects: [{ type: 'resource_cost', amount: 40, thenBonus: { type: 'deploy', radius: 10, tickSec: 1, duration: 8, effect: { type: 'heal', coef: 0.5 } } }], fx: 'heal', description: 'Đặt khúc nhạc hồi sinh lực cho đồng minh.' }, M),
  S({ id: 'bt_tinh_thuy', sectId: 'bich_thuy', name: 'Tịnh Thủy', slot: 4, unlockLevel: 16, cooldown: 10, mpCost: 12, castTime: 0, range: 20, target: 'ally', effects: [{ type: 'cleanse' }, { type: 'heal', coef: 0.8 }], fx: 'heal', description: 'Giải mọi hiệu ứng xấu và hồi một ít máu.' }, M),
  S({ id: 'bt_thuy_kinh', sectId: 'bich_thuy', name: 'Thủy Kính', slot: 5, unlockLevel: 20, cooldown: 25, mpCost: 20, castTime: 0, range: 0, target: 'self', effects: [{ type: 'shield', pctMaxHp: 25, duration: 6 }], fx: 'shield', description: 'Gương nước hấp thụ sát thương bằng 25% HP tối đa trong 6 giây.', note: 'Chưa phản kỹ năng khống chế như thiết kế.' }, M),
];

const U_MINH: SkillDef[] = [
  S({ id: 'um_basic', sectId: 'u_minh', name: 'Hồn Kích', slot: 0, unlockLevel: 1, cooldown: 1.6, mpCost: 0, castTime: 0, range: 20, target: 'enemy', effects: [{ type: 'damage', coef: 0.9 }], fx: 'bolt', description: 'Cầu hồn đánh thường, tự lặp lại.' }, M),
  S({ id: 'um_u_hon', sectId: 'u_minh', name: 'U Hồn Đạn', slot: 1, unlockLevel: 1, cooldown: 2.5, mpCost: 9, castTime: 0, range: 20, target: 'enemy', effects: [{ type: 'damage', coef: 1.3 }], fx: 'bolt', description: 'Cầu hồn 130% công.' }, M),
  S({ id: 'um_thuc_cot', sectId: 'u_minh', name: 'Thực Cốt Chú', slot: 2, unlockLevel: 5, cooldown: 6, mpCost: 14, castTime: 0, range: 20, target: 'enemy', effects: [{ type: 'dot', coef: 0.45, duration: 8 }], fx: 'stun', description: 'Lời nguyền gây 45% công mỗi giây trong 8 giây.' }, M),
  S({ id: 'um_hap_huyet', sectId: 'u_minh', name: 'Hấp Huyết Phiên', slot: 3, unlockLevel: 10, cooldown: 12, mpCost: 20, castTime: 0, range: 0, target: 'self_area', radius: 7, effects: [{ type: 'damage', coef: 1 }, { type: 'lifesteal', pct: 50 }], fx: 'ring', description: 'Hút máu mọi địch trong 7 m, hồi 50% sát thương gây ra.' }, M),
  S({ id: 'um_quy_anh', sectId: 'u_minh', name: 'Quỷ Ảnh Bộ', slot: 4, unlockLevel: 16, cooldown: 14, mpCost: 10, castTime: 0, range: 0, target: 'self', effects: [{ type: 'dash', mode: 'backward', distance: 8 }], fx: 'dash', description: 'Lùi nhanh 8 m.' }, M),
  S({ id: 'um_chieu_hon', sectId: 'u_minh', name: 'Chiêu Hồn', slot: 5, unlockLevel: 20, cooldown: 20, mpCost: 28, castTime: 1.5, range: 0, target: 'self', effects: [{ type: 'resource_cost', amount: 6 }, { type: 'summon', summonId: 'hon_ma', durationSec: 20, maxAlive: 1 }], fx: 'buff', description: 'Gọi hồn ma hỗ trợ tấn công từ xa.' }, M),
];

const HUYET_ANH: SkillDef[] = [
  S({ id: 'ha_basic', sectId: 'huyet_anh', name: 'Song Nhận Kích', slot: 0, unlockLevel: 1, cooldown: 1.2, mpCost: 0, castTime: 0, range: 2.5, target: 'enemy', effects: [{ type: 'damage', coef: 0.85 }], fx: 'slash', backstabCrit: 50, description: 'Đánh thường bằng song nhận, tự lặp lại.' }, P),
  S({ id: 'ha_song_nhan', sectId: 'huyet_anh', name: 'Song Nhận Phong', slot: 1, unlockLevel: 1, cooldown: 3, mpCost: 7, castTime: 0, range: 2.5, target: 'enemy', effects: [{ type: 'damage', coef: 0.7, hits: 2 }], fx: 'slash', backstabCrit: 50, description: 'Hai nhát nhanh, mỗi nhát 70% công.' }, P),
  S({ id: 'ha_boi_thu', sectId: 'huyet_anh', name: 'Bối Thứ', slot: 2, unlockLevel: 5, cooldown: 10, mpCost: 15, castTime: 0, range: 2.5, target: 'enemy', effects: [{ type: 'damage', coef: 1.8 }, { type: 'stun', duration: 1 }], fx: 'heavy_slash', backstabCrit: 50, description: 'Đâm 180% công, choáng 1 giây. Từ sau lưng: +50% bạo kích.' }, P),
  S({ id: 'ha_huyet_anh', sectId: 'huyet_anh', name: 'Huyết Ảnh Thiểm', slot: 3, unlockLevel: 10, cooldown: 12, mpCost: 12, castTime: 0, range: 10, target: 'enemy', effects: [{ type: 'dash', mode: 'behind_target' }, { type: 'damage', coef: 0.6 }], fx: 'dash', description: 'Dịch chuyển ra sau lưng mục tiêu cách 10 m và đâm 60% công.' }, P),
  S({ id: 'ha_an_than', sectId: 'huyet_anh', name: 'Ẩn Thân', slot: 4, unlockLevel: 16, cooldown: 25, mpCost: 15, castTime: 0, range: 0, target: 'self', effects: [{ type: 'stealth', duration: 8 }], fx: 'buff', description: 'Tàng hình 8 giây: quái bỏ qua, đòn đầu tiên +50% bạo kích.' }, P),
  S({ id: 'ha_phan_than', sectId: 'huyet_anh', name: 'Phân Thân', slot: 5, unlockLevel: 20, cooldown: 18, mpCost: 25, castTime: 0, range: 0, target: 'self', effects: [{ type: 'resource_cost', amount: 50 }, { type: 'summon', summonId: 'phan_than', durationSec: 12, maxAlive: 1 }], fx: 'buff', description: 'Tạo phân thân cận chiến thu hút quái.' }, P),
];

export const SKILLS: readonly SkillDef[] = [...LANG_TIEU, ...HUYEN_NHAM, ...THIEN_CO, ...BICH_THUY, ...U_MINH, ...HUYET_ANH, ...DAO_SKILLS];

const byId = new Map(SKILLS.map((s) => [s.id, s]));
export function getSkill(id: string): SkillDef | undefined {
  return byId.get(id);
}

/** Kỹ năng của một phái, xếp theo slot (0 = đánh thường). */
export function sectSkills(sectId: string, dao: string | null = null): SkillDef[] {
  return SKILLS.filter((s) => s.sectId === sectId && (!s.daoId || s.daoId === dao)).sort((a, b) => a.slot - b.slot);
}

export function basicAttack(sectId: string): SkillDef {
  return SKILLS.find((s) => s.sectId === sectId && s.slot === 0)!;
}
