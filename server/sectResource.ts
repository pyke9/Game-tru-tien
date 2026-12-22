import { applyOfflineDecay, clampResource } from '../shared/sectResource';
import type { PlayerSession } from './player';
import { secToTicks } from './units';

export class SectResourceSystem {
  restore(p: PlayerSession, now: number): void {
    const def = p.sect.resource;
    const saved = clampResource(p.record.sectRes ?? 0, def.max);
    const elapsed = (now - (p.record.sectResAt ?? now)) / 1000;
    p.record.sectRes = applyOfflineDecay(saved, def.decayPerSecOutOfCombat, elapsed);
    p.record.sectResAt = now;
  }

  add(p: PlayerSession, amount: number): void {
    p.record.sectRes = clampResource((p.record.sectRes ?? 0) + amount, p.sect.resource.max);
  }

  trySpend(p: PlayerSession, amount: number): boolean {
    if (!Number.isFinite(amount) || amount < 0 || (p.record.sectRes ?? 0) < amount) return false;
    this.add(p, -amount);
    return true;
  }

  update(dt: number, players: Iterable<PlayerSession>, tick: number): void {
    for (const p of players) {
      if (tick - p.lastCombatTick >= secToTicks(6)) this.add(p, -p.sect.resource.decayPerSecOutOfCombat * dt);
    }
  }
}
