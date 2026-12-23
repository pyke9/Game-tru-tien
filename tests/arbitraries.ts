/**
 * Bộ sinh dữ liệu (fast-check arbitraries) dùng chung giữa các file test.
 *
 * Quy ước:
 * - Bộ sinh dùng chéo nhóm (ví dụ `appearanceArb`, `weatherStateArb`) khai báo
 *   và `export` tại file này để mọi file test import cùng một định nghĩa.
 * - Bộ sinh chỉ một nhóm dùng thì khai báo ở đầu file test của nhóm đó,
 *   không đưa vào đây.
 * - Không tự viết bộ sinh ngẫu nhiên; luôn ghép từ các combinator của fast-check.
 * - Mỗi property test chạy tối thiểu 100 lần lặp (`{ numRuns: 100 }`) và có tag
 *   `// Feature: <tên spec>, Property N: ...`.
 *
 * Bộ sinh sẽ thêm ở các task sau:
 * - `appearanceArb`  (visual-character-npc-overhaul, task 2.2)
 * - `weatherStateArb` (visual-character-npc-overhaul, task 5.16)
 */
import fc from 'fast-check';
import { WORLD_SIZE } from '../shared/constants';
import { SECTS, type Faction } from '../shared/data/sects';
import { BAG_SIZE, type Bag } from '../shared/inventory';
import { ITEMS } from '../shared/data/items';
import { defaultAppearance } from '../shared/appearance';
import { emptyQuestLog } from '../shared/data/quests';
import { MAX_LEVEL, expToNext } from '../shared/progression';
import type { CharacterRecord } from '../server/characterStore';

/** Số lần lặp tối thiểu cho mỗi property test. */
export const PBT_RUNS = 100;

/** Cấu hình mặc định truyền vào `fc.assert(prop, PBT_PARAMS)`. */
export const PBT_PARAMS = { numRuns: PBT_RUNS } as const;

/** Kiểu bộ sinh, xuất lại để file test khai báo kiểu mà không cần import thêm. */
export type Arb<T> = fc.Arbitrary<T>;

/** Coordinates kept inside the walkable world boundary. */
export const worldPositionArb = fc.record({
  x: fc.double({ min: -WORLD_SIZE / 2 + 6, max: WORLD_SIZE / 2 - 6, noNaN: true }),
  z: fc.double({ min: -WORLD_SIZE / 2 + 6, max: WORLD_SIZE / 2 - 6, noNaN: true }),
});
export const levelArb = fc.integer({ min: 1, max: MAX_LEVEL });
export const factionArb: Arb<Faction> = fc.constantFrom('chinh', 'ta', 'trung_lap');
export const sectIdArb = fc.constantFrom(...SECTS.map((s) => s.id));
const stackArb = fc.constantFrom(...ITEMS).chain(({ id, stack }) =>
  fc.integer({ min: 1, max: stack }).map(n => ({ id, n })));
export const bagArb: Arb<Bag> = fc.array(fc.option(stackArb, { nil: null }), {
  minLength: BAG_SIZE, maxLength: BAG_SIZE,
});

export const characterRecordArb: Arb<CharacterRecord> = fc.record({
  id: fc.integer({ min: 1 }),
  accountId: fc.option(fc.integer({ min: 1 }), { nil: null }),
  sectId: sectIdArb, level: levelArb, position: worldPositionArb,
  gold: fc.nat(), bag: bagArb,
}).chain(({ position, ...record }) =>
  fc.nat(Math.max(0, expToNext(record.level) - 1)).map(exp => ({
    ...record, ...position, y: 0, exp, name: 'Hero' + record.id,
    createdAt: '2026-01-01T00:00:00.000Z', lastLoginAt: '2026-01-01T00:00:00.000Z',
    eq: {}, enh: {}, quests: emptyQuestLog(), hp: null, mp: null,
    ap: defaultAppearance(record.sectId),
  })));
