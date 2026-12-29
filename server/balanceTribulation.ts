import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { WebSocket } from 'ws';
import { realmSeconds, tierForLevel } from '../shared/balance';
import { BREAKTHROUGHS, INJURY, MIND, TRIB, breakthroughRate, type Strike } from '../shared/breakthrough';
import { defaultAppearance } from '../shared/appearance';
import { SIM_HZ, TERRAIN_SEED } from '../shared/constants';
import { getItem, weaponFor } from '../shared/data/items';
import { emptyQuestLog } from '../shared/data/quests';
import { SECTS } from '../shared/data/sects';
import { basicAttack, sectSkills } from '../shared/data/skills';
import { ELEMENT_IDS } from '../shared/elements';
import { DEFAULT_DAY_MINUTES, DEFAULT_TZ } from '../shared/gameClock';
import { emptyBag } from '../shared/inventory';
import { ALTAR } from '../shared/journey';
import { spawnState } from '../shared/movement';
import { REALMS, expToNext } from '../shared/progression';
import { mulberry32 } from '../shared/rng';
import { inTelegraph } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { AccountStore } from './accounts';
import { CharacterStore } from './characterStore';
import { openDb } from './db';
import { GuildStore } from './guildStore';
import { createLogger } from './logger';
import { PlayerSession } from './player';
import { ServerStateStore } from './serverState';
import { World } from './world';

/** Tay chơi giả lập: phản xạ (giây) và xác suất lơ là cả một đợt sét. */
export const PILOTS = [
  { id: 'moi', name: 'Mới chơi', react: 0.6, lapse: 0.3 },
  { id: 'kha', name: 'Quen tay', react: 0.4, lapse: 0.12 },
  { id: 'gioi', name: 'Giỏi', react: 0.25, lapse: 0.03 },
] as const;

export interface TribulationRow {
  realmId: string;
  sectId: string;
  pilot: string;
  win: number;
  seconds: number;
}

const inside = (s: Strike, x: number, z: number, pad: number) =>
  inTelegraph({ shape: s.sh, r: s.r, angle: s.a, width: s.w }, s.x, s.z, s.yaw, x, z, pad);

/**
 * Đánh trận kiếp thật trên máy chủ thật (không mạng): trang bị đúng bậc chưa cường hóa, tâm cảnh vừa phải,
 * mang đan hồi máu thường. Không tính bước gieo tỉ lệ dẫn kiếp.
 */
export function simulateTribulations(fights = 12, only?: { realmId?: string; sectId?: string; pilot?: string }, mind = 60): TribulationRow[] {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-sim-'));
  const log = createLogger({ level: 'error', console: false });
  const db = openDb(dir, log);
  const hf = getHeightfield();
  const rows: TribulationRow[] = [];
  try {
    const store = new CharacterStore(db, log);
    const rng = mulberry32(2024);
    const world = new World(store, hf, log, {
      dev: false, spawnMonsters: false, rng, serverState: new ServerStateStore(db), guilds: new GuildStore(db, log),
      accounts: new AccountStore(db, log), environment: { dayMinutes: DEFAULT_DAY_MINUTES, tz: DEFAULT_TZ, worldSeed: TERRAIN_SEED },
    });
    world.forge.forcedRoll = 0;
    let n = 0;
    for (const def of BREAKTHROUGHS) for (const sect of SECTS) for (const pilot of PILOTS) {
      if ((only?.realmId ?? def.realmId) !== def.realmId || (only?.sectId ?? sect.id) !== sect.id || (only?.pilot ?? pilot.id) !== pilot.id) continue;
      const tier = tierForLevel(def.cap);
      const potion = def.cap < 20 ? 'pot_hp_2' : 'pot_hp_3';
      let wins = 0;
      let ticks = 0;
      for (let f = 0; f < fights; f++) {
        const now = new Date().toISOString();
        const at = spawnState(hf, ALTAR.x, ALTAR.z);
        const rec = store.create(null, {
          name: 'Bot ' + ++n, sectId: sect.id, level: def.cap, exp: expToNext(def.cap), x: at.x, y: at.y, z: at.z, createdAt: now, lastLoginAt: now,
          gold: 0, bag: emptyBag(), enh: {}, quests: emptyQuestLog(), hp: null, mp: null, ap: defaultAppearance(sect.id),
          eq: { weapon: weaponFor(sect.id, tier), head: 'head_' + tier, body: 'body_' + tier, feet: 'feet_' + tier, ring: 'ring_' + tier },
          dao: def.cap >= 31 ? sect.daoPaths[0].id : null, cult: { mind, fails: 0, hurtUntil: 0 },
          root: ELEMENT_IDS[f % 5],
        });
        rec.bag[0] = { id: potion, n: 10 };
        const p = new PlayerSession(1 + n, { readyState: 0, OPEN: 1 } as WebSocket, rec, at, hf);
        world.sessions.set(p.id, p);
        world.skills.restore(p);
        world.cultivation.start(p, false);
        if (!world.cultivation.active(p)) throw Error('Không bắt đầu được trận kiếp mô phỏng');
        const begun = world.tick;
        fly(world, p, pilot, rng);
        ticks += world.tick - begun;
        if (p.level > def.cap) wins++;
        world.sessions.delete(p.id);
        store.delete(rec.id);
      }
      rows.push({ realmId: def.realmId, sectId: sect.id, pilot: pilot.id, win: wins / fights, seconds: ticks / fights / SIM_HZ });
    }
    return rows;
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Lái một nhân vật tới khi trận kiếp kết thúc. */
function fly(world: World, p: PlayerSession, pilot: (typeof PILOTS)[number], rng: () => number): void {
  let seq = 0;
  let seen = -1;
  let asleep = false;
  const basic = basicAttack(p.sect.id);
  const stand = Math.max(1.5, Math.min(basic.range * 0.8, 12));
  while (world.cultivation.active(p)) {
    const t = world.cultivation.view(p).trib!;
    const { x, z } = p.state;
    const wave = t.strikes[0]?.from ?? -1;
    if (wave !== seen) {
      seen = wave;
      asleep = rng() < pilot.lapse;
    }
    const aware = wave >= 0 && !asleep && world.tick - wave >= pilot.react * SIM_HZ;
    const foe = t.enemy ? world.monsters.monsters.get(t.enemy) : undefined;
    let goal: { x: number; z: number } | null = null;
    if (aware && t.strikes.some((s) => inside(s, x, z, 0.4))) {
      search: for (let d = 1.5; d <= 16; d += 1.5) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const q = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
        if (Math.hypot(q.x - ALTAR.x, q.z - ALTAR.z) > TRIB.radius - 1 || t.strikes.some((s) => inside(s, q.x, q.z, 0.6))) continue;
        goal = q;
        break search;
      }
    } else if (foe) {
      const d = Math.hypot(foe.x - x, foe.z - z);
      const k = Math.max(0, d - stand) / (d || 1);
      const q = { x: x + (foe.x - x) * k, z: z + (foe.z - z) * k };
      if (d > stand && !(aware && t.strikes.some((s) => inside(s, q.x, q.z, 0.5)))) goal = q;
    }
    p.inputs.push({
      seq: ++seq, mx: 0, mz: goal ? 1 : 0, camYaw: goal ? Math.atan2(x - goal.x, z - goal.z) : 0,
      jump: false, up: false, down: false, fly: false, shift: false,
    });
    if (p.hp < p.maxHp * 0.55) world.items.use(p, 0);
    if (foe && world.tick % 6 === 0) {
      if (p.auto === null) world.combat.setAuto(p, foe.id);
      for (const sk of sectSkills(p.sect.id, p.record.dao)) {
        if (sk.slot === 0 || (goal && sk.castTime > 0) || !sk.effects.some((e) => e.type === 'damage' || e.type === 'dot' || e.type === 'shield' || e.type === 'heal')) continue;
        if (!world.combat.useSkill(p, sk.id, sk.target === 'ally' ? p.id : foe.id)) break;
      }
    }
    world.step();
  }
}

/** Thời gian dự kiến từ lúc vào cảnh giới tới khi độ kiếp xong, tính cả lần hụt. */
export function breakthroughPlan(realmIndex: number, mind: number, pill: boolean, win: number) {
  const def = BREAKTHROUGHS[realmIndex];
  let chance = 1;
  let tries = 0;
  let minutes = realmSeconds(REALMS[realmIndex].id) / 60;
  for (let fails = 0; fails < 30 && chance > 1e-6; fails++) {
    // Hụt thì chờ lành thương; vừa chờ vừa thiền nên thời gian rút còn một phần ba, rồi nuôi lại tâm cảnh.
    const c = { mind: Math.max(0, fails ? Math.min(mind, MIND.meditateCap) : mind), fails, hurtUntil: 0 };
    const ok = breakthroughRate(def.cap, expToNext(def.cap), c, pill).total * win;
    tries += chance;
    chance *= 1 - ok;
    minutes += chance * (INJURY.seconds / 60 / 3 + 3);
  }
  return { first: breakthroughRate(def.cap, expToNext(def.cap), { mind, fails: 0, hurtUntil: 0 }, pill).total, tries, minutes };
}

export function tribulationReport(fights = 12): string {
  const rows = simulateTribulations(fights);
  const lines = [`Thiên kiếp · ${fights} trận mỗi ô · trang bị đúng bậc +0 · tâm cảnh 60 · ${getItem('pot_hp_3')!.name} mang theo`,
    'Cảnh giới\tPhái\t' + PILOTS.map((p) => `${p.name} (thắng, giây)`).join('\t')];
  for (const def of BREAKTHROUGHS) for (const sect of SECTS) {
    lines.push([REALMS.find((r) => r.id === def.realmId)!.name, sect.name, ...PILOTS.map((p) => {
      const r = rows.find((x) => x.realmId === def.realmId && x.sectId === sect.id && x.pilot === p.id)!;
      return `${Math.round(r.win * 100)}% ${r.seconds.toFixed(0)}`;
    })].join('\t'));
  }
  lines.push('\nChuẩn bị\tCảnh giới\tTỉ lệ dẫn kiếp\tSố lần thử\tPhút cả cảnh giới (quen tay)');
  for (const [name, mind, pill] of [['Liều, không chuẩn bị', MIND.start, false], ['Thiền đủ', MIND.meditateCap, false], ['Thiền và đan', MIND.meditateCap, true], ['Chuẩn bị đủ', MIND.max, true]] as const) {
    BREAKTHROUGHS.forEach((def, i) => {
      const own = rows.filter((r) => r.realmId === def.realmId && r.pilot === 'kha');
      const win = own.reduce((s, r) => s + r.win, 0) / own.length;
      const plan = breakthroughPlan(i, mind, pill, win);
      lines.push([name, REALMS[i + 1].name, Math.round(plan.first * 100) + '%', plan.tries.toFixed(2), plan.minutes.toFixed(1)].join('\t'));
    });
  }
  return lines.join('\n');
}
