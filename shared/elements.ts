import type { EffectDef } from './combat';
import type { SkillDef } from './data/skills';

/**
 * Ngũ hành và linh căn. Mọi con số cân bằng của phần này nằm ở đây,
 * dùng chung máy chủ, máy khách và công cụ mô phỏng.
 */

export type ElementId = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho';
export const ELEMENT_IDS: readonly ElementId[] = ['kim', 'moc', 'thuy', 'hoa', 'tho'];

/** Màu chữ `css` đủ sáng để đọc trên nền tối; `color` dùng cho hiệu ứng 3D. */
export const ELEMENTS: Record<ElementId, { name: string; color: number; css: string }> = {
  kim: { name: 'Kim', color: 0xf4e3a1, css: '#f6e7ae' },
  moc: { name: 'Mộc', color: 0x5ed168, css: '#7fdc86' },
  thuy: { name: 'Thủy', color: 0x4aa8f5, css: '#7cc3ff' },
  hoa: { name: 'Hỏa', color: 0xff6a35, css: '#ff9468' },
  tho: { name: 'Thổ', color: 0xb98a4c, css: '#d9ae72' },
};

/** Tương sinh: khóa sinh ra giá trị. */
export const BIRTHS: Record<ElementId, ElementId> = { kim: 'thuy', thuy: 'moc', moc: 'hoa', hoa: 'tho', tho: 'kim' };
/** Tương khắc: khóa khắc giá trị. */
export const BEATS: Record<ElementId, ElementId> = { kim: 'moc', moc: 'tho', tho: 'thuy', thuy: 'hoa', hoa: 'kim' };

/** a so với b: cùng hệ, a sinh b, b sinh a, a khắc b, b khắc a. */
export type Relation = 'same' | 'births' | 'born' | 'beats' | 'beaten';
export function relation(a: ElementId, b: ElementId): Relation {
  return a === b ? 'same' : BIRTHS[a] === b ? 'births' : BIRTHS[b] === a ? 'born' : BEATS[a] === b ? 'beats' : 'beaten';
}

export const beatenBy = (e: ElementId): ElementId => ELEMENT_IDS.find((x) => BEATS[x] === e)!;

// ======================= Chiến đấu =======================

/** Đòn hệ a đánh vào thân hệ b. Tổng năm trường hợp bằng 0 nên không hệ nào mạnh hơn tính trung bình. */
export const MATCHUP: Record<Relation, number> = { beats: 0.2, born: 0.08, same: -0.05, births: -0.08, beaten: -0.15 };
/** Người đánh người: chênh lệch chỉ còn một nửa để tay nghề vẫn quyết định. */
export const PVP_MATCHUP = 0.5;

export function matchup(attack: ElementId | null | undefined, body: ElementId | null | undefined, pvp = false): number {
  return attack && body ? 1 + MATCHUP[relation(attack, body)] * (pvp ? PVP_MATCHUP : 1) : 1;
}

/** 1 = khắc chế, -1 = bị khắc, 0 = bình thường. Dùng cho dấu hiệu trên màn hình. */
export function edge(attack: ElementId | null | undefined, body: ElementId | null | undefined): 1 | 0 | -1 {
  if (!attack || !body) return 0;
  const r = relation(attack, body);
  return r === 'beats' ? 1 : r === 'beaten' ? -1 : 0;
}

// ======================= Linh căn =======================

/** Cấp thức tỉnh linh căn. */
export const ROOT_LEVEL = 5;
/** Lần chọn đầu miễn phí; đổi lại tốn vàng theo cấp. */
export const rootChangeCost = (level: number): number => 200 * level;

type RootStat = 'maxHp' | 'maxMp' | 'atk' | 'def' | 'critChance' | 'critDamage' | 'evasion' | 'accuracy';
export interface RootDef {
  style: string;
  /** Phần trăm cộng vào chỉ số; bạo kích và sát thương bạo kích cộng thẳng điểm. */
  stats: Partial<Record<RootStat, number>>;
}

/** Mỗi linh căn đều có một mặt mạnh và một mặt yếu. */
export const ROOTS: Record<ElementId, RootDef> = {
  kim: { style: 'Sắc bén: đòn bạo kích hiểm, thân thể mỏng', stats: { critChance: 4, critDamage: 10, maxHp: -3 } },
  moc: { style: 'Sinh cơ: sinh lực dồi dào, ra đòn nhẹ tay', stats: { maxHp: 9, atk: -3 } },
  thuy: { style: 'Uyển chuyển: né đòn, linh lực dài, thủ mỏng', stats: { evasion: 18, maxMp: 20, def: -4 } },
  hoa: { style: 'Bạo liệt: công cao, dễ tổn thương', stats: { atk: 5, def: -10 } },
  tho: { style: 'Trầm ổn: phòng thủ dày, khó ra đòn hiểm', stats: { def: 22, maxHp: 5, critChance: -3 } },
};
export const ROOT_STAT_NAMES: Record<RootStat, string> = {
  maxHp: 'sinh lực', maxMp: 'linh lực', atk: 'công', def: 'phòng thủ', critChance: 'tỉ lệ bạo kích', critDamage: 'sát thương bạo kích', evasion: 'né tránh', accuracy: 'chính xác',
};

interface Stats {
  maxHp: number; maxMp: number; physAtk: number; magicAtk: number; physDef: number; magicDef: number;
  accuracy: number; evasion: number; critChance: number; critDamage: number;
}
export function applyRoot<T extends Stats>(s: T, root: ElementId | null | undefined): T {
  if (!root) return s;
  const b = ROOTS[root].stats;
  const mul = (v: number, p = 0) => Math.round(v * (1 + p / 100));
  return {
    ...s,
    maxHp: mul(s.maxHp, b.maxHp), maxMp: mul(s.maxMp, b.maxMp),
    physAtk: mul(s.physAtk, b.atk), magicAtk: mul(s.magicAtk, b.atk),
    physDef: mul(s.physDef, b.def), magicDef: mul(s.magicDef, b.def),
    accuracy: mul(s.accuracy, b.accuracy), evasion: mul(s.evasion, b.evasion),
    critChance: Math.max(0, Math.min(75, s.critChance + (b.critChance ?? 0))),
    critDamage: s.critDamage + (b.critDamage ?? 0),
  };
}

// ======================= Công pháp =======================

export const SECT_ELEMENTS: Record<string, ElementId> = {
  lang_tieu: 'kim', huyen_nham: 'tho', thien_co: 'tho', bich_thuy: 'thuy', u_minh: 'moc', huyet_anh: 'hoa',
};

/** Kỹ năng khác hệ với phái. 'all' = mỗi đòn trong chuỗi mang một hệ, lần lượt đủ ngũ hành. */
export const SKILL_ELEMENTS: Record<string, ElementId | 'all'> = {
  hn_hong_chung: 'kim', hn_kim_cang: 'kim', bat_dong_8: 'kim', phuc_ma_8: 'moc',
  tc_hoa_phu: 'hoa', tc_me_tran: 'thuy', tc_pha_tran: 'kim', ngu_hanh_6: 'moc', ngu_hanh_7: 'all', ngu_hanh_8: 'moc', bat_quai_8: 'kim',
  bt_xuan_phong: 'moc', hoi_xuan_6: 'moc', hoi_xuan_7: 'moc', loan_am_7: 'kim',
  um_hap_huyet: 'hoa', huyet_te_6: 'hoa', huyet_te_7: 'hoa', huyet_te_8: 'hoa', um_chieu_hon: 'thuy', bach_quy_6: 'thuy', bach_quy_8: 'thuy',
  ha_an_than: 'thuy', doc_nhan_6: 'moc', doc_nhan_7: 'moc', doc_nhan_8: 'moc', am_sat_6: 'kim',
};

type SkillRef = Pick<SkillDef, 'id' | 'sectId' | 'slot'>;

/** Hệ của một chiêu. Đánh thường luôn mang hệ linh căn, nên chưa thức tỉnh thì không có hệ. */
export function skillElement(sk: SkillRef, root: ElementId | null | undefined): ElementId | 'all' | null {
  return sk.slot === 0 ? root ?? null : SKILL_ELEMENTS[sk.id] ?? SECT_ELEMENTS[sk.sectId] ?? null;
}
/** Hệ của đòn thứ `hit` trong chiêu. */
export function hitElement(sk: SkillRef, root: ElementId | null | undefined, hit = 0): ElementId | null {
  const e = skillElement(sk, root);
  return e === 'all' ? ELEMENT_IDS[hit % ELEMENT_IDS.length] : e;
}

export interface Harmony {
  name: string;
  text: string;
  /** Phần trăm sát thương, hồi máu và khiên của chiêu. */
  power?: number;
  cooldown?: number;
  crit?: number;
  leech?: number;
  /** Phần trăm sinh lực tối đa mất mỗi lần ra chiêu. */
  hpCost?: number;
}

/** Linh căn (vế trước) hợp hay nghịch với hệ của công pháp (vế sau). Năm lối dùng khác nhau, không lối nào trống. */
export const HARMONY: Record<Relation, Harmony> = {
  same: { name: 'Đồng hành', text: 'uy lực +6%', power: 6 },
  births: { name: 'Tương sinh', text: 'hồi chiêu nhanh hơn 8%', cooldown: -8 },
  born: { name: 'Dưỡng thân', text: 'hút 6% sát thương thành sinh lực', leech: 6 },
  beats: { name: 'Chế ngự', text: 'bạo kích +10%', crit: 10 },
  beaten: { name: 'Nghịch mạch', text: 'uy lực +12%, mỗi lần ra chiêu mất 1,5% sinh lực', power: 12, hpCost: 1.5 },
};

const flat = (list: readonly EffectDef[]): EffectDef[] =>
  list.flatMap((e) => (e.type === 'deploy' ? [e, ...flat([e.effect])] : e.type === 'resource_cost' && e.thenBonus ? [e, ...flat([e.thenBonus])] : [e]));
/** Chiêu có gây sát thương không (kể cả qua trận đặt đất). */
export const dealsDamage = (sk: Pick<SkillDef, 'effects'>): boolean => flat(sk.effects).some((e) => e.type === 'damage' || e.type === 'dot');
const strikes = (sk: Pick<SkillDef, 'effects'>): boolean => flat(sk.effects).some((e) => e.type === 'damage');
const mends = (sk: Pick<SkillDef, 'effects'>): boolean => flat(sk.effects).some((e) => e.type === 'heal' || e.type === 'hot' || e.type === 'shield');

/** null khi quan hệ không có tác dụng gì với chiêu này (ví dụ thêm bạo kích cho chiêu lướt). */
export function harmonyOf(sk: SkillRef & Pick<SkillDef, 'effects'>, root: ElementId | null | undefined): Harmony | null {
  const e = skillElement(sk, root);
  if (!root || !e || e === 'all' || sk.slot === 0) return null;
  const h = HARMONY[relation(root, e)];
  const works = h.cooldown || (h.power && (dealsDamage(sk) || mends(sk))) || ((h.crit || h.leech) && strikes(sk));
  return works ? h : null;
}

function empower(e: EffectDef, mul: number): EffectDef {
  switch (e.type) {
    case 'damage': case 'dot': case 'heal': case 'hot': return { ...e, coef: e.coef * mul };
    case 'shield': return { ...e, pctMaxHp: e.pctMaxHp * mul };
    case 'deploy': return { ...e, effect: empower(e.effect, mul) };
    case 'resource_cost': return e.thenBonus ? { ...e, thenBonus: empower(e.thenBonus, mul) } : e;
    default: return e;
  }
}

/** Áp quan hệ linh căn và công pháp vào một chiêu (dữ liệu gốc không đổi). */
export function harmonize(sk: SkillDef, root: ElementId | null | undefined): SkillDef {
  const h = harmonyOf(sk, root);
  if (!h) return sk;
  let effects = h.power ? sk.effects.map((e) => empower(e, 1 + h.power! / 100)) : sk.effects;
  if (h.leech) {
    const own = effects.find((e) => e.type === 'lifesteal');
    effects = [...effects.filter((e) => e !== own), { type: 'lifesteal', pct: (own?.type === 'lifesteal' ? own.pct : 0) + h.leech }];
  }
  return { ...sk, effects, cooldown: sk.cooldown * (1 + (h.cooldown ?? 0) / 100), ...(h.crit ? { crit: h.crit } : {}), ...(h.hpCost ? { hpCost: h.hpCost } : {}) };
}

// ======================= Quái =======================

export const MONSTER_ELEMENTS: Record<string, ElementId> = {
  da_tru: 'tho', thanh_lang: 'moc', moc_linh: 'moc', thach_khoi: 'tho', hac_lang: 'thuy', hac_phong_vuong: 'thuy',
  suong_lang: 'thuy', hong_tru: 'hoa', ngan_linh: 'kim', loi_khoi: 'moc', viem_lang: 'hoa', xich_vuong: 'hoa', ngoc_khoi: 'tho',
  diep_linh: 'moc', kim_tru: 'kim', nguyet_lang: 'thuy', tinh_quan: 'kim', bang_khoi: 'thuy', am_linh: 'thuy', huyet_vuong: 'hoa',
  van_lang: 'moc', vo_cuc_vuong: 'tho', tich_lang: 'kim', tan_linh: 'thuy', co_tru: 'moc', thuc_khoi: 'hoa', quy_khu_chu: 'thuy', bach_nha: 'kim', liet_diem: 'hoa', ngan_ha: 'thuy', tran_thien: 'tho', nham_lang: 'tho', nham_giac_vuong: 'tho', loi_xa: 'moc', xa_vuong: 'moc', ngan_ti_chu: 'kim',
  cu_chuong_hung: 'tho', long_nhan_ngac: 'thuy', tuyet_ung: 'kim', tuyet_ho: 'thuy', bang_long: 'thuy', bach_ho: 'kim', kinh_yeu: 'kim',
};
export const monsterElement = (id: string): ElementId | null => MONSTER_ELEMENTS[id] ?? null;

export const readRoot = (raw: unknown): ElementId | null => ELEMENT_IDS.find((e) => e === raw) ?? null;

export function validateElements(monsterIds: readonly string[], skillIds: readonly string[], sectIds: readonly string[]): string[] {
  const bad: string[] = [];
  const sum = Object.values(MATCHUP).reduce((a, b) => a + b, 0);
  if (Math.abs(sum) > 1e-9) bad.push(`Tổng hệ số ngũ hành phải bằng 0, đang là ${sum}`);
  for (const id of monsterIds) if (!MONSTER_ELEMENTS[id]) bad.push(`Quái ${id} chưa có hệ`);
  for (const id of Object.keys(SKILL_ELEMENTS)) if (!skillIds.includes(id)) bad.push(`Kỹ năng ${id} không tồn tại`);
  for (const id of sectIds) if (!SECT_ELEMENTS[id]) bad.push(`Phái ${id} chưa có hệ`);
  for (const e of ELEMENT_IDS) {
    const v = Object.values(ROOTS[e].stats);
    if (!v.some((x) => x > 0) || !v.some((x) => x < 0)) bad.push(`Linh căn ${e} phải có cả mặt mạnh lẫn mặt yếu`);
  }
  return bad;
}
