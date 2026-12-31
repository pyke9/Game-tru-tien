import type { Point } from './expeditions';

/**
 * Việc ngoài thực địa: dẫn sét, giải ảo, dò linh mạch, hái thảo theo thời tiết, người cũ gặp lại và chuyến hộ tống.
 * Mọi vị trí và con số cân bằng của phần này nằm ở đây; máy chủ quyết định kết quả, máy khách chỉ vẽ.
 */

export type FieldSite = 'loi_dinh' | 'hoa_mong';

/** Dẫn sét: sét nhắm chỗ người đứng; đứng cạnh cột rồi rời vòng để sét đánh vào cột. */
export const LEAD = {
  /** Sét rơi trong tầm này quanh cột thì cột nhận. */
  reach: 4.5, radius: 2.6, windup: 1.7, gap: 0.9, strikes: 2, seconds: 45, leave: 14,
  /** Phần sinh lực tối đa mất khi trúng; không bao giờ kết liễu. */
  burn: 0.14,
} as const;

/** Giải ảo: bốn bông, một bông thật. Chọn sai thì ảo ảnh đổi chỗ và đánh trả. */
export const ILLUSION = { flowers: 4, ring: 3.4, touch: 1.7, rounds: 2, seconds: 90, burn: 0.1, pause: 2, leave: 14 } as const;
export const TELLS = [
  'Bông thật có đúng năm cánh.',
  'Bông thật đứng yên khi các bông khác chao đảo.',
  'Bông thật có bóng dưới gốc.',
] as const;

/** Linh thức: mở khi bước vào Trúc Cơ. */
export const SENSE = {
  level: 16, reach: 3.5, period: 2.4, window: 0.8, late: 0.25, hits: 3,
  burnMp: 0.25, pause: 6, heal: 0.04, mend: 4, travelCooldown: 60,
} as const;

export const HERB = { item: 'mat_vu_lo', wet: 2, always: 1 } as const;

/** Người được cứu và đội giữ cổng trả ơn một lần trong trận Lang Vương. */
export const AID = {
  boss: 'hac_phong_vuong', range: 45, healBelow: 0.35, heal: 0.4, volleyBelow: 0.4,
  gifts: { rescue: { id: 'pot_hp_2', n: 3 }, gate: { id: 'pot_mp_2', n: 3 } },
} as const;

/** Khống chế làm lộ sơ hở; đồng đội đánh vào thì thanh phá thế đầy nhanh hơn. */
export const OPENING = { seconds: 6, cooldown: 10, allyHits: 2, ally: 25, self: 10 } as const;

export const ESCORT = {
  min: 2, max: 5, seconds: 240, speed: 2.4, hp: 100, near: 12, lamp: 4, touch: 4,
  /** Máu xe mất mỗi giây cho mỗi con quái còn đứng cạnh xe. */
  bite: 1.5, repair: 30, heal: 0.2, wolves: 2, absent: 60,
  route: [[-44, 1], [-70, 4], [-92, 2.5], [-99, -14], [-104.5, -29]] as Point[],
  /** Tới mốc này thì có phục kích; tới mốc gãy trục thì phải cứu viện. */
  ambush: [1, 3], broken: 2,
};

export type NodeKind = 'rod' | 'lamp' | 'vein' | 'herb' | 'friend' | 'beacon' | 'cart';
export interface FieldNode { id: string; kind: NodeKind; at: Point; site?: FieldSite; index?: number }

const spots = (kind: NodeKind, site: FieldSite, pts: Point[]): FieldNode[] =>
  pts.map((at, index) => ({ id: `${site}_${index}`, kind, at, site, index }));

export const FIELD_NODES: readonly FieldNode[] = [
  ...spots('rod', 'loi_dinh', [[101, -301], [88, -295], [89, -308]]),
  ...spots('lamp', 'hoa_mong', [[368, 174], [347, 174], [360, 168]]),
  { id: 'mach_cua_dong', kind: 'vein', at: [-119, -32] },
  { id: 'mach_thach_coc', kind: 'vein', at: [-198, 73] },
  { id: 'thao_duong_tay', kind: 'herb', at: [-163, -23] },
  { id: 'thao_rung_truc', kind: 'herb', at: [-56, 53] },
  { id: 'thao_sau_thac', kind: 'herb', at: [-154, 173] },
  { id: 'nguoi_cu', kind: 'friend', at: [-207, -89] },
];
/** Khóm sau thác ẩm quanh năm: đường thay thế khi lỡ mưa, mỗi ngày hái một lần. */
export const ALWAYS_HERB = 'thao_sau_thac';
const byId = new Map(FIELD_NODES.map((n) => [n.id, n]));
export const fieldNode = (id: string) => byId.get(id);
export const VEINS = FIELD_NODES.filter((n) => n.kind === 'vein');
export const VEIN_NAMES: Record<string, string> = { mach_cua_dong: 'Mạch Cửa Động', mach_thach_coc: 'Mạch Thạch Cốc' };

/** Số việc đã xong trong mặt nạ bit của mục tiêu thực địa. */
export function doneCount(mask: number): number {
  let n = 0;
  for (let m = mask; m > 0; m >>= 1) n += m & 1;
  return n;
}

export interface FieldSave {
  /** Linh mạch đã khai. */
  veins: string[];
  /** Khóm thảo → dấu đợt mưa hoặc ngày đã hái. */
  herbs: Record<string, number>;
  aid?: { from: 'rescue' | 'gate'; left: boolean };
}

export function readField(raw?: Partial<FieldSave>): FieldSave {
  const herbs: Record<string, number> = {};
  for (const n of FIELD_NODES) {
    const v = n.kind === 'herb' ? raw?.herbs?.[n.id] : undefined;
    if (typeof v === 'number' && Number.isFinite(v)) herbs[n.id] = v;
  }
  const from = raw?.aid?.from;
  return {
    veins: VEINS.map((v) => v.id).filter((id) => Array.isArray(raw?.veins) && raw.veins.includes(id)),
    herbs,
    ...(from === 'rescue' || from === 'gate' ? { aid: { from, left: raw!.aid!.left === true } } : {}),
  };
}

/** idle: làm được. done: đã xong. locked: thấy nhưng chưa đủ điều kiện. */
export interface NodeView { id: string; kind: NodeKind; at: Point; state: 'idle' | 'done' | 'locked'; prompt: string; reach: number; who?: 'rescue' | 'gate' }
export interface FlowerView { at: Point; petals: number; still: boolean; shade: boolean }
export interface FieldRunView {
  id: string;
  kind: 'rod' | 'lamp' | 'vein';
  /** Tick hết giờ. */
  until: number;
  step: number;
  of: number;
  hint: string;
  bolt?: { at: Point; hit: number };
  flowers?: FlowerView[];
  /** Tick bắt đầu nhịp mạch đầu tiên. */
  pulse?: number;
}
export interface CartView { at: Point; yaw: number; hp: number; moving: boolean; broken: boolean; lamps: boolean[]; next: number; seconds: number; wolves: number; crew: { name: string; scout: number; guard: number; rescue: number; here: boolean }[] }
export interface FieldView { nodes: NodeView[]; run?: FieldRunView; cart?: CartView; aid?: FieldSave['aid']; wet: boolean }

/** Cách tránh từng đòn, để báo khi người chơi gục vì đòn đó. */
export const COUNTERS: Record<string, string> = {
  'Săn Mồi': 'Né ngang khỏi vệt đỏ, dụ nó đâm vào đá phía đông hoặc tây bãi, hoặc đánh dồn để phá thế.',
  'Hắc Phong Tuyệt Sát': 'Núp sau tảng đá phía đông hoặc tây bãi, hoặc đánh dồn để phá thế.',
  'Phong Lang Hống': 'Chạy ra khỏi vòng đỏ, hoặc đánh dồn để phá thế.',
  'Vồ': 'Né ngang khỏi vệt đỏ.',
  'Dã Trư Xung Phong': 'Thấy nó cúi đầu cào đất thì né ngang khỏi vệt đỏ.',
  'Húc Đá': 'Thấy nó cào đất thì né ngang khỏi vệt đỏ.',
  'Húc Vách': 'Thấy nó ép ngực xuống đất, dựng đuôi thì né ngang khỏi vệt đỏ.',
  'Giậm Sườn': 'Thấy nó dựng hai chân trước thì vòng ra sau lưng.',
  'Quật Chùy': 'Thấy nó quay lưng, giơ chùy đuôi thì chạy vòng lên phía đầu.',
  'Ngân Ti Phóng': 'Thấy nó dựng bụng lên nhắm thì bước ngang khỏi vệt đỏ.',
  'Lôi Mổ': 'Thấy nó ngửa cổ ra sau thì né ngang khỏi vệt đỏ.',
  'Vương Mổ': 'Thấy nó ngửa cổ há miệng thì né ngang khỏi vệt đỏ.',
  'Quét Đuôi': 'Thấy đuôi rụt về bên nào thì chạy sang bên đó, hoặc lùi ra khỏi vùng đỏ.',
  'Quét Nghịch': 'Nó quét từ bên kia: vẫn chạy sang bên đuôi vừa rụt về.',
  'Thoát Xác': 'Thấy nó gục đầu rùng mình thì chạy ra khỏi vòng đỏ.',
  'Cự Chưởng': 'Thấy nó vặn người giơ vuốt thì chạy vòng sang bên, hoặc đứng sau tảng đá.',
  'Ngạc Lao': 'Thấy nó rụt mình, há miệng thì né ngang khỏi vệt đỏ.',
  'Ưng Kích': 'Thấy vòng đỏ hiện dưới chân thì chạy ra. Nó đáp xuống đó, xông vào mà đánh.',
  'Hàn Vĩ': 'Thấy nó ngẩng đầu, dựng đuôi thì vòng sang bên hoặc lùi ra xa.',
  'Băng Tức': 'Thấy nó rụt cổ, ưỡn cánh thì chạy vòng sang bên sườn.',
  'Băng Lao': 'Vòng băng luôn hở một phía. Chạy ra lối không có màu đỏ.',
  'Hàn Dực': 'Thấy nó khép cánh che đầu thì chạy ra khỏi vòng đỏ.',
  'Hổ Vồ': 'Nó khóa hướng lúc hạ mình. Né ngang khỏi vệt đỏ.',
  'Song Chưởng': 'Thấy nó dựng hai chân trước thì vòng ra sau lưng.',
  'Hổ Khiếu': 'Thấy nó gục đầu lấy hơi thì chạy ra khỏi vòng đỏ.',
  'Kính Quang': 'Thấy gương bay ra trước mặt thì né ngang khỏi vệt đỏ.',
  'Toái Kính': 'Thấy nó nhún xuống thì chạy ra khỏi vòng đỏ.',
  'Phân Ảnh': 'Chạy ra khỏi vòng đỏ. Con thật có vầng gương sáng dưới chân.',
  'Nứt Giáp': 'Thấy nó cuộn tròn, giấu đầu thì chạy ra khỏi vòng đỏ.',
};
