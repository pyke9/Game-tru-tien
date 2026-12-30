import { FATES, getFate, type FateChoice, type FateDef, type FateOutcome } from './data/fates';
import type { ItemDef } from './data/items';
import { NPCS, getNpc } from './data/npcs';
import { TASTES, TOPICS, getTopic, type TopicDef } from './data/npcStory';
import { getQuest } from './data/quests';
import { countItem, type Bag } from './inventory';

/**
 * Nhân duyên: hảo cảm với NPC và kỳ ngộ dọc đường.
 * Mọi con số cân bằng của phần này nằm ở đây, dùng chung máy chủ, máy khách và kiểm thử.
 */

export const BOND = {
  max: 100,
  /** Mỗi nhiệm vụ trả cho NPC; tổng từ nhiệm vụ có trần để quà và trò chuyện vẫn đáng làm. */
  perQuest: 5,
  questCap: 30,
  /** Mỗi NPC nhận một món mỗi ngày (theo giờ làm mới nhiệm vụ ngày của máy chủ). */
  giftLiked: 6,
  giftPlain: 2,
  giftDisliked: -4,
  /** Từ mức này NPC chịu nói thẳng mình thích gì. */
  tasteKnownFrom: 1,
} as const;

export const BOND_LEVELS = [
  { name: 'Người lạ', from: 0 },
  { name: 'Quen mặt', from: 20 },
  { name: 'Thân thiết', from: 45 },
  { name: 'Tri kỷ', from: 75 },
] as const;

/** Ơn của tri kỷ. Mỗi lúc chỉ mang ơn một người, mỗi ngày đổi một lần. */
export const PERK = {
  /** Vân Hạc: tâm cảnh kiếm được từ việc làm (không tính thiền). */
  mindMul: 1.5,
  /** Hàn Thiết: vàng cường hóa. */
  enhanceGold: 0.8,
  /** Bà Tô: giá đan ở dược điếm. */
  shop: 0.8,
  /** Lý Tuần Sơn: vàng nhặt từ quái. */
  gold: 1.25,
  /** Thanh Y: mỗi mẻ đan có chừng này cơ hội dư một phần. */
  brew: 0.25,
  /** Tố Lam: điểm hảo cảm thêm khi tặng ai đó đúng món họ thích. */
  gift: 1,
} as const;

const pct = (v: number) => Math.round(Math.abs(v) * 100) + '%';
export const PERKS: Record<string, { name: string; text: string }> = {
  to_lam: { name: 'Bút ký tri âm', text: `Tặng ai đúng món họ thích được thêm ${PERK.gift} điểm hảo cảm.` },
  van_hac: { name: 'Khai tâm', text: `Tâm cảnh nhận từ nhiệm vụ, thủ lĩnh, kỳ ngộ tăng ${pct(PERK.mindMul - 1)}.` },
  han_thiet: { name: 'Lửa quen tay', text: `Cường hóa tốn ít hơn ${pct(1 - PERK.enhanceGold)} vàng.` },
  ba_to: { name: 'Khách nhà', text: `Đan ở dược điếm rẻ hơn ${pct(1 - PERK.shop)}.` },
  ly_tuan_son: { name: 'Quân lương', text: `Vàng rơi từ quái bạn hạ tăng ${pct(PERK.gold - 1)}.` },
  thanh_y: { name: 'Tay thuốc', text: `Mỗi mẻ đan luyện ở chỗ Thanh Y có ${pct(PERK.brew)} cơ hội được thêm một phần.` },
};

export const FATE = {
  /** Thời gian đi ngoài vùng an toàn trước lần gặp đầu tiên, rồi giữa hai lần (giây). */
  firstSec: 150,
  gapSec: [360, 660],
  perDay: 6,
  /** Chừng này giây không tới thì lỡ duyên; chuyện chính có thể gặp lại sau. */
  waitSec: 240,
  distance: [15, 28],
  range: 5,
  /** Hậu quả của một lựa chọn chỉ tới sau chừng này phút. */
  followUpMin: 15,
  weight: { followUp: 6, story: 3, again: 1 },
  /** Đứng yên lâu hơn thì không tính là đang đi. */
  idleSec: 20,
  fightSec: 120,
  fightLeash: 45,
  /** Quái kỳ ngộ mạnh hơn quái thường cùng cấp bao nhiêu (đo bằng server/balanceFate.ts). */
  foeHp: 2,
  foeAtk: 1.75,
  /** Một đơn vị vàng trong bảng kỳ ngộ, theo cấp người chơi. */
  gold: (level: number) => 10 * level,
} as const;

/** Phần nhân duyên lưu trong hồ sơ nhân vật. Hồ sơ cũ chưa có thì suy điểm từ nhiệm vụ đã trả. */
export interface Kin {
  /** Điểm ngoài nhiệm vụ (quà, trò chuyện, kỳ ngộ); có thể âm. */
  bond: Record<string, number>;
  /** Chuyện đã nói → câu đã chọn. */
  talks: Record<string, string>;
  /** `day` = mốc làm mới kế tiếp của máy chủ. */
  gifts: { day: number; to: string[] };
  pick?: string;
  pickDay?: number;
  fates: Record<string, { c: string; at: number }>;
  fateDay: { day: number; n: number };
}

export interface FateView {
  id: string;
  x: number;
  z: number;
  until: number;
  /** Đang đánh: id quái của riêng người chơi. */
  enemies?: number[];
}

export interface KinView extends Kin {
  today: number;
  fate?: FateView;
}

const isNpc = (id: string) => !!getNpc(id);
const own = (o: unknown): [string, unknown][] => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o) : []);
const whole = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);

/** Đọc dữ liệu lưu, bỏ những gì không còn trong game. */
export function readKin(raw?: unknown): Kin {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Kin>;
  const k: Kin = { bond: {}, talks: {}, gifts: { day: 0, to: [] }, fates: {}, fateDay: { day: 0, n: 0 } };
  for (const [id, v] of own(r.bond)) if (isNpc(id) && typeof v === 'number' && Number.isFinite(v)) k.bond[id] = Math.round(Math.max(-BOND.max, Math.min(BOND.max, v)));
  for (const [id, c] of own(r.talks)) if (getTopic(id)?.choices.some((x) => x.id === c)) k.talks[id] = c as string;
  if (Array.isArray(r.gifts?.to)) k.gifts = { day: whole(r.gifts!.day), to: [...new Set(r.gifts!.to.filter((id) => typeof id === 'string' && isNpc(id)))] };
  if (typeof r.pick === 'string' && isNpc(r.pick)) k.pick = r.pick;
  if (whole(r.pickDay)) k.pickDay = r.pickDay;
  for (const [id, v] of own(r.fates)) {
    const f = v as { c?: unknown; at?: unknown } | null;
    const def = getFate(id);
    if (def && !def.again && typeof f?.c === 'string' && (f.c === LOST || def.choices.some((c) => c.id === f.c))) k.fates[id] = { c: f.c, at: whole(f.at) };
  }
  if (r.fateDay) k.fateDay = { day: whole(r.fateDay.day), n: whole(r.fateDay.n) };
  return k;
}

/** Kết cục ghi lại khi thua trận trong kỳ ngộ. */
export const LOST = 'thua';

export function questBond(done: readonly string[], npc: string): number {
  return Math.min(BOND.questCap, done.filter((id) => getQuest(id)?.turnIn === npc).length * BOND.perQuest);
}

export function bondOf(k: Kin | undefined, done: readonly string[], npc: string): number {
  return Math.max(0, Math.min(BOND.max, questBond(done, npc) + (k?.bond[npc] ?? 0)));
}

/** Cộng điểm, giữ tổng trong 0..100 để điểm thừa hoặc nợ không dồn lại. Trả về mức thay đổi thật. */
export function addBond(k: Kin, done: readonly string[], npc: string, n: number): number {
  const before = bondOf(k, done, npc);
  const after = Math.max(0, Math.min(BOND.max, before + n));
  k.bond[npc] = after - questBond(done, npc);
  return after - before;
}

export const bondLevel = (points: number): number => BOND_LEVELS.filter((l) => points >= l.from).length - 1;

/** Người đang được mang ơn, chỉ có hiệu lực khi vẫn còn là tri kỷ. */
export function activePerk(k: Kin | undefined, done: readonly string[]): string | null {
  return k?.pick && bondLevel(bondOf(k, done, k.pick)) >= 3 ? k.pick : null;
}

export type GiftTaste = 'liked' | 'plain' | 'disliked';
/** Khẩu vị với một món; null nếu NPC không nhận (đồ hiếm, đồ nhiệm vụ, trang bị, thú, rương). */
export function giftTaste(npc: string, item: ItemDef | undefined, perk?: string | null): { taste: GiftTaste; n: number; points: number } | null {
  const t = TASTES[npc];
  if (!t || !item) return null;
  const liked = t.likes.find((l) => l.id === item.id);
  if (liked) return { taste: 'liked', n: liked.n, points: BOND.giftLiked + (perk === 'to_lam' ? PERK.gift : 0) };
  if (t.dislikes.includes(item.id)) return { taste: 'disliked', n: 1, points: BOND.giftDisliked };
  // Đồ hiếm không nhận làm quà xã giao, tránh lỡ tay mất đan phá cảnh.
  const givable = (item.rarity === 'common' || item.rarity === 'fine') && (item.kind === 'material' || !!(item.use && (item.use.hp || item.use.mp)));
  return givable ? { taste: 'plain', n: 1, points: BOND.giftPlain } : null;
}

/** Giá một món ở tiệm của `npc`, đã tính ơn tri kỷ. */
export function shopPrice(npc: string, item: ItemDef, perk: string | null): number {
  return npc === 'ba_to' && perk === 'ba_to' ? Math.ceil(item.buy * PERK.shop) : item.buy;
}

/** Lý do chưa nói được chuyện này, null nếu nói được (hoặc đã nói rồi), undefined nếu không nên nhắc tới. */
export function topicLock(t: TopicDef, k: Kin, done: readonly string[]): string | null | undefined {
  if (k.talks[t.id]) return null;
  if (t.fate && !t.fate.choices.includes(k.fates[t.fate.id]?.c ?? '')) return undefined;
  if (bondLevel(bondOf(k, done, t.npc)) < (t.level ?? 0)) return `Cần hảo cảm ${BOND_LEVELS[t.level!].name}`;
  if (t.quest && !done.includes(t.quest)) return `Cần xong nhiệm vụ «${getQuest(t.quest)!.name}»`;
  return null;
}

/** Những kỳ ngộ có thể gặp lúc này, kèm trọng số. */
export function fatePool(k: Kin, level: number, now: number): { def: FateDef; weight: number }[] {
  const out: { def: FateDef; weight: number }[] = [];
  for (const def of FATES) {
    if (level < def.level || k.fates[def.id]) continue;
    if (def.after) {
      const past = k.fates[def.after.id];
      if (!past || !def.after.choices.includes(past.c) || now - past.at < FATE.followUpMin * 60_000) continue;
    }
    out.push({ def, weight: def.again ? FATE.weight.again : def.after ? FATE.weight.followUp : FATE.weight.story });
  }
  return out;
}

/** Cái giá và rủi ro thấy trước của một lựa chọn. */
export function choiceNotes(c: FateChoice, level: number, gold: number, bag: Bag, itemName: (id: string) => string): { notes: string[]; missing: boolean } {
  const notes: string[] = [];
  const cost = (c.cost?.gold ?? 0) * FATE.gold(level);
  const item = c.cost?.item;
  const have = item ? countItem(bag, item.id) : 0;
  if (cost) notes.push(`Tốn ${cost.toLocaleString('vi-VN')} vàng`);
  if (item) notes.push(`Tốn ${item.n} ${itemName(item.id)} (có ${have})`);
  if (c.odds !== undefined) notes.push(`Thành ${Math.round(c.odds * 100)}%`);
  if (c.fight) notes.push(`Phải đánh: ${c.fight.name}${c.fight.n > 1 ? ` ×${c.fight.n}` : ''}`);
  return { notes, missing: gold < cost || (!!item && have < item.n) };
}

/** Thay đổi nhìn thấy được của một kết cục, để báo lại cho người chơi. */
export function outcomeGains(o: FateOutcome, level: number, itemName: (id: string) => string): string[] {
  const sign = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
  const out: string[] = [];
  if (o.gold) out.push(`${sign(o.gold * FATE.gold(level))} vàng`);
  for (const i of o.items ?? []) out.push(`${itemName(i.id)} ×${i.n}`);
  return out;
}

export function validateKin(hasItem: (id: string) => boolean): string[] {
  const errors: string[] = [];
  const bonds = (from: string, b?: Record<string, number>) => {
    for (const id of Object.keys(b ?? {})) if (!isNpc(id)) errors.push(`${from}: không có NPC ${id}`);
  };
  const item = (from: string, id: string) => { if (!hasItem(id)) errors.push(`${from}: không có vật phẩm ${id}`); };
  for (const n of NPCS) {
    if (!TASTES[n.id]) errors.push(`${n.id}: thiếu tính cách`);
    if (!PERKS[n.id]) errors.push(`${n.id}: thiếu ơn tri kỷ`);
  }
  for (const [npc, t] of Object.entries(TASTES)) for (const id of [...t.likes.map((l) => l.id), ...t.dislikes]) item(npc, id);
  const ids = new Set<string>();
  for (const t of TOPICS) {
    if (ids.has(t.id)) errors.push(`${t.id}: trùng mã`);
    ids.add(t.id);
    if (!isNpc(t.npc)) errors.push(`${t.id}: không có NPC ${t.npc}`);
    if (t.quest && !getQuest(t.quest)) errors.push(`${t.id}: không có nhiệm vụ ${t.quest}`);
    if (t.choices.length < 2) errors.push(`${t.id}: cần ít nhất hai lựa chọn`);
    for (const c of t.choices) bonds(t.id, c.bond);
    if (t.fate) for (const c of t.fate.choices) if (!hasChoice(t.fate.id, c)) errors.push(`${t.id}: không có kết cục ${t.fate.id}.${c}`);
  }
  for (const f of FATES) {
    if (ids.has(f.id)) errors.push(`${f.id}: trùng mã`);
    ids.add(f.id);
    if (f.choices.length < 2) errors.push(`${f.id}: cần ít nhất hai lựa chọn`);
    if (f.after) for (const c of f.after.choices) if (!hasChoice(f.after.id, c)) errors.push(`${f.id}: không có kết cục ${f.after.id}.${c}`);
    for (const c of f.choices) {
      if (c.cost?.item) item(f.id, c.cost.item.id);
      if ((c.odds !== undefined || c.fight) && !c.lose) errors.push(`${f.id}.${c.id}: thiếu kết cục thua`);
      for (const o of [c.out, c.lose]) {
        bonds(f.id, o?.bond);
        for (const i of o?.items ?? []) item(f.id, i.id);
      }
    }
  }
  return errors;
}
const hasChoice = (fate: string, c: string) => c === LOST || !!getFate(fate)?.choices.some((x) => x.id === c);
