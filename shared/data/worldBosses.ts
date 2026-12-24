import { BOSS_LOOT, type LootTable } from './loot';
import { getMonster, HUNTING_GROUNDS } from './monsters';
import { realmForLevel } from '../progression';
export { BOSS_CUE_OFFSETS_SEC } from '../serverTime';

export const BOSS_DURATION_SEC = 1800;
export const BOSS_LEASH_M = 40;
export const BOSS_CONTRIB_MIN_PCT = 0.005;
export const BOSS_CONTRIB_DROP_SEC = 60;
export const BOSS_CONTRIB_FAR_M = 100;
export const BOSS_REWARD_DAILY_CAP = 2;
export const BOSS_OVERLEVEL_GOLD_ONLY = 10;
export const BOSS_VIEW_M = 200;

export interface WorldBossDef {
  id: string;
  name: string;
  monsterId: string;
  realmId: string;
  zoneId: string;
  zone: string;
  spawn: { x: number; z: number };
  level: number;
  times: [string, string];
  rewardTiers: [LootTable, LootTable, LootTable];
}

function schedule(id: string, level: number, zoneId: string, x: number, z: number, times: WorldBossDef['times']): WorldBossDef {
  return {
    id, monsterId: id, name: getMonster(id)!.name, level, realmId: realmForLevel(level).id,
    zoneId, zone: HUNTING_GROUNDS.find(g => g.id === zoneId)!.name, spawn: { x, z },
    times, rewardTiers: BOSS_LOOT[id].map((table,i) => ({
      ...table, drops:[...table.drops,
        {item:'mount_tu_lan',chance:[0.08,0.05,0.02][i]},
        {item:'pet_thanh_dieu',chance:[0.12,0.08,0.04][i]}],
    })) as WorldBossDef['rewardTiers'],
  };
}

export const BOSS_SCHEDULE: readonly WorldBossDef[] = [
  schedule('bach_nha', 15, 'suong_lam', -241, -148, ['12:00', '19:00']),
  schedule('liet_diem', 30, 'xich_van', 301, -103, ['12:30', '19:30']),
  schedule('ngan_ha', 45, 'thien_kieu', 1, 315, ['13:00', '20:00']),
  schedule('tran_thien', 60, 'vo_cuc', -374, -78, ['13:30', '20:30']),
];
