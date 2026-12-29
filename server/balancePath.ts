import { SIM_HZ } from '../shared/constants';
import { SECTS } from '../shared/data/sects';
import { ELEMENT_IDS } from '../shared/elements';
import { DHARMA, FORMS, VOW, VOWS, vowMods, type FormId } from '../shared/path';
import { Arena, pilot } from './balanceElements';
import type { PlayerSession } from './player';
import { hasStatus } from './units';
import type { World } from './world';

const LEVEL = 70;
const LIMIT = 90 * SIM_HZ;

/** Lúc hợp lý để hiện từng pháp tướng: công thì mở màn, thủ khi bắt đầu mất máu, hồi khi đã yếu. */
const WHEN: Record<FormId, number> = { tram: 1, tran: 0.85, sinh: 0.6 };

function use(world: World, p: PlayerSession): void {
  const form = p.record.path?.form;
  if (form && p.hp <= p.maxHp * WHEN[form]) world.path.manifest(p);
}

export interface FormDuel { a: FormId | null; b: FormId | null; score: number }

/** Cùng phái đấu tay đôi, khí thế đầy sẵn; mỗi cặp pháp tướng (kể cả không dùng) đấu `fights` trận mỗi phái. */
export function simulateForms(fights = 8, seed = 5): FormDuel[] {
  const arena = new Arena(seed);
  const rows: FormDuel[] = [];
  try {
    const { world } = arena;
    const ids: (FormId | null)[] = [null, ...FORMS.map((f) => f.id)];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (const sect of SECTS) for (let f = 0; f < fights; f++) {
      const root = ELEMENT_IDS[f % 5];
      // Đổi bên và đổi lượt đi trước để không bên nào lợi vì chỗ đứng.
      const side = f % 2 ? 7 : -7;
      const a = arena.enter(sect.id, root, LEVEL, f % 3, side);
      const b = arena.enter(sect.id, root, LEVEL, f % 3, -side);
      a.faction = 'chinh';
      b.faction = 'ta';
      for (const [p, id] of [[a, ids[i]], [b, ids[j]]] as const) {
        world.path.dev(p, ['gauge']);
        world.path.data(p).form = id;
      }
      for (let n = 0; a.alive && b.alive && n < LIMIT; n++) {
        for (const [p, q] of (f >> 1) % 2 ? [[a, b], [b, a]] : [[b, a], [a, b]]) {
          use(world, p);
          if (!hasStatus(q, 'stealth')) pilot(world, p, q, n);
        }
        world.step();
      }
      rows.push({ a: ids[i], b: ids[j], score: a.alive === b.alive ? 0.5 : a.alive ? 1 : 0 });
      arena.leave(a);
      arena.leave(b);
    }
    return rows;
  } finally {
    arena.close();
  }
}

/** Giây đánh quái đồng cấp liên tục để đầy khí thế từ 0, trung bình các phái. */
export function gaugeSeconds(seed = 9): number {
  const arena = new Arena(seed);
  let ticks = 0;
  try {
    const { world } = arena;
    for (const sect of SECTS) {
      const p = arena.enter(sect.id, 'kim', LEVEL, 0, -7);
      const m = world.monsters.spawnAt('kim_tru', LEVEL, p.state.x, p.state.z + 5)!;
      m.hp = m.maxHp *= 1000;
      world.path.data(p).form = 'tram';
      for (let n = 0; world.path.gauge(p)![0] < DHARMA.gaugeMax && n < 600 * SIM_HZ; n++) {
        p.hp = p.maxHp;
        pilot(world, p, m, n);
        world.step();
        ticks++;
      }
      world.monsters.removeTemporary(m);
      arena.leave(p);
    }
  } finally {
    arena.close();
  }
  return ticks / SECTS.length / SIM_HZ;
}

/** Số ngày để pháp tướng viên mãn: chỉ nhận đủ trần ngày, và khi giữ thêm chí nguyện liên tục. */
export function dharmaDays(vows: boolean): number {
  let need = 0;
  for (let t = 1; t < DHARMA.tiers; t++) need += DHARMA.need(t);
  return Math.ceil(need / (DHARMA.perDay + (vows ? VOW.spirit / VOW.days : 0)));
}

export function formScore(rows: readonly FormDuel[], a: FormId | null, b: FormId | null): number {
  const s = rows.flatMap((r) => (r.a === a && r.b === b ? [r.score] : r.a === b && r.b === a ? [1 - r.score] : []));
  return s.reduce((x, y) => x + y, 0) / s.length;
}

export function pathReport(fights = 8): string {
  const rows = simulateForms(fights);
  const ids = [null, ...FORMS.map((f) => f.id)];
  const name = (id: FormId | null) => FORMS.find((f) => f.id === id)?.name ?? 'Không dùng';
  return [
    `Pháp tướng · cấp ${LEVEL} · cùng phái đấu nhau, ${fights} trận mỗi phái · tỉ lệ thắng của hàng trước cột`,
    '\t' + ids.map(name).join('\t'),
    ...ids.map((a) => name(a) + '\t' + ids.map((b) => (a === b ? '–' : Math.round(formScore(rows, a, b) * 100) + '%')).join('\t')),
    `Đầy khí thế sau khoảng ${Math.round(gaugeSeconds())} giây đánh liên tục. Viên mãn sau ${dharmaDays(false)} ngày, giữ chí liên tục thì ${dharmaDays(true)} ngày.`,
    `Chí nguyện (${VOW.days} ngày): ${VOWS.map((v) => `${v.name} ${vowMods(v).good} / ${vowMods(v).bad}`).join('; ')}`,
  ].join('\n');
}
