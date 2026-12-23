import type { WebSocket } from 'ws';
import { PlayerSession } from '../server/player';
import { SkillSystem } from '../server/skillSystem';
import { migrateRecord } from '../server/characterStore';
import { getHeightfield } from '../shared/terrain';
import { spawnState } from '../shared/movement';

export function skillPlayer(level: number, sectId: string, id = 1) {
  const hf = getHeightfield();
  const record = migrateRecord({ name: 'DaoTest', level, sectId, gold: 1000000 });
  const p = new PlayerSession(id, {} as WebSocket, record, spawnState(hf, 60, 60), hf);
  const sys = new SkillSystem(() => 1000, () => {});
  sys.restore(p);
  return { p, sys };
}
