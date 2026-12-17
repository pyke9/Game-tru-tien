import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ITEMS, getItem } from '../shared/data/items';
import { NPCS, getNpc } from '../shared/data/npcs';
import { RECIPES } from '../shared/data/recipes';
import { SECTS, getSect } from '../shared/data/sects';
import { MAX_ENHANCE, enhanceCost, enhancedBonus, enhanceRate } from '../shared/forge';
import { addItem, characterStats, countItem, emptyBag, removeItem, sanitizeBag, sanitizeEnhance } from '../shared/inventory';
import { migrateRecord } from '../server/characterStore';
import { startTestServer, type TestClient, type TestEnv } from './helpers';

describe('luật cường hóa và dữ liệu chế tạo', () => {
  it('chỉ số tăng dần theo cấp, mỗi cấp ít nhất +1; tỉ lệ giảm dần; chi phí tăng dần', () => {
    const def = getItem('body_1')!;
    let prev = enhancedBonus(def, 0);
    expect(prev).toEqual(def.bonus);
    for (let e = 1; e <= MAX_ENHANCE; e++) {
      const cur = enhancedBonus(def, e);
      for (const k of Object.keys(def.bonus!) as (keyof typeof cur)[]) expect(cur[k]!).toBeGreaterThan(prev[k]!);
      prev = cur;
    }
    for (let e = 1; e < MAX_ENHANCE; e++) expect(enhanceRate(e)).toBeLessThanOrEqual(enhanceRate(e - 1));
    expect(enhanceRate(0)).toBe(1);
    expect(enhanceCost(def, MAX_ENHANCE)).toBeNull();
    expect(enhanceCost(getItem('pot_hp_1'), 0)).toBeNull();
    expect(enhanceCost(def, 6)!.gold).toBeGreaterThan(enhanceCost(def, 2)!.gold);
    expect(enhanceCost(def, 4)!.risky).toBe(false);
    expect(enhanceCost(def, 5)!.risky).toBe(true);
  });

  it('chỉ số nhân vật tính cả cường hóa', () => {
    const sect = getSect('lang_tieu')!;
    const plain = characterStats(sect, 10, { body: 'body_2' });
    const plus = characterStats(sect, 10, { body: 'body_2' }, { body: 7 });
    expect(plus.maxHp).toBeGreaterThan(plain.maxHp);
    expect(plus.physDef).toBeGreaterThan(plain.physDef);
  });

  it('túi: món đã cường hóa không gộp, không bị lấy làm nguyên liệu; dữ liệu bẩn được làm sạch', () => {
    const bag = emptyBag();
    addItem(bag, 'head_1', 1, 3);
    addItem(bag, 'head_1', 1);
    expect(bag[0]).toEqual({ id: 'head_1', n: 1, e: 3 });
    expect(countItem(bag, 'head_1')).toBe(2);
    expect(countItem(bag, 'head_1', true)).toBe(1);
    expect(removeItem(bag, 'head_1', 2)).toBe(false);
    expect(removeItem(bag, 'head_1', 1)).toBe(true);
    expect(bag[0]).toEqual({ id: 'head_1', n: 1, e: 3 });
    const clean = sanitizeBag([{ id: 'head_1', n: 1, e: 99 }, { id: 'pot_hp_1', n: 3, e: 5 }, { id: 'ring_1', n: 1, e: -2 }]);
    expect(clean.slice(0, 3)).toEqual([{ id: 'head_1', n: 1, e: MAX_ENHANCE }, { id: 'pot_hp_1', n: 3 }, { id: 'ring_1', n: 1 }]);
    expect(sanitizeEnhance({ head: 4, body: 2, feet: 'x' }, { head: 'head_1' })).toEqual({ head: 4 });
    // Nhân vật cũ (trước Milestone 5) có thêm trường enh rỗng
    expect(migrateRecord({ name: 'Cũ', eq: { head: 'head_1' } } as never).enh).toEqual({});
  });

  it('mọi công thức trỏ tới NPC và vật phẩm có thật; vũ khí đủ cho mọi phái', () => {
    for (const r of RECIPES) {
      expect(getNpc(r.npc), r.id).toBeDefined();
      expect(getItem(r.out), r.id).toBeDefined();
      for (const i of r.inputs) expect(getItem(i.id), `${r.id}:${i.id}`).toBeDefined();
    }
    for (const s of SECTS) expect(RECIPES.some((r) => r.sectId === s.id && r.out === `w_${s.id}_3`)).toBe(true);
    expect(NPCS.filter((n) => n.forge).length).toBeGreaterThan(0);
    expect(ITEMS.some((i) => i.id === 'mat_luyen_thach')).toBe(true);
  });
});

const SMITH = getNpc('han_thiet')!;
const HERBAL = getNpc('thanh_y')!;

async function nearNpc(c: TestClient, npc: { x: number; z: number }) {
  await c.dev(`tp ${npc.x + 2} ${npc.z}`);
}

async function freshInv(c: TestClient, send: () => void) {
  c.inbox = c.inbox.filter((m) => m.t !== 'inv' && m.t !== 'forge' && m.t !== 'notice');
  send();
  return c.waitFor('inv');
}

describe('cường hóa và chế tạo qua mạng', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await startTestServer({ spawnMonsters: false });
  });
  afterEach(async () => {
    await env.close();
  });

  it('cường hóa trong túi: trả đá + vàng, thành công thì +1; thất bại từ +5 tụt cấp, có Hộ Mạch Phù thì giữ', async () => {
    const { c } = await env.join('Thợ Học Việc');
    await c.dev('item body_1 1');
    await c.dev('item mat_luyen_thach 40');
    await c.dev('item mat_ho_phu 1');
    await c.dev('gold 5000');
    await nearNpc(c, SMITH);
    await c.dev('luck 0');
    let inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: false }));
    expect(inv.bag[0]).toEqual({ id: 'body_1', n: 1, e: 1 });
    expect((await c.waitFor('forge')).ok).toBe(true);
    const cost1 = enhanceCost(getItem('body_1'), 1)!;
    const goldBefore = inv.gold;
    inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: false }));
    expect(inv.gold).toBe(goldBefore - cost1.gold);
    expect(inv.bag[0]!.e).toBe(2);
    // Lên +5 bằng lệnh dev nhanh: đặt thẳng vào túi qua mặc/tháo
    for (let i = 2; i < 5; i++) await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: false }));
    // Thất bại an toàn dưới +5 → giữ nguyên; ở +5 thì tụt
    await c.dev('luck 1');
    const stones = countItem(inv.bag, 'mat_luyen_thach');
    inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: true }));
    expect(inv.bag[0]!.e).toBe(5);
    expect(countItem(inv.bag, 'mat_ho_phu')).toBe(0); // bùa đã cứu và bị tiêu hao
    expect(countItem(inv.bag, 'mat_luyen_thach')).toBeLessThan(stones);
    expect((await c.waitFor('forge')).text).toMatch(/Hộ Mạch Phù/);
    c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: true }); // hết bùa
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Hộ Mạch Phù/);
    inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: false }));
    expect(inv.bag[0]!.e).toBe(4);
  });

  it('cường hóa đồ đang mặc làm tăng chỉ số; tháo ra/mặc vào giữ cấp; xa NPC hoặc thiếu đá thì từ chối', async () => {
    const { c } = await env.join('Kiếm Khách Rèn', 'lang_tieu');
    await c.dev('item body_1 1');
    await c.dev('gold 2000');
    await c.dev('luck 0');
    c.send({ t: 'equip', slot: 0 });
    await c.waitFor('inv', (m) => m.eq.body === 'body_1');
    const hp0 = (await c.snap()).me.maxHp;
    await nearNpc(c, SMITH);
    c.send({ t: 'enhance', npc: 'han_thiet', src: 'body', charm: false });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Luyện Khí Thạch/);
    await c.dev('item mat_luyen_thach 10');
    let inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 'body', charm: false }));
    for (let i = 1; i < 3; i++) inv = await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: 'body', charm: false }));
    expect(inv.enh.body).toBe(3);
    const hp3 = (await c.snap((s) => s.me.maxHp > hp0)).me.maxHp;
    expect(hp3).toBe(hp0 + enhancedBonus(getItem('body_1')!, 3).maxHp! - getItem('body_1')!.bonus!.maxHp!);
    // Tháo ra → túi có e=3, mặc lại → enh.body = 3
    let after = await freshInv(c, () => c.send({ t: 'unequip', eq: 'body' }));
    const slot = after.bag.findIndex((s) => s?.id === 'body_1');
    expect(after.bag[slot]!.e).toBe(3);
    after = await freshInv(c, () => c.send({ t: 'equip', slot }));
    expect(after.enh.body).toBe(3);
    // Đi xa
    await c.dev('tp 0 0');
    c.inbox = c.inbox.filter((m) => m.t !== 'notice');
    c.send({ t: 'enhance', npc: 'han_thiet', src: 'body', charm: false });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/lại gần/);
    // Rác
    for (const bad of [{ src: 99 }, { src: 'tail' }, { src: {} }, { npc: 'ba_to', src: 'body' }]) c.send({ t: 'enhance', npc: 'han_thiet', charm: false, ...bad });
    c.send({ t: 'ping', c: 1 });
    await c.waitFor('pong');
  });

  it('chế tạo: đủ nguyên liệu và vàng thì ra thành phẩm; không dùng món đã cường hóa làm nguyên liệu; túi đầy thì từ chối', async () => {
    const { c } = await env.join('Luyện Đan Sư');
    await c.dev('gold 1000');
    await c.dev('item pot_hp_1 5');
    await c.dev('item mat_moc_dich 2');
    await nearNpc(c, HERBAL);
    const inv = await freshInv(c, () => c.send({ t: 'craft', npc: 'thanh_y', recipe: 'dan_hp_2', n: 2 }));
    expect(countItem(inv.bag, 'pot_hp_2')).toBe(2);
    expect(countItem(inv.bag, 'pot_hp_1')).toBe(1);
    expect(countItem(inv.bag, 'mat_moc_dich')).toBe(0);
    expect(inv.gold).toBe(996);
    c.send({ t: 'craft', npc: 'thanh_y', recipe: 'dan_hp_2', n: 1 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Thiếu/);
    // Công thức của NPC khác thì bỏ qua
    c.send({ t: 'craft', npc: 'thanh_y', recipe: 'luyen_thach_da', n: 1 });
    // Nâng bậc mũ: chỉ có mũ +2 thì không được lấy làm nguyên liệu
    await c.dev('level 6');
    await c.dev('item head_1 1');
    await c.dev('item mat_long_soi 6');
    await c.dev('item mat_luyen_thach 2');
    await c.dev('luck 0');
    await nearNpc(c, SMITH);
    const headSlot = (await c.dev('heal'), c.inbox.filter((m) => m.t === 'inv').pop()!).bag.findIndex((s) => s?.id === 'head_1');
    await c.dev('item mat_luyen_thach 2');
    for (let i = 0; i < 2; i++) await freshInv(c, () => c.send({ t: 'enhance', npc: 'han_thiet', src: headSlot, charm: false }));
    c.inbox = c.inbox.filter((m) => m.t !== 'notice');
    c.send({ t: 'craft', npc: 'han_thiet', recipe: 'up_head_2', n: 1 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Thiếu Khăn Vải/);
    await c.dev('item head_1 1');
    const up = await freshInv(c, () => c.send({ t: 'craft', npc: 'han_thiet', recipe: 'up_head_2', n: 1 }));
    expect(countItem(up.bag, 'head_2')).toBe(1);
    expect(up.bag.find((s) => s?.id === 'head_1')?.e).toBe(2); // món +2 vẫn còn
    // Túi đầy
    await c.dev('item ring_1 30');
    await c.dev('item mat_da_tru 4');
    c.inbox = c.inbox.filter((m) => m.t !== 'notice');
    c.send({ t: 'craft', npc: 'han_thiet', recipe: 'luyen_thach_da', n: 1 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Thiếu|không đủ chỗ/);
  });

  it('giao dịch giữ nguyên cấp cường hóa', async () => {
    const { c: a, w: wa } = await env.join('Người Bán Đồ');
    const { c: b, w: wb } = await env.join('Người Mua Đồ');
    await a.dev('item ring_1 1');
    await a.dev('item mat_luyen_thach 5');
    await a.dev('gold 500');
    await a.dev('luck 0');
    await nearNpc(a, SMITH);
    await nearNpc(b, SMITH);
    for (let i = 0; i < 2; i++) await freshInv(a, () => a.send({ t: 'enhance', npc: 'han_thiet', src: 0, charm: false }));
    a.send({ t: 'trade_req', id: wb.selfId });
    await b.waitFor('trade_req');
    b.send({ t: 'trade_answer', from: wa.selfId, accept: true });
    await a.waitFor('trade', (m) => !!m.v);
    a.send({ t: 'trade_offer', slots: [0], gold: 0 });
    expect((await b.waitFor('trade', (m) => m.v?.theirs.items.length === 1)).v!.theirs.items[0].e).toBe(2);
    a.send({ t: 'trade_lock' });
    b.send({ t: 'trade_lock' });
    await a.waitFor('trade', (m) => !!m.v?.mine.locked && !!m.v?.theirs.locked);
    b.inbox = b.inbox.filter((m) => m.t !== 'inv');
    a.send({ t: 'trade_confirm' });
    b.send({ t: 'trade_confirm' });
    const ib = await b.waitFor('inv');
    expect(ib.bag.find((s) => s?.id === 'ring_1')).toEqual({ id: 'ring_1', n: 1, e: 2 });
  });
});
