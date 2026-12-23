import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../shared/constants';
import { MAX_CHARS_PER_ACCOUNT } from '../shared/protocol';
import { hashPassword, verifyPassword } from '../server/accounts';
import { createLogger } from '../server/logger';
import { startServer } from '../server/server';
import { TEST_PASS, TestClient, sleep, startTestServer, testAp, type TestEnv } from './helpers';

let env: TestEnv | null = null;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-acc-'));

afterEach(async () => {
  await env?.close();
  env = null;
});

async function createChar(c: TestClient, name: string, sectId = 'lang_tieu') {
  c.send({ t: 'char_create', name, sectId, ap: testAp(sectId) });
  return (await c.waitFor('chars')).chars;
}

describe('mật khẩu', () => {
  it('băm scrypt có muối riêng; đúng mật khẩu mới khớp', async () => {
    const a = await hashPassword('mat-khau-1');
    const b = await hashPassword('mat-khau-1');
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain('mat-khau-1');
    expect(await verifyPassword('mat-khau-1', a)).toBe(true);
    expect(await verifyPassword('mat-khau-2', a)).toBe(false);
    expect(await verifyPassword('mat-khau-1', 'rác')).toBe(false);
  });
});

describe('tài khoản qua mạng', () => {
  it('đăng ký, đăng nhập, sai mật khẩu, khóa tạm sau 5 lần sai, đăng nhập bằng token, đăng xuất hủy token', async () => {
    env = await startTestServer();
    const { c, ok } = await env.login('tieu_dao', 'register');
    expect(ok.user).toBe('tieu_dao');
    expect(ok.chars).toEqual([]);
    expect(ok.token!.length).toBeGreaterThan(20);
    c.close();

    const send = async (m: object) => {
      const x = new TestClient(env!.server.port);
      await x.open();
      x.send({ t: 'auth', v: PROTOCOL_VERSION, ...m });
      return x;
    };
    // Tên đã có, tên sai, mật khẩu ngắn
    expect((await (await send({ mode: 'register', user: 'TIEU_DAO', pass: TEST_PASS })).waitFor('lobby_error')).code).toBe('taken');
    expect((await (await send({ mode: 'register', user: 'a b', pass: TEST_PASS })).waitFor('lobby_error')).code).toBe('bad_user');
    expect((await (await send({ mode: 'register', user: 'ngan_qua', pass: '123' })).waitFor('lobby_error')).code).toBe('bad_pass');
    // Chưa đăng nhập thì không làm được gì ở sảnh
    const anon = await send({ mode: 'login', user: 'tieu_dao', pass: 'sai' });
    expect((await anon.waitFor('lobby_error')).code).toBe('bad_login');
    anon.send({ t: 'char_create', name: 'Lén Lút', sectId: 'lang_tieu', ap: testAp() });
    await sleep(150);
    expect(anon.inbox.some((m) => m.t === 'chars')).toBe(false);
    // Thêm 4 lần sai nữa → bị khóa, kể cả khi đúng mật khẩu
    for (let i = 0; i < 4; i++) {
      anon.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'login', user: 'tieu_dao', pass: 'sai' });
      expect((await anon.waitFor('lobby_error')).code).toBe('bad_login');
    }
    anon.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'login', user: 'tieu_dao', pass: TEST_PASS });
    expect((await anon.waitFor('lobby_error')).code).toBe('locked');

    // Token vẫn dùng được (không qua mật khẩu)
    const t = await send({ mode: 'token', token: ok.token });
    const ok2 = await t.waitFor('auth_ok');
    expect(ok2.user).toBe('tieu_dao');
    expect(ok2.token).toBeUndefined();
    t.send({ t: 'logout', token: ok.token });
    await sleep(100);
    expect((await (await send({ mode: 'token', token: ok.token })).waitFor('lobby_error')).code).toBe('bad_token');
    expect((await (await send({ mode: 'token', token: 'x'.repeat(43) })).waitFor('lobby_error')).code).toBe('bad_token');
  });

  it('nhiều nhân vật mỗi tài khoản: giới hạn số lượng, tên toàn server, xóa cần gõ tên, không chơi nhân vật của người khác, mỗi tài khoản một nhân vật trong game', async () => {
    env = await startTestServer();
    const { c } = await env.login('chu_a', 'register');
    for (let i = 1; i <= MAX_CHARS_PER_ACCOUNT; i++) {
      const list = await createChar(c, `Kiếm Khách ${i}`, i % 2 ? 'lang_tieu' : 'u_minh');
      expect(list.length).toBe(i);
    }
    c.send({ t: 'char_create', name: 'Thừa Ra', sectId: 'lang_tieu', ap: testAp() });
    expect((await c.waitFor('lobby_error')).code).toBe('max_chars');

    const { c: b } = await env.login('chu_b', 'register');
    b.send({ t: 'char_create', name: 'kiếm khách 1', sectId: 'lang_tieu', ap: testAp() });
    expect((await b.waitFor('lobby_error')).code).toBe('name_taken');
    const [mine] = await createChar(b, 'Người B');

    // Nhân vật của tài khoản A: B không chơi, không xóa được
    const listA = (await env.login('chu_a')).ok.chars;
    b.send({ t: 'play', id: listA[0].id });
    expect((await b.waitFor('lobby_error')).code).toBe('no_char');

    // Xóa: phải gõ đúng tên
    c.send({ t: 'char_delete', id: listA[3].id, confirm: 'sai tên' });
    expect((await c.waitFor('lobby_error')).code).toBe('confirm');
    c.send({ t: 'char_delete', id: listA[3].id, confirm: 'KIẾM KHÁCH 4' });
    expect((await c.waitFor('chars')).chars.map((x) => x.name)).toEqual(['Kiếm Khách 1', 'Kiếm Khách 2', 'Kiếm Khách 3']);

    // Vào game với nhân vật 1; kết nối khác cùng tài khoản không vào thêm nhân vật 2 được
    c.send({ t: 'play', id: listA[0].id });
    const w = await c.waitFor('welcome');
    expect(w.character.name).toBe('Kiếm Khách 1');
    expect(w.isNew).toBe(true);
    const { c: c2 } = await env.login('chu_a');
    c2.send({ t: 'play', id: listA[1].id });
    expect((await c2.waitFor('lobby_error')).code).toBe('account_online');
    c2.send({ t: 'char_delete', id: listA[0].id, confirm: 'Kiếm Khách 1' });
    expect((await c2.waitFor('lobby_error')).code).toBe('online');

    b.send({ t: 'play', id: mine.id });
    expect((await b.waitFor('welcome')).character.name).toBe('Người B');
  });

  it('lệnh dev chỉ cho tài khoản quản trị (tài khoản đầu tiên của server dev)', async () => {
    env = await startTestServer({ adminAll: false });
    const { c: adm, ok: okAdm } = await env.login('quan_tri', 'register');
    expect(okAdm.admin).toBe(true);
    const { c: pl, ok: okPl } = await env.login('nguoi_choi', 'register');
    expect(okPl.admin).toBe(false);
    const [a] = await createChar(adm, 'Chưởng Môn');
    const [p] = await createChar(pl, 'Tân Thủ');
    adm.send({ t: 'play', id: a.id });
    pl.send({ t: 'play', id: p.id });
    expect((await adm.waitFor('welcome')).dev).toBe(true);
    expect((await pl.waitFor('welcome')).dev).toBe(false);
    expect((await pl.dev('level 50')).text).toMatch(/quản trị/);
    expect((await adm.dev('level 50')).text).toMatch(/Đã đặt cấp 50/);
  });

  it('dữ liệu lưu qua lần khởi động lại server', async () => {
    const dir = tmp();
    env = await startTestServer({ dataDir: dir, keepData: true });
    const { c } = await env.join('Bền Bỉ');
    await c.dev('gold 777');
    await c.dev('level 12');
    c.close();
    await sleep(200);
    await env.close();
    env = await startTestServer({ dataDir: dir });
    const { c: c2, ok } = await env.login('test_1'); // helper đặt tên tài khoản theo thứ tự
    expect(ok.chars).toMatchObject([{ name: 'Bền Bỉ', level: 12 }]);
    c2.send({ t: 'play', id: ok.chars[0].id });
    const w2 = await c2.waitFor('welcome');
    expect(w2.isNew).toBe(false);
    expect(w2.character.level).toBe(12);
    expect((await c2.waitFor('inv')).gold).toBe(777);
  });
});

describe('chuyển dữ liệu JSON cũ', () => {
  const legacyChars = [
    { name: 'Lão Làng', sectId: 'u_minh', level: 15, exp: 3, x: 1, y: 0, z: 2, gold: 321, bag: [{ id: 'pot_hp_1', n: 4 }], eq: {}, quests: {} },
    { name: 'Đệ Tử Cũ', sectId: 'lang_tieu', level: 7, gold: 5 },
  ];
  const legacyGuilds = [
    { id: 1, name: 'Cựu Bang', notice: 'Chào', createdAt: '2026-01-01T00:00:00.000Z', members: [{ name: 'Lão Làng', rank: 'leader' }, { name: 'Đệ Tử Cũ', rank: 'officer' }, { name: 'Ma', rank: 'member' }] },
  ];

  it('nhập một lần, giữ nguyên dữ liệu; người chơi nhận lại nhân vật cũ theo tên; file gốc được giữ lại', async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'characters.json'), JSON.stringify(legacyChars));
    fs.writeFileSync(path.join(dir, 'guilds.json'), JSON.stringify(legacyGuilds));
    env = await startTestServer({ dataDir: dir, keepData: true });
    const files = fs.readdirSync(dir);
    expect(files.some((f) => f.startsWith('characters.json.imported-'))).toBe(true);
    expect(files.some((f) => f.startsWith('guilds.json.imported-'))).toBe(true);
    expect(files).not.toContain('characters.json');

    const { c, ok } = await env.login('lao_lang', 'register');
    expect(ok.legacy).toBe(2);
    // Tên mới không được trùng nhân vật cũ
    c.send({ t: 'char_create', name: 'lão làng', sectId: 'lang_tieu', ap: testAp() });
    expect((await c.waitFor('lobby_error')).code).toBe('name_taken');
    c.send({ t: 'char_claim', name: 'Không Có' });
    expect((await c.waitFor('lobby_error')).code).toBe('claim');
    c.send({ t: 'char_claim', name: 'LÃO LÀNG' });
    const list = await c.waitFor('chars');
    expect(list.legacy).toBe(1);
    expect(list.chars).toMatchObject([{ name: 'Lão Làng', level: 15, sectId: 'u_minh', guild: 'Cựu Bang' }]);
    // Đã có chủ thì người khác không nhận được nữa
    const { c: other } = await env.login('ke_khac', 'register');
    other.send({ t: 'char_claim', name: 'Lão Làng' });
    expect((await other.waitFor('lobby_error')).code).toBe('claim');

    c.send({ t: 'play', id: list.chars[0].id });
    const w = await c.waitFor('welcome');
    expect(w.isNew).toBe(false);
    expect(w.character).toMatchObject({ name: 'Lão Làng', level: 15, guild: 'Cựu Bang' });
    const inv = await c.waitFor('inv');
    expect(inv.gold).toBe(321);
    expect(inv.bag[0]).toEqual({ id: 'pot_hp_1', n: 4 });
    const g = (await c.waitFor('guild', (m) => !!m.g)).g!;
    expect(g.notice).toBe('Chào');
    expect(g.members.map((m) => [m.name, m.rank])).toEqual([['Lão Làng', 'leader'], ['Đệ Tử Cũ', 'officer']]);
    c.close();
    await sleep(200);
    await env.close();

    // Khởi động lại: không nhập lần nữa (dù có file JSON mới đặt vào)
    fs.writeFileSync(path.join(dir, 'characters.json'), JSON.stringify([{ name: 'Mới Thêm' }]));
    env = await startTestServer({ dataDir: dir });
    const { ok: ok2 } = await env.login('ke_khac');
    expect(ok2.legacy).toBe(1);
  });

  it('file JSON hỏng: server không khởi động, không đổi gì trên đĩa', async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'characters.json'), '[{"name": "Hỏng"');
    await expect(
      startServer({ port: 0, dev: true, dataDir: dir, log: createLogger({ level: 'error', console: false }) }),
    ).rejects.toThrow();
    expect(fs.readFileSync(path.join(dir, 'characters.json'), 'utf8')).toBe('[{"name": "Hỏng"');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('cơ sở dữ liệu', () => {
  it('id nhân vật không bị cấp lại sau khi xóa; nâng cấp từ phiên bản 1 giữ dữ liệu và có bản sao lưu', async () => {
    const { openDb } = await import('../server/db');
    const { CharacterStore, migrateRecord } = await import('../server/characterStore');
    const quiet = createLogger({ level: 'error', console: false });
    const dir = tmp();
    // Dựng DB phiên bản 1 (chưa AUTOINCREMENT) bằng tay, có một nhân vật và một bang
    const Database = (await import('better-sqlite3')).default;
    const raw = new Database(path.join(dir, 'game.db'));
    raw.exec(`
      CREATE TABLE accounts (id INTEGER PRIMARY KEY, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login_at TEXT);
      CREATE TABLE tokens (hash TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);
      CREATE TABLE characters (id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE guilds (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, notice TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
      CREATE TABLE guild_members (char_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE, guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE, rank TEXT NOT NULL, joined_at TEXT NOT NULL);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO accounts VALUES (1, 'cu', 'cu', 'x', 1, '2026-01-01', NULL);
      INSERT INTO characters VALUES (7, 1, 'Cũ', 'cũ', '{"sectId":"u_minh","level":9}', '2026-01-01', '2026-01-01');
      INSERT INTO guilds VALUES (3, 'Bang Cũ', 'bang cũ', '', '2026-01-01');
      INSERT INTO guild_members VALUES (7, 3, 'leader', '2026-01-01');
      PRAGMA user_version = 1;`);
    raw.close();
    const db = openDb(dir, quiet);
    // Nâng cấp hết các bước còn thiếu (v1 → mới nhất); bản sao lưu mang số phiên bản đích.
    expect(db.pragma('user_version', { simple: true })).toBe(4);
    expect(fs.readdirSync(dir).some((f) => f.startsWith('game.db.before-v4-'))).toBe(true);
    // Bước 3: bảng bang chiến có sẵn
    expect(db.prepare('SELECT COUNT(*) AS n FROM guild_wars').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT c.name, m.rank, g.name AS g FROM characters c JOIN guild_members m ON m.char_id = c.id JOIN guilds g ON g.id = m.guild_id').get()).toEqual({ name: 'Cũ', rank: 'leader', g: 'Bang Cũ' });
    const store = new CharacterStore(db, quiet);
    const a = store.create(1, { ...migrateRecord({ name: 'Mới A' }), name: 'Mới A' });
    expect(a.id).toBe(8);
    store.delete(a.id);
    const b = store.create(1, { ...migrateRecord({ name: 'Mới B' }), name: 'Mới B' });
    expect(b.id).toBe(9);
    // Khóa ngoại vẫn bật: xóa nhân vật thì tư cách thành viên bang mất theo
    store.delete(7);
    expect(db.prepare('SELECT COUNT(*) AS n FROM guild_members').get()).toEqual({ n: 0 });
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('về chọn nhân vật và đổi mật khẩu (M8)', () => {
  it('rời game về sảnh, nhân vật được lưu, vào lại được; không rời được khi đang giao chiến', async () => {
    env = await startTestServer();
    const { c, w } = await env.join('Quy Lai');
    const { c: other } = await env.join('Nguoi Khac');
    await c.dev('tp 20 20');
    await sleep(100);
    // Đang giao chiến: bị từ chối
    const world = env.server.world as unknown as { tick: number; sessions: Map<number, { lastCombatTick: number }> };
    world.sessions.get(w.selfId)!.lastCombatTick = world.tick;
    c.send({ t: 'leave' });
    expect((await c.waitFor('leave_denied')).message).toContain('giao chiến');
    world.sessions.get(w.selfId)!.lastCombatTick = -100000;

    c.send({ t: 'leave' });
    const back = await c.waitFor('chars');
    expect(back.chars.map((x) => x.name)).toEqual(['Quy Lai']);
    // Người khác thấy nhân vật rời đi
    expect((await other.waitFor('pleave')).id).toBe(w.selfId);
    // Ở sảnh: tin trong game bị bỏ qua, tin sảnh vẫn chạy
    c.send({ t: 'chat', ch: 'local', text: 'không được gửi' });
    // Vào lại bằng cùng kết nối, vị trí giữ nguyên
    c.send({ t: 'play', id: back.chars[0].id });
    const w2 = await c.waitFor('welcome');
    expect(w2.character.name).toBe('Quy Lai');
    expect(Math.round(w2.state.x)).toBe(20);
    expect(Math.round(w2.state.z)).toBe(20);
    expect(w2.selfId).not.toBe(w.selfId);
  });

  it('đổi mật khẩu: sai mật khẩu cũ bị từ chối, đúng thì token cũ bị thu hồi, đăng nhập bằng mật khẩu mới', async () => {
    env = await startTestServer();
    const { c, ok } = await env.login('doi_mk', 'register');
    const oldToken = ok.token!;
    c.send({ t: 'change_pass', old: 'sai-mat-khau', pass: 'mat-khau-moi-1' });
    const bad = await c.waitFor('pass_result');
    expect(bad.ok).toBe(false);
    c.send({ t: 'change_pass', old: TEST_PASS, pass: '123' });
    expect((await c.waitFor('pass_result')).ok).toBe(false);
    c.send({ t: 'change_pass', old: TEST_PASS, pass: 'mat-khau-moi-1' });
    const good = await c.waitFor('pass_result');
    expect(good.ok).toBe(true);
    expect(good.token!.length).toBeGreaterThan(20);

    const x = new TestClient(env.server.port);
    await x.open();
    x.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'token', token: oldToken });
    expect((await x.waitFor('lobby_error')).code).toBe('bad_token');
    x.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'token', token: good.token });
    expect((await x.waitFor('auth_ok')).user).toBe('doi_mk');
    x.close();
    const y = new TestClient(env.server.port);
    await y.open();
    y.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'login', user: 'doi_mk', pass: TEST_PASS });
    expect((await y.waitFor('lobby_error')).code).toBe('bad_login');
    y.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'login', user: 'doi_mk', pass: 'mat-khau-moi-1' });
    expect((await y.waitFor('auth_ok')).user).toBe('doi_mk');
    y.close();
  });

  it('đổi mật khẩu được khi đang trong game', async () => {
    env = await startTestServer();
    const { c } = await env.join('Trong Game');
    c.send({ t: 'change_pass', old: TEST_PASS, pass: 'mat-khau-moi-2' });
    const r = await c.waitFor('pass_result');
    expect(r.ok).toBe(true);
    // Vẫn chơi bình thường sau khi đổi
    c.input({ mz: 1 });
    await c.snap();
  });
});
