import { MIND, breakthroughAt, isCapped, isReady, type Cultivation } from './breakthrough';
import { getItem, TIER_LEVELS } from './data/items';
import { dailyById, DAILY_MIN_LEVEL, type DailyState } from './data/dailyQuests';
import { NPCS } from './data/npcs';
import { QUESTS, objectiveProgress, objectiveTarget, questAvailability, type QuestLog } from './data/quests';
import { countItem, type Bag } from './inventory';
import { BOND_LEVELS, bondLevel, bondOf, type Kin } from './kin';
import { MAX_LEVEL, REALMS, expToNext, realmForLevel } from './progression';

/**
 * Đạo đồ: pháp tướng của Hóa Thần, chí nguyện nhiều ngày và bảng mục tiêu gần, vừa, xa.
 * Mọi con số cân bằng của phần này nằm ở đây, dùng chung máy chủ, máy khách và mô phỏng.
 */

export const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}%`;

// ======================= Pháp tướng =======================

export const DHARMA = {
  level: 61,
  gaugeMax: 100,
  /** Khí thế cộng mỗi lần trúng đòn địch, nhiều nhất một lần mỗi `hitEverySec`. */
  hit: 1,
  hitEverySec: 0.5,
  /** Mất hết một thanh sinh lực thì cộng chừng này. */
  hurt: 45,
  seconds: 12,
  /** Mỗi tầng kéo dài thêm và tụ khí thế nhanh hơn một chút; sức mạnh của pháp tướng không đổi. */
  secondsPerTier: 0.5,
  gaugePerTier: 0.03,
  tiers: 9,
  /** Thần niệm cần để lên từ tầng t sang t + 1. */
  need: (tier: number) => 80 * tier,
  /** Thần niệm từ đánh quái, nhiệm vụ ngày và thủ lĩnh mỗi ngày không quá mức này; thưởng chí nguyện không tính. */
  perDay: 120,
  kill: 1,
  /** Quái thấp hơn mình quá chừng này cấp thì không cho thần niệm. */
  killGap: 8,
  daily: 12,
  boss: 8,
  /** Đổi pháp tướng phải rời giao tranh chừng này. */
  calmSec: 6,
} as const;

export type FormId = 'tram' | 'tran' | 'sinh';
export interface FormDef {
  id: FormId;
  name: string;
  /** Khi nào nên dùng. */
  use: string;
  color: number;
  css: string;
  dealt?: number;
  taken?: number;
  speed?: number;
  /** Phần trăm sinh lực tối đa hồi mỗi giây. */
  heal?: number;
}
/** Mỗi pháp tướng mạnh một mặt và chịu thiệt một mặt. */
export const FORMS: readonly FormDef[] = [
  { id: 'tram', name: 'Trảm Không Tướng', use: 'Kết liễu nhanh khi còn nhiều máu', color: 0xffb35c, css: '#ffc98a', dealt: 40, taken: 15 },
  { id: 'tran', name: 'Trấn Nhạc Tướng', use: 'Đỡ chiêu lớn của thủ lĩnh, che đồng đội', color: 0x7cc4ff, css: '#a5d6ff', taken: -40, dealt: -15 },
  { id: 'sinh', name: 'Sinh Liên Tướng', use: 'Gượng dậy khi nguy, đuổi hoặc thoát', color: 0x7df0b0, css: '#a4f5c8', heal: 5, speed: 15, dealt: -10 },
];
export const getForm = (id: unknown): FormDef | undefined => FORMS.find((f) => f.id === id);

export function formText(f: FormDef): { good: string; bad: string } {
  const good: string[] = [];
  const bad: string[] = [];
  if (f.dealt) (f.dealt > 0 ? good : bad).push(`sát thương gây ra ${signed(f.dealt)}`);
  if (f.taken) (f.taken < 0 ? good : bad).push(`sát thương nhận ${signed(f.taken)}`);
  if (f.heal) good.push(`hồi ${String(f.heal).replace('.', ',')}% sinh lực mỗi giây`);
  if (f.speed) good.push(`tốc chạy ${signed(f.speed)}`);
  return { good: good.join(', '), bad: bad.join(', ') };
}

export const formSeconds = (tier: number) => DHARMA.seconds + DHARMA.secondsPerTier * (tier - 1);
export const gaugeMul = (tier: number) => 1 + DHARMA.gaugePerTier * (tier - 1);

// ======================= Chí nguyện =======================

export const VOW = {
  level: 10,
  /** Số ngày phải giữ. Ngày nào bỏ thì chỉ chậm lại, không mất ngày đã giữ. */
  days: 5,
  /** Thần niệm khi viên mãn (từ Hóa Thần), không tính vào trần ngày. */
  spirit: 150,
  /** Quái được tính cho chí Sát Phạt thấp hơn mình nhiều nhất chừng này cấp. */
  killGap: 8,
} as const;

export type VowId = 'sat' | 'tinh' | 'thien';
export interface VowDef {
  id: VowId;
  name: string;
  motto: string;
  /** Việc mỗi ngày. */
  task: string;
  count: number;
  /** Phần trăm thay đổi trong lúc giữ chí: kinh nghiệm quái, vàng rơi, tâm cảnh nhận. */
  mods: { exp?: number; gold?: number; mind?: number };
}
export const VOWS: readonly VowDef[] = [
  { id: 'sat', name: 'Chí Sát Phạt', motto: 'Đường lên trời mở bằng lưỡi binh khí.', task: 'Hạ quái ngang sức', count: 60, mods: { exp: 12, gold: -25 } },
  { id: 'tinh', name: 'Chí Thanh Tu', motto: 'Lòng lặng thì trời đất tự vào.', task: 'Giây ngồi thiền', count: 240, mods: { mind: 50, exp: -12 } },
  { id: 'thien', name: 'Chí Hành Thiện', motto: 'Giúp một người là bớt một nút thắt.', task: 'Việc nghĩa: trả nhiệm vụ, tặng quà, xong kỳ ngộ', count: 4, mods: { gold: 25, mind: -25 } },
];
export const getVow = (id: unknown): VowDef | undefined => VOWS.find((v) => v.id === id);
const MOD_NAMES = { exp: 'kinh nghiệm quái', gold: 'vàng rơi', mind: 'tâm cảnh nhận' } as const;
export function vowMods(v: VowDef): { good: string; bad: string } {
  const list = Object.entries(v.mods) as [keyof typeof MOD_NAMES, number][];
  const text = (sign: number) => list.filter(([, n]) => n * sign > 0).map(([k, n]) => `${MOD_NAMES[k]} ${signed(n)}`).join(', ');
  return { good: text(1), bad: text(-1) };
}

/** Hảo cảm với mọi NPC khi viên mãn Chí Hành Thiện. */
export const VOW_BOND = 4;

/** Phần thưởng vật phẩm khi giữ trọn một chí. */
export function vowItems(id: VowId, level: number): { id: string; n: number }[] {
  if (id === 'sat') return [{ id: 'mat_tier_' + Math.max(4, TIER_LEVELS.filter((l) => l <= level).length), n: 12 }];
  if (id === 'thien') return [{ id: 'mat_ho_phu', n: 3 }];
  const next = breakthroughAt(realmForLevel(level).maxLevel);
  return next ? [{ id: next.pill, n: 1 }] : [{ id: 'tay_tuy_dan', n: 1 }];
}

export function vowReward(id: VowId, level: number): string {
  const items = vowItems(id, level).map((i) => `${getItem(i.id)!.name} ×${i.n}`);
  return [...items, ...(id === 'thien' ? [`hảo cảm mọi NPC +${VOW_BOND}`] : [])].join(', ');
}

// ======================= Dữ liệu lưu =======================

export interface Path {
  form: FormId | null;
  tier: number;
  /** Thần niệm đã tích cho tầng kế tiếp. */
  spirit: number;
  /** Thần niệm đã nhận trong ngày (tính trần). */
  today: { day: number; n: number };
  vow?: { id: VowId; kept: number; day: number; n: number };
  /** Ngày bỏ chí gần nhất: hôm sau mới lập chí khác. */
  dropDay: number;
  /** Số chí đã viên mãn. */
  vows: number;
}
export interface PathView extends Path {
  /** Mốc sang ngày (ms), để biết dữ liệu "hôm nay" còn đúng không. */
  now: number;
}

export function readPath(raw?: unknown): Path {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const int = (v: unknown, lo: number, hi: number, d = lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(Math.max(lo, Math.min(hi, v))) : d);
  const big = Number.MAX_SAFE_INTEGER;
  const vow = getVow(r.vow?.id);
  const tier = int(r.tier, 1, DHARMA.tiers);
  return {
    form: getForm(r.form)?.id ?? null,
    tier,
    spirit: int(r.spirit, 0, tier < DHARMA.tiers ? DHARMA.need(tier) - 1 : 0),
    today: { day: int(r.today?.day, 0, big), n: int(r.today?.n, 0, DHARMA.perDay) },
    ...(vow ? { vow: { id: vow.id, kept: int(r.vow.kept, 0, VOW.days - 1), day: int(r.vow.day, 0, big), n: int(r.vow.n, 0, vow.count) } } : {}),
    dropDay: int(r.dropDay, 0, big),
    vows: int(r.vows, 0, 1e6),
  };
}

/** Cộng thần niệm, tự lên tầng. Trả về số thật sự nhận. */
export function addSpirit(p: Path, day: number, n: number, free = false): number {
  if (p.tier >= DHARMA.tiers) return 0;
  if (p.today.day !== day) p.today = { day, n: 0 };
  if (!free) {
    n = Math.min(n, DHARMA.perDay - p.today.n);
    p.today.n += n;
  }
  p.spirit += n;
  while (p.tier < DHARMA.tiers && p.spirit >= DHARMA.need(p.tier)) {
    p.spirit -= DHARMA.need(p.tier);
    p.tier++;
  }
  if (p.tier >= DHARMA.tiers) p.spirit = 0;
  return n;
}

/** Thêm công cho việc trong ngày của chí đang giữ. 'day' = vừa đủ hôm nay, 'done' = viên mãn. */
export function addVow(p: Path, day: number, n: number): 'day' | 'done' | null {
  const v = p.vow;
  if (!v) return null;
  const { count } = getVow(v.id)!;
  if (v.day !== day) Object.assign(v, { day, n: 0 });
  if (v.n >= count) return null;
  v.n = Math.min(count, v.n + n);
  if (v.n < count) return null;
  if (++v.kept < VOW.days) return 'day';
  delete p.vow;
  p.vows++;
  // Hôm nay đã giữ xong một chí: mai mới lập chí mới.
  p.dropDay = day;
  return 'done';
}

export const vowMod = (p: Path | undefined, key: keyof VowDef['mods']): number => 1 + ((p?.vow && getVow(p.vow.id)!.mods[key]) || 0) / 100;

// ======================= Mục tiêu =======================

export interface Goal {
  title: string;
  text: string;
  /** 0..1 */
  k: number;
  /** Cửa sổ mở khi bấm. */
  menu: 'quests' | 'daily' | 'cult' | 'kin' | 'path' | 'char' | 'travel';
}
export interface GoalInput {
  level: number;
  exp: number;
  quests: QuestLog;
  bag: Bag;
  daily?: DailyState;
  cult?: Cultivation;
  kin?: Kin | null;
  path: PathView;
}

const n0 = (n: number) => Math.round(n).toLocaleString('vi-VN');

/** Luôn có ít nhất một mục tiêu cho mỗi tầm: gần (vài phút), vừa (một buổi), xa (nhiều ngày). */
export function goals(s: GoalInput): { near: Goal[]; mid: Goal[]; far: Goal[] } {
  const near: Goal[] = [];
  const mid: Goal[] = [];
  const far: Goal[] = [];
  const bonds = (npc: string) => bondLevel(bondOf(s.kin ?? undefined, s.quests.done, npc));
  const { path } = s;

  // ---- Gần
  const active = QUESTS.filter((q) => s.quests.active[q.id]).map((q) => {
    const have = objectiveProgress(q, s.quests.active[q.id], (id) => countItem(s.bag, id));
    const need = q.objectives.map(objectiveTarget);
    return { q, k: have.reduce((a, b) => a + b, 0) / need.reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.k - a.k);
  for (const { q, k } of active.slice(0, 2)) near.push({ title: q.name, text: k >= 1 ? 'Xong rồi, về trả nhiệm vụ.' : q.hint, k, menu: 'quests' });
  if (!active.length) {
    const next = QUESTS.find((q) => !questAvailability(q, s.quests, s.level, bonds));
    if (next) near.push({ title: next.name, text: `Nhận ở chỗ ${NPCS.find((n) => n.id === next.giver)!.name}.`, k: 0, menu: 'quests' });
  }
  if (isReady(s.level, s.exp)) near.push({ title: `Đột phá ${breakthroughAt(s.level)!.title}`, text: `Tâm cảnh ${Math.round(s.cult?.mind ?? 0)}/${MIND.max}. Chuẩn bị xong thì tới lôi đài.`, k: 1, menu: 'cult' });
  else if (s.level < MAX_LEVEL) {
    const need = expToNext(s.level);
    near.push({ title: isCapped(s.level) ? 'Tích đủ tu vi để đột phá' : `Lên cấp ${s.level + 1}`, text: `Còn ${n0(need - s.exp)} kinh nghiệm.`, k: s.exp / need, menu: 'char' });
  }
  if (!near.length) near.push({ title: 'Du ký', text: 'Thử một chuyến du ký hoặc đi tìm kỳ ngộ.', k: 0, menu: 'travel' });

  // ---- Vừa
  if (s.daily) {
    const done = s.daily.quests.filter((q) => q.done).length;
    const left = s.daily.quests.filter((q) => !q.done).map((q) => dailyById.get(q.id)?.name).filter(Boolean);
    mid.push({ title: 'Nhiệm vụ ngày', text: left.length ? `${done}/${s.daily.quests.length} · còn: ${left.slice(0, 2).join(', ')}` : 'Đã xong hôm nay.', k: done / s.daily.quests.length, menu: 'daily' });
  }
  const vow = path.vow && getVow(path.vow.id)!;
  if (vow) {
    const n = path.vow!.day === path.now ? path.vow!.n : 0;
    mid.push({ title: `${vow.name} hôm nay`, text: n >= vow.count ? 'Đã giữ trọn hôm nay.' : `${vow.task}: ${n}/${vow.count}`, k: n / vow.count, menu: 'path' });
  }
  const gear = TIER_LEVELS.find((l) => l > s.level);
  if (gear && gear <= MAX_LEVEL) {
    const from = [...TIER_LEVELS].reverse().find((l) => l <= s.level) ?? 1;
    mid.push({ title: `Trang bị bậc ${TIER_LEVELS.indexOf(gear) + 1}`, text: `Mặc được từ cấp ${gear}.`, k: (s.level - from) / (gear - from), menu: 'char' });
  }
  if (s.level < DAILY_MIN_LEVEL) mid.push({ title: 'Nhiệm vụ ngày và chí nguyện', text: `Mở ở cấp ${DAILY_MIN_LEVEL}.`, k: s.level / DAILY_MIN_LEVEL, menu: 'daily' });

  // ---- Xa
  const realm = realmForLevel(s.level);
  const next = REALMS[REALMS.indexOf(realm) + 1];
  if (next) {
    const def = breakthroughAt(realm.maxLevel)!;
    const pills = countItem(s.bag, def.pill);
    far.push({ title: `Bước vào ${next.name}`, text: `Cấp ${s.level}/${realm.maxLevel} · ${pills ? `có ${pills}` : 'chưa có'} ${getItem(def.pill)!.name}`, k: (s.level - realm.minLevel + (isReady(s.level, s.exp) ? 1 : 0)) / (realm.maxLevel - realm.minLevel + 1), menu: 'cult' });
  } else if (s.level < MAX_LEVEL) {
    far.push({ title: `${realm.name} viên mãn`, text: `Cấp ${s.level}/${MAX_LEVEL}`, k: (s.level - realm.minLevel) / (MAX_LEVEL - realm.minLevel), menu: 'char' });
  }
  if (s.level >= DHARMA.level && path.tier < DHARMA.tiers) {
    const need = DHARMA.need(path.tier);
    far.push({ title: `Pháp tướng tầng ${path.tier + 1}`, text: `Thần niệm ${path.spirit}/${need}`, k: path.spirit / need, menu: 'path' });
  }
  if (vow) far.push({ title: vow.name, text: `Đã giữ ${path.vow!.kept}/${VOW.days} ngày · viên mãn nhận ${vowReward(vow.id, s.level)}`, k: path.vow!.kept / VOW.days, menu: 'path' });
  else if (s.level >= VOW.level) far.push({ title: 'Lập chí nguyện', text: path.dropDay === path.now ? 'Mai có thể lập chí mới.' : `Chọn một chí để giữ ${VOW.days} ngày.`, k: 0, menu: 'path' });
  // Người thân nhất mà chưa là tri kỷ.
  const friend = NPCS.map((n) => ({ n, p: bondOf(s.kin ?? undefined, s.quests.done, n.id) })).filter((x) => bondLevel(x.p) < BOND_LEVELS.length - 1).sort((a, b) => b.p - a.p)[0];
  if (friend) far.push({ title: `Tri kỷ với ${friend.n.name}`, text: `Hảo cảm ${friend.p}/${BOND_LEVELS[3].from}`, k: friend.p / BOND_LEVELS[3].from, menu: 'kin' });
  if (!mid.length) mid.push(far[0]);
  if (!far.length) far.push({ title: 'Danh hiệu chí nguyện', text: `Đã viên mãn ${path.vows} chí.`, k: 0, menu: 'path' });
  return { near: near.slice(0, 3), mid: mid.slice(0, 3), far: far.slice(0, 4) };
}

export function validatePath(): string[] {
  const errors: string[] = [];
  for (const f of FORMS) {
    const t = formText(f);
    if (!t.good || !t.bad) errors.push(`${f.id}: pháp tướng thiếu mặt mạnh hoặc mặt yếu`);
  }
  for (const v of VOWS) {
    const t = vowMods(v);
    if (!t.good || !t.bad) errors.push(`${v.id}: chí nguyện thiếu được hoặc mất`);
    for (const level of [VOW.level, 30, 60, MAX_LEVEL]) for (const i of vowItems(v.id, level)) if (!getItem(i.id)) errors.push(`${v.id}: không có vật phẩm ${i.id}`);
  }
  if (DHARMA.level !== REALMS[REALMS.length - 1].minLevel) errors.push('Pháp tướng phải mở ở cảnh giới cuối');
  return errors;
}
