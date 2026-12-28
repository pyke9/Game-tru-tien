import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fragmentShader } from '../client/src/world/water';
import { spawnState } from '../shared/movement';
import { HALL, floorAt, hallBaseY, resolveCollisions, structureColliders } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { AccountStore } from '../server/accounts';
import { openDb } from '../server/db';
import { createLogger } from '../server/logger';
import type { PlayerSession } from '../server/player';
import { TEST_PASS, sleep, startTestServer, type TestEnv } from './helpers';

const hf = getHeightfield();
let env: TestEnv | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const world = () => env!.server.world;
const find = (name: string): PlayerSession | undefined => [...world().sessions.values()].find((s) => s.name === name);
const session = (name: string) => find(name)!;
async function until(ok: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error('Quá thời gian chờ');
    await sleep(10);
  }
}

describe('shader nước', () => {
  it.each([true, false])('khai báo mọi uniform đã dùng (phản chiếu: %s)', (reflection) => {
    const src = fragmentShader(reflection).replace(/\/\/.*$/gm, '');
    const used = new Set(src.match(/\b(?:u|t)[A-Z]\w*/g));
    expect(used.has('uTime')).toBe(true);
    for (const name of used) expect(src, name).toMatch(new RegExp(`uniform\\s+\\w+\\s+${name}\\b`));
  });
});

describe('vòng tick', () => {
  it('lỗi ở một hệ thống không dừng thế giới và không chặn hệ thống khác', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Bền Bỉ');
    world().pets.update = () => {
      throw new Error('lỗi giả lập');
    };
    const from = world().tick;
    await until(() => world().tick > from + 20);
    expect((await c.snap()).tick).toBeGreaterThan(from);
  });

  it('lỗi thoát ra khỏi step() vẫn không dừng vòng lặp', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const w = world();
    const step = w.step.bind(w);
    let failed = false;
    w.step = () => {
      if (!failed) {
        failed = true;
        throw new Error('lỗi giả lập');
      }
      step();
    };
    await until(() => failed);
    const from = w.tick;
    await until(() => w.tick > from + 10);
  });
});

describe('thoát game khi chết hoặc đang giao chiến', () => {
  it('chết rồi vào lại thì ở quảng trường, không sống dậy tại chỗ', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Trọng Thương');
    await c.dev('tp 100 100');
    world().combat.kill(null, session('Trọng Thương'));
    c.close();
    await until(() => !find('Trọng Thương'));
    const { w } = await env.join('Trọng Thương');
    expect(Math.hypot(w.state.x, w.state.z)).toBeLessThan(13);
  });

  it('mất kết nối giữa trận: nhân vật ở lại, vẫn bị hạ được, và bị hạ thì rời thế giới', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Trốn Trận');
    await c.dev('tp 100 100');
    const s = session('Trốn Trận');
    s.lastCombatTick = world().tick;
    c.close();
    await sleep(300);
    expect(find('Trốn Trận')).toBe(s);
    world().combat.kill(null, s);
    await until(() => !find('Trốn Trận'));
    const { w } = await env.join('Trốn Trận');
    expect(Math.hypot(w.state.x, w.state.z)).toBeLessThan(13);
  });

  it('hết giao chiến thì nhân vật mất kết nối tự rời thế giới', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Hết Trận');
    const s = session('Hết Trận');
    s.lastCombatTick = world().tick;
    c.close();
    await sleep(200);
    expect(find('Hết Trận')).toBe(s);
    s.lastCombatTick = world().tick - 170; // còn 10 tick là hết 6 giây
    await until(() => !find('Hết Trận'));
  });

  it('vào lại giữa trận được ngay, giữ máu, vị trí, hồi chiêu và trạng thái giao chiến', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Rớt Mạng');
    await c.dev('tp 100 100');
    const s = session('Rớt Mạng');
    s.hp = 50;
    s.lastCombatTick = world().tick;
    s.cooldowns.set('lt_phi_kiem', world().tick + 3000);
    c.close();
    await sleep(200);
    const { w } = await env.join('Rớt Mạng');
    const back = session('Rớt Mạng');
    expect(back).not.toBe(s);
    expect([...world().sessions.values()].filter((p) => p.name === 'Rớt Mạng')).toHaveLength(1);
    expect(back.hp).toBeLessThan(back.maxHp);
    expect(Math.hypot(w.state.x - 100, w.state.z - 100)).toBeLessThan(1);
    expect(back.cooldowns.has('lt_phi_kiem')).toBe(true);
    expect(world().tick - back.lastCombatTick).toBeLessThan(180);
  });

  it('thoát bình thường trên nền chính điện: vào lại vẫn trên nền và còn hồi chiêu', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Trên Điện');
    const s = session('Trên Điện');
    const x = HALL.x - 7.8;
    const top = floorAt(hf, x, 0, hallBaseY(hf) + 3);
    s.state = { ...spawnState(hf, x, 0), y: top };
    s.cooldowns.set('pot_hp', world().tick + 3000);
    c.close();
    await until(() => !find('Trên Điện'));
    const { w } = await env.join('Trên Điện');
    expect(w.state.y).toBeCloseTo(top, 1);
    expect(session('Trên Điện').cooldowns.has('pot_hp')).toBe(true);
  });
});

describe('chiêu lướt', () => {
  const at = async (x: number, y: number, z: number) => {
    env = await startTestServer({ spawnMonsters: false });
    await env.join('Lướt Gió');
    const s = session('Lướt Gió');
    s.state = { ...spawnState(hf, x, z), y };
    return s;
  };

  it('lướt trên nền chính điện vẫn đứng trên nền', async () => {
    // Hiên trước điện, ngoài hàng cột (giữa điện là khối tường đặc)
    const x = HALL.x - 7.8;
    const top = floorAt(hf, x, 0, hallBaseY(hf) + 3);
    expect(top).toBeGreaterThan(spawnState(hf, x, 0).y + 5);
    const s = await at(x, top, 0);
    for (const dz of [1, -1]) {
      s.state = { ...spawnState(hf, x, 0), y: top };
      s.dash(0, dz, 3);
      expect(s.state.z).toBeCloseTo(3 * dz, 3);
      expect(s.state.y).toBeCloseTo(top, 5);
      expect(s.state.grounded).toBe(true);
    }
  });

  it('không xuyên hay kẹt trong vật cản, dù lướt tự do hay lướt tới mục tiêu', async () => {
    const walls = structureColliders(hf).filter((c) => !c.floor && !c.roof);
    expect(walls.length).toBeGreaterThan(5);
    const s = await at(0, 0, 0);
    for (const c of walls) {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const r = c.reach + 1.5;
        const from = spawnState(hf, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r);
        from.y = Math.max(from.y, floorAt(hf, from.x, from.z, c.bottom + 0.5));
        const clear = resolveCollisions(hf, from.x, from.z, from.y);
        if (Math.hypot(clear.x - from.x, clear.z - from.z) > 1e-6) continue; // điểm xuất phát đã vướng vật khác
        for (const run of [() => s.dash(-Math.cos(a), -Math.sin(a), 8), () => s.sweepTo(c.x, c.z)]) {
          s.state = { ...from };
          run();
          const p = resolveCollisions(hf, s.state.x, s.state.z, s.state.y);
          expect(Math.hypot(p.x - s.state.x, p.z - s.state.z)).toBeLessThan(0.02);
        }
      }
    }
  });

  it('lướt trên đất trống đi đủ quãng đường và bám mặt đất', async () => {
    const s = await at(0, spawnState(hf, 0, 0).y, 0);
    s.dash(0, 1, 8);
    expect(s.state.z).toBeCloseTo(8, 3);
    expect(s.state.y).toBeCloseTo(spawnState(hf, s.state.x, s.state.z).y, 5);
  });
});

describe('giới hạn đoán mật khẩu', () => {
  it('nhiều lần đổi mật khẩu sai gửi cùng lúc: chỉ 5 lần được kiểm tra', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c } = await env.join('Dò Khóa');
    for (let i = 0; i < 20; i++) c.send({ t: 'change_pass', old: `sai-${i}-xxxx`, pass: 'mat-khau-moi-1' });
    const messages: string[] = [];
    for (let i = 0; i < 20; i++) messages.push((await c.waitFor('pass_result')).message);
    expect(messages.filter((m) => /không đúng/.test(m))).toHaveLength(5);
    expect(messages.filter((m) => /nhiều lần/.test(m))).toHaveLength(15);
  });

  it('đăng nhập sai song song qua nhiều kết nối bị khóa; đăng nhập đúng song song thì không', async () => {
    env = await startTestServer({ spawnMonsters: false });
    await env.login('nhieu_may', 'register');
    const good = await Promise.all(Array.from({ length: 7 }, () => env!.login('nhieu_may')));
    expect(good).toHaveLength(7);
    // Mật khẩu sai làm login() của helper hết giờ chờ, nên đếm trực tiếp ở kho tài khoản.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-pass-'));
    const log = createLogger({ level: 'error', console: false });
    const db = openDb(dir, log);
    const acc = new AccountStore(db, log);
    await acc.register('mot_nguoi', TEST_PASS);
    const r = await Promise.all(Array.from({ length: 12 }, (_, i) => acc.login('mot_nguoi', `sai-${i}`, ['u:mot_nguoi', `ip:${i}`])));
    expect(r.filter((x) => x === 'bad')).toHaveLength(5);
    expect(r.filter((x) => x === 'locked')).toHaveLength(7);
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
