import { damageReduction, hitChance, type EffectDef } from './combat';
import { LOOT } from './data/loot';
import { HUNTING_GROUNDS, MONSTERS, getMonster, monsterStats, type MonsterDef } from './data/monsters';
import { NPCS } from './data/npcs';
import { QUESTS } from './data/quests';
import { RECIPES } from './data/recipes';
import { sectSkills, type SkillDef } from './data/skills';
import type { SectDef } from './data/sects';
import type { ItemDef, StatBonus } from './data/items';
import { applyRoot, type ElementId } from './elements';
import { characterStats, type EnhanceMap, type Equipment } from './inventory';

/** Giải thích trang bị cho người chơi: lấy ở đâu và mặc vào thì chiêu với sức chịu đòn đổi ra sao. Chỉ để hiển thị. */

/** Nơi nhận món đồ, lấy thẳng từ bảng rơi, tiệm, lò rèn và nhiệm vụ nên không lệch với luật thật. */
export function itemSources(def: ItemDef): string[] {
  const out: string[] = [];
  for (const n of NPCS) if (n.shop?.includes(def.id)) out.push(`Mua ở tiệm của ${n.name}`);
  for (const r of RECIPES) if (r.out === def.id) out.push(`Chế tạo ở chỗ ${NPCS.find((n) => n.id === r.npc)!.name}, cần cấp ${r.level}`);
  const drops: string[] = [];
  for (const [id, table] of Object.entries(LOOT)) {
    if (!table.drops.some((d) => (d.item ? d.item === def.id : def.slot === 'weapon' && d.weaponTier === def.tier))) continue;
    const m = getMonster(id);
    if (!m) continue;
    const at = HUNTING_GROUNDS.find((g) => g.monsterId === id)?.name;
    drops.push(m.name + (at ? ` (${at})` : m.worldBoss ? ' (boss thế giới)' : ''));
  }
  if (drops.length) out.push(`Rơi từ ${drops.slice(0, 3).join(', ')}${drops.length > 3 ? ` và ${drops.length - 3} loài khác` : ''}`);
  const gifts = QUESTS.filter((q) => q.rewards.items?.some((i) => i.id === def.id) || (def.slot === 'weapon' && q.rewards.weaponTier !== undefined && q.rewards.weaponTier === def.tier));
  if (gifts.length) out.push(`Thưởng nhiệm vụ ${gifts.slice(0, 2).map((q) => `“${q.name}”`).join(', ')}`);
  return out;
}

export interface Wearer {
  sect: SectDef;
  level: number;
  eq: Equipment;
  enh: EnhanceMap;
  root?: ElementId | null;
  dao?: string | null;
  pet?: StatBonus;
}

export interface Impact {
  /** % sát thương trung bình của các chiêu đã học, sau khi đổi sang món này. */
  damage: number;
  /** % số đòn quái cùng cấp mà mình chịu được. */
  toughness: number;
  /** % máu hồi mỗi chiêu trị thương; null nếu chưa có chiêu trị thương. */
  heal: number | null;
  /** Chiêu mạnh nhất: sát thương ước tính trước và sau. */
  skill: { name: string; before: number; after: number } | null;
  /** Hợp lối chơi nào. */
  fits: 'better' | 'attack' | 'defense' | 'worse' | 'same';
}

const coefs = (list: readonly EffectDef[], type: 'damage' | 'heal'): number =>
  list.reduce((sum, e) => {
    if (e.type === 'damage' && type === 'damage') return sum + e.coef * (e.hits ?? 1);
    if (e.type === 'dot' && type === 'damage') return sum + e.coef * Math.max(1, Math.floor(e.duration / (e.interval ?? 1)));
    if (e.type === 'heal' && type === 'heal') return sum + e.coef;
    if (e.type === 'hot' && type === 'heal') return sum + e.coef * Math.max(1, Math.floor(e.duration / (e.interval ?? 1)));
    if (e.type === 'deploy') return sum + coefs([e.effect], type) * Math.max(1, Math.floor(e.duration / e.tickSec));
    return sum;
  }, 0);

/** Một loài quái thường làm mốc so sánh; chỉ số được tính lại theo cấp người chơi. */
function sparring(): MonsterDef {
  return MONSTERS.find((m) => !m.boss)!;
}

/** Sát thương trung bình của một chiêu, tính cả tỉ lệ trúng và bạo kích, theo đúng công thức của server. */
export function expectedHit(sk: SkillDef, a: ReturnType<typeof characterStats>, level: number): number {
  const foe = monsterStats(sparring(), level);
  const physical = sk.damageType === 'physical';
  const crit = Math.min(100, a.critChance) / 100;
  return (physical ? a.physAtk : a.magicAtk) * coefs(sk.effects, 'damage') * hitChance(a.accuracy, foe.evasion) *
    (1 - damageReduction(physical ? foe.physDef : foe.magicDef, level)) * (1 + crit * (0.5 + a.critDamage / 100));
}

/** Số đòn chịu được, chia đều cho đòn vật lý và phép. */
function hitsTaken(d: ReturnType<typeof characterStats>, level: number): number {
  const foe = monsterStats(sparring(), level);
  const taken = (foe.physAtk * (1 - damageReduction(d.physDef, level)) + foe.magicAtk * (1 - damageReduction(d.magicDef, level))) / 2;
  return d.maxHp / (taken * hitChance(foe.accuracy, d.evasion));
}

const pct = (a: number, b: number): number => (a > 0 ? Math.round((b / a - 1) * 1000) / 10 : 0);

/** So hai bộ đồ: bộ đang mặc và bộ sau khi thay món `def`. */
export function itemImpact(def: ItemDef, enhance: number, who: Wearer): Impact | null {
  const slot = def.slot;
  if (def.kind !== 'equip' || !slot) return null;
  const stats = (eq: Equipment, enh: EnhanceMap) => applyRoot(characterStats(who.sect, who.level, eq, enh, who.pet), who.root);
  const before = stats(who.eq, who.enh);
  const after = stats({ ...who.eq, [slot]: def.id }, { ...who.enh, [slot]: enhance });
  const known = sectSkills(who.sect.id, who.dao ?? null).filter((s) => s.unlockLevel <= who.level);
  const hitters = known.filter((s) => coefs(s.effects, 'damage') > 0);
  const sum = (s: typeof before) => hitters.reduce((n, sk) => n + expectedHit(sk, s, who.level), 0);
  const best = [...hitters].sort((a, b) => expectedHit(b, before, who.level) - expectedHit(a, before, who.level))[0];
  const heals = known.some((s) => coefs(s.effects, 'heal') > 0);
  const healing = (s: typeof before) => s.magicAtk * (1 + (Math.min(100, s.critChance) / 100) * 0.5);
  const damage = pct(sum(before), sum(after));
  const toughness = pct(hitsTaken(before, who.level), hitsTaken(after, who.level));
  // Dưới 0,5% thì coi như không đổi.
  const up = (v: number) => (v >= 0.5 ? 1 : v <= -0.5 ? -1 : 0);
  const [d, t] = [up(damage), up(toughness)];
  return {
    damage, toughness,
    heal: heals ? pct(healing(before), healing(after)) : null,
    skill: best ? { name: best.name, before: Math.round(expectedHit(best, before, who.level)), after: Math.round(expectedHit(best, after, who.level)) } : null,
    fits: d === 0 && t === 0 ? 'same' : d >= 0 && t >= 0 ? 'better' : d <= 0 && t <= 0 ? 'worse' : d > 0 ? 'attack' : 'defense',
  };
}
