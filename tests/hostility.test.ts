import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { SAFE_ZONE_RADIUS } from '../shared/combat';
import { getMonster } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { SUMMONS } from '../shared/data/summons';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';
import { migrateRecord } from '../server/characterStore';
import { summonHarness } from './summonHarness';
import { Monster } from '../server/monsters';
import { PlayerSession } from '../server/player';
import { isHostile } from '../server/units';
import { PBT_PARAMS } from './arbitraries';

const hf = getHeightfield();
const SECT_IDS = SECTS.map((s) => s.id);

/** Vị trí trong vùng an toàn (gần tâm) hoặc ngoài vùng an toàn (xa tâm). */
const posArb = fc.record({
  inside: fc.boolean(),
  a: fc.integer({ min: 0, max: 359 }),
  d: fc.integer({ min: 0, max: 30 }),
});
type Pos = { inside: boolean; a: number; d: number };

function point(p: Pos) {
  const r = p.inside ? p.d : SAFE_ZONE_RADIUS + 10 + p.d * 10;
  const rad = (p.a * Math.PI) / 180;
  return { x: Math.cos(rad) * r, y: 0, z: Math.sin(rad) * r };
}

function playerAt(id: number, sectId: string, pos: { x: number; z: number }) {
  const p = new PlayerSession(id, {} as WebSocket, migrateRecord({ name: `P${id}`, sectId, level: 30 }), spawnState(hf, 60, 60), hf);
  p.state = { ...p.state, x: pos.x, z: pos.z };
  return p;
}

describe('Luật thù địch của Summon', () => {
  // Feature: gameplay-polish-pre-deploy, Property 18: Luật thù địch và vùng an toàn của Summon trùng khớp với chủ
  it('18 matches the owner’s hostility toward every player', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SECT_IDS),
        fc.constantFrom(...SECT_IDS),
        fc.boolean(),
        fc.boolean(),
        fc.option(fc.integer({ min: 1, max: 3 }), { nil: null }),
        fc.option(fc.integer({ min: 1, max: 3 }), { nil: null }),
        fc.option(fc.integer({ min: 1, max: 3 }), { nil: null }),
        fc.option(fc.integer({ min: 1, max: 3 }), { nil: null }),
        posArb,
        posArb,
        (sectA, sectB, pkA, pkB, partyA, partyB, guildA, guildB, ownerPos, bPos) => {
          const a = playerAt(1, sectA, point(ownerPos));
          a.pk = pkA;
          a.party = partyA;
          a.guild = guildA;
          a.wars = guildA && guildB && guildA !== guildB ? [guildB] : [];
          const b = playerAt(2, sectB, point(bPos));
          b.pk = pkB;
          b.party = partyB;
          b.guild = guildB;
          // Summon đi theo chủ: cùng chỗ với chủ nên cùng trạng thái vùng an toàn.
          const s = summonHarness().manager.spawn(a, SUMMONS[0], 60, 1, 0)!;
          s.moveTo(a.pos().x, a.pos().z);

          expect(isHostile(s, b)).toBe(isHostile(a, b));
          expect(isHostile(b, s)).toBe(isHostile(b, a));
          // Summon không bao giờ thù địch với chủ của nó.
          expect(isHostile(s, a)).toBe(false);
        },
      ),
      PBT_PARAMS,
    );
  });

  it('18 treats monsters like the owner does outside the safe zone and stays peaceful inside it', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SECT_IDS),
        fc.integer({ min: 0, max: 359 }),
        fc.integer({ min: 0, max: 359 }),
        fc.boolean(),
        (sect, ownerAngle, monsterAngle, monsterInside) => {
          const a = playerAt(1, sect, point({ inside: false, a: ownerAngle, d: 20 }));
          const s = summonHarness().manager.spawn(a, SUMMONS[0], 60, 1, 0)!;
          s.moveTo(a.pos().x, a.pos().z);
          const mp = point({ inside: monsterInside, a: monsterAngle, d: 10 });
          const m = new Monster(1_000_001, getMonster('da_tru')!, 5, mp.x, mp.z, hf, null);

          if (monsterInside) {
            // Quái trong vùng an toàn: Summon không đánh, đúng như quái không tấn công người trong vùng an toàn.
            expect(isHostile(s, m)).toBe(false);
            expect(isHostile(m, s)).toBe(false);
          } else {
            expect(isHostile(s, m)).toBe(true);
            expect(isHostile(s, m)).toBe(isHostile(a, m));
            expect(isHostile(m, s)).toBe(isHostile(m, a));
          }
        },
      ),
      PBT_PARAMS,
    );
  });

  it('18 protects both sides when owner and summon straddle the safe-zone boundary', () => {
    const inside = { x: SAFE_ZONE_RADIUS - 1, z: 0 };
    const outside = { x: SAFE_ZONE_RADIUS + 1, z: 0 };
    for (const [home, position] of [[inside, outside], [outside, inside]]) {
      const a = playerAt(1, 'u_minh', home);
      const b = playerAt(2, 'lang_tieu', { x: SAFE_ZONE_RADIUS + 2, z: 0 });
      const { combat, manager } = summonHarness([a, b]);
      const s = manager.spawn(a, SUMMONS[0], 60, 1, 0)!;
      s.moveTo(position.x, position.z);
      expect(isHostile(s,b)).toBe(false);
      expect(isHostile(b,s)).toBe(false);
      expect(combat.strike(s,b,1,'magic')).toBe(0);
      expect(combat.strike(b,s,1,'physical')).toBe(0);
    }
  });

  it('18 refuses a summon strike against a player its owner cannot attack', () => {
    fc.assert(
      fc.property(fc.constantFrom(...SECT_IDS), fc.constantFrom(...SECT_IDS), fc.boolean(), (sectA, sectB, bInSafeZone) => {
        const a = playerAt(1, sectA, { x: 100, z: 100 });
        const b = bInSafeZone ? playerAt(2, sectB, { x: 2, z: 0 }) : playerAt(2, sectB, { x: 102, z: 100 });
        const { combat, manager } = summonHarness([a, b]);
        const s = manager.spawn(a, SUMMONS[1], 60, 1, 0)!;
        const hp = b.hp;
        const dealt = combat.strike(s, b, 5, 'physical');
        if (isHostile(a, b)) {
          expect(dealt).toBeGreaterThan(0);
        } else {
          expect(dealt).toBe(0);
          expect(b.hp).toBe(hp);
        }
      }),
      PBT_PARAMS,
    );
  });
});
