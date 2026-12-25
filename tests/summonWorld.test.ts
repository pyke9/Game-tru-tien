import { SNAPSHOT_EVERY_TICKS } from '../shared/constants';
import { QUESTS } from '../shared/data/quests';
import type { ServerMessage } from '../shared/protocol';
import { ItemSystem } from '../server/items';
import { createLogger } from '../server/logger';
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expForKill } from '../shared/combat';
import { MONSTERS, monsterExp } from '../shared/data/monsters';
import { getSummon } from '../shared/data/summons';
import { expToNext } from '../shared/progression';
import { startTestServer, type TestEnv } from './helpers';
import { PBT_PARAMS } from './arbitraries';

/** Bán kính AOI của snapshot (`AOI_RADIUS` trong `server/world.ts`). */
const AOI_RADIUS = 200;

let env: TestEnv | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  await env?.close();
  env = null;
});

const summonsOf = (e: TestEnv, ownerId: number) =>
  [...e.server.world.summons.units.values()].filter((s) => s.ownerId === ownerId);

describe('Summon và World', () => {
  // Feature: gameplay-polish-pre-deploy, Property 15: Chủ chết, thoát game hoặc về chọn nhân vật xoá sạch Summon của chủ
  it('15 clears every summon of the owner on death, disconnect and return to character select', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const world = env.server.world;
    const { c: observer, w: other } = await env.join('Quan Sat', 'lang_tieu');
    const sentinel = world.summons.spawn(world.sessions.get(other.selfId)!, getSummon('hon_ma')!, 600, 1, world.tick)!;
    let { c, w } = await env.join('Chu Trieu Hoi', 'u_minh');
    let owner = world.sessions.get(w.selfId)!;

    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 3 }), fc.constantFrom('die' as const, 'leave' as const, 'disconnect' as const), async (n, action) => {
        for (let i = 0; i < n; i++) world.summons.spawn(owner, getSummon('hon_ma')!, 30, 8, world.tick);
        expect(summonsOf(env!, owner.id)).toHaveLength(n);

        if (action === 'die') {
          world.combat.kill(null, owner);
          expect(summonsOf(env!, owner.id)).toHaveLength(0);
          // Hồi sinh tại chỗ để lần lặp sau dùng lại cùng phiên.
          owner.alive = true;
          owner.hp = owner.maxHp;
          owner.statuses = [];
        } else if (action === 'disconnect') {
          c.close();
          await observer.waitFor('pleave', msg => msg.id === owner.id);
          expect(summonsOf(env!, owner.id)).toHaveLength(0);
          ({ c, w } = await env!.join('Chu Trieu Hoi', 'u_minh'));
          owner = world.sessions.get(w.selfId)!;
        } else {
          owner.lastCombatTick = -100000;
          c.send({ t: 'leave' });
          const back = await c.waitFor('chars');
          expect(summonsOf(env!, owner.id)).toHaveLength(0);
          c.send({ t: 'play', id: back.chars[0].id });
          const again = await c.waitFor('welcome');
          owner = world.sessions.get(again.selfId)!;
          expect(owner).toBeDefined();
        }
        expect(world.getUnit(sentinel.id)).toBe(sentinel);
      }),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 16: Summon bị diệt không tạo kinh nghiệm hay đồ rơi
  it('16 gives no experience, loot or quest progress when a summon dies', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const world = env.server.world;
    const { w } = await env.join('Nan Nhan', 'u_minh');
    const { w: ow } = await env.join('Nguoi Danh', 'lang_tieu');
    const owner = world.sessions.get(w.selfId)!;
    const other = world.sessions.get(ow.selfId)!;
    const monster = world.monsters.spawnAt('da_tru', 5, owner.state.x + 4, owner.state.z)!;
    const loot = vi.spyOn(world.items, 'dropLoot');
    const quest = vi.spyOn(world.quests, 'onKill');

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 3 }),
        fc.constantFrom('none' as const, 'monster' as const, 'other' as const, 'owner' as const),
        async (n, source) => {
          for (let i = 0; i < n; i++) world.summons.spawn(owner, getSummon('phan_than')!, 30, 8, world.tick);
          const summons = summonsOf(env!, owner.id);
          expect(summons).toHaveLength(n);
          const expBefore = new Map([...world.sessions.values()].map((p) => [p.id, p.record.exp]));
          loot.mockClear();
          quest.mockClear();

          world.combat.drainEvents();
          const killer = source === 'none' ? null : source === 'monster' ? monster : source === 'other' ? other : owner;
          for (const s of summons) {
            world.combat.kill(killer, s);
            expect(world.getUnit(s.id)).toBeUndefined();
          }

          expect(world.combat.drainEvents().map(e => e.ev)).toEqual(
            summons.map(s => ({ k: 'die', d: s.id, s: killer?.id ?? null })),
          );
          expect(loot).not.toHaveBeenCalled();
          expect(quest).not.toHaveBeenCalled();
          for (const p of world.sessions.values()) expect(p.record.exp).toBe(expBefore.get(p.id));
        },
      ),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 17: Summon hạ quái tính kinh nghiệm và đồ rơi giống hệt chủ tự hạ
  it('17 credits the owner exactly like an owner kill when the summon lands the kill', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const world = env.server.world;
    const { w } = await env.join('Tho San', 'u_minh');
    const owner = world.sessions.get(w.selfId)!;
    // Replay the real drop table with identical random rolls for each pair of kills.
    let roll = 0;
    const items = new ItemSystem(world, createLogger({ console: false }), () => roll);
    const loot = vi.spyOn(world.items, 'dropLoot').mockImplementation(items.dropLoot.bind(items));
    const quest = vi.spyOn(world.quests, 'onKill');
    const initial = structuredClone(owner.record);
    fc.assert(
      fc.property(
        // Scheduled bosses pay contributors separately (bossReward.test.ts).
        fc.constantFrom(...MONSTERS.filter(m => !m.worldBoss)),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 999 }),
        fc.constantFrom('hon_ma', 'phan_than'),
        (def, monsterLevel, playerLevel, random, kind) => {
          roll = random / 1000;
          const kill = (bySummon: boolean) => {
            // Level-ups can add optional fields (notably daily) absent from the original level-one save.
            // Reset these too, or a later case can earn a previous case's daily completion bonus.
            for (const key of Object.keys(owner.record)) {
              if (!Object.hasOwn(initial, key)) Reflect.deleteProperty(owner.record, key);
            }
            Object.assign(owner.record, structuredClone(initial));
            owner.level = playerLevel;
            owner.record.exp = 0;
            owner.refreshStats(true);
            for (const q of QUESTS) {
              if (q.objectives.some(o => o.type === 'kill' && o.monster === def.id))
                owner.record.quests.active[q.id] = q.objectives.map(() => 0);
            }
            const m = world.monsters.spawnAt(def.id, monsterLevel, owner.state.x + 3, owner.state.z)!;
            const killer = bySummon ? world.summons.spawn(owner, getSummon(kind)!, 30, 1, world.tick)! : owner;
            loot.mockClear();
            quest.mockClear();
            world.combat.kill(killer, m);
            expect(loot).toHaveBeenCalledTimes(1);
            expect(loot).toHaveBeenCalledWith(def.id, owner, [owner]);
            expect(quest).toHaveBeenCalledTimes(1);
            expect(quest).toHaveBeenCalledWith(owner, def.id);
            const gained = owner.record.exp + totalExpToLevel(playerLevel, owner.level);
            expect(gained).toBe(expForKill(monsterExp(def, monsterLevel), playerLevel, monsterLevel));
            world.monsters.monsters.delete(m.id);
            world.summons.removeAllOf(owner.id);
            const { level, exp, bag, gold, quests } = owner.record;
            return structuredClone({ level, exp, bag, gold, quests });
          };
          expect(kill(true)).toEqual(kill(false));
        },
      ),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 19: Summon tuân theo cùng bán kính hiển thị (AOI) như đơn vị khác
  it('19 includes a summon in the snapshot iff it is within the shared AOI radius', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const world = env.server.world;
    const { w } = await env.join('Chu Xa', 'u_minh');
    const { c: obs, w: ow } = await env.join('Nguoi Xem', 'lang_tieu');
    const owner = world.sessions.get(w.selfId)!;
    const observer = world.sessions.get(ow.selfId)!;
    // Chủ và Summon đứng yên ở (100, 100) (ngoài vùng an toàn, Summon không bị gọi về).
    owner.state = { ...owner.state, x: 100, z: 100 };
    const s = world.summons.spawn(owner, getSummon('hon_ma')!, 600, 1, world.tick)!;
    s.moveTo(100, 100);

    // Snapshot thật ở hai bên biên 200 m.
    for (const [d, expected] of [
      [150, true],
      [200, true],
      [201, false],
      [260, false],
    ] as const) {
      observer.state = { ...observer.state, x: 100 + d, z: 100 };
      const snap = await obs.snap(m => m.you.x === 100 + d);
      expect(snap.ms.some((row) => row[0] === s.id)).toBe(expected);
    }
    // Step the server synchronously and inspect the actual serialized snapshot.
    const sent = vi.spyOn(observer.ws, 'send').mockImplementation(() => {});
    fc.assert(
      fc.property(fc.integer({ min: -250, max: 250 }), fc.integer({ min: -250, max: 250 }), (dx, dz) => {
        observer.state = { ...observer.state, x: 100 + dx, z: 100 + dz };
        observer.lastInputAt = Date.now();
        sent.mockClear();
        do { world.step(); } while (world.tick % SNAPSHOT_EVERY_TICKS !== 0);
        const snap = sent.mock.calls.map(([data]) => JSON.parse(String(data)) as ServerMessage)
          .find(m => m.t === 'snap');
        expect(snap?.ms.some(row => row[0] === s.id)).toBe(Math.hypot(dx, dz) <= AOI_RADIUS);
      }),
      PBT_PARAMS,
    );
  });
});

function totalExpToLevel(from: number, to: number): number {
  let total = 0;
  for (let l = from; l < to; l++) total += expToNext(l);
  return total;
}
