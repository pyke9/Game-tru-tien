import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WebSocket } from 'ws';
import { defaultAppearance } from '../shared/appearance';
import { tierForLevel } from '../shared/balance';
import { SIM_HZ, TERRAIN_SEED } from '../shared/constants';
import { weaponFor } from '../shared/data/items';
import { emptyQuestLog } from '../shared/data/quests';
import { SECTS } from '../shared/data/sects';
import { basicAttack, sectSkills } from '../shared/data/skills';
import { ELEMENTS, ELEMENT_IDS, type ElementId } from '../shared/elements';
import { DEFAULT_DAY_MINUTES, DEFAULT_TZ } from '../shared/gameClock';
import { emptyBag } from '../shared/inventory';
import { spawnState } from '../shared/movement';
import { mulberry32 } from '../shared/rng';
import { getHeightfield } from '../shared/terrain';
import { AccountStore } from './accounts';
import { CharacterStore } from './characterStore';
import { openDb } from './db';
import { GuildStore } from './guildStore';
import { createLogger } from './logger';
import { PlayerSession } from './player';
import { ServerStateStore } from './serverState';
import { hasStatus, type Unit } from './units';
import { World } from './world';

/** Bãi đất phẳng ngoài vùng an toàn. */
const FIELD = { x: -140, z: 10 };
const LIMIT = 90 * SIM_HZ;

export class Arena {
  readonly rng: () => number;
  readonly world: World;
  private dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-duel-'));
  private log = createLogger({ level: 'error', console: false });
  private db = openDb(this.dir, this.log);
  private store = new CharacterStore(this.db, this.log);
  private hf = getHeightfield();
  private n = 0;

  constructor(seed: number) {
    this.rng = mulberry32(seed);
    this.world = new World(this.store, this.hf, this.log, {
      dev: false, spawnMonsters: false, rng: this.rng, serverState: new ServerStateStore(this.db), guilds: new GuildStore(this.db, this.log),
      accounts: new AccountStore(this.db, this.log), environment: { dayMinutes: DEFAULT_DAY_MINUTES, tz: DEFAULT_TZ, worldSeed: TERRAIN_SEED },
    });
  }

  enter(sectId: string, root: ElementId | undefined, level: number, dao: number, dz: number): PlayerSession {
    const tier = tierForLevel(level);
    const sect = SECTS.find((s) => s.id === sectId)!;
    const now = new Date().toISOString();
    const at = spawnState(this.hf, FIELD.x, FIELD.z + dz);
    const rec = this.store.create(null, {
      name: 'Bot ' + ++this.n, sectId, level, exp: 0, x: at.x, y: at.y, z: at.z, createdAt: now, lastLoginAt: now,
      gold: 0, bag: emptyBag(), enh: {}, quests: emptyQuestLog(), hp: null, mp: null, ap: defaultAppearance(sectId), root,
      eq: { weapon: weaponFor(sectId, tier), head: 'head_' + tier, body: 'body_' + tier, feet: 'feet_' + tier, ring: 'ring_' + tier },
      dao: level >= 31 ? sect.daoPaths[dao].id : null,
    });
    const p = new PlayerSession(this.n, { readyState: 0, OPEN: 1 } as WebSocket, rec, at, this.hf);
    this.world.sessions.set(p.id, p);
    this.world.skills.restore(p);
    return p;
  }

  leave(p: PlayerSession): void {
    this.world.summons.removeAllOf(p.id);
    this.world.combat.deployables.removeAllOf(p.id);
    this.world.sessions.delete(p.id);
    this.store.delete(p.record.id);
  }

  close(): void {
    this.db.close();
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

/** Người chơi giả lập: giữ tầm đánh, dùng chiêu mạnh trước, dưới 60% máu thì ưu tiên hồi và khiên. */
export function pilot(world: World, p: PlayerSession, foe: Unit, seq: number): void {
  const basic = basicAttack(p.sect.id);
  const { x, z } = p.state;
  const t = foe.pos();
  const d = Math.hypot(t.x - x, t.z - z);
  const go = d > Math.max(1.5, basic.range * 0.8) && !p.cast;
  // Phái đánh xa lùi khi bị áp sát, nhưng không lùi mãi được: cứ ba giây thì đứng lại một giây.
  const back = basic.range > 5 && d < 6 && !p.cast && foe.kind === 'player' && world.tick % 90 < 60;
  p.inputs.push({ seq, mx: 0, mz: go ? 1 : back ? -1 : 0, camYaw: Math.atan2(x - t.x, z - t.z), jump: false, up: false, down: false, fly: false, shift: false });
  if (world.tick % 5 || p.cast) return;
  if (p.auto === null) world.combat.setAuto(p, foe.id);
  const hurt = p.hp < p.maxHp * 0.6;
  const helps = (e: { type: string }) => e.type === 'heal' || e.type === 'hot' || e.type === 'shield';
  for (const sk of sectSkills(p.sect.id, p.record.dao).reverse()) {
    if (sk.slot === 0 || ((go || back) && sk.castTime > 0)) continue;
    const mend = sk.effects.some(helps);
    const strike = sk.target === 'enemy' || sk.target === 'enemy_area' || (sk.target === 'self_area' && d <= (sk.radius ?? 0));
    const boost = sk.effects.some((e) => e.type === 'summon' || (e.type === 'buff' && e.stat !== 'moveSpeed') || e.type === 'stealth');
    if (!(mend ? hurt : strike || boost) || (sk.effects.some((e) => e.type === 'sacrifice') && hurt)) continue;
    if (!world.combat.useSkill(p, sk.id, strike ? foe.id : p.id)) return;
  }
}

export interface DuelRow { a: string; b: string; rootA?: ElementId; rootB?: ElementId; score: number; seconds: number }

/**
 * Đấu tay đôi trên máy chủ thật. Mỗi cặp phái đấu `fights` trận, linh căn và nhánh Đạo xoay vòng đều nhau.
 * `score` của bên a: 1 thắng, 0 thua, 0,5 hòa khi hết giờ.
 */
export function simulateDuels(fights = 30, level = 30, seed = 7, sameSect = false): DuelRow[] {
  const arena = new Arena(seed);
  const rows: DuelRow[] = [];
  try {
    const { world, rng } = arena;
    const pick = () => ELEMENT_IDS[Math.floor(rng() * 5)];
    for (let i = 0; i < SECTS.length; i++) for (let j = sameSect ? i : i + 1; j < (sameSect ? i + 1 : SECTS.length); j++) for (let f = 0; f < fights; f++) {
      const rootA = pick();
      const rootB = pick();
      const a = arena.enter(SECTS[i].id, rootA, level, f % 3, -7);
      const b = arena.enter(SECTS[j].id, rootB, level, Math.floor(f / 3) % 3, 7);
      a.faction = 'chinh';
      b.faction = 'ta';
      const begun = world.tick;
      for (let n = 0; a.alive && b.alive && n < LIMIT; n++) {
        // Tàng hình thì bên kia mất dấu, chỉ đứng thủ.
        for (const [p, q] of f % 2 ? [[a, b], [b, a]] : [[b, a], [a, b]]) if (!hasStatus(q, 'stealth')) pilot(world, p, q, n);
        world.step();
      }
      rows.push({ a: a.sect.id, b: b.sect.id, rootA, rootB, score: a.alive === b.alive ? 0.5 : a.alive ? 1 : 0, seconds: (world.tick - begun) / SIM_HZ });
      arena.leave(a);
      arena.leave(b);
    }
    return rows;
  } finally {
    arena.close();
  }
}

export interface HuntRow { sect: string; root?: ElementId; foe: ElementId; seconds: number; lost: number }

/** Săn quái: một con khỏe gấp ba quái thường, lần lượt đủ năm hệ. */
export function simulateHunts(fights = 4, level = 30, seed = 11): HuntRow[] {
  const arena = new Arena(seed);
  const rows: HuntRow[] = [];
  try {
    const { world } = arena;
    for (const sect of SECTS) for (const root of [undefined, ...ELEMENT_IDS]) for (const foe of ELEMENT_IDS) {
      let ticks = 0;
      let lost = 0;
      for (let f = 0; f < fights; f++) {
        const p = arena.enter(sect.id, root, level, f % 3, -7);
        const m = world.monsters.spawnAt('kim_tru', level, FIELD.x, FIELD.z + 5)!;
        m.element = foe;
        m.hp = m.maxHp *= 3;
        const begun = world.tick;
        for (let n = 0; m.alive && n < LIMIT; n++) {
          // Đặt lại máu mỗi tick: đo lượng mất ròng (đã trừ phần tự hồi) mà không để gục giữa chừng.
          const from = p.hp = Math.round(p.maxHp * 0.7);
          pilot(world, p, m, n);
          world.step();
          lost += (from - p.hp) / p.maxHp;
        }
        ticks += world.tick - begun;
        if (m.alive) world.monsters.removeTemporary(m);
        world.monsters.monsters.delete(m.id);
        arena.leave(p);
      }
      rows.push({ sect: sect.id, root, foe, seconds: ticks / fights / SIM_HZ, lost: lost / fights });
    }
    return rows;
  } finally {
    arena.close();
  }
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);

/** Tỉ lệ thắng gộp hai chiều của mỗi phái hoặc mỗi linh căn. */
export function winRate(rows: readonly DuelRow[], side: (r: DuelRow, a: boolean) => unknown, id: unknown): number {
  return mean(rows.flatMap((r) => {
    const a = side(r, true) === id;
    const b = side(r, false) === id;
    return a === b ? [] : [a ? r.score : 1 - r.score];
  }));
}
export const bySect = (r: DuelRow, a: boolean) => (a ? r.a : r.b);
export const byRoot = (r: DuelRow, a: boolean) => (a ? r.rootA : r.rootB);

export function elementReport(fights = 30): string {
  const pct = (v: number) => Math.round(v * 100) + '%';
  const lines: string[] = [];
  for (const level of [30, 45]) {
    const rows = simulateDuels(fights, level);
    lines.push(`Đấu tay đôi cấp ${level} · ${fights} trận mỗi cặp · linh căn ngẫu nhiên · đủ kỹ năng`, ['Phái', ...SECTS.map((s) => s.name), 'Chung'].join('\t'));
    for (const s of SECTS) {
      lines.push([s.name, ...SECTS.map((o) => (o === s ? '–' : pct(winRate(rows.filter((r) => [r.a, r.b].includes(o.id)), bySect, s.id)))), pct(winRate(rows, bySect, s.id))].join('\t'));
    }
    lines.push(ELEMENT_IDS.map((e) => `${ELEMENTS[e].name} ${pct(winRate(rows, byRoot, e))}`).join(' · ') + ` · trung bình ${mean(rows.map((r) => r.seconds)).toFixed(0)} giây\n`);
  }
  const hunts = simulateHunts();
  lines.push('Săn quái cấp 30 · giây hạ / phần máu mất, trung bình năm hệ quái', ['Phái', 'Chưa có', ...ELEMENT_IDS.map((e) => ELEMENTS[e].name)].join('\t'));
  for (const s of SECTS) {
    lines.push([s.name, ...[undefined, ...ELEMENT_IDS].map((root) => {
      const r = hunts.filter((h) => h.sect === s.id && h.root === root);
      return `${mean(r.map((h) => h.seconds)).toFixed(1)} / ${pct(mean(r.map((h) => h.lost)))}`;
    })].join('\t'));
  }
  return lines.join('\n');
}
