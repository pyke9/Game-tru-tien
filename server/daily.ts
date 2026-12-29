import { dailyById, dailyList, dailyReward, DAILY_MIN_LEVEL, DAILY_COUNT, type DailyGoal } from '../shared/data/dailyQuests';
import { lastDailyReset, nextBossSpawns, DAILY_RESET } from '../shared/serverTime';
import { realmForLevel } from '../shared/progression';
import { MIND } from '../shared/breakthrough';
import { atWar } from '../shared/combat';
import type { World } from './world';
import type { PlayerSession } from './player';

export class DailySystem {
  resetAt: number;
  constructor(private world: World, private tz: string) {
    this.resetAt = nextBossSpawns(Date.now(),[DAILY_RESET],tz)[0];
  }

  onServerReset(now: number): void {
    this.resetAt = nextBossSpawns(now,[DAILY_RESET],this.tz)[0];
    for (const p of this.world.sessions.values()) {
      this.ensureForPlayer(p,now);
      this.world.kin.send(p);
      this.world.path.send(p);
    }
  }

  ensureForPlayer(p: PlayerSession, now = Date.now()): void {
    const date = lastDailyReset(now,DAILY_RESET,this.tz);
    const d = p.record.daily;
    if (p.level < DAILY_MIN_LEVEL) {
      delete p.record.daily;
      return;
    }
    if (d?.date === date && Array.isArray(d.quests) && d.quests.length === DAILY_COUNT &&
        d.quests.every(q => {
          const def = q && dailyById.get(q.id);
          return def && Number.isInteger(q.progress) && q.progress >= 0 && q.progress <= def.goal.count &&
            q.done === (q.progress === def.goal.count);
        }) && new Set(d.quests.map(q => q.id)).size === DAILY_COUNT) return;
    const fresh = dailyList(p.level,p.record.id,date)!;
    // A retired objective must not reset today's completed tasks or chest.
    if (d?.date === date && Array.isArray(d.quests)) {
      const kept = d.quests.filter(q => q && dailyById.has(q.id));
      fresh.quests = [...kept,...fresh.quests.filter(q => !kept.some(old => old.id === q.id))].slice(0,DAILY_COUNT);
      fresh.chestClaimed = d.chestClaimed;
    }
    p.record.daily = fresh;
    this.world.persist(p);
  }

  onKill(p: PlayerSession, id: string) { this.advance(p,'kill',id); }
  onCollect(p: PlayerSession, id: string, n=1) { this.advance(p,'collect',id,n); }
  onBossReward(p: PlayerSession) { this.advance(p,'worldboss'); }
  onPvpWin(p: PlayerSession, victim: PlayerSession, tick: number) {
    const side = (u: PlayerSession) => ({...u.state, faction:u.faction,guild:u.guild,wars:u.wars});
    if (!victim.pk && !atWar(side(p),side(victim))) return;
    if (this.world.karma.record(p.record.id,victim.record.id,tick)) this.advance(p,'pvp');
  }

  private advance(p: PlayerSession, kind: DailyGoal['kind'], target?: string, n=1) {
    const d = p.record.daily;
    if (!d || n <= 0) return;
    for (const q of d.quests) {
      const def = dailyById.get(q.id)!;
      const g = def.goal;
      if (q.done || g.kind !== kind || (g.kind === 'kill' && g.monsterId !== target) ||
          (g.kind === 'collect' && g.itemId !== target)) continue;
      q.progress = Math.min(g.count,q.progress+n);
      if (q.progress === g.count) {
        q.done = true;
        this.complete(p,def.name);
      }
      this.world.persist(p);
    }
  }

  private complete(p: PlayerSession, name: string) {
    const d = p.record.daily!;
    const {exp,gold} = dailyReward(p.level);
    this.world.items.addGold(p,gold);
    if (exp) this.world.grantExp(p,exp);
    this.world.cultivation?.addMind(p,MIND.daily);
    this.world.notify(p,name+' · +'+exp+' kinh nghiệm · +'+gold+' vàng','quest');
    this.world.achievements.check(p,'daily');
    this.world.path?.onDaily(p);
    if (!d.chestClaimed && d.quests.every(q => q.done)) {
      d.chestClaimed = true;
      this.world.grantItem(p,'daily_'+realmForLevel(p.level).id,1);
      this.world.notify(p,'Hoàn thành 5 nhiệm vụ ngày, nhận rương cảnh giới!','quest');
    }
    this.world.items.changed(p);
  }
}
