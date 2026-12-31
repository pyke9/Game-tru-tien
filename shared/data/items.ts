import { MOUNTS } from './mounts';
import { SPIRIT_PETS } from './spiritPets';
import { REALMS } from '../progression';
import { HUNTING_GROUNDS } from './monsters';
import { SECTS } from './sects';

/**
 * Vật phẩm: trang bị, thuốc, nguyên liệu, vật phẩm nhiệm vụ.
 * Trang bị được sinh theo bảng (bậc × ô × môn phái) để thêm bậc mới chỉ cần thêm một dòng TIERS.
 */

export type EquipSlot = 'weapon' | 'head' | 'body' | 'feet' | 'ring';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'head', 'body', 'feet', 'ring'];
export const EQUIP_SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: 'Vũ khí',
  head: 'Mũ',
  body: 'Y phục',
  feet: 'Giày',
  ring: 'Nhẫn',
};

export type ItemKind = 'equip' | 'consumable' | 'material' | 'quest';
export type Rarity = 'common' | 'fine' | 'rare' | 'epic';
export const RARITY_NAMES: Record<Rarity, string> = { common: 'Thường', fine: 'Tinh', rare: 'Hiếm', epic: 'Trân phẩm' };
export const RARITY_COLORS: Record<Rarity, string> = { common: '#e8e2d0', fine: '#6ee07a', rare: '#5fa8ff', epic: '#c58bff' };

/** Chỉ số trang bị cộng thêm. */
export interface StatBonus {
  maxHp?: number;
  maxMp?: number;
  physAtk?: number;
  magicAtk?: number;
  physDef?: number;
  magicDef?: number;
  accuracy?: number;
  evasion?: number;
  critChance?: number;
  critDamage?: number;
}
export type BonusStat = keyof StatBonus;
export const BONUS_NAMES: Record<BonusStat, string> = {
  maxHp: 'Sinh lực',
  maxMp: 'Linh lực',
  physAtk: 'Ngoại công',
  magicAtk: 'Nội công',
  physDef: 'Ngoại phòng',
  magicDef: 'Nội phòng',
  accuracy: 'Chính xác',
  evasion: 'Né tránh',
  critChance: 'Bạo kích %',
  critDamage: 'Sát thương bạo kích %',
};

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  /** Số lượng tối đa trong một ô túi. */
  stack: number;
  /** Giá bán cho NPC (vàng). 0 = không bán được. */
  sell: number;
  /** Giá mua từ NPC. */
  buy: number;
  description: string;
  // Trang bị
  slot?: EquipSlot;
  tier?: number;
  level?: number;
  /** Chỉ môn phái này dùng được (vũ khí). */
  sectId?: string;
  bonus?: StatBonus;
  // Thuốc
  use?: { mount?: string; pet?: string; stones?: number; hp?: number; mp?: number; cooldownGroup: string; cooldown: number };
}

// ---------- Trang bị sinh theo bảng ----------

interface Tier {
  tier: number;
  level: number;
  /** Hệ số sức mạnh. */
  power: number;
  prefix: string;
  armor: { head: string; body: string; feet: string; ring: string };
}

const TIERS: readonly Tier[] = [
  { tier: 1, level: 1, power: 1, prefix: 'Sơ', armor: { head: 'Khăn Vải', body: 'Áo Vải Thô', feet: 'Giày Cỏ', ring: 'Nhẫn Đồng' } },
  { tier: 2, level: 6, power: 2.2, prefix: 'Luyện', armor: { head: 'Mũ Da', body: 'Áo Da Thú', feet: 'Ủng Da', ring: 'Nhẫn Bạc' } },
  { tier: 3, level: 12, power: 3.6, prefix: 'Huyền', armor: { head: 'Quan Thiết Diệp', body: 'Giáp Thiết Diệp', feet: 'Hài Thiết Diệp', ring: 'Nhẫn Ngọc Bích' } },
  { tier: 4, level: 20, power: 6, prefix: 'Lôi Âm', armor: { head: 'Lôi Quan', body: 'Giáp Lôi Âm', feet: 'Hài Điện Quang', ring: 'Lôi Giới' } },
  { tier: 5, level: 35, power: 10, prefix: 'Thiên Tinh', armor: { head: 'Tinh Quan', body: 'Giáp Thiên Tinh', feet: 'Hài Trục Nguyệt', ring: 'Tinh Giới' } },
  { tier: 6, level: 50, power: 14, prefix: 'Vô Cực', armor: { head: 'Vô Cực Quan', body: 'Giáp Vô Cực', feet: 'Hài Lăng Vân', ring: 'Vô Cực Giới' } },
  { tier: 7, level: 65, power: 18, prefix: 'Quy Khư', armor: { head: 'Quy Khư Quan', body: 'Pháp Y Quy Khư', feet: 'Hài Đạp Hư', ring: 'Quy Khư Giới' } },
];

/** Tên vũ khí theo môn phái và bậc. */
const WEAPON_NAMES: Record<string, [string, string, string]> = {
  lang_tieu: ['Mộc Kiếm', 'Thanh Cương Kiếm', 'Lưu Quang Kiếm'],
  huyen_nham: ['Trúc Trượng', 'Đồng Hoàn Trượng', 'Kim Cang Trượng'],
  thien_co: ['Phù Giấy Vàng', 'Đồng La Bàn', 'Tinh Bàn Bát Quái'],
  bich_thuy: ['Trúc Địch', 'Thất Huyền Cầm', 'Bích Ngọc Cầm'],
  u_minh: ['Hồn Phiên Vải', 'Âm Hồn Châu', 'U Minh Phiên'],
  huyet_anh: ['Đoản Đao Sắt', 'Song Câu Liêm', 'Huyết Ảnh Song Nhận'],
};

const r = Math.round;

function weaponBonus(sectId: string, p: number): StatBonus {
  const sect = SECTS.find((s) => s.id === sectId)!;
  const atk = r(6 * p);
  const b: StatBonus = sect.damageType === 'physical' ? { physAtk: atk } : { magicAtk: atk };
  if (sect.role === 'assassin' || sect.role === 'melee_dps') b.critChance = r(2 * p);
  if (sect.role === 'tank') b.physDef = r(3 * p);
  if (sect.role === 'healer') b.maxMp = r(25 * p);
  if (sect.role === 'ranged_control') b.accuracy = r(3 * p);
  // Dừng ở mức bậc 6: tỉ lệ bạo kích của phái khác cũng đã chạm trần từ đó.
  if (sect.role === 'magic_dps') b.critDamage = r(5 * Math.min(p, 14));
  return b;
}

/** Phẩm chất của trang bị theo bậc. */
export const rarityOfTier = (tier: number): Rarity => (tier >= 6 ? 'epic' : tier === 5 ? 'rare' : tier === 4 ? 'fine' : 'common');

function buildEquipment(): ItemDef[] {
  const out: ItemDef[] = [];
  for (const t of TIERS) {
    const p = t.power;
    const rarity = rarityOfTier(t.tier);
    const price = r(20 * p * p);
    for (const sect of SECTS) {
      out.push({
        id: `w_${sect.id}_${t.tier}`,
        name: WEAPON_NAMES[sect.id]?.[t.tier - 1] ?? `${t.prefix} ${sect.weapon}`,
        kind: 'equip',
        rarity,
        stack: 1,
        slot: 'weapon',
        level: t.level,
        tier: t.tier,
        sectId: sect.id,
        bonus: weaponBonus(sect.id, p),
        sell: r(price / 4),
        buy: price * 2,
        description: `Vũ khí bậc ${t.tier} của ${sect.name}.`,
      });
    }
    const armor: [EquipSlot, StatBonus][] = [
      ['head', { maxHp: r(20 * p), magicDef: r(3 * p) }],
      ['body', { maxHp: r(35 * p), physDef: r(5 * p), magicDef: r(4 * p) }],
      ['feet', { physDef: r(2 * p), evasion: r(3 * p) }],
      ['ring', { maxMp: r(15 * p), accuracy: r(3 * p), critChance: r(1 * p) }],
    ];
    for (const [slot, bonus] of armor) {
      out.push({
        id: `${slot}_${t.tier}`,
        name: t.armor[slot as 'head' | 'body' | 'feet' | 'ring'],
        kind: 'equip',
        rarity,
        stack: 1,
        slot,
        level: t.level,
        tier: t.tier,
        bonus,
        sell: r(price / 5),
        buy: r((price * 3) / 2),
        description: `Trang bị bậc ${t.tier}, dùng chung mọi môn phái.`,
      });
    }
  }
  return out;
}

const SPECIAL: ItemDef[] = [
  ...HUNTING_GROUNDS.map<ItemDef>(g => ({
    id: 'q_' + g.id, name: g.relic, kind: 'quest', rarity: 'common', stack: 20,
    sell: 0, buy: 0, description: 'Tín vật từ ' + g.monster.name + ' ở ' + g.name + '.',
  })),
  ...['Lôi Sa', 'Tinh Ngọc', 'Vân Tủy', 'Hư Không Tinh'].map<ItemDef>((name, i) => ({
    id: 'mat_tier_' + (4 + i), name, kind: 'material', rarity: 'rare', stack: 99,
    sell: 12 + i * 8, buy: 0, description: 'Nguyên liệu rèn trang bị và luyện đan bậc ' + (4 + i) + '.',
  })),
  { id: 'tay_tuy_dan', name: 'Tẩy Tủy Đan', kind: 'material', rarity: 'epic', stack: 20,
    sell: 0, buy: 0, description: 'Dùng khi đổi nhánh Đạo của môn phái.' },
  // Đan phá cảnh: nộp khi bắt đầu đột phá ở lôi đài, mất dù thành hay bại.
  { id: 'dan_truc_co', name: 'Trúc Cơ Đan', kind: 'material', rarity: 'rare', stack: 10,
    sell: 30, buy: 0, description: 'Đan phá cảnh Luyện Khí lên Trúc Cơ. Tăng 30% tỉ lệ dẫn kiếp, dùng một lần.' },
  { id: 'dan_ngung_dan', name: 'Ngưng Đan Hoàn', kind: 'material', rarity: 'epic', stack: 10,
    sell: 120, buy: 0, description: 'Đan phá cảnh Trúc Cơ lên Kim Đan. Tăng 30% tỉ lệ dẫn kiếp, dùng một lần.' },
  { id: 'dan_ket_anh', name: 'Kết Anh Đan', kind: 'material', rarity: 'epic', stack: 10,
    sell: 300, buy: 0, description: 'Đan phá cảnh Kim Đan lên Nguyên Anh. Tăng 30% tỉ lệ dẫn kiếp, dùng một lần.' },
  { id: 'dan_hoa_than', name: 'Hóa Thần Đan', kind: 'material', rarity: 'epic', stack: 10,
    sell: 600, buy: 0, description: 'Đan phá cảnh Nguyên Anh lên Hóa Thần. Tăng 30% tỉ lệ dẫn kiếp, dùng một lần.' },
  { id: 'pot_hp_3', name: 'Cửu Chuyển Đan', kind: 'consumable', rarity: 'rare', stack: 20,
    sell: 20, buy: 0, use: { hp: 1500, cooldownGroup: 'pot_hp', cooldown: 10 }, description: 'Hồi ngay 1500 sinh lực.' },
  { id: 'pot_mp_3', name: 'Thiên Linh Đan', kind: 'consumable', rarity: 'rare', stack: 20,
    sell: 20, buy: 0, use: { mp: 900, cooldownGroup: 'pot_mp', cooldown: 10 }, description: 'Hồi ngay 900 linh lực.' },
  // Trang bị hiếm từ thủ lĩnh và quái mạnh
  {
    id: 'ring_lang_vuong', name: 'Lang Vương Nha Giới', kind: 'equip', rarity: 'epic', stack: 1, slot: 'ring', level: 12,
    bonus: { maxHp: 120, physAtk: 18, magicAtk: 18, critChance: 6, critDamage: 10 }, sell: 300, buy: 0,
    description: 'Nhẫn khảm nanh của Hắc Phong Lang Vương. Hơi ấm của dã thú vẫn còn.',
  },
  {
    id: 'body_thach_tam', name: 'Thạch Tâm Giáp', kind: 'equip', rarity: 'rare', stack: 1, slot: 'body', level: 9,
    bonus: { maxHp: 140, physDef: 22, magicDef: 14 }, sell: 120, buy: 0,
    description: 'Giáp ghép từ phiến đá lõi Thạch Khôi, nặng nhưng rất chắc.',
  },
  {
    id: 'head_moc_linh', name: 'Linh Diệp Quan', kind: 'equip', rarity: 'fine', stack: 1, slot: 'head', level: 5,
    bonus: { maxHp: 50, maxMp: 40, magicDef: 8 }, sell: 50, buy: 0,
    description: 'Mũ kết từ lá Mộc Linh, tỏa hương cỏ cây.',
  },
  {
    id: 'feet_phong_lang', name: 'Phong Lang Ngoa', kind: 'equip', rarity: 'fine', stack: 1, slot: 'feet', level: 3,
    bonus: { physDef: 4, evasion: 10 }, sell: 30, buy: 0,
    description: 'Ủng da sói, bước đi nhẹ như gió.',
  },
  // Thuốc
  {
    id: 'pot_hp_1', name: 'Hồi Xuân Đan', kind: 'consumable', rarity: 'common', stack: 20, sell: 2, buy: 10,
    use: { hp: 150, cooldownGroup: 'pot_hp', cooldown: 10 }, description: 'Hồi ngay 150 sinh lực.',
  },
  {
    id: 'pot_hp_2', name: 'Đại Hồi Xuân Đan', kind: 'consumable', rarity: 'fine', stack: 20, sell: 6, buy: 30,
    use: { hp: 450, cooldownGroup: 'pot_hp', cooldown: 10 }, description: 'Hồi ngay 450 sinh lực.',
  },
  {
    id: 'pot_mp_1', name: 'Tụ Linh Đan', kind: 'consumable', rarity: 'common', stack: 20, sell: 2, buy: 10,
    use: { mp: 80, cooldownGroup: 'pot_mp', cooldown: 10 }, description: 'Hồi ngay 80 linh lực.',
  },
  {
    id: 'pot_mp_2', name: 'Đại Tụ Linh Đan', kind: 'consumable', rarity: 'fine', stack: 20, sell: 6, buy: 30,
    use: { mp: 240, cooldownGroup: 'pot_mp', cooldown: 10 }, description: 'Hồi ngay 240 linh lực.',
  },
  {
    id: 'dan_vu_lo', name: 'Vũ Lộ Đan', kind: 'consumable', rarity: 'rare', stack: 20, sell: 10, buy: 0,
    use: { hp: 450, mp: 240, cooldownGroup: 'pot_hp', cooldown: 10 }, description: 'Hồi ngay 450 sinh lực và 240 linh lực. Chung hồi chiêu với đan sinh lực.',
  },
  // Nguyên liệu (bán lấy vàng; sau này dùng để chế tạo)
  { id: 'mat_da_tru', name: 'Da Dã Trư', kind: 'material', rarity: 'common', stack: 50, sell: 3, buy: 0, description: 'Da thô, thợ rèn sẽ mua.' },
  { id: 'mat_long_soi', name: 'Lông Sói', kind: 'material', rarity: 'common', stack: 50, sell: 5, buy: 0, description: 'Lông sói mềm, dùng lót áo.' },
  { id: 'mat_vu_lo', name: 'Vũ Lộ Thảo', kind: 'material', rarity: 'fine', stack: 50, sell: 8, buy: 0, description: 'Thảo ven đường tây và rừng trúc, chỉ nở khi trời mưa, tuyết hoặc sương. Sau thác Hồ An lúc nào cũng có một khóm.' },
  { id: 'mat_moc_dich', name: 'Mộc Linh Dịch', kind: 'material', rarity: 'common', stack: 50, sell: 7, buy: 0, description: 'Nhựa cây có linh khí nhạt.' },
  { id: 'mat_thach_phien', name: 'Thạch Phiến', kind: 'material', rarity: 'common', stack: 50, sell: 9, buy: 0, description: 'Mảnh đá vỡ từ thân Thạch Khôi.' },
  { id: 'mat_ngan_ti', name: 'Ngân Ti', kind: 'material', rarity: 'common', stack: 50, sell: 9, buy: 0, description: 'Tơ bạc của Ngân Ti Chu, mảnh mà dai. Thợ rèn mua lại.' },
  { id: 'mat_loi_lan', name: 'Lôi Lân', kind: 'material', rarity: 'common', stack: 50, sell: 11, buy: 0, description: 'Vảy Lôi Xà, chạm vào còn tê tay. Thợ rèn mua lại.' },
  { id: 'mat_hac_mao', name: 'Hắc Lang Mao', kind: 'material', rarity: 'common', stack: 50, sell: 10, buy: 0, description: 'Lông sói đen óng ánh.' },
  // Nguyên liệu luyện khí (Milestone 5)
  {
    id: 'mat_luyen_thach', name: 'Luyện Khí Thạch', kind: 'material', rarity: 'fine', stack: 50, sell: 8, buy: 0,
    description: 'Đá đã tôi qua lửa linh, dùng để cường hóa trang bị. Thợ rèn Hàn Thiết luyện được từ da thú và đá vụn.',
  },
  {
    id: 'mat_ho_phu', name: 'Hộ Mạch Phù', kind: 'material', rarity: 'rare', stack: 20, sell: 20, buy: 0,
    description: 'Bùa giữ mạch linh của trang bị. Cường hóa thất bại từ +5 trở lên sẽ không bị tụt cấp (mất bùa).',
  },
  // Vật phẩm nhiệm vụ (không bán được, chỉ rơi khi đang làm nhiệm vụ tương ứng)
  { id: 'q_thit_tru', name: 'Thịt Dã Trư', kind: 'quest', rarity: 'common', stack: 20, sell: 0, buy: 0, description: 'Bà Tô cần để nấu thuốc bổ.' },
  { id: 'q_moc_tinh', name: 'Mộc Linh Tinh', kind: 'quest', rarity: 'common', stack: 20, sell: 0, buy: 0, description: 'Hạt sáng xanh trong thân Mộc Linh.' },
  { id: 'q_hoa_tam', name: 'Hỏa Thạch Tâm', kind: 'quest', rarity: 'common', stack: 20, sell: 0, buy: 0, description: 'Lõi đá còn nóng của Thạch Khôi.' },
];

const chests: ItemDef[] = REALMS.map((r,i) => ({
  id:'daily_'+r.id, name:'Rương '+r.name, kind:'consumable', rarity:'rare', stack:20,
  buy:0, sell:0, use:{stones:i+1,cooldownGroup:'daily',cooldown:0},
  description:'Mở nhận '+(i+1)+' Luyện Khí Thạch.',
}));
const companions: ItemDef[] = [
  ...MOUNTS.map((m): ItemDef => ({
    id:'mount_'+m.id,name:'Yên '+m.name,kind:'consumable',rarity:m.rarity==='legendary'?'epic':m.rarity,
    stack:1,buy:0,sell:0,use:{mount:m.id,cooldownGroup:'mount',cooldown:0},
    description:'Mở khóa '+m.name+' · Tốc chạy +'+m.speedBonusPct+'% từ cấp 10.',
  })),
  ...SPIRIT_PETS.map((p): ItemDef => ({
    id:'pet_'+p.id,name:'Trứng '+p.name,kind:'consumable',rarity:'rare',stack:1,buy:0,sell:0,
    use:{pet:p.id,cooldownGroup:'pet',cooldown:0},description:'Nhận '+p.name+' · Đồng hành từ cấp 15.',
  })),
];
export const ITEMS: readonly ItemDef[] = [...buildEquipment(), ...SPECIAL, ...chests, ...companions];

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export function getItem(id: string): ItemDef | undefined {
  return byId.get(id);
}

/** Vũ khí bậc `tier` của môn phái. */
export function weaponFor(sectId: string, tier: number): string {
  return `w_${sectId}_${tier}`;
}

export const TIER_LEVELS = TIERS.map(t => t.level);
export const ITEM_TIERS = TIERS.length;
