import {
  BOSS_SCHEDULE, BOSS_DURATION_SEC, BOSS_LEASH_M, BOSS_CONTRIB_MIN_PCT, BOSS_CONTRIB_DROP_SEC,
  BOSS_CONTRIB_FAR_M, BOSS_REWARD_DAILY_CAP, BOSS_OVERLEVEL_GOLD_ONLY, BOSS_VIEW_M, type WorldBossDef,
} from '../shared/data/worldBosses';
import { realmForLevel } from '../shared/progression';
import type { BossView } from '../shared/protocol';
import { activeBossWindow, lastDailyReset, DAILY_RESET } from '../shared/serverTime';
import type { Logger } from './logger';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import type { ServerStateStore } from './serverState';
import { dist2, secToTicks, type Unit } from './units';
import type { World } from './world';

export interface Contribution { dmg: number; healEff: number; dmgTaken: number; lastTick: number }
export const score = (c: Contribution) => c.dmg + c.healEff + c.dmgTaken * 0.5;
export function rewardTier(rank: number) { return rank <= 3 ? 0 : rank <= 10 ? 1 : 2; }
export function eligibility(level: number, bossLevel: number, points: number, maxHp: number) {
  if (level < realmForLevel(bossLevel).minLevel || points < maxHp * BOSS_CONTRIB_MIN_PCT) return 'none';
  return level > bossLevel + BOSS_OVERLEVEL_GOLD_ONLY ? 'gold' : 'full';
}

interface Encounter {
  def: WorldBossDef;
  monster: Monster;
  spawnMs: number;
  contrib: Map<number, Contribution>;
  ranks?: [number, number][];
}
const key = (id: string, at: number) => 'boss:' + id + ':' + at;
const duration = BOSS_DURATION_SEC * 1000;

export class BossSystem {
  readonly active = new Map<string, Encounter>();
  constructor(private world: World, private store: ServerStateStore, private log: Logger, readonly tz: string) {}

  onBossCue(def: WorldBossDef, seconds: number): void {
    this.world.broadcast({ t: 'sys', text: def.name + ' sẽ xuất hiện ở ' + def.zone + ' sau ' + seconds / 60 + ' phút.' });
  }

  onBossSpawn(def: WorldBossDef, spawnMs: number, now = spawnMs): void {
    if (this.active.has(def.id) || now < spawnMs || now >= spawnMs + duration) return;
    const state = this.store.get<{ state: string }>(key(def.id, spawnMs));
    if (state && state.state !== 'spawned') return;
    const monster = this.world.monsters.spawnAt(def.monsterId, def.level, def.spawn.x, def.spawn.z);
    if (!monster) throw new Error('Missing boss ' + def.monsterId);
    this.active.set(def.id, { def, monster, spawnMs, contrib: new Map() });
    this.store.set(key(def.id, spawnMs), { state: 'spawned', at: now });
    this.world.broadcast({ t: 'sys', text: def.name + ' đã xuất hiện ở ' + def.zone + '!' });
    this.log.info('Boss xuất hiện', { boss: def.id, spawnMs, restored: !!state });
  }

  restoreAfterRestart(now: number): void {
    for (const def of BOSS_SCHEDULE) {
      const spawn = activeBossWindow(now, def.times, BOSS_DURATION_SEC, this.tz);
      if (spawn !== null) this.onBossSpawn(def, spawn, now);
    }
  }

  private valid(enc: Encounter, id: number, c: Contribution): boolean {
    const p = this.world.sessions.get(id);
    return !!p && this.world.tick - c.lastTick < secToTicks(BOSS_CONTRIB_DROP_SEC)
      && dist2(p.state, enc.monster) <= BOSS_CONTRIB_FAR_M;
  }

  private prune(enc: Encounter): void {
    for (const [id, c] of enc.contrib) if (!this.valid(enc, id, c)) {
      enc.contrib.delete(id);
      enc.ranks = undefined;
    }
  }

  update(now: number): void {
    for (const enc of this.active.values()) {
      const { monster: m, spawnMs, def } = enc;
      if (now >= spawnMs + duration) {
        this.store.set(key(def.id, spawnMs), { state: 'left', at: now });
        this.active.delete(def.id);
        this.world.monsters.removeTemporary(m);
        this.world.broadcast({ t: 'sys', text: def.name + ' đã rời ' + def.zone + '.' });
        this.log.info('Boss rời đi', { boss: def.id, spawnMs });
        continue;
      }
      if (dist2(m, def.spawn) > BOSS_LEASH_M) this.world.monsters.returnWorldBoss(m);
      this.prune(enc);
    }
  }

  addContribution(bossId: string, playerId: number, kind: 'dmg' | 'healEff' | 'dmgTaken', amount: number): void {
    const enc = this.active.get(bossId);
    if (!enc || !Number.isFinite(amount) || amount <= 0) return;
    const tick = this.world.tick;
    const old = enc.contrib.get(playerId);
    const c = old && this.valid(enc, playerId, old) ? old : { dmg: 0, healEff: 0, dmgTaken: 0, lastTick: tick };
    c.lastTick = tick;
    if (!this.valid(enc, playerId, c)) return;
    c[kind] += amount;
    enc.contrib.set(playerId, c);
    enc.ranks = undefined;
  }

  damage(src: Unit | null, dst: Unit, amount: number): void {
    const owner = src?.owner ?? src;
    for (const { def, monster } of this.active.values()) {
      if (dst === monster && owner?.kind === 'player') this.addContribution(def.id, owner.id, 'dmg', amount);
      if (src === monster && dst.kind === 'player') this.addContribution(def.id, dst.id, 'dmgTaken', amount);
    }
  }

  heal(src: Unit, dst: Unit, actual: number): void {
    if (src.kind !== 'player' || dst.kind !== 'player' || actual <= 0) return;
    for (const enc of this.active.values()) {
      const c = enc.contrib.get(dst.id);
      if (c && this.valid(enc, dst.id, c) && score(c) > 0) this.addContribution(enc.def.id, src.id, 'healEff', actual);
    }
  }

  private ranks(enc: Encounter): [number, number][] {
    return enc.ranks ??= Array.from(enc.contrib, ([id, c]): [number, number] => [id, score(c)])
      .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  }

  snapshot(p: PlayerSession): BossView | undefined {
    for (const enc of this.active.values()) {
      const { monster: m, def } = enc;
      if (dist2(m, p.state) > BOSS_VIEW_M) continue;
      const ranks = this.ranks(enc);
      return { id: def.id, name: def.name, hp: Math.ceil(m.hp), maxHp: m.maxHp,
        endsAt: enc.spawnMs + duration, top: ranks.slice(0, 10),
        myRank: ranks.findIndex(([id]) => id === p.id) + 1 || null };
    }
  }

  onBossKilled(m: Monster, now: number): void {
    const enc = this.active.get(m.def.id);
    if (!enc || m !== enc.monster) return;
    if (now >= enc.spawnMs + duration) return this.update(now);
    this.prune(enc);
    const { def, spawnMs } = enc;
    this.active.delete(def.id);
    this.store.set(key(def.id, spawnMs), { state: 'killed', at: now });
    this.world.monsters.removeTemporary(m);
    this.world.broadcast({ t: 'sys', text: def.name + ' đã bị hạ tại ' + def.zone + '!' });
    this.log.info('Boss bị hạ', { boss: def.id, spawnMs });
    const date = new Date(lastDailyReset(now, DAILY_RESET, this.tz)).toISOString();
    this.ranks(enc).forEach(([id, points], i) => {
      const p = this.world.sessions.get(id)!;
      const kind = eligibility(p.level, def.level, points, m.maxHp);
      if (kind === 'none') return;
      this.world.achievements.check(p,'worldboss');
      this.world.daily.onBossReward(p);
      const old = p.record.bossRewards;
      const count = old?.date === date ? old.count : 0;
      if (count >= BOSS_REWARD_DAILY_CAP) return this.world.sys(p, 'Đã đạt giới hạn 2 lần thưởng boss hôm nay.');
      p.record.bossRewards = { date, count: count + 1 };
      const rank = i + 1;
      const reward = this.world.loot.reward(p, def.rewardTiers[rewardTier(rank)], m, this.world.tick, kind === 'gold');
      this.world.notify(p, def.name + ' · Hạng ' + rank + ' · +' + reward.gold + ' vàng' +
        (reward.items.length ? ' · Nhặt vật phẩm tại chỗ boss trong 120 giây.' : ''), 'loot');
      this.log.info('Thưởng boss', { boss: def.id, spawnMs, characterId: p.record.id, points, rank, ...reward });
    });
  }
}
