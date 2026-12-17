import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { atWar, playersHostile } from '../shared/combat';
import { getNpc } from '../shared/data/npcs';
import { GUILD_CREATE_GOLD } from '../shared/guild';
import { isHostile, type Unit } from '../server/units';
import { startTestServer, type TestClient, type TestEnv } from './helpers';

const NPC = getNpc('van_hac')!;
const OUT = { x: 0, z: 60 };
const fail = (c: TestClient) => c.waitFor('notice', (n) => n.kind === 'fail');
const sys = (c: TestClient, re: RegExp, ms = 5000) => c.waitFor('sys', (m) => re.test(m.text), ms);
/** Lệnh dev chờ đúng câu trả lời của nó (c.dev nhận bất kỳ tin sys nào, kể cả tin cũ còn trong hộp thư). */
async function dev(c: TestClient, cmd: string, re: RegExp) {
  c.inbox = c.inbox.filter((m) => m.t !== 'sys');
  c.send({ t: 'dev', cmd });
  return sys(c, re);
}
/** Đăng nhập lại tài khoản đã có (sau khi khởi động lại server) và vào game bằng nhân vật đầu tiên. */
async function rejoin(e: TestEnv, user: string) {
  const { c, ok } = await e.login(user, 'login');
  c.send({ t: 'play', id: ok.chars[0].id });
  const w = await c.waitFor('welcome');
  return { c, w };
}

let env: TestEnv | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

async function founder(e: TestEnv, name: string, guild: string, sect = 'lang_tieu') {
  const r = await e.join(name, sect);
  await r.c.dev('level 10');
  await r.c.dev(`gold ${GUILD_CREATE_GOLD + 50}`);
  await r.c.dev(`tp ${NPC.x + 2} ${NPC.z}`);
  r.c.send({ t: 'guild_create', npc: 'van_hac', name: guild });
  const g = await r.c.waitFor('guild', (m) => !!m.g);
  return { ...r, g: g.g! };
}

/** Hai bang cùng phe Chính (bình thường không đánh được nhau), bắt đầu bang chiến. */
async function twoGuildsAtWar(e: TestEnv) {
  const A = await founder(e, 'Kiếm Chủ', 'Thanh Vân');
  const B = await founder(e, 'Đao Chủ', 'Hồng Liên');
  A.c.send({ t: 'war_declare', guild: 'hồng liên' });
  const req = await B.c.waitFor('war_request');
  expect(req.guild).toBe('Thanh Vân');
  expect(req.by).toBe('Kiếm Chủ');
  B.c.send({ t: 'war_answer', from: req.fromGuild, accept: true });
  await sys(A.c, /bắt đầu bang chiến/);
  return { A, B };
}

describe('luật bang chiến dùng chung', () => {
  it('hai bang đang chiến đánh được nhau kể cả cùng phe, trừ vùng an toàn và cùng tổ đội', () => {
    const a = { faction: 'chinh' as const, guild: 1, wars: [2], ...OUT };
    const b = { faction: 'chinh' as const, guild: 2, wars: [1], ...OUT };
    expect(atWar(a, b)).toBe(true);
    expect(playersHostile(a, b)).toBe(true);
    // Chỉ một bên có danh sách (vừa cập nhật) vẫn tính
    expect(playersHostile({ ...a, wars: [] }, b)).toBe(true);
    expect(playersHostile(a, { ...b, guild: 3, wars: [] })).toBe(false);
    expect(playersHostile(a, { ...b, x: 0, z: 0 })).toBe(false);
    expect(playersHostile({ ...a, party: 7 }, { ...b, party: 7 })).toBe(false);
    expect(playersHostile({ ...a, guild: null }, b)).toBe(false);
  });
});

describe('bang chiến qua mạng', () => {
  it('tuyên chiến: cần quyền, bang tồn tại, không tự đánh mình, bên kia phải chấp nhận; từ chối thì không đánh', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const A = await founder(env, 'Kiếm Chủ', 'Thanh Vân');
    const B = await founder(env, 'Đao Chủ', 'Hồng Liên');
    A.c.send({ t: 'war_declare', guild: 'Không Có' });
    expect((await fail(A.c)).text).toMatch(/Không có bang/);
    A.c.send({ t: 'war_declare', guild: 'Thanh Vân' });
    expect((await fail(A.c)).text).toMatch(/chính bang mình/);
    // Người không có bang
    const { c: lone } = await env.join('Lẻ Loi');
    lone.send({ t: 'war_declare', guild: 'Thanh Vân' });
    expect((await fail(lone)).text).toMatch(/chưa có bang/);

    A.c.send({ t: 'war_declare', guild: 'Hồng Liên' });
    const req = await B.c.waitFor('war_request');
    A.c.send({ t: 'war_declare', guild: 'Hồng Liên' });
    expect((await fail(A.c)).text).toMatch(/chờ trả lời/);
    B.c.send({ t: 'war_answer', from: req.fromGuild, accept: false });
    await sys(A.c, /từ chối lời tuyên chiến/);
    // Từ chối xong thì gửi lại được, và hai bang vẫn không đánh nhau
    expect(A.c.inbox.some((m) => m.t === 'wars' && m.pairs.length > 0)).toBe(false);
  });

  it('đang chiến: cùng phe đánh được nhau, hạ địch được điểm, đầu hàng / hết giờ công bố kết quả và lưu lịch sử', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { A, B } = await twoGuildsAtWar(env);
    // Cả hai nhận danh sách cặp bang đang chiến; khung bang có trận
    const pairs = await A.c.waitFor('wars', (m) => m.pairs.length === 1);
    expect(pairs.pairs[0].sort()).toEqual([A.g.id, B.g.id].sort());
    const gv = await A.c.waitFor('guild', (m) => (m.g?.wars.length ?? 0) === 1);
    expect(gv.g!.wars[0].enemy).toBe('Hồng Liên');
    expect(gv.g!.wars[0].endsAt).toBeGreaterThan(Date.now() + 25 * 60 * 1000);
    // Không tuyên lại được
    A.c.send({ t: 'war_declare', guild: 'Hồng Liên' });
    expect((await fail(A.c)).text).toMatch(/Đang bang chiến/);

    // Vùng an toàn vẫn không đánh được
    A.c.send({ t: 'skill', sk: 'lt_basic', d: B.w.selfId });
    expect((await fail(A.c)).text).toMatch(/Không thể tấn công/);
    // Ra ngoài: hai người cùng phe Chính đánh được nhau
    await dev(A.c, `tp ${OUT.x} ${OUT.z}`, /dịch chuyển/);
    await dev(B.c, `tp ${OUT.x + 2} ${OUT.z}`, /dịch chuyển/);
    await dev(B.c, 'hp 1', /HP/i);
    A.c.send({ t: 'skill', sk: 'lt_basic', d: B.w.selfId });
    await A.c.event((e) => e.k === 'die' && e.d === B.w.selfId, 5000);
    await sys(A.c, /\[Bang chiến\] Kiếm Chủ hạ Đao Chủ \(Thanh Vân 1 – 0 Hồng Liên\)/);
    const scored = await A.c.waitFor('guild', (m) => m.g?.wars[0]?.kills === 1);
    expect(scored.g!.wars[0].deaths).toBe(0);
    const theirs = await B.c.waitFor('guild', (m) => m.g?.wars[0]?.deaths === 1);
    expect(theirs.g!.wars[0].kills).toBe(0);

    // Đầu hàng quá sớm bị chặn
    B.c.send({ t: 'war_surrender', enemy: A.g.id });
    expect((await fail(B.c)).text).toMatch(/vừa bắt đầu/);

    // Hết giờ (lệnh dev rút ngắn): bang nhiều điểm thắng, không còn đánh được nhau
    await dev(A.c, 'war_time 0', /còn 0 giây/);
    await sys(B.c, /Kết thúc: Bang Thanh Vân thắng bang Hồng Liên \(Thanh Vân 1 – 0 Hồng Liên\)/, 4000);
    const after = await A.c.waitFor('guild', (m) => m.g?.wars.length === 0 && m.g.history.length === 1);
    expect(after.g!.history[0]).toMatchObject({ enemy: 'Hồng Liên', kills: 1, deaths: 0, result: 'win' });
    const lost = await B.c.waitFor('guild', (m) => m.g?.history.length === 1);
    expect(lost.g!.history[0].result).toBe('loss');
    await A.c.waitFor('wars', (m) => m.pairs.length === 0);
    // Hết chiến: danh sách bang địch trên server trống, hai người cùng phe không còn thù địch
    const sessions = [...(env.server.world as unknown as { sessions: Map<number, Unit & { wars: number[] }> }).sessions.values()];
    expect(sessions.map((x) => x.wars)).toEqual([[], []]);
    expect(isHostile(sessions[0], sessions[1])).toBe(false);
  });

  it('đầu hàng sau thời gian chờ; giải tán bang hủy trận; trận đang đánh còn sau khi khởi động lại server', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-war-'));
    env = await startTestServer({ spawnMonsters: false, dataDir, keepData: true });
    const { A, B } = await twoGuildsAtWar(env);
    // Khởi động lại server: trận vẫn còn, kết thúc đúng giờ cũ
    const endsAt = (await A.c.waitFor('guild', (m) => m.g?.wars.length === 1)).g!.wars[0].endsAt;
    await env.close();
    env = await startTestServer({ spawnMonsters: false, dataDir, keepData: true });
    const a2 = await rejoin(env, 'test_1');
    const g2 = await a2.c.waitFor('guild', (m) => m.g?.wars.length === 1);
    expect(g2.g!.wars[0].endsAt).toBe(endsAt);
    expect((await a2.c.waitFor('wars')).pairs.length).toBe(1);
    void A;
    void B;

    // Đầu hàng: lùi giờ bắt đầu bằng cách sửa trực tiếp trạng thái server (thay cho đợi 60 giây)
    const wars = (env.server.world as unknown as { guilds: { wars: { active: Map<number, { startedAt: number }> } } }).guilds.wars;
    for (const w of wars.active.values()) w.startedAt -= 120_000;
    a2.c.send({ t: 'war_surrender', enemy: g2.g!.wars[0].enemyId });
    await sys(a2.c, /Kết thúc: Bang Thanh Vân đầu hàng bang Hồng Liên/);
    const h = await a2.c.waitFor('guild', (m) => m.g?.history.length === 1);
    expect(h.g!.history[0].result).toBe('surrender');

    // Trận mới rồi giải tán bang: trận bị hủy, lịch sử của bang còn lại ghi "disbanded"
    const b2 = await rejoin(env, 'test_2');
    a2.c.send({ t: 'war_declare', guild: 'Hồng Liên' });
    const req = await b2.c.waitFor('war_request');
    b2.c.send({ t: 'war_answer', from: req.fromGuild, accept: true });
    await b2.c.waitFor('guild', (m) => m.g?.wars.length === 1);
    a2.c.send({ t: 'guild_disband' });
    await sys(b2.c, /bị hủy vì bang giải tán/);
    const hb = await b2.c.waitFor('guild', (m) => m.g?.wars.length === 0 && m.g.history.length === 2);
    expect(hb.g!.history[0].result).toBe('disbanded');
    await env.close();
    env = null;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
});
