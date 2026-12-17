import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expForKill, playersHostile } from '../shared/combat';
import { getMonster, monsterExp } from '../shared/data/monsters';
import { getNpc } from '../shared/data/npcs';
import { BAG_SIZE, countItem } from '../shared/inventory';
import { CHAT_MAX_LENGTH, partyExpShare, sanitizeChat } from '../shared/social';
import { sleep, startTestServer, type TestClient, type TestEnv } from './helpers';

const OUT = { x: 0, z: 60 }; // ngoài vùng an toàn
const IN = { x: 0, z: 0 };

describe('luật xã hội dùng chung', () => {
  it('làm sạch tin chat', () => {
    expect(sanitizeChat('  xin\u0000 chào‮   mọi   người ')).toBe('xin chào mọi người');
    expect(sanitizeChat('   ')).toBeNull();
    expect(sanitizeChat(42)).toBeNull();
    expect(sanitizeChat('a'.repeat(500))!.length).toBe(CHAT_MAX_LENGTH);
  });

  it('PvP: Chính⇄Tà; Trung lập chỉ khi bật PK; cùng tổ đội hoặc trong vùng an toàn thì không', () => {
    const p = (faction: 'chinh' | 'ta' | 'trung_lap', pos = OUT, pk = false, party: number | null = null) => ({ faction, pk, party, ...pos });
    expect(playersHostile(p('chinh'), p('ta'))).toBe(true);
    expect(playersHostile(p('chinh'), p('ta', IN))).toBe(false);
    expect(playersHostile(p('chinh'), p('chinh'))).toBe(false);
    expect(playersHostile(p('trung_lap'), p('chinh'))).toBe(false);
    expect(playersHostile(p('trung_lap', OUT, true), p('chinh'))).toBe(true);
    expect(playersHostile(p('chinh'), p('trung_lap', OUT, true))).toBe(true);
    expect(playersHostile(p('trung_lap', OUT, true), p('trung_lap'))).toBe(true);
    expect(playersHostile(p('trung_lap', IN, true), p('ta'))).toBe(false);
    expect(playersHostile(p('chinh', OUT, false, 7), p('ta', OUT, false, 7))).toBe(false);
    expect(playersHostile(p('trung_lap', OUT, true, 7), p('ta', OUT, false, 7))).toBe(false);
  });

  it('chia kinh nghiệm tổ đội: tổng tăng 20%/người, chia đều', () => {
    expect(partyExpShare(1000, 1)).toBe(1000);
    expect(partyExpShare(1000, 2)).toBe(600);
    expect(partyExpShare(1000, 5)).toBe(360);
  });
});

async function spawnMonster(c: TestClient, monster: string, level = 1): Promise<number> {
  const r = await c.dev(`spawn ${monster} ${level}`);
  const m = /id (\d+)/.exec(r.text);
  if (!m) throw new Error(r.text);
  return Number(m[1]);
}

const failNotice = (c: TestClient) => c.waitFor('notice', (n) => n.kind === 'fail');
const sys = (c: TestClient, re: RegExp) => c.waitFor('sys', (m) => re.test(m.text));

/** Lập tổ đội a (đội trưởng) + b. */
async function makeParty(a: TestClient, b: TestClient, bName: string, aId: number) {
  a.send({ t: 'party_invite', name: bName });
  const inv = await b.waitFor('party_invite');
  expect(inv.fromId).toBe(aId);
  await sys(a, /Đã mời/);
  b.send({ t: 'party_answer', from: aId, accept: true });
  await a.waitFor('party', (m) => m.p?.members.length === 2);
  await sys(a, /vào tổ đội/);
  await sys(b, /vào tổ đội/);
  return b.waitFor('party', (m) => m.p?.members.length === 2);
}

describe('chat, tổ đội, PK, giao dịch qua mạng', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await startTestServer({ spawnMonsters: false });
  });
  afterEach(async () => {
    await env.close();
  });

  it('chat khu vực chỉ tới người ở gần; thế giới tới mọi người; mật theo tên; giới hạn tốc độ', async () => {
    const { c: a } = await env.join('Người Nói');
    const { c: b } = await env.join('Người Gần');
    const { c: far } = await env.join('Người Xa');
    await far.dev('tp 300 300');
    a.send({ t: 'chat', ch: 'say', text: 'chào' });
    expect((await b.waitFor('chat')).text).toBe('chào');
    a.send({ t: 'chat', ch: 'world', text: 'cả server nghe' });
    const w = await far.waitFor('chat', (m) => m.ch === 'world');
    expect(w.from).toBe('Người Nói');
    expect(far.inbox.some((m) => m.t === 'chat' && m.ch === 'say')).toBe(false);
    // Kênh thế giới có thời gian chờ
    a.send({ t: 'chat', ch: 'world', text: 'lần hai' });
    expect((await failNotice(a)).text).toMatch(/thế giới/);
    // Mật: tên không phân biệt hoa thường; người gửi nhận lại bản có `to`
    a.send({ t: 'chat', ch: 'whisper', to: 'người xa', text: 'bí mật' });
    expect((await far.waitFor('chat', (m) => m.ch === 'whisper')).text).toBe('bí mật');
    expect((await a.waitFor('chat', (m) => m.ch === 'whisper')).to).toBe('Người Xa');
    expect(b.inbox.some((m) => m.t === 'chat' && m.ch === 'whisper')).toBe(false);
    a.send({ t: 'chat', ch: 'whisper', to: 'Không Có', text: 'x' });
    expect((await failNotice(a)).text).toMatch(/Không tìm thấy/);
    a.send({ t: 'chat', ch: 'party', text: 'x' });
    expect((await failNotice(a)).text).toMatch(/chưa ở trong tổ đội/);
    // Spam: quá 5 tin / 5 giây bị chặn
    for (let i = 0; i < 6; i++) a.send({ t: 'chat', ch: 'say', text: `spam ${i}` });
    expect((await failNotice(a)).text).toMatch(/quá nhanh/);
    // Rác không làm sập server
    for (const bad of [{ t: 'chat', ch: 'xx', text: 'a' }, { t: 'chat', ch: 'say', text: {} }, { t: 'chat', ch: 'whisper', text: 'a', to: 5 }]) a.send(bad);
    a.send({ t: 'ping', c: 1 });
    await a.waitFor('pong');
  });

  it('tổ đội: mời, nhận, chat tổ đội, chỉ đội trưởng mời/mời ra, rời và giải tán, chuyển đội trưởng khi thoát', async () => {
    const { c: a, w: wa } = await env.join('Đội Trưởng');
    const { c: b, w: wb } = await env.join('Đội Viên');
    const { c: c3, w: wc } = await env.join('Người Thứ Ba');
    const pv = await makeParty(a, b, 'Đội Viên', wa.selfId);
    expect(pv.p!.leader).toBe(wa.selfId);
    a.send({ t: 'chat', ch: 'party', text: 'đi đánh quái' });
    expect((await b.waitFor('chat', (m) => m.ch === 'party')).text).toBe('đi đánh quái');
    // Đội viên không mời được
    b.send({ t: 'party_invite', name: 'Người Thứ Ba' });
    expect((await failNotice(b)).text).toMatch(/đội trưởng/);
    // Từ chối lời mời
    a.send({ t: 'party_invite', name: 'Người Thứ Ba' });
    await c3.waitFor('party_invite');
    c3.send({ t: 'party_answer', from: wa.selfId, accept: false });
    await sys(a, /từ chối/);
    // Mời lại, nhận; snapshot có thông tin đồng đội
    a.send({ t: 'party_invite', name: 'Người Thứ Ba' });
    await c3.waitFor('party_invite');
    c3.send({ t: 'party_answer', from: wa.selfId, accept: true });
    await a.waitFor('party', (m) => m.p?.members.length === 3);
    const snap = await c3.snap((s) => (s.pt?.length ?? 0) === 3);
    expect(snap.pt!.map((t) => t[0]).sort()).toEqual([wa.selfId, wb.selfId, wc.selfId].sort());
    // Mời ra
    a.send({ t: 'party_kick', id: wc.selfId });
    await c3.waitFor('party', (m) => m.p === null);
    await a.waitFor('party', (m) => m.p?.members.length === 2);
    // Đội trưởng thoát game: còn 1 người nên giải tán
    a.close();
    await b.waitFor('party', (m) => m.p === null);
    expect((await sys(b, /giải tán/)).text).toMatch(/Đội Trưởng đã thoát game/);
  });

  it('tổ đội chia kinh nghiệm và tiến độ nhiệm vụ cho đồng đội ở gần', async () => {
    const { c: a, w: wa } = await env.join('Sát Thủ');
    const { c: b } = await env.join('Đi Theo');
    await makeParty(a, b, 'Đi Theo', wa.selfId);
    // b nhận nhiệm vụ giết Dã Trư
    await b.dev('quest nhap_mon done');
    const npc = getNpc('ly_tuan_son')!;
    await b.dev(`tp ${npc.x + 2} ${npc.z}`);
    b.send({ t: 'qaccept', q: 'nan_lon_rung' });
    await b.waitFor('quests', (m) => !!m.log.active.nan_lon_rung);
    await b.dev('level 10');
    await a.dev('level 60');
    await a.dev(`tp ${OUT.x} ${OUT.z}`);
    await b.dev(`tp ${OUT.x + 20} ${OUT.z}`);
    b.inbox = b.inbox.filter((m) => m.t !== 'notice');
    const id = await spawnMonster(a, 'da_tru', 10);
    const m = (await a.snap((s) => s.ms.some((t) => t[0] === id))).ms.find((t) => t[0] === id)!;
    await a.dev(`tp ${m[1] + 1} ${m[3]}`);
    a.send({ t: 'auto', d: id });
    await a.event((e) => e.k === 'die' && e.d === id, 10000);
    const expected = expForKill(partyExpShare(monsterExp(getMonster('da_tru')!, 10), 2), 10, 10);
    expect((await b.waitFor('notice', (n) => n.kind === 'exp')).text).toBe(`Nhận ${expected} kinh nghiệm.`);
    await b.waitFor('quests', (q) => q.log.active.nan_lon_rung?.[0] === 1);
  });

  it('PK Trung lập: tắt thì không đánh được, bật thì đánh được; vừa giao tranh không tắt được; phe khác không bật được', async () => {
    const { c: a } = await env.join('Cầm Sư', 'bich_thuy');
    const { c: b, w: wb } = await env.join('Nhạc Sĩ', 'bich_thuy');
    const { c: k } = await env.join('Kiếm Khách', 'lang_tieu');
    await a.dev(`tp ${OUT.x} ${OUT.z}`);
    await b.dev(`tp ${OUT.x + 3} ${OUT.z}`);
    a.send({ t: 'skill', sk: 'bt_basic', d: wb.selfId });
    expect((await failNotice(a)).text).toMatch(/Không thể tấn công/);
    a.send({ t: 'pk', on: true });
    await sys(a, /bật chế độ PK/);
    expect((await a.snap()).me.pk).toBe(true);
    // Người khác thấy cờ PK trong snapshot
    const seen = await b.snap((s) => s.ps.some((t) => t[5] & 128));
    expect(seen.ps.find((t) => t[5] & 128)).toBeDefined();
    a.send({ t: 'skill', sk: 'bt_basic', d: wb.selfId });
    await a.event((e) => e.k === 'hit' && e.d === wb.selfId);
    a.send({ t: 'pk', on: false });
    expect((await failNotice(a)).text).toMatch(/giao tranh/);
    k.send({ t: 'pk', on: true });
    expect((await failNotice(k)).text).toMatch(/Trung lập/);
  });

  it('cùng tổ đội thì Chính và Tà không đánh nhau', async () => {
    const { c: a, w: wa } = await env.join('Chính Phái', 'lang_tieu');
    const { c: b, w: wb } = await env.join('Tà Phái', 'u_minh');
    await a.dev(`tp ${OUT.x} ${OUT.z}`);
    await b.dev(`tp ${OUT.x + 2} ${OUT.z}`);
    await makeParty(a, b, 'Tà Phái', wa.selfId);
    a.send({ t: 'skill', sk: 'lt_basic', d: wb.selfId });
    expect((await failNotice(a)).text).toMatch(/Không thể tấn công/);
  });

  it('giao dịch: đặt đồ + vàng, phải khóa rồi xác nhận; đổi đề nghị mất khóa; đổi xong đúng số lượng', async () => {
    const { c: a, w: wa } = await env.join('Người Bán');
    const { c: b, w: wb } = await env.join('Người Mua');
    await a.dev('item pot_hp_1 7');
    await a.dev('item q_moc_tinh 1');
    await b.dev('gold 100');
    await a.dev('tp 3 3');
    await b.dev('tp 4 3');
    a.send({ t: 'trade_req', id: wb.selfId });
    await b.waitFor('trade_req', (m) => m.fromId === wa.selfId);
    b.send({ t: 'trade_answer', from: wa.selfId, accept: true });
    await a.waitFor('trade', (m) => m.v?.partnerId === wb.selfId);
    // Đang giao dịch thì khóa túi đồ
    a.send({ t: 'move', from: 0, to: 5 });
    expect((await failNotice(a)).text).toMatch(/Đang giao dịch/);
    // Vật phẩm nhiệm vụ không giao dịch được
    a.send({ t: 'trade_offer', slots: [1], gold: 0 });
    expect((await failNotice(a)).text).toMatch(/nhiệm vụ/);
    a.send({ t: 'trade_offer', slots: [0], gold: 0 });
    b.send({ t: 'trade_offer', slots: [], gold: 60 });
    await a.waitFor('trade', (m) => m.v?.theirs.gold === 60);
    a.send({ t: 'trade_confirm' });
    expect((await failNotice(a)).text).toMatch(/khóa/);
    a.send({ t: 'trade_lock' });
    await b.waitFor('trade', (m) => !!m.v?.theirs.locked);
    // b đổi đề nghị → khóa của a bị bỏ
    b.send({ t: 'trade_offer', slots: [], gold: 50 });
    const reset = await a.waitFor('trade', (m) => m.v?.theirs.gold === 50);
    expect(reset.v!.mine.locked).toBe(false);
    a.send({ t: 'trade_lock' });
    b.send({ t: 'trade_lock' });
    await a.waitFor('trade', (m) => !!m.v?.mine.locked && !!m.v?.theirs.locked);
    a.inbox = a.inbox.filter((m) => m.t !== 'inv');
    b.inbox = b.inbox.filter((m) => m.t !== 'inv');
    a.send({ t: 'trade_confirm' });
    b.send({ t: 'trade_confirm' });
    expect((await a.waitFor('trade', (m) => m.v === null)).reason).toMatch(/thành công/);
    const ia = await a.waitFor('inv');
    const ib = await b.waitFor('inv');
    expect(countItem(ia.bag, 'pot_hp_1')).toBe(0);
    expect(ia.gold).toBe(50);
    expect(countItem(ib.bag, 'pot_hp_1')).toBe(7);
    expect(ib.gold).toBe(50);
  });

  it('giao dịch bị hủy khi túi bên nhận đầy (không mất gì) và khi đi quá xa', async () => {
    const { c: a, w: wa } = await env.join('Bên A');
    const { c: b, w: wb } = await env.join('Bên B');
    await a.dev('item head_2 1');
    await b.dev(`item head_1 ${BAG_SIZE}`);
    await a.dev('tp 3 3');
    await b.dev('tp 4 3');
    const start = async () => {
      a.send({ t: 'trade_req', id: wb.selfId });
      await b.waitFor('trade_req');
      b.send({ t: 'trade_answer', from: wa.selfId, accept: true });
      await a.waitFor('trade', (m) => !!m.v);
    };
    await start();
    a.send({ t: 'trade_offer', slots: [0], gold: 0 });
    a.send({ t: 'trade_lock' });
    b.send({ t: 'trade_lock' });
    await a.waitFor('trade', (m) => !!m.v?.mine.locked && !!m.v?.theirs.locked && m.v.mine.items.length === 1);
    a.send({ t: 'trade_confirm' });
    b.send({ t: 'trade_confirm' });
    expect((await a.waitFor('trade', (m) => m.v === null)).reason).toMatch(/không đủ chỗ/);
    await sleep(100);
    a.inbox = a.inbox.filter((m) => m.t !== 'inv');
    a.send({ t: 'dev', cmd: 'gold 0' });
    const ia = await a.waitFor('inv', (m) => m.gold === 0);
    expect(ia.bag[0]?.id).toBe('head_2');
    // Đi xa thì tự hủy
    await start();
    await b.dev('tp 60 60');
    expect((await a.waitFor('trade', (m) => m.v === null, 4000)).reason).toMatch(/quá xa/);
  });
});
