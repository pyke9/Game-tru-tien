import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WebSocket } from 'ws';
import { defaultAppearance } from '../shared/appearance';
import { tierForLevel } from '../shared/balance';
import { SIM_HZ, TERRAIN_SEED } from '../shared/constants';
import { FATES } from '../shared/data/fates';
import { weaponFor } from '../shared/data/items';
import { emptyQuestLog } from '../shared/data/quests';
import { SECTS } from '../shared/data/sects';
import { basicAttack, sectSkills } from '../shared/data/skills';
import { ELEMENT_IDS } from '../shared/elements';
import { DEFAULT_DAY_MINUTES, DEFAULT_TZ } from '../shared/gameClock';
import { emptyBag } from '../shared/inventory';
import { LOST } from '../shared/kin';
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
import { World } from './world';

const LEVELS = [6, 15, 25, 35, 45];

export interface FateFightRow {
  fate: string;
  choice: string;
  level: number;
  sectId: string;
  win: number;
  seconds: number;
}

/** Đánh các trận trong kỳ ngộ trên máy chủ thật: trang bị đúng bậc +0, uống đan khi yếu, không né đòn nào. */
export function simulateFates(fights = 6): FateFightRow[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-fate-'));
  const log = createLogger({ level: 'error', console: false });
  const db = openDb(dir, log);
  const hf = getHeightfield();
  const rows: FateFightRow[] = [];
  try {
    const store = new CharacterStore(db, log);
    const world = new World(store, hf, log, {
      dev: false, spawnMonsters: false, rng: mulberry32(77), serverState: new ServerStateStore(db), guilds: new GuildStore(db, log),
      accounts: new AccountStore(db, log), environment: { dayMinutes: DEFAULT_DAY_MINUTES, tz: DEFAULT_TZ, worldSeed: TERRAIN_SEED },
    });
    let n = 0;
    for (const def of FATES) for (const c of def.choices) if (c.fight) for (const level of LEVELS) for (const sect of SECTS) {
      if (level < def.level) continue;
      const tier = tierForLevel(level);
      let wins = 0;
      let ticks = 0;
      for (let f = 0; f < fights; f++) {
        const now = new Date().toISOString();
        const at = spawnState(hf, -150, 40);
        const rec = store.create(null, {
          name: 'Bot ' + ++n, sectId: sect.id, level, exp: 0, x: at.x, y: at.y, z: at.z, createdAt: now, lastLoginAt: now,
          gold: 0, bag: emptyBag(), enh: {}, quests: emptyQuestLog(), hp: null, mp: null, ap: defaultAppearance(sect.id),
          eq: { weapon: weaponFor(sect.id, tier), head: 'head_' + tier, body: 'body_' + tier, feet: 'feet_' + tier, ring: 'ring_' + tier },
          dao: level >= 31 ? sect.daoPaths[0].id : null, root: ELEMENT_IDS[f % 5],
        });
        rec.bag[0] = { id: level < 20 ? 'pot_hp_2' : 'pot_hp_3', n: 10 };
        const p = new PlayerSession(n, { readyState: 0, OPEN: 1 } as WebSocket, rec, at, hf);
        world.sessions.set(p.id, p);
        world.skills.restore(p);
        if (!world.kin.appear(p, def)) throw Error('Không dựng được kỳ ngộ ' + def.id);
        const spot = world.kin.view(p).fate!;
        p.state = spawnState(hf, spot.x, spot.z);
        world.kin.choose(p, c.id);
        const begun = world.tick;
        fight(world, p);
        ticks += world.tick - begun;
        if (world.kin.data(p).fates[def.id]?.c !== LOST) wins++;
        world.sessions.delete(p.id);
        store.delete(rec.id);
      }
      rows.push({ fate: def.id, choice: c.id, level, sectId: sect.id, win: wins / fights, seconds: ticks / fights / SIM_HZ });
    }
    return rows;
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function fight(world: World, p: PlayerSession): void {
  let seq = 0;
  const stand = Math.max(1.5, Math.min(basicAttack(p.sect.id).range * 0.8, 12));
  while (world.kin.fighting(p)) {
    const foe = world.monsters.monsters.get(world.kin.view(p).fate!.enemies![0])!;
    const { x, z } = p.state;
    const far = Math.hypot(foe.x - x, foe.z - z) > stand;
    p.inputs.push({ seq: ++seq, mx: 0, mz: far ? 1 : 0, camYaw: far ? Math.atan2(x - foe.x, z - foe.z) : 0, jump: false, up: false, down: false, fly: false, shift: false });
    if (p.hp < p.maxHp * 0.55) world.items.use(p, 0);
    if (world.tick % 6 === 0) {
      if (p.auto === null) world.combat.setAuto(p, foe.id);
      for (const sk of sectSkills(p.sect.id, p.record.dao)) {
        if (sk.slot === 0 || (far && sk.castTime > 0) || !sk.effects.some((e) => e.type === 'damage' || e.type === 'dot' || e.type === 'shield' || e.type === 'heal')) continue;
        if (!world.combat.useSkill(p, sk.id, sk.target === 'ally' ? p.id : foe.id)) break;
      }
    }
    world.step();
  }
}

export function fateReport(fights = 6): string {
  const rows = simulateFates(fights);
  const lines = [`Trận trong kỳ ngộ · ${fights} trận mỗi ô · trang bị đúng bậc +0 · không né đòn`, 'Kỳ ngộ\tCấp\t' + SECTS.map((s) => `${s.name} (thắng, giây)`).join('\t')];
  for (const key of new Set(rows.map((r) => `${r.fate}/${r.choice}\t${r.level}`))) {
    lines.push(key + '\t' + rows.filter((r) => `${r.fate}/${r.choice}\t${r.level}` === key).map((r) => `${Math.round(r.win * 100)}% ${r.seconds.toFixed(0)}`).join('\t'));
  }
  return lines.join('\n');
}
