import { BOSS_SCHEDULE, type WorldBossDef } from '../shared/data/worldBosses';
import { BOSS_CUE_OFFSETS_SEC, DAILY_RESET, DEFAULT_TZ, nextBossSpawns } from '../shared/serverTime';

interface ClockEvents {
  onBossCue(def: WorldBossDef, seconds: number): void;
  onBossSpawn(def: WorldBossDef, spawnMs: number): void;
  onDailyReset(at: number): void;
}

// Resolve local times only when the schedule advances, never in the simulation hot path.
export class ServerClock {
  private nextReset: number;
  private previous: number;
  private entries: { def: WorldBossDef; nextMs: number }[];
  constructor(private events: ClockEvents, readonly tz = DEFAULT_TZ, now = Date.now()) {
    this.previous = now;
    this.nextReset = nextBossSpawns(now, [DAILY_RESET], tz)[0];
    this.entries = BOSS_SCHEDULE.map(def => ({ def, nextMs: nextBossSpawns(now, def.times, tz)[0] }));
  }

  schedule() {
    return this.entries.map(({ def, nextMs }) => ({
      id: def.id, name: def.name, zone: def.zone, level: def.level, times: def.times, nextMs, ...def.spawn,
    }));
  }

  tick(now: number): void {
    if (now <= this.previous) return;
    const due: { at: number; run: () => void }[] = [];
    while (this.nextReset <= now) {
      const at = this.nextReset;
      due.push({ at, run: () => this.events.onDailyReset(at) });
      this.nextReset = nextBossSpawns(at, [DAILY_RESET], this.tz)[0];
    }
    for (const entry of this.entries) {
      const { def } = entry;
      while (true) {
        const spawn = entry.nextMs;
        for (const seconds of BOSS_CUE_OFFSETS_SEC) {
          const at = spawn - seconds * 1000;
          if (this.previous < at && at <= now) due.push({ at, run: () => this.events.onBossCue(def, seconds) });
        }
        if (spawn > now) break;
        due.push({ at: spawn, run: () => this.events.onBossSpawn(def, spawn) });
        entry.nextMs = nextBossSpawns(spawn, def.times, this.tz)[0];
      }
    }
    this.previous = now;
    for (const event of due.sort((a, b) => a.at - b.at)) event.run();
  }
}
