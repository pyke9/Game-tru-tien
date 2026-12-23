import { expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { activeBossWindow, bossCuesBetween, lastDailyReset, nextBossSpawns } from '../shared/serverTime';
import { ServerClock } from '../server/serverClock';

it('Property 62: cues fire once across tick boundaries and midnight', () => {
  fc.assert(fc.property(fc.integer({min: 1, max: 700000}), gap => {
    const at = Date.UTC(2026, 1, 2, 5);
    const events: number[] = [];
    const clock = new ServerClock({
      onBossCue: (_, s) => events.push(s), onBossSpawn: (_, t) => events.push(t),
      onDailyReset: () => events.push(-1),
    }, 'Asia/Ho_Chi_Minh', at - 700001);
    for (const t of [at-gap, at-gap, at-60000, at, at+1]) clock.tick(t);
    expect(events).toEqual([600,300,60,at]);
    const midnight = at - 5*3600000;
    const cues = bossCuesBetween(midnight-gap, midnight, ['00:00'], 'UTC');
    expect(cues.map(c => c.offsetSec)).toEqual([600,300,60].filter(s => s*1000 < gap));
  }), PBT_PARAMS);
});

it('Property 105: local schedule and reset boundaries', () => {
  fc.assert(fc.property(fc.integer({min:0,max:3000}), fc.constantFrom(
    ['UTC',0] as const, ['Asia/Kolkata',330] as const, ['Asia/Ho_Chi_Minh',420] as const,
  ), (day,[tz,offset]) => {
    const at = Date.UTC(2024,0,1+day,5,-offset);
    expect(lastDailyReset(at,'05:00',tz)).toBe(at);
    expect(lastDailyReset(at-1,'05:00',tz)).toBe(at-86400000);
    expect(nextBossSpawns(at,['05:00','06:00'],tz)).toEqual([at+3600000,at+86400000]);
    expect(activeBossWindow(at,['05:00'],1800,tz)).toBe(at);
    expect(activeBossWindow(at+1800000,['05:00'],1800,tz)).toBeNull();
  }), PBT_PARAMS);
  expect(nextBossSpawns(Date.UTC(2026,2,8,6),['02:30'],'America/New_York')[0]).toBe(Date.UTC(2026,2,9,6,30));
});
