import { secToTicks } from './units';

// Character ids survive reconnects. A repeat does not extend the original window.
export class KarmaSystem {
  private pairs = new Map<string,number>();
  inWindow(killer: number, victim: number, tick: number): boolean {
    return (this.pairs.get(killer+':'+victim) ?? -1) > tick;
  }
  record(killer: number, victim: number, tick: number): boolean {
    if (killer === victim || this.inWindow(killer,victim,tick)) return false;
    for (const [key,end] of this.pairs) {
      if (end > tick) break;
      this.pairs.delete(key);
    }
    this.pairs.set(killer+':'+victim,tick+secToTicks(600));
    return true;
  }
}
