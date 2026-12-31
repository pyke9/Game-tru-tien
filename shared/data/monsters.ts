import type { DamageType } from '../combat';
import type { TgShape } from '../telegraph';
import { NEW_BEASTS } from './newBeasts';

/** Quái vật và vùng xuất hiện. Chỉ số tính từ cấp nhân hệ số, để cân bằng bằng cách chỉnh hệ số. */

export type MonsterShape = 'boar' | 'wolf' | 'spirit' | 'golem' | 'serpent' | 'spider';

export interface MonsterSpecial {
  name: string;
  cooldown: number;
  radius: number;
  coef: number;
  shape?: TgShape;
  angle?: number;
  width?: number;
  windup?: number;
  /** Clip riêng cho đòn này; bỏ trống thì dùng `Charge` rồi `Attack`. */
  pose?: BossPose;
  /** Hướng vùng nguy hiểm so với hướng thân (radian): đòn đánh ra sau lưng là π. */
  turn?: number;
  /** Tâm vùng là chỗ mục tiêu đứng lúc bắt đầu báo đòn; bỏ trống là chỗ con quái. */
  at?: 'target';
  /** Mục tiêu trong khoảng này thì ra chiêu; bỏ trống thì lấy `radius`. */
  reach?: number;
  /** Đá, tường đứng giữa thì che được đòn. */
  blocked?: true;
  /** Trong lúc báo đòn thân bay tới đáp xuống tâm vùng. */
  dive?: true;
}
/** `Sweep` quét đuôi qua sườn trái của nó, `SweepR` qua sườn phải. */
export type BossPose = 'Slam' | 'Sweep' | 'SweepR' | 'Shift' | 'Web';

export interface MonsterDef {
  id: string;
  /** Hình bóng (tâm ma, vật triệu hồi) mượn dáng quái nhưng không mang hệ của nó. */
  noElement?: boolean;
  name: string;
  shape: MonsterShape;
  color: number;
  scale: number;
  /** Chủ động tấn công người chơi lại gần. */
  aggressive: boolean;
  damageType: DamageType;
  hpMul: number;
  atkMul: number;
  defMul: number;
  attackRange: number;
  /** Giây giữa hai đòn. */
  attackCooldown: number;
  moveSpeed: number;
  aggroRange: number;
  /** Đuổi quá xa điểm xuất hiện thì bỏ cuộc, quay về hồi đầy máu. */
  leashRange: number;
  /** Kinh nghiệm ở cấp 1; nhân theo cấp. */
  expBase: number;
  boss?: boolean;
  worldBoss?: boolean;
  special?: MonsterSpecial;
}

const STARTER_MONSTERS: readonly MonsterDef[] = [
  { id: 'da_tru', name: 'Dã Trư', shape: 'boar', color: 0x6b4a32, scale: 1, aggressive: false, damageType: 'physical', hpMul: 1, atkMul: 0.9, defMul: 1, attackRange: 2.2, attackCooldown: 2, moveSpeed: 5, aggroRange: 0, leashRange: 35, expBase: 30,
    special: { name: 'Dã Trư Xung Phong', shape: 'line', radius: 9, width: 2, cooldown: 8, windup: 1.2, coef: 1.3 } },
  { id: 'thanh_lang', name: 'Thanh Lang', shape: 'wolf', color: 0x5d7f8a, scale: 1, aggressive: true, damageType: 'physical', hpMul: 0.9, atkMul: 1, defMul: 0.9, attackRange: 2.2, attackCooldown: 1.8, moveSpeed: 6.5, aggroRange: 12, leashRange: 40, expBase: 34 },
  { id: 'moc_linh', name: 'Mộc Linh', shape: 'spirit', color: 0x7ed36b, scale: 1, aggressive: true, damageType: 'magic', hpMul: 0.8, atkMul: 1.1, defMul: 0.7, attackRange: 15, attackCooldown: 2.4, moveSpeed: 4.5, aggroRange: 14, leashRange: 40, expBase: 36 },
  { id: 'thach_khoi', name: 'Thạch Khôi', shape: 'golem', color: 0x8b8a84, scale: 1.3, aggressive: true, damageType: 'physical', hpMul: 1.25, atkMul: 1.15, defMul: 1.8, attackRange: 2.8, attackCooldown: 2.6, moveSpeed: 4, aggroRange: 10, leashRange: 40, expBase: 45 },
  { id: 'hac_lang', name: 'Hắc Lang', shape: 'wolf', color: 0x2a2a30, scale: 1.1, aggressive: true, damageType: 'physical', hpMul: 1, atkMul: 1.1, defMul: 1, attackRange: 2.3, attackCooldown: 1.6, moveSpeed: 7, aggroRange: 14, leashRange: 45, expBase: 38 },
  {
    id: 'hac_phong_vuong', name: 'Hắc Phong Lang Vương', shape: 'wolf', color: 0x1a1420, scale: 2.2, aggressive: true, damageType: 'physical',
    hpMul: 6, atkMul: 1.15, defMul: 1.5, attackRange: 3.5, attackCooldown: 2, moveSpeed: 7, aggroRange: 16, leashRange: 55, expBase: 300, boss: true,
    special: { name: 'Phong Lang Hống', cooldown: 10, radius: 9, coef: 1.4 },
  },
];

/** One hunting ground per encounter. Keep starter indices stable for snapshots. */
export interface HuntingGround extends SpawnZone {
  name: string;
  tier: 4 | 5 | 6 | 7;
  monster: MonsterDef;
  relic: string;
}

function ground(id: string, name: string, x: number, z: number, minLevel: number, maxLevel: number,
  monsterId: string, monsterName: string, shape: MonsterShape, color: number, relic: string,
  special?: string): HuntingGround {
  const base = STARTER_MONSTERS.find(m => m.shape === shape)!;
  const monster: MonsterDef = { ...base, id: monsterId, name: monsterName, color };
  if (special) {
    Object.assign(monster, {
      boss: true, scale: 2, aggressive: true, aggroRange: 16, leashRange: 50,
      hpMul: 6, atkMul: 1.45, defMul: 1.4, expBase: 240,
      special: { name: special, cooldown: 12, radius: 9, coef: 1.5 },
    });
  }
  return {
    id, name, x, z, minLevel, maxLevel, monsterId, monster, relic,
    tier: minLevel < 31 ? 4 : minLevel < 46 ? 5 : minLevel < 61 ? 6 : 7,
    radius: special ? 4 : 15, count: special ? 1 : 6, respawnSec: special ? 120 : 22,
  };
}

export const HUNTING_GROUNDS: readonly HuntingGround[] = [
  ground('suong_lam', 'Khe Sương Lam', -247, -179, 13, 15, 'suong_lang', 'Sương Lang', 'wolf', 0x82b8d4, 'Nanh Băng'),
  ground('hong_son', 'Đồi Hồng Sa', -270, -143, 16, 18, 'hong_tru', 'Hồng Sa Trư', 'boar', 0xb75c38, 'Da Hồng Sa'),
  ground('bac_dam', 'Đầm Bạc', 9, -295, 19, 21, 'ngan_linh', 'Ngân Linh', 'spirit', 0xc9eaff, 'Giọt Sương Bạc'),
  ground('loi_dinh', 'Đỉnh Lôi Âm', 93, -301, 22, 24, 'loi_khoi', 'Lôi Khôi', 'golem', 0x7764b5, 'Lôi Thạch'),
  ground('thien_hoa', 'Dốc Thiên Hỏa', 335, -277, 25, 27, 'viem_lang', 'Viêm Lang', 'wolf', 0xe35327, 'Tàn Lửa'),
  ground('xich_van', 'Ải Xích Vân', 278, -126, 28, 30, 'xich_vuong', 'Xích Giáp Vương', 'boar', 0x912628, 'Giáp Xích Vân', 'Chấn Sơn'),
  ground('bich_nham', 'Vách Bích Nham', 365, -11, 31, 33, 'ngoc_khoi', 'Ngọc Khôi', 'golem', 0x37b299, 'Mảnh Ngọc'),
  ground('hoa_mong', 'Rừng Hoa Mộng', 355, 174, 34, 36, 'diep_linh', 'Điệp Linh', 'spirit', 0xf294c8, 'Phấn Mộng'),
  ground('kim_sa', 'Bãi Kim Sa', 230, 330, 37, 39, 'kim_tru', 'Kim Mao Trư', 'boar', 0xd9a344, 'Lông Vàng'),
  ground('da_nguyet', 'Trảng Dạ Nguyệt', 169, 346, 40, 42, 'nguyet_lang', 'Nguyệt Lang', 'wolf', 0xb3a1ee, 'Nguyệt Nha'),
  ground('thien_kieu', 'Cầu Thiên Tinh', -11, 345, 43, 45, 'tinh_quan', 'Thiên Tinh Quân', 'spirit', 0x4265fd, 'Tinh Túy', 'Tinh Vũ'),
  ground('han_son', 'Núi Hàn Sương', -85, 355, 46, 48, 'bang_khoi', 'Băng Khôi', 'golem', 0x75d6ee, 'Băng Tủy'),
  ground('u_coc', 'U Minh Cốc', -248, 320, 49, 51, 'am_linh', 'Âm Linh', 'spirit', 0x9135cc, 'Hồn Châu'),
  ground('huyet_ai', 'Ải Huyết Ảnh', -367, 194, 52, 54, 'huyet_vuong', 'Huyết Lang Vương', 'wolf', 0x8b173e, 'Huyết Ấn', 'Huyết Nguyệt'),
  ground('van_phong', 'Đèo Vân Phong', -361, 57, 55, 57, 'van_lang', 'Vân Lang', 'wolf', 0xd6e4de, 'Phong Nha'),
  ground('vo_cuc', 'Đài Vô Cực', -397, -55, 58, 60, 'vo_cuc_vuong', 'Vô Cực Thạch Vương', 'golem', 0x544184, 'Tâm Vô Cực', 'Thiên Băng'),
  ground('tich_van', 'Bãi Tịch Vân', -332, -252, 61, 63, 'tich_lang', 'Tịch Lang', 'wolf', 0x3f6f9f, 'Vân Cốt'),
  ground('tan_tinh', 'Gò Tàn Tinh', -388, -300, 64, 66, 'tan_linh', 'Tàn Tinh Linh', 'spirit', 0x5ff0e0, 'Bụi Sao'),
  ground('co_moc', 'Rừng Cổ Mộc', -372, 324, 67, 69, 'co_tru', 'Cổ Mộc Trư', 'boar', 0x3d6b35, 'Vảy Gỗ'),
  ground('nhat_thuc', 'Đồng Nhật Thực', 372, 372, 70, 72, 'thuc_khoi', 'Thực Nhật Khôi', 'golem', 0xd8702a, 'Nhật Hạch'),
  ground('quy_khu', 'Vực Quy Khư', -364, -388, 73, 75, 'quy_khu_chu', 'Quy Khư Chủ', 'spirit', 0x2fa4c8, 'Mảnh Hư Không', 'Tịch Diệt Triều'),
];

/** Bầy sói đá ở Nham Ải và con đầu đàn; chiêu của con đầu đàn ở `rockKing.ts`. */
const ROCK_PACK: readonly MonsterDef[] = [
  { id: 'nham_lang', name: 'Nham Lang', shape: 'wolf', color: 0x8a7a5e, scale: 1.1, aggressive: true, damageType: 'physical', hpMul: 1.15, atkMul: 1.05, defMul: 1.45, attackRange: 2.4, attackCooldown: 2.1, moveSpeed: 5.6, aggroRange: 11, leashRange: 40, expBase: 42,
    special: { name: 'Húc Đá', shape: 'line', radius: 7, width: 2.4, cooldown: 8, windup: 1.1, coef: 1.25 } },
  { id: 'nham_giac_vuong', name: 'Nham Giác Vương', shape: 'wolf', color: 0x5a4a38, scale: 2, aggressive: true, damageType: 'physical', hpMul: 6, atkMul: 1.15, defMul: 1.6, attackRange: 3.4, attackCooldown: 2.2, moveSpeed: 6.2, aggroRange: 15, leashRange: 45, expBase: 300, boss: true },
];

/** Chiêu của Xà Vương ở `serpentKing.ts`. Lôi Xà (N6): đứng tầm mổ, ngóc đầu ra sau rồi mổ thẳng một đường dài hơn đòn thường. Chưa có nhiệm vụ nào đếm loài này. */
const SERPENTS: readonly MonsterDef[] = [
  { id: 'loi_xa', name: 'Lôi Xà', shape: 'serpent', color: 0x1f8a8c, scale: 1.25, aggressive: true, damageType: 'magic', hpMul: 0.95, atkMul: 1.1, defMul: 0.9, attackRange: 1.3, attackCooldown: 1.9, moveSpeed: 5.4, aggroRange: 10, leashRange: 35, expBase: 44,
    special: { name: 'Lôi Mổ', shape: 'line', radius: 3.2, width: 1.2, cooldown: 7, windup: 0.95, coef: 1.35, pose: 'Slam' } },
  { id: 'xa_vuong', name: 'Xà Vương', shape: 'serpent', color: 0x7a3c9e, scale: 2.4, aggressive: true, damageType: 'magic', hpMul: 6, atkMul: 1.2, defMul: 1.35, attackRange: 2.4, attackCooldown: 2.1, moveSpeed: 5.8, aggroRange: 14, leashRange: 45, expBase: 300, boss: true },
];

/** Họ tám chân: tơ phóng thẳng theo vệt đỏ, né ngang là thoát. */
const SPIDERS: readonly MonsterDef[] = [
  { id: 'ngan_ti_chu', name: 'Ngân Ti Chu', shape: 'spider', color: 0x3a4468, scale: 1.3, aggressive: true, damageType: 'physical', hpMul: 0.9, atkMul: 1, defMul: 0.95, attackRange: 1.9, attackCooldown: 1.8, moveSpeed: 5.2, aggroRange: 9, leashRange: 32, expBase: 40,
    special: { name: 'Ngân Ti Phóng', shape: 'line', radius: 7.5, width: 1.8, cooldown: 8, windup: 1.1, coef: 1.25, pose: 'Web' } },
];

function worldBoss(id: string, name: string, shape: MonsterShape, color: number, attack: string): MonsterDef {
  return {
    ...STARTER_MONSTERS.find(m => m.shape === shape)!, id, name, color, boss: true, worldBoss: true,
    aggressive: true, aggroRange: 14, leashRange: 40, scale: 2.8, hpMul: 35, atkMul: 1.55, defMul: 1.4, expBase: 0,
    special: { name: attack, cooldown: 12, radius: 10, coef: 1.6, windup: 1.5 },
  };
}

export const MONSTERS: readonly MonsterDef[] = [
  ...STARTER_MONSTERS, ...HUNTING_GROUNDS.map(g => g.monster),
  worldBoss('bach_nha', 'Bạch Nha Lang Hoàng', 'wolf', 0xe6f6ff, 'Băng Phong'),
  worldBoss('liet_diem', 'Liệt Diệm Thú', 'boar', 0xe37225, 'Hỏa Chấn'),
  worldBoss('ngan_ha', 'Ngân Hà Tinh Chủ', 'spirit', 0x8976ed, 'Tinh Lạc'),
  worldBoss('tran_thien', 'Trấn Thiên Cự Linh', 'golem', 0xc89349, 'Liệt Địa'),
  // Thêm loài mới ở cuối: gói trạng thái gửi thứ tự trong mảng này.
  ...ROCK_PACK,
  ...SERPENTS,
  ...SPIDERS,
  ...NEW_BEASTS,
];

const byId = new Map(MONSTERS.map((m) => [m.id, m]));
/** Chỉ xét việc tự chọn người đi ngang. Đánh trả và giao chiến theo nhiệm vụ dùng bảng thù địch. */
export const AUTO_AGGRO_LEVEL = 30;
export function attacksOnSight(def: MonsterDef, level: number): boolean {
  return def.aggressive && level >= AUTO_AGGRO_LEVEL;
}

export function getMonster(id: string): MonsterDef | undefined {
  return byId.get(id);
}
export function monsterIndex(id: string): number {
  return MONSTERS.findIndex((m) => m.id === id);
}

export interface MonsterStats {
  maxHp: number;
  physAtk: number;
  magicAtk: number;
  physDef: number;
  magicDef: number;
  accuracy: number;
  evasion: number;
  critChance: number;
  critDamage: number;
}

export function monsterStats(def: MonsterDef, level: number): MonsterStats {
  const atk = Math.round((6 + level * (def.boss ? 5 : 3.6)) * def.atkMul);
  const defense = Math.round((3 + level * 3) * def.defMul);
  return {
    maxHp: Math.round((60 + level * 40 + level * level * (def.boss ? 4 : 1.25)) * def.hpMul),
    physAtk: atk,
    magicAtk: atk,
    physDef: defense,
    magicDef: defense,
    accuracy: 10 + level * 2,
    evasion: Math.round(level * 1.5),
    critChance: def.boss ? 10 : 5,
    critDamage: 0,
  };
}

export function monsterExp(def: MonsterDef, level: number): number {
  return Math.round(def.expBase * Math.pow(level, def.boss ? 1.5 : 1.35));
}

export interface SpawnZone {
  id: string;
  monsterId: string;
  minLevel: number;
  maxLevel: number;
  x: number;
  z: number;
  radius: number;
  count: number;
  respawnSec: number;
}

/** Bãi thử, không có nhiệm vụ: không tính vào chặng lên cấp trong `shared/balance.ts`. */
export const TRIAL_ZONES: ReadonlySet<string> = new Set(['khe_loi_xa', 'o_xa_vuong', 'doc_ngan_ti']);

/** Tọa độ chọn bằng cách quét địa hình tìm vùng đất bằng; kiểm thử xác nhận đều nằm trên cạn. */
export const SPAWN_ZONES: readonly SpawnZone[] = [
  { id: 'rung_truc_dong', monsterId: 'da_tru', minLevel: 1, maxLevel: 3, x: -64, z: 64, radius: 20, count: 8, respawnSec: 15 },
  { id: 'doi_bac', monsterId: 'da_tru', minLevel: 1, maxLevel: 3, x: -28, z: 106, radius: 18, count: 6, respawnSec: 15 },
  { id: 'thao_nguyen_lang', monsterId: 'thanh_lang', minLevel: 3, maxLevel: 5, x: -130, z: 0, radius: 22, count: 8, respawnSec: 20 },
  { id: 'moc_linh_lam', monsterId: 'moc_linh', minLevel: 5, maxLevel: 7, x: -173, z: -100, radius: 22, count: 7, respawnSec: 20 },
  { id: 'thach_coc', monsterId: 'thach_khoi', minLevel: 8, maxLevel: 10, x: -222, z: 60, radius: 25, count: 7, respawnSec: 25 },
  { id: 'hac_phong_coc', monsterId: 'hac_lang', minLevel: 9, maxLevel: 11, x: -234, z: -135, radius: 20, count: 5, respawnSec: 25 },
  { id: 'lang_vuong', monsterId: 'hac_phong_vuong', minLevel: 12, maxLevel: 12, x: -234, z: -135, radius: 4, count: 1, respawnSec: 120 },
  { id: 'nham_ai', monsterId: 'nham_lang', minLevel: 10, maxLevel: 12, x: -278, z: 68, radius: 16, count: 5, respawnSec: 25 },
  { id: 'dai_nham_giac', monsterId: 'nham_giac_vuong', minLevel: 12, maxLevel: 12, x: -322, z: 72, radius: 3, count: 1, respawnSec: 120 },
  // Bãi thử N5: lối phụ phía bắc Nham Ải, không nằm trên đường nhiệm vụ nào.
  { id: 'khe_loi_xa', monsterId: 'loi_xa', minLevel: 11, maxLevel: 13, x: -282, z: 18, radius: 12, count: 4, respawnSec: 25 },
  // Ổ boss N8, bãi thử: đi thẳng về phía tây từ Khe Lôi Xà.
  { id: 'o_xa_vuong', monsterId: 'xa_vuong', minLevel: 13, maxLevel: 13, x: -318, z: 20, radius: 3, count: 1, respawnSec: 120 },
  // Bãi thử N9: sườn dốc giữa Thạch Cốc và Mộc Linh Lâm, cách đường mòn hơn 30 m.
  { id: 'doc_ngan_ti', monsterId: 'ngan_ti_chu', minLevel: 8, maxLevel: 10, x: -208, z: -8, radius: 10, count: 4, respawnSec: 25 },
  ...HUNTING_GROUNDS,
];
