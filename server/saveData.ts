import { ACHIEVEMENTS, GROUP_NAMES, type AchGroup, type AchievementView } from '../shared/data/achievements';
import { DAILY_COUNT, dailyById } from '../shared/data/dailyQuests';
import { getMount } from '../shared/data/mounts';
import { getSect } from '../shared/data/sects';
import { sectSkills } from '../shared/data/skills';
import { getPet, PET_CARRY_MAX, PET_MIN_LEVEL, petExpToNext, type PetRecord } from '../shared/data/spiritPets';
import { MAX_LEVEL } from '../shared/progression';
import { maxSkillLevel, SKILL_LEVEL_MAX } from '../shared/skillScaling';
import type { CharacterRecord } from './characterStore';
import type { Logger } from './logger';

const list = <T>(value?: T[]): T[] => Array.isArray(value) ? value : [];
const natural = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const achievementIds = new Set(ACHIEVEMENTS.map(a => a.id));

// Validate the old point balance before removing retired skills. Only those ranks
// are refunded when the rest of the allocation was valid.
function skills(r: Partial<CharacterRecord>, level: number, warn: (key: string) => void) {
  const sect = getSect(r.sectId ?? '');
  const dao = level >= 31 && sect?.daoPaths.some(d => d.id === r.dao) ? r.dao! : null;
  if (r.dao != null && !dao) warn('dao');
  const unlocked = sectSkills(sect?.id ?? '',dao).filter(s => s.unlockLevel <= level);
  const levels: Record<string,number> = Object.fromEntries(unlocked.map(s => [s.id,1]));
  const saved = r.skillLevels ?? {};
  let invalid = typeof saved !== 'object' || Array.isArray(saved);
  let spent = 0;
  let retained = 0;
  for (const [id,rank] of Object.entries(saved)) {
    const skill = unlocked.find(s => s.id === id);
    if (!skill) warn('skillLevels.'+id);
    if (!Number.isInteger(rank) || rank < 1 || rank > SKILL_LEVEL_MAX) {
      invalid = true;
      continue;
    }
    spent += rank-1;
    if (!skill) continue;
    if (rank > maxSkillLevel(level) || (!skill.slot && rank !== 1)) invalid = true;
    retained += rank-1;
    levels[id] = rank;
  }
  if (invalid || spent > level-1 || (r.skillPoints !== undefined && r.skillPoints !== level-1-spent)) {
    warn('skillPoints/skillLevels');
    for (const id of Object.keys(levels)) levels[id] = 1;
    retained = 0;
  }
  return {dao,skillLevels:levels,skillPoints:level-1-retained,skillResets:natural(r.skillResets)?r.skillResets:0};
}

export function cleanSave(r: Partial<CharacterRecord>, log?: Logger) {
  const issues = new Set<string>();
  const warn = (key: string) => { issues.add(key); };
  const level = natural(r.level) ? Math.max(1,Math.min(MAX_LEVEL,r.level)) : 1;
  const tree = skills(r,level,warn);
  const mounts = [...new Set(list(r.mounts).filter(id => !!getMount(id)))];
  if (mounts.length !== (r.mounts?.length ?? 0)) warn('mounts');

  const pets: PetRecord[] = [];
  for (const pet of list(r.pets)) {
    const id = pet?.id;
    if (typeof id !== 'string' || !getPet(id) || !/^[^#]+(?:#(?:[2-9]|10))?$/.test(id) ||
        pets.some(p => p.id === id) || pets.length >= PET_CARRY_MAX) {
      warn('pets');
      continue;
    }
    const lv = natural(pet.level) ? Math.max(1,Math.min(level,pet.level)) : 1;
    const exp = Number.isFinite(pet.exp) && pet.exp >= 0 && pet.exp < petExpToNext(lv) ? pet.exp : 0;
    if (lv !== pet.level || exp !== pet.exp) warn('pets.level/exp');
    pets.push({id,level:lv,exp});
  }
  const activePet = level >= PET_MIN_LEVEL && pets.some(p => p.id === r.activePet) ? r.activePet! : null;
  if (r.activePet != null && !activePet) warn('activePet');

  const a = r.achievements;
  const earned = [...new Set(list(a?.earned).filter(id => achievementIds.has(id)))];
  if (earned.length !== (a?.earned?.length ?? 0)) warn('achievements.earned');
  const progress: AchievementView['progress'] = {};
  for (const [key,value] of Object.entries(a?.progress ?? {})) {
    if (Object.hasOwn(GROUP_NAMES,key) && natural(value)) progress[key as AchGroup] = value;
    else warn('achievements.progress');
  }
  const title = ACHIEVEMENTS.some(d => d.titleId === a?.title && earned.includes(d.id)) ? a!.title : null;
  if (a?.title != null && !title) warn('achievements.title');

  const d = r.daily;
  const seen = new Set<string>();
  const quests = list(d?.quests).flatMap(q => {
    const def = dailyById.get(q?.id);
    if (!def || seen.has(q.id) || seen.size >= DAILY_COUNT) {
      warn('daily.quests');
      return [];
    }
    seen.add(q.id);
    const count = def.goal.count;
    const progress = q.done === true ? count : Math.min(count,natural(q.progress)?q.progress:0);
    return [{id:q.id,progress,done:progress===count}];
  });
  const daily = d && Number.isSafeInteger(d.date) && (quests.length || d.chestClaimed === true)
    ? {date:d.date,quests,chestClaimed:d.chestClaimed===true} : undefined;
  const b = r.bossRewards;
  const bossRewards = b && typeof b.date === 'string' && natural(b.count) ? {...b} : undefined;
  if (issues.size) log?.warn('Sửa dữ liệu nhân vật id '+(r.id ?? '?'), {id:r.id,fields:[...issues]});
  return {level,...tree,mounts,pets,activePet,petReadyAt:natural(r.petReadyAt)?r.petReadyAt:0,
    achievements:{earned,progress,title},daily,bossRewards};
}
