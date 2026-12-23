import { startTestServer } from './helpers';
import { BOSS_SCHEDULE } from '../shared/data/worldBosses';

export async function bossFixture() {
  const env = await startTestServer({spawnMonsters:false});
  const world = env.server.world;
  const {c,w} = await env.join('BossTest','u_minh');
  const p = world.sessions.get(w.selfId)!;
  const def = BOSS_SCHEDULE[0];
  p.level = def.level;
  p.refreshStats(true);
  Object.assign(p.state,def.spawn);
  const bosses = world.bosses;
  function spawn(at: number) {
    bosses.onBossSpawn(def,at);
    return bosses.active.get(def.id)!;
  }
  return {env,world,c,p,def,bosses,spawn};
}
