import { CLIMATE_ZONE_IDS } from '../shared/data/climate';
import { weatherAt, type EnvView, type WeatherState } from '../shared/gameClock';
import type { ServerMessage } from '../shared/protocol';

export interface EnvWorld {
  broadcast(msg: ServerMessage): void;
}

export interface EnvironmentConfig {
  dayMinutes: number;
  tz: string;
  worldSeed: number;
}

/** Đồng bộ Game Clock và Weather State, không tham gia mô phỏng chiến đấu/di chuyển. */
export class EnvironmentSystem {
  get climate() { return this.current.get('world'); }
  private current = new Map<string, WeatherState>();

  constructor(private world: EnvWorld, private cfg: EnvironmentConfig) {}

  snapshot(nowMs: number): EnvView {
    const weather = CLIMATE_ZONE_IDS.map((zoneId) => weatherAt(zoneId, nowMs, this.cfg.worldSeed));
    for (const state of weather) this.current.set(state.zoneId, state);
    return { serverMs: nowMs, dayMinutes: this.cfg.dayMinutes, tz: this.cfg.tz, weather };
  }

  update(nowMs: number): void {
    for (const zoneId of CLIMATE_ZONE_IDS) {
      const next = weatherAt(zoneId, nowMs, this.cfg.worldSeed);
      const prev = this.current.get(zoneId);
      if (!prev || prev.kind !== next.kind || prev.startMs !== next.startMs || prev.endMs !== next.endMs || prev.intensity !== next.intensity) {
        this.current.set(zoneId, next);
        this.world.broadcast({ t: 'weather', w: next });
      }
    }
  }
}
