import { ACHIEVEMENTS, TITLES, GROUP_NAMES } from './data/achievements';
import { DAILY_QUESTS } from './data/dailyQuests';
import { ITEMS } from './data/items';
import { LOOT } from './data/loot';
import { MONSTERS, SPAWN_ZONES, HUNTING_GROUNDS } from './data/monsters';
import { MOUNTS } from './data/mounts';
import { NPCS } from './data/npcs';
import { QUESTS } from './data/quests';
import { RECIPES } from './data/recipes';
import { SECTS } from './data/sects';
import { SKILLS } from './data/skills';
import { SPIRIT_PETS } from './data/spiritPets';
import { SUMMONS } from './data/summons';
import { BOSS_SCHEDULE } from './data/worldBosses';
import { REALMS } from './progression';

export const GAME_DATA = {
  sects:SECTS, skills:SKILLS, summons:SUMMONS, items:ITEMS, monsters:MONSTERS,
  zones:SPAWN_ZONES, grounds:HUNTING_GROUNDS, bosses:BOSS_SCHEDULE, realms:REALMS,
  dailyQuests:DAILY_QUESTS, achievements:ACHIEVEMENTS, titles:Array.from(TITLES,([id,name])=>({id,name})),
  mounts:MOUNTS, pets:SPIRIT_PETS, quests:QUESTS, recipes:RECIPES, npcs:NPCS, loot:LOOT,
};
export type GameData = typeof GAME_DATA;

// Positions and signed combat modifiers use negative values by design.
function numbers(value: unknown, path: string, errors: string[]) {
  if (!value || typeof value !== 'object') return;
  for (const [key,v] of Object.entries(value)) {
    const field = path+'.'+key;
    if (typeof v !== 'number') {
      numbers(v,field,errors);
      continue;
    }
    const coordinate = /^(zones|grounds|npcs)\.\d+\.[xz]$|^bosses\.\d+\.spawn\.[xz]$/.test(field);
    const reduction = key === 'pct' && 'type' in value && value.type === 'buff' &&
      'stat' in value && (value.stat === 'damageTaken' || value.stat === 'damageDealt');
    if (!Number.isFinite(v) || (v < 0 && !coordinate && !reduction)) errors.push(field+' invalid number '+v);
  }
}

export function validateData(overrides: Partial<GameData> = {}): string[] {
  const data = {...GAME_DATA,...overrides};
  const errors: string[] = [];
  const paths = data.sects.flatMap(s=>s.daoPaths);
  const {loot,...tables} = data;
  const collections = {...tables,paths};
  const ids = new Map<keyof typeof collections,Set<string>>();
  for (const name of Object.keys(collections) as (keyof typeof collections)[]) {
    const seen = new Set<string>();
    ids.set(name,seen);
    for (const row of collections[name]) {
      if (typeof row.id !== 'string' || !row.id.trim() || seen.has(row.id)) errors.push(name+' duplicate or empty id '+row.id);
      seen.add(row.id);
    }
  }
  for (const [name,rows] of Object.entries(data)) numbers(rows,name,errors);
  const ref = (from:string, table:keyof typeof collections, id:string) => {
    if (!ids.get(table)!.has(id)) errors.push(from+' missing '+table+'.'+id);
  };
  const skills = new Map(data.skills.map(sk=>[sk.id,sk]));
  for (const sect of data.sects) for (const path of sect.daoPaths) {
    if (new Set(path.skillIds).size !== 3) errors.push(path.id+' requires three distinct skills');
    for (const id of path.skillIds) {
      ref(path.id,'skills',id);
      const sk = skills.get(id);
      if (sk && (sk.sectId!==sect.id || sk.daoId!==path.id)) errors.push(path.id+' foreign skill '+id);
    }
  }
  for (const sk of data.skills) {
    ref(sk.id,'sects',sk.sectId);
    if (sk.daoId !== undefined) {
      ref(sk.id,'paths',sk.daoId);
      if (!paths.some(p=>p.id===sk.daoId && p.skillIds.includes(sk.id))) errors.push(sk.id+' not linked to path');
    }
    for (const effect of sk.effects) if (effect.type==='summon') ref(sk.id,'summons',effect.summonId);
  }
  for (const i of data.items) {
    if (i.sectId !== undefined) ref(i.id,'sects',i.sectId);
    if (i.use?.mount !== undefined) ref(i.id,'mounts',i.use.mount);
    if (i.use?.pet !== undefined) ref(i.id,'pets',i.use.pet);
  }
  for (const zone of [...data.zones,...data.grounds]) ref(zone.id,'monsters',zone.monsterId);
  for (const b of data.bosses) {
    ref(b.id,'monsters',b.monsterId);
    ref(b.id,'zones',b.zoneId);
    ref(b.id,'realms',b.realmId);
  }
  const tier = (from:string,n:number) => {
    for (const s of data.sects) if (!data.items.some(i=>i.slot==='weapon' && i.tier===n && i.sectId===s.id))
      errors.push(from+' missing weapon tier '+n+' for '+s.id);
  };
  const lootTable = (from:string,table:typeof LOOT[string]) => {
    for (const d of table.drops) {
      if (d.item !== undefined) ref(from,'items',d.item);
      else if (d.weaponTier !== undefined) tier(from,d.weaponTier);
      else errors.push(from+' missing drop item');
      if (d.quest !== undefined) ref(from,'quests',d.quest);
    }
  };
  for (const [id,table] of Object.entries(loot)) {
    ref('loot','monsters',id);
    lootTable(id,table);
  }
  for (const b of data.bosses) for (const table of b.rewardTiers) lootTable(b.id,table);
  for (const d of data.dailyQuests) {
    ref(d.id,'realms',d.realmId);
    if (d.goal.kind==='kill') ref(d.id,'monsters',d.goal.monsterId);
    if (d.goal.kind==='collect') ref(d.id,'items',d.goal.itemId);
  }
  for (const a of data.achievements) {
    if (!Object.hasOwn(GROUP_NAMES,a.group)) errors.push(a.id+' unknown group '+a.group);
    ref(a.id,'titles',a.titleId);
    for (const i of a.reward.items ?? []) ref(a.id,'items',i.id);
  }
  for (const n of data.npcs) for (const id of n.shop ?? []) ref(n.id,'items',id);
  for (const r of data.recipes) {
    ref(r.id,'npcs',r.npc);
    ref(r.id,'items',r.out);
    if (r.sectId !== undefined) ref(r.id,'sects',r.sectId);
    for (const i of r.inputs) ref(r.id,'items',i.id);
  }
  for (const q of data.quests) {
    ref(q.id,'npcs',q.giver);
    ref(q.id,'npcs',q.turnIn);
    if (q.requires !== undefined) ref(q.id,'quests',q.requires);
    if (q.zoneId !== undefined) ref(q.id,'zones',q.zoneId);
    for (const o of q.objectives) {
      if (o.type==='kill') ref(q.id,'monsters',o.monster);
      if (o.type==='collect' || o.type==='field') ref(q.id,'items',o.item);
      if (o.type==='talk') ref(q.id,'npcs',o.npc);
    }
    for (const i of q.rewards.items ?? []) ref(q.id,'items',i.id);
    if (q.rewards.weaponTier !== undefined) tier(q.id,q.rewards.weaponTier);
  }
  return errors;
}
