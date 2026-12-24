import { REALMS, expToNext, realmForLevel } from '../progression';
import { getMonster, HUNTING_GROUNDS } from './monsters';
import { getItem } from './items';
export { DAILY_RESET } from '../serverTime';

export const DAILY_COUNT = 5;
export const DAILY_MIN_LEVEL = 10;
export type DailyGoal =
  | { kind: 'kill'; monsterId: string; count: number }
  | { kind: 'collect'; itemId: string; count: number }
  | { kind: 'worldboss' | 'pvp'; count: number };
export interface DailyQuestDef { id: string; realmId: string; goal: DailyGoal; name: string }
export interface DailyState {
  date: number;
  quests: { id: string; progress: number; done: boolean }[];
  chestClaimed: boolean;
}

export const DAILY_QUESTS: DailyQuestDef[] = REALMS.flatMap((realm,i) => {
  const monsters = i === 0 ? ['thach_khoi','hac_lang','moc_linh'] :
    HUNTING_GROUNDS.filter(g => g.minLevel >= realm.minLevel && g.minLevel <= realm.maxLevel)
      .slice(0,3).map(g => g.monster.id);
  const materials = i === 0 ? ['mat_thach_phien','mat_hac_mao'] : ['mat_tier_'+(3+i),'mat_luyen_thach'];
  const goals: DailyGoal[] = [
    ...monsters.map(monsterId => ({kind:'kill' as const, monsterId, count:10})),
    ...materials.map(itemId => ({kind:'collect' as const, itemId, count:3})),
    {kind:'worldboss',count:1}, {kind:'pvp',count:1},
  ];
  return goals.map(goal => {
    const target = goal.kind === 'kill' ? goal.monsterId : goal.kind === 'collect' ? goal.itemId : goal.kind;
    const name = goal.kind === 'kill' ? 'Hạ '+getMonster(target)!.name :
      goal.kind === 'collect' ? 'Thu thập '+getItem(target)!.name :
      goal.kind === 'worldboss' ? 'Góp sức hạ boss thế giới' : 'Thắng PvP hợp lệ';
    return {id:realm.id+'_'+target, realmId:realm.id, goal, name};
  });
});
export const dailyById = new Map(DAILY_QUESTS.map(q => [q.id,q]));
export function dailyReward(level: number) {
  return {exp: Math.round(expToNext(level)*0.08), gold: 50*level};
}

export function dailyList(level: number, character: number, date: number): DailyState | undefined {
  if (level < DAILY_MIN_LEVEL) return;
  const realm = realmForLevel(level).id;
  const pool = DAILY_QUESTS.filter(q => q.realmId === realm);
  let seed = Math.imul(character, 2654435761) ^ Math.floor(date/60000);
  for (let i=pool.length-1;i>0;i--) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i+1));
    [pool[i],pool[j]] = [pool[j],pool[i]];
  }
  return {date, quests:pool.slice(0,DAILY_COUNT).map(q => ({id:q.id,progress:0,done:false})), chestClaimed:false};
}
