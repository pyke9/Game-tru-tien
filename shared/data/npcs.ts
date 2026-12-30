import { ITEMS } from './items';

/** NPC đứng cố định quanh quảng trường (trong vùng an toàn). */

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  /** Màu áo và màu viền (hex). */
  robe: number;
  trim: number;
  greeting: string;
  /** Danh sách vật phẩm bán, nếu là chủ tiệm. */
  shop?: string[];
  /** Có lò rèn: cường hóa trang bị. (Chế tạo: xem RECIPES theo id NPC.) */
  forge?: boolean;
}

/** Khoảng cách tối đa để nói chuyện, mua bán, nhận/trả nhiệm vụ. */
export const NPC_INTERACT_RANGE = 6;

const equipShop = ITEMS.filter((i) => i.kind === 'equip' && i.buy > 0 && (i.level ?? 1) <= 6).map((i) => i.id);

export const NPCS: readonly NpcDef[] = [
  {
    id: 'van_hac',
    name: 'Vân Hạc',
    title: 'Trưởng lão tiếp dẫn',
    x: 0,
    z: -14,
    robe: 0xe9e4d4,
    trim: 0xd8aa56,
    greeting: 'Sơn môn mở cửa đón người có lòng cầu đạo. Con đường tu tiên dài lắm, cứ từng bước mà đi.',
  },
  {
    id: 'han_thiet',
    name: 'Hàn Thiết',
    title: 'Thợ rèn',
    x: 15,
    z: 6,
    robe: 0x5a4636,
    trim: 0xc27a35,
    greeting: 'Binh khí tốt cứu mạng người. Cần gì cứ xem, đồ cũ không dùng thì bán lại cho ta. Muốn rèn thêm thì mang đá luyện khí tới.',
    shop: equipShop,
    forge: true,
  },
  {
    id: 'ba_to',
    name: 'Bà Tô',
    title: 'Chủ dược điếm',
    x: 13,
    z: -9,
    robe: 0x7a5a8c,
    trim: 0xe8c86b,
    greeting: 'Đan dược của lão thân luyện từ thảo mộc trên núi, uống vào là khỏe ngay.',
    shop: ['pot_hp_1', 'pot_mp_1', 'pot_hp_2', 'pot_mp_2'],
  },
  {
    id: 'ly_tuan_son',
    name: 'Lý Tuần Sơn',
    title: 'Đội trưởng tuần sơn',
    x: -21,
    z: 7,
    robe: 0x4a5e3a,
    trim: 0xb8a06b,
    greeting: 'Phía tây cổng núi dạo này không yên. Đệ tử mới ra ngoài nhớ cẩn thận.',
  },
  {
    id: 'thanh_y',
    name: 'Thanh Y',
    title: 'Thảo dược sư',
    x: -5,
    z: 17,
    robe: 0xe77e32,
    trim: 0xffebcb,
    greeting: 'Cỏ cây trong núi đều có linh tính. Ngươi có ngửi thấy mùi gió từ rừng Mộc Linh không?',
  },
  {
    id: 'to_lam', name: 'Tố Lam', title: 'Họa sư địa đồ',
    x: -12, z: -9, robe: 0x344678, trim: 0xf4c978,
    greeting: 'Đừng giẫm lên góc giấy ấy! Ta vừa vẽ xong con đường phía tây. Ngươi có nhận ra khúc quanh này không?',
  },
];

const byId = new Map(NPCS.map((n) => [n.id, n]));
export function getNpc(id: string): NpcDef | undefined {
  return byId.get(id);
}

/** NPC quay mặt vào giữa quảng trường. */
export function npcYaw(n: NpcDef): number {
  return Math.atan2(-n.x, -n.z);
}
