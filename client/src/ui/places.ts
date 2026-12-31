import { ALTAR } from '../../../shared/world/altar';
import { CAVE_ARCH, LANDING } from '../../../shared/world/buildings';
import { episodes } from '../../../shared/journey';
import { getMonster, HUNTING_GROUNDS, SPAWN_ZONES, type SpawnZone } from '../../../shared/data/monsters';
import { newZones } from '../entities/jadeMode';
import type { Glyph } from './icons';

/** Tên, biểu tượng và chỗ đứng của từng nơi: bản đồ, dòng tọa độ và mô tả nhiệm vụ đều đọc từ đây. */
export interface Place {
  id: string;
  name: string;
  icon: Glyph;
  x: number;
  z: number;
  /** Đứng trong bán kính này thì dòng tọa độ ghi tên nơi này. */
  radius: number;
  /** Thứ thấy được ngoài cảnh để nhận ra nơi này. */
  sign: string;
  levels?: [number, number];
}

/** Mọi bãi đang mở, kể cả bãi loài mới ở bản dev và LAN. */
export const ZONES: readonly SpawnZone[] = [...SPAWN_ZONES, ...newZones()];
const zone = (id: string) => ZONES.find((z) => z.id === id)!;
const cave = episodes.seal[2];

const near: Place[] = [
  { id: 'quang_truong', name: 'Quảng trường', icon: 'village', x: 0, z: 0, radius: 26, sign: 'Sân lát đá, quanh sân là lò rèn và dược điếm.' },
  { id: 'cong_tay', name: 'Cổng tây', icon: 'gate', x: -30, z: 0, radius: 9, sign: 'Cổng cột đỏ ở lối ra phía tây quảng trường.' },
  { id: 'cong_lau', name: 'Lối rẽ cửa động', icon: 'gate', x: CAVE_ARCH.x, z: CAVE_ARCH.z, radius: 10, sign: 'Cổng lầu mái ngói, trước cổng có cột đèn lụa đỏ.' },
  { id: 'cua_dong', name: 'Cửa động', icon: 'cave', x: cave.x, z: cave.z, radius: 14, sign: 'Hai trụ ngọc đứng hai bên cửa.' },
  { id: 'loi_dai', name: 'Lôi đài', icon: 'altar', x: ALTAR.x, z: ALTAR.z, radius: 22, sign: 'Đài tròn có tám trụ đá, nơi đột phá.' },
  { id: 'dai_dap', name: 'Đài đáp', icon: 'pavilion', x: LANDING.x, z: LANDING.z, radius: 16, sign: 'Đài cao có lan can và mái ngói. Đốm linh khí xanh dẫn tới đây.' },
];
const STARTER: Record<string, [string, string]> = {
  rung_truc_dong: ['Rừng Trúc', 'Rừng trúc rậm phía tây nam quảng trường.'],
  doi_bac: ['Đồi Cỏ', 'Dải đồi thoải phía nam, sau rừng trúc.'],
  thao_nguyen_lang: ['Thảo Nguyên', 'Đồng cỏ rộng cuối con đường phía tây.'],
  moc_linh_lam: ['Rừng Mộc Linh', 'Rừng phía tây bắc, có đốm sáng xanh.'],
  thach_coc: ['Thạch Cốc', 'Thung lũng đá phía tây xa.'],
  nham_ai: ['Nham Ải', 'Sườn đá phía tây Thạch Cốc, bầy sói đá đi lại.'],
  dai_nham_giac: ['Bãi Nham Giác', 'Bãi đất phẳng cuối Nham Ải, có con sói bốn sừng canh giữ.'],
  o_xa_vuong: ['Ổ Xà Vương', 'Bãi đất cháy phía tây, con rắn đội sừng vàng cuộn mình canh giữ.'],
  doc_ngan_ti: ['Dốc Ngân Ti', 'Sườn dốc giữa Thạch Cốc và Mộc Linh Lâm, nhện bạc giăng tơ giữa các gốc cây.'],
  khe_loi_xa: ['Khe Lôi Xà', 'Lối phụ phía tây, chếch trên Nham Ải, rắn sét nằm phơi mình.'],
  hac_phong_coc: ['Hắc Phong Cốc', 'Khe núi tối phía tây bắc, hang ổ của Lang Vương.'],
};
/** Bãi của loài mới. */
export const NEW_PLACES: Record<string, [string, string]> = {
  bia_co_moc: ['Bìa Cổ Mộc', 'Khoảng trống rìa rừng già, có tảng đá in vết vuốt.'],
  ben_nhan_ngac: ['Bến Nhãn Ngạc', 'Bờ thoải phía tây Đầm Bạc, cá sấu gai lửa nằm phơi mình.'],
  vach_tuyet_ung: ['Vách Tuyết Ưng', 'Sườn thoáng phía nam Đèo Vân Phong, bóng chim lớn lượn trên cỏ.'],
  doi_tuyet_ho: ['Đồi Tuyết Hồ', 'Đồi thoải dưới chân Núi Hàn Sương, cáo trắng bờm xanh nằm nghỉ.'],
  dai_bang_long: ['Bãi Băng Long', 'Bãi phẳng phía đông nam, con rồng xanh xòe cánh pha lê.'],
  bai_bach_ho: ['Bãi Bạch Hổ', 'Bãi trống phía đông Ải Huyết Ảnh, hổ trắng sừng ngọc đi tuần.'],
  san_kinh_anh: ['Sân Kính Ảnh', 'Bãi cỏ gần Cầu Thiên Tinh, có tấm gương lơ lửng.'],
};

export const PLACES: readonly Place[] = [
  ...near,
  ...[...Object.entries(STARTER), ...newZones().map((z) => [z.id, NEW_PLACES[z.id]] as const)].map(([id, [name, sign]]): Place => {
    const z = zone(id);
    return { id, name, icon: getMonster(z.monsterId)?.boss ? 'horns' : 'fang', x: z.x, z: z.z, radius: Math.max(14, z.radius + 6), sign, levels: [z.minLevel, z.maxLevel] };
  }),
  ...HUNTING_GROUNDS.map((g): Place => ({
    id: g.id, name: g.name, icon: g.monster.boss ? 'horns' : 'fang', x: g.x, z: g.z, radius: Math.max(18, g.radius + 6),
    sign: `${g.monster.boss ? 'Thủ lĩnh' : 'Bãi săn'}: ${g.monster.name}.`, levels: [g.minLevel, g.maxLevel],
  })),
];

/** Nơi đang đứng; chồng nhau thì lấy nơi có tâm gần hơn so với bán kính. */
export function placeAt(x: number, z: number): Place | null {
  let best: Place | null = null;
  let score = 1;
  for (const p of PLACES) {
    const s = Math.hypot(p.x - x, p.z - z) / p.radius;
    if (s < score) [best, score] = [p, s];
  }
  return best;
}

const WINDS = ['bắc', 'đông bắc', 'đông', 'đông nam', 'nam', 'tây nam', 'tây', 'tây bắc'];
/** Hướng từ `a` tới `b`; trục -z là bắc, đúng với lời NPC và bản đồ. */
export function windOf(a: { x: number; z: number }, b: { x: number; z: number }): string {
  return WINDS[Math.round((Math.atan2(b.x - a.x, a.z - b.z) / Math.PI) * 4 + 8) % 8];
}
