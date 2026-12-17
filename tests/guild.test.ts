import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { playersHostile } from '../shared/combat';
import { getNpc } from '../shared/data/npcs';
import { GUILD_CREATE_GOLD, canManage, guildNameError, sortMembers } from '../shared/guild';
import { GuildStore } from '../server/guildStore';
import { CharacterStore, migrateRecord } from '../server/characterStore';
import { openDb } from '../server/db';
import { createLogger } from '../server/logger';
import { startTestServer, type TestClient, type TestEnv } from './helpers';

const quiet = () => createLogger({ level: 'error', console: false });
const OUT = { x: 0, z: 60 };

describe('luật bang hội dùng chung', () => {
  it('kiểm tra tên bang', () => {
    expect(guildNameError('Thanh Vân')).toBeNull();
    expect(guildNameError('  Kiếm   Các  ')).toBeNull();
    expect(guildNameError('A')).toMatch(/2–12/);
    expect(guildNameError('Một Hai Ba Bốn Năm')).toMatch(/2–12/);
    expect(guildNameError('<script>')).toMatch(/chữ, số/);
    expect(guildNameError(42)).not.toBeNull();
  });

  it('quyền: bang chủ quản mọi người trừ mình; phó bang chỉ quản thành viên', () => {
    expect(canManage('leader', 'officer')).toBe(true);
    expect(canManage('leader', 'leader')).toBe(false);
    expect(canManage('officer', 'member')).toBe(true);
    expect(canManage('officer', 'officer')).toBe(false);
    expect(canManage('member', 'member')).toBe(false);
    const sorted = sortMembers([
      { name: 'c', rank: 'member', online: false, level: 50, sectId: '', id: null },
      { name: 'b', rank: 'member', online: true, level: 5, sectId: '', id: 2 },
      { name: 'a', rank: 'leader', online: false, level: 1, sectId: '', id: null },
    ]);
    expect(sorted.map((m) => m.name)).toEqual(['a', 'b', 'c']);
  });

  it('cùng bang thì không đánh nhau, kể cả Chính và Tà', () => {
    const a = { faction: 'chinh' as const, guild: 3, ...OUT };
    expect(playersHostile(a, { faction: 'ta', guild: 3, ...OUT })).toBe(false);
    expect(playersHostile(a, { faction: 'ta', guild: 4, ...OUT })).toBe(true);
    expect(playersHostile({ ...a, guild: null }, { faction: 'ta', guild: null, ...OUT })).toBe(true);
  });

  it('lưu SQLite: ghi rồi nạp lại theo id nhân vật; sửa bang thiếu / thừa bang chủ', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-guild-'));
    const db = openDb(dir, quiet());
    const chars = new CharacterStore(db, quiet());
    const mk = (name: string) => chars.create(null, { ...migrateRecord({ name }), name });
    const [a, b, c] = [mk('Bang Chủ'), mk('Đệ Tử'), mk('Khách')];
    const s1 = new GuildStore(db, quiet());
    const g = s1.create('Thanh Vân', { charId: a.id, name: a.name, level: 20, sectId: 'lang_tieu' });
    s1.addMember(g, { charId: b.id, name: b.name, level: 5, sectId: 'u_minh' });
    s1.setNotice(g, 'Họp lúc 8 giờ');
    const s2 = new GuildStore(db, quiet());
    expect(s2.ofMember(b.id)?.name).toBe('Thanh Vân');
    expect(s2.byName('thanh vân')?.members.map((m) => m.rank)).toEqual(['leader', 'member']);
    expect(s2.get(g.id)!.notice).toBe('Họp lúc 8 giờ');
    // Dữ liệu bẩn: bang mất bang chủ, bang có hai bang chủ
    db.prepare("UPDATE guild_members SET rank = 'member' WHERE char_id = ?").run(a.id);
    const g2 = s2.create('Hai Chủ', { charId: c.id, name: c.name, level: 1, sectId: 'lang_tieu' });
    const d = mk('Phó');
    db.prepare("INSERT INTO guild_members (char_id, guild_id, rank, joined_at) VALUES (?, ?, 'leader', ?)").run(d.id, g2.id, new Date().toISOString());
    const s3 = new GuildStore(db, quiet());
    expect(s3.get(g.id)!.members.map((m) => m.rank)).toEqual(['leader', 'member']);
    expect(s3.get(g2.id)!.members.map((m) => m.rank)).toEqual(['leader', 'officer']);
    // Xóa nhân vật thì tư cách thành viên mất theo; bang không còn ai thì bỏ khi nạp
    chars.delete(c.id);
    chars.delete(d.id);
    const s4 = new GuildStore(db, quiet());
    expect(s4.get(g2.id)).toBeUndefined();
    expect(s4.size).toBe(1);
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

const NPC = getNpc('van_hac')!;
const fail = (c: TestClient) => c.waitFor('notice', (n) => n.kind === 'fail');
const sys = (c: TestClient, re: RegExp) => c.waitFor('sys', (m) => re.test(m.text));

async function founder(env: TestEnv, name: string, guild: string, sect = 'lang_tieu') {
  const r = await env.join(name, sect);
  await r.c.dev('level 10');
  await r.c.dev(`gold ${GUILD_CREATE_GOLD + 50}`);
  await r.c.dev(`tp ${NPC.x + 2} ${NPC.z}`);
  r.c.send({ t: 'guild_create', npc: 'van_hac', name: guild });
  const g = await r.c.waitFor('guild', (m) => !!m.g);
  return { ...r, g: g.g! };
}

async function joinGuild(leader: TestClient, leaderId: number, member: TestClient, memberName: string) {
  leader.send({ t: 'guild_invite', name: memberName });
  const inv = await member.waitFor('guild_invite');
  expect(inv.fromId).toBe(leaderId);
  member.send({ t: 'guild_answer', from: leaderId, accept: true });
  return member.waitFor('guild', (m) => !!m.g?.members.some((x) => x.name === memberName));
}

describe('bang hội qua mạng', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await startTestServer({ spawnMonsters: false });
  });
  afterEach(async () => {
    await env.close();
  });

  it('lập bang: cần ở gần NPC, đủ cấp, đủ vàng, tên hợp lệ và chưa ai dùng', async () => {
    const { c } = await env.join('Người Lập');
    await c.dev(`tp ${OUT.x} ${OUT.z}`); // vị trí sinh ngẫu nhiên có thể đã sát Vân Hạc
    c.send({ t: 'guild_create', npc: 'van_hac', name: 'Thanh Vân' });
    expect((await fail(c)).text).toMatch(/lại gần/);
    await c.dev(`tp ${NPC.x + 2} ${NPC.z}`);
    c.send({ t: 'guild_create', npc: 'van_hac', name: 'Thanh Vân' });
    expect((await fail(c)).text).toMatch(/cấp 10/);
    await c.dev('level 10');
    c.send({ t: 'guild_create', npc: 'van_hac', name: 'Thanh Vân' });
    expect((await fail(c)).text).toMatch(/vàng/);
    await c.dev('gold 1200');
    c.send({ t: 'guild_create', npc: 'van_hac', name: '!!' });
    expect((await fail(c)).text).toMatch(/chữ, số/);
    c.send({ t: 'guild_create', npc: 'ba_to', name: 'Thanh Vân' }); // NPC khác: bỏ qua
    c.inbox = c.inbox.filter((m) => m.t !== 'inv');
    c.send({ t: 'guild_create', npc: 'van_hac', name: '  Thanh   Vân ' });
    const g = (await c.waitFor('guild', (m) => !!m.g)).g!;
    expect(g.name).toBe('Thanh Vân');
    expect(g.members).toEqual([expect.objectContaining({ name: 'Người Lập', rank: 'leader', online: true })]);
    expect((await c.waitFor('inv')).gold).toBe(200);
    expect((await c.waitFor('pinfo', (m) => m.player.name === 'Người Lập' && !!m.player.guild)).player.guild).toBe('Thanh Vân');
    // Tên trùng (không phân biệt hoa thường)
    const other = await founder(env, 'Người Khác', 'thanh vân').catch(() => null);
    expect(other).toBeNull();
  });

  it('mời, nhận, chat bang, cùng bang không đánh nhau, đăng nhập lại vẫn còn bang', async () => {
    const { c: a, w: wa } = await founder(env, 'Bang Chủ A', 'Huyết Kiếm');
    const { c: b, w: wb } = await env.join('Thành Viên B', 'u_minh');
    const { c: x } = await env.join('Người Ngoài', 'u_minh');
    const gv = await joinGuild(a, wa.selfId, b, 'Thành Viên B');
    expect(gv.g!.members.length).toBe(2);
    expect((await x.waitFor('pinfo', (m) => m.player.id === wb.selfId && !!m.player.guild)).player.guild).toBe('Huyết Kiếm');
    // Thành viên thường không mời được
    b.send({ t: 'guild_invite', name: 'Người Ngoài' });
    expect((await fail(b)).text).toMatch(/bang chủ và phó bang/);
    // Chat bang: người ngoài không nhận
    b.send({ t: 'chat', ch: 'guild', text: 'chào bang chủ' });
    expect((await a.waitFor('chat', (m) => m.ch === 'guild')).text).toBe('chào bang chủ');
    x.send({ t: 'chat', ch: 'guild', text: 'x' });
    expect((await fail(x)).text).toMatch(/chưa có bang/);
    expect(x.inbox.some((m) => m.t === 'chat' && m.ch === 'guild')).toBe(false);
    // Chính (a) và Tà (b) cùng bang ngoài vùng an toàn: không đánh được
    await a.dev(`tp ${OUT.x} ${OUT.z}`);
    await b.dev(`tp ${OUT.x + 2} ${OUT.z}`);
    a.send({ t: 'skill', sk: 'lt_basic', d: wb.selfId });
    expect((await fail(a)).text).toMatch(/Không thể tấn công/);
    // Thoát rồi vào lại: vẫn trong bang, bang chủ thấy b ngoại tuyến rồi trực tuyến lại
    b.close();
    await a.waitFor('guild', (m) => m.g?.members.find((y) => y.name === 'Thành Viên B')?.online === false);
    const again = await env.join('Thành Viên B');
    expect(again.w.character.guild).toBe('Huyết Kiếm');
    expect((await again.c.waitFor('guild')).g!.name).toBe('Huyết Kiếm');
    await a.waitFor('guild', (m) => m.g?.members.find((y) => y.name === 'Thành Viên B')?.online === true);
  });

  it('chức vụ: phó bang mời được, không mời ra phó bang khác; bang chủ không rời được khi còn người; chuyển chức; giải tán', async () => {
    const { c: a, w: wa } = await founder(env, 'Lão Đại', 'Thiên Môn');
    const { c: b } = await env.join('Lão Nhị');
    const { c: c3 } = await env.join('Lão Tam');
    const { c: d } = await env.join('Lão Tứ');
    await joinGuild(a, wa.selfId, b, 'Lão Nhị');
    await joinGuild(a, wa.selfId, c3, 'Lão Tam');
    a.send({ t: 'guild_rank', name: 'Lão Nhị', rank: 'officer' });
    await b.waitFor('guild', (m) => m.g?.members.find((x) => x.name === 'Lão Nhị')?.rank === 'officer');
    a.send({ t: 'guild_rank', name: 'Lão Tam', rank: 'officer' });
    await c3.waitFor('guild', (m) => m.g?.members.find((x) => x.name === 'Lão Tam')?.rank === 'officer');
    // Phó bang mời Lão Tứ
    const wbId = (await b.waitFor('guild')).g!.members.find((x) => x.name === 'Lão Nhị')!.id!;
    b.send({ t: 'guild_invite', name: 'Lão Tứ' });
    const inv = await d.waitFor('guild_invite');
    expect(inv.fromId).toBe(wbId);
    d.send({ t: 'guild_answer', from: wbId, accept: true });
    await d.waitFor('guild', (m) => !!m.g);
    // Phó bang không mời ra được phó bang khác, nhưng mời ra được thành viên
    b.send({ t: 'guild_kick', name: 'Lão Tam' });
    expect((await fail(b)).text).toMatch(/không có quyền/);
    b.send({ t: 'guild_kick', name: 'lão tứ' });
    await d.waitFor('guild', (m) => m.g === null);
    // Thành viên/phó bang không đổi được chức, bang chủ không rời được
    b.send({ t: 'guild_rank', name: 'Lão Tam', rank: 'member' });
    expect((await fail(b)).text).toMatch(/Chỉ bang chủ/);
    a.send({ t: 'guild_leave' });
    expect((await fail(a)).text).toMatch(/chuyển chức/);
    // Thông báo
    b.send({ t: 'guild_notice', text: 'Tối nay 8 giờ đi đánh Lang Vương' });
    expect((await c3.waitFor('guild', (m) => !!m.g?.notice)).g!.notice).toMatch(/Lang Vương/);
    // Chuyển bang chủ
    a.send({ t: 'guild_lead', name: 'Lão Tam' });
    const after = await a.waitFor('guild', (m) => m.g?.members.find((x) => x.name === 'Lão Tam')?.rank === 'leader');
    expect(after.g!.members.find((x) => x.name === 'Lão Đại')!.rank).toBe('officer');
    // Lão Đại giờ rời được
    a.send({ t: 'guild_leave' });
    await a.waitFor('guild', (m) => m.g === null);
    // Giải tán: mọi thành viên trực tuyến mất bang, tên có thể dùng lại
    c3.send({ t: 'guild_disband' });
    await b.waitFor('guild', (m) => m.g === null);
    expect((await sys(b, /giải tán/)).text).toMatch(/Thiên Môn/);
    const again = await founder(env, 'Người Mới', 'Thiên Môn');
    expect(again.g.name).toBe('Thiên Môn');
  });
});
