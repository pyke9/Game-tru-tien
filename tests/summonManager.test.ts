import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { SIM_HZ } from '../shared/constants';
import { getMonster } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { SUMMONS, getSummon } from '../shared/data/summons';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';
import { migrateRecord } from '../server/characterStore';
import { summonHarness } from './summonHarness';
import { Monster } from '../server/monsters';
import { PlayerSession } from '../server/player';
import { dist2, isHostile } from '../server/units';
import { PBT_PARAMS } from './arbitraries';

const hf = getHeightfield();
const SECT_IDS = SECTS.map((s) => s.id);

function fakeWs(): WebSocket {
  return { readyState: 1, OPEN: 1, send: () => {} } as unknown as WebSocket;
}

function player(id: number, level: number, sectId: string, name = `Chủ ${id}`): PlayerSession {
  return new PlayerSession(id, fakeWs(), migrateRecord({ name, sectId, level }), spawnState(hf, 60, 60), hf);
}

describe('SummonManager', () => {
  // Feature: gameplay-polish-pre-deploy, Property 11: Summon được tạo với chỉ số suy đúng công thức từ chủ
  it('11 derives summon stats from the owner by statMul', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SECT_IDS),
        fc.integer({ min: 1, max: 60 }),
        fc.constantFrom(...SUMMONS),
        fc.record({
          hp: fc.integer({ min: 1, max: 100000 }),
          atk: fc.integer({ min: 1, max: 5000 }),
          def: fc.integer({ min: 0, max: 5000 }),
        }),
        (sectId, level, def, stats) => {
          const { manager } = summonHarness();
          const owner = player(1, level, sectId);
          owner.maxHp = stats.hp;
          owner.hp = Math.ceil(stats.hp / 2);
          owner.stats.physAtk = stats.atk;
          owner.stats.magicDef = stats.def;
          const s = manager.spawn(owner, def, 30, 4, 0)!;
          const mul = def.statMul;
          expect(s.maxHp).toBe(Math.max(1, Math.round(owner.maxHp * mul.hp)));
          expect(s.hp).toBe(s.maxHp);
          expect(s.stats.physAtk).toBe(Math.round(owner.stats.physAtk * mul.atk));
          expect(s.stats.magicAtk).toBe(Math.round(owner.stats.magicAtk * mul.atk));
          expect(s.stats.physDef).toBe(Math.round(owner.stats.physDef * mul.def));
          expect(s.stats.magicDef).toBe(Math.round(owner.stats.magicDef * mul.def));
          expect(s.level).toBe(owner.level);
          expect(s.ownerId).toBe(owner.id);
        },
      ),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 12: Số Summon đồng thời của một người chơi không vượt giới hạn kỹ năng
  it('12 never exceeds maxAlive summons per owner', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.array(fc.nat(6), { minLength: 1, maxLength: 8 }), (maxAlive, seq) => {
        const { manager } = summonHarness();
        const owner = player(1, 20, 'u_minh');
        const other = player(2, 20, 'huyet_anh');
        let mine = 0, theirs = 0;
        const count = (id: number) => [...manager.units.values()].filter(s => s.ownerId === id && s.alive).length;
        for (const n of seq) {
          for (let i = 0; i <= n; i++) {
            manager.spawn(owner, getSummon('hon_ma')!, 30, maxAlive, 0);
            expect(count(owner.id)).toBe(Math.min(++mine, maxAlive));
            expect(count(other.id)).toBe(Math.min(theirs, maxAlive));
          }
          manager.spawn(other, getSummon('phan_than')!, 30, maxAlive, 0);
          expect(count(other.id)).toBe(Math.min(++theirs, maxAlive));
          expect(count(owner.id)).toBe(Math.min(mine, maxAlive));
        }
      }),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 13: Summon luôn ở trong tầm theo chủ và chỉ đánh mục tiêu hợp lệ
  it('13 keeps a summon within follow range and only targets units the owner may fight', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 60, max: 400 }),
        fc.integer({ min: -400, max: 400 }),
        fc.integer({ min: -20, max: 20 }),
        fc.integer({ min: -20, max: 20 }),
        fc.constantFrom<'auto' | 'retaliate'>('auto', 'retaliate'),
        (ox, oz, dx, dz, mode) => {
          const { manager, combat, world } = summonHarness();
          const owner = player(1, 20, 'u_minh');
          owner.state = spawnState(hf, ox, oz);
          const monster = new Monster(1_000_001, getMonster('da_tru')!, 5, ox + dx, oz + dz, hf, null);
          const friendly = player(2, 20, 'u_minh', 'Đồng Minh');
          friendly.state = { ...friendly.state, x: ox + 3, z: oz + 3 };
          const getUnit = (id: number) => (id === monster.id ? monster : id === friendly.id ? friendly : undefined);
          if (mode === 'auto') owner.auto = monster.id;
          else owner.lastAttacker = { id: monster.id, tick: 0 };
          const s = manager.spawn(owner, getSummon('hon_ma')!, 60, 1, 0)!;

          expect(isHostile(owner, monster)).toBe(true);
          manager.update(world.tick, getUnit);
          expect(s.targetId).toBe(monster.id);
          // Force a reachable target and check the attack, not just the target field.
          monster.moveTo(ox + 2, oz);
          s.readyAt = 0;
          manager.update(++world.tick, getUnit);
          expect(combat.drainEvents().some(({ev}) =>
            ev.k === 'use' && ev.s === s.id && ev.d === monster.id)).toBe(true);

          owner.auto = friendly.id;
          owner.lastAttacker = { id: monster.id, tick: world.tick - 6 * SIM_HZ };
          manager.update(++world.tick, getUnit);
          expect(s.targetId).toBeNull();

          // Move the owner for several ticks, then teleport beyond the leash.
          owner.state = spawnState(hf, ox + 15, oz);
          const initial = dist2(owner.pos(), s.pos());
          for (let i = 0; i < 12; i++) {
            owner.state.z += 0.05;
            manager.update(++world.tick, getUnit);
            expect(dist2(owner.pos(), s.pos())).toBeLessThanOrEqual(30);
            expect(s.targetId).toBeNull();
          }
          expect(dist2(owner.pos(), s.pos())).toBeLessThan(initial);
          owner.state.x += 45;
          manager.update(++world.tick, getUnit);
          expect(dist2(owner.pos(), s.pos())).toBeLessThanOrEqual(2);
          expect(s.targetId).toBeNull();
        },
      ),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 14: Summon biến mất đúng khi hết thời gian tồn tại
  it('14 removes a summon at expiry and emits a vanish event', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 0, max: 1000 }), (seconds, startTick) => {
        const { manager, combat } = summonHarness();
        const owner = player(1, 20, 'u_minh');
        const s = manager.spawn(owner, getSummon('hon_ma')!, seconds, 1, startTick)!;
        combat.drainEvents();
        const deadline = startTick + seconds * SIM_HZ;
        expect(s.expireAt).toBe(deadline);
        manager.expire(deadline - 1);
        expect(manager.units.has(s.id)).toBe(true);
        expect(combat.drainEvents()).toEqual([]);
        manager.expire(deadline);
        expect(manager.units.has(s.id)).toBe(false);
        expect(combat.drainEvents().map(e => e.ev)).toEqual([{ k: 'vanish', d: s.id }]);
        manager.expire(deadline + 1);
        expect(combat.drainEvents()).toEqual([]);
      }),
      PBT_PARAMS,
    );
  });

  // Feature: gameplay-polish-pre-deploy, Property 20: Tên hiển thị của Summon chứa tên Summon và tên chủ
  it('20 names a summon after itself and its owner', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 16 }).filter((s) => s.trim().length > 0),
        fc.constantFrom(...SUMMONS),
        fc.string({ minLength: 1, maxLength: 16 }),
        (ownerName, kind, suffix) => {
          const def = { ...kind, name: kind.name + ' ' + suffix };
          const { manager } = summonHarness();
          const owner = player(1, 20, 'u_minh', ownerName);
          const s = manager.spawn(owner, def, 30, 1, 0)!;
          expect(s.name).toContain(def.name);
          expect(s.name).toContain(ownerName);
          // Tên gửi client trong tuple cũng phải giữ cả hai phần.
          const row = s.tuple(owner);
          expect(row[9]?.name).toBe(s.name);
          expect(row[9]?.summonId).toBe(def.id);
        },
      ),
      PBT_PARAMS,
    );
  });
});
