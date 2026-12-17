import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WATER_LEVEL } from '../shared/constants';
import { inSafeZone } from '../shared/combat';
import { ITEMS, ITEM_TIERS, getItem, weaponFor } from '../shared/data/items';
import { LOOT } from '../shared/data/loot';
import { MONSTERS, getMonster } from '../shared/data/monsters';
import { NPCS, getNpc } from '../shared/data/npcs';
import { QUESTS, getQuest, questAvailability, questComplete } from '../shared/data/quests';
import { SECTS, getSect } from '../shared/data/sects';
import { BAG_SIZE, addItem, characterStats, countItem, emptyBag, equipError, removeItem, spaceFor } from '../shared/inventory';
import { computeStats } from '../shared/progression';
import { getHeightfield } from '../shared/terrain';
import { migrateRecord } from '../server/characterStore';
import { startTestServer, type TestClient, type TestEnv } from './helpers';

describe('túi đồ', () => {
  it('gộp chồng, tràn sang ô mới, báo phần không vừa khi túi đầy', () => {
    const bag = emptyBag();
    expect(addItem(bag, 'pot_hp_1', 25)).toBe(0);
    expect(bag[0]).toEqual({ id: 'pot_hp_1', n: 20 });
    expect(bag[1]).toEqual({ id: 'pot_hp_1', n: 5 });
    expect(addItem(bag, 'pot_hp_1', 3)).toBe(0);
    expect(bag[1]!.n).toBe(8);
    // Lấp đầy túi bằng trang bị (không chồng được)
    expect(addItem(bag, 'head_1', BAG_SIZE)).toBe(2);
    expect(spaceFor(bag, 'head_1')).toBe(0);
    expect(spaceFor(bag, 'pot_hp_1')).toBe(12);
  });

  it('bỏ vật phẩm: đủ thì bỏ, thiếu thì không đổi gì', () => {
    const bag = emptyBag();
    addItem(bag, 'mat_da_tru', 7);
    expect(removeItem(bag, 'mat_da_tru', 8)).toBe(false);
    expect(countItem(bag, 'mat_da_tru')).toBe(7);
    expect(removeItem(bag, 'mat_da_tru', 7)).toBe(true);
    expect(bag[0]).toBeNull();
  });

  it('trang bị cộng chỉ số; vũ khí chỉ đúng phái, đủ cấp mới mặc được', () => {
    const sect = getSect('lang_tieu')!;
    const base = computeStats(sect, 10);
    const s = characterStats(sect, 10, { weapon: 'w_lang_tieu_2', body: 'body_2' });
    expect(s.physAtk).toBe(base.physAtk + getItem('w_lang_tieu_2')!.bonus!.physAtk!);
    expect(s.maxHp).toBe(base.maxHp + getItem('body_2')!.bonus!.maxHp!);
    expect(equipError(getItem('w_u_minh_1'), sect, 10)).toMatch(/U Minh/);
    expect(equipError(getItem('body_3'), sect, 10)).toMatch(/cấp 12/);
    expect(equipError(getItem('pot_hp_1'), sect, 10)).not.toBeNull();
    expect(equipError(getItem('w_lang_tieu_2'), sect, 10)).toBeNull();
  });

  it('nạp nhân vật cũ (trước Milestone 3) thì bổ sung trường mới, bỏ vật phẩm không tồn tại', () => {
    const r = migrateRecord({
      name: 'Cũ', sectId: 'lang_tieu', level: 5, exp: 0, x: 0, y: 10, z: 0, createdAt: '', lastLoginAt: '',
      bag: [{ id: 'khong_ton_tai', n: 1 }, { id: 'pot_hp_1', n: 999 }],
      quests: { active: { nhap_mon: [0], bo_roi: [1] }, done: ['duoc_diem', 'xyz'] },
    } as never);
    expect(r.gold).toBe(0);
    expect(r.bag).toHaveLength(BAG_SIZE);
    expect(r.bag[0]).toBeNull();
    expect(r.bag[1]).toEqual({ id: 'pot_hp_1', n: 20 });
    expect(Object.keys(r.quests.active)).toEqual(['nhap_mon']);
    expect(r.quests.done).toEqual(['duoc_diem']);
    expect(r.eq).toEqual({});
    expect(r.hp).toBeNull();
  });
});

describe('dữ liệu vật phẩm, NPC, nhiệm vụ, rơi đồ', () => {
  it('id vật phẩm không trùng; mỗi phái có vũ khí mọi bậc', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const s of SECTS) for (let t = 1; t <= ITEM_TIERS; t++) expect(getItem(weaponFor(s.id, t))?.sectId).toBe(s.id);
    for (const i of ITEMS) {
      if (i.kind === 'equip') expect(i.slot && i.stack === 1).toBeTruthy();
      if (i.kind === 'quest') expect(i.sell).toBe(0);
      if (i.kind === 'consumable') expect(i.use).toBeDefined();
    }
  });

  it('NPC đứng trên cạn trong vùng an toàn; hàng trong tiệm đều mua được', () => {
    const hf = getHeightfield();
    for (const n of NPCS) {
      expect(inSafeZone(n)).toBe(true);
      expect(hf.heightAt(n.x, n.z)).toBeGreaterThan(WATER_LEVEL);
      for (const id of n.shop ?? []) expect(getItem(id)?.buy).toBeGreaterThan(0);
    }
  });

  it('nhiệm vụ trỏ tới NPC, quái, vật phẩm có thật; chuỗi không vòng lặp', () => {
    for (const q of QUESTS) {
      expect(getNpc(q.giver), q.id).toBeDefined();
      expect(getNpc(q.turnIn), q.id).toBeDefined();
      for (const it of q.rewards.items ?? []) expect(getItem(it.id), it.id).toBeDefined();
      for (const o of q.objectives) {
        if (o.type === 'kill') expect(getMonster(o.monster)).toBeDefined();
        if (o.type === 'collect') {
          expect(getItem(o.item)?.kind).toBe('quest');
          // Vật phẩm nhiệm vụ phải rơi ra từ quái nào đó, khi đang làm đúng nhiệm vụ này.
          const src = Object.values(LOOT).flatMap((t) => t.drops).find((d) => d.item === o.item);
          expect(src?.quest).toBe(q.id);
        }
        if (o.type === 'talk') expect(getNpc(o.npc)).toBeDefined();
      }
      const seen = new Set<string>();
      for (let cur: string | undefined = q.id; cur; cur = getQuest(cur)!.requires) {
        expect(seen.has(cur)).toBe(false);
        seen.add(cur);
      }
    }
  });

  it('bảng rơi đồ dùng quái và vật phẩm có thật', () => {
    for (const [mid, t] of Object.entries(LOOT)) {
      expect(getMonster(mid)).toBeDefined();
      expect(t.gold[0]).toBeLessThanOrEqual(t.gold[1]);
      for (const d of t.drops) {
        expect(d.item ? getItem(d.item) : d.weaponTier).toBeTruthy();
        expect(d.chance).toBeGreaterThan(0);
        expect(d.chance).toBeLessThanOrEqual(1);
      }
    }
    for (const m of MONSTERS) expect(LOOT[m.id], m.id).toBeDefined();
  });

  it('điều kiện nhận nhiệm vụ: nhiệm vụ trước, cấp', () => {
    const log = { active: {}, done: [] as string[] };
    expect(questAvailability(getQuest('nhap_mon')!, log, 1)).toBeNull();
    expect(questAvailability(getQuest('nan_lon_rung')!, log, 1)).toMatch(/Bái kiến/);
    log.done.push('nhap_mon', 'nan_lon_rung');
    expect(questAvailability(getQuest('soi_xanh')!, log, 2)).toMatch(/cấp 3/);
    expect(questAvailability(getQuest('soi_xanh')!, log, 3)).toBeNull();
    const bag = emptyBag();
    addItem(bag, 'q_thit_tru', 4);
    expect(questComplete(getQuest('thit_tru')!, [0], (id) => countItem(bag, id))).toBe(false);
    addItem(bag, 'q_thit_tru', 1);
    expect(questComplete(getQuest('thit_tru')!, [0], (id) => countItem(bag, id))).toBe(true);
  });
});

// ======================= Qua mạng =======================

async function spawnMonster(c: TestClient, monster: string, level = 1): Promise<number> {
  const r = await c.dev(`spawn ${monster} ${level}`);
  const m = /id (\d+)/.exec(r.text);
  if (!m) throw new Error(r.text);
  return Number(m[1]);
}

/** Đứng cạnh NPC (cách 3 m về phía tâm quảng trường). */
async function goTo(c: TestClient, npcId: string) {
  const n = getNpc(npcId)!;
  const d = Math.hypot(n.x, n.z);
  await c.dev(`tp ${n.x - (n.x / d) * 3} ${n.z - (n.z / d) * 3}`);
}

const latestInv = (c: TestClient) => c.waitFor('inv');

describe('NPC, nhiệm vụ, túi đồ qua mạng', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await startTestServer({ spawnMonsters: false });
  });
  afterEach(async () => {
    await env.close();
  });

  it('nhân vật mới nhận túi trống và nhật ký nhiệm vụ trống', async () => {
    const { c } = await env.join('Tân Thủ');
    const inv = await c.waitFor('inv');
    expect(inv.gold).toBe(0);
    expect(inv.bag.every((s) => s === null)).toBe(true);
    const q = await c.waitFor('quests');
    expect(q.log).toEqual({ active: {}, done: [] });
  });

  it('chuỗi nhập môn: phải đứng gần NPC; gặp thợ rèn, nhận vũ khí đúng phái và vàng', async () => {
    const { c } = await env.join('Đệ Tử', 'u_minh');
    await c.waitFor('inv');
    await c.dev('tp 30 30');
    c.send({ t: 'qaccept', q: 'nhap_mon' });
    expect((await c.waitFor('notice')).text).toMatch(/lại gần Vân Hạc/);

    await goTo(c, 'van_hac');
    c.send({ t: 'qaccept', q: 'nhap_mon' });
    const ql = await c.waitFor('quests', (m) => !!m.log.active.nhap_mon);
    expect(ql.log.active.nhap_mon).toEqual([0]);
    // Chưa gặp thợ rèn thì chưa trả được
    await goTo(c, 'han_thiet');
    c.send({ t: 'qturnin', q: 'nhap_mon' });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/chưa hoàn thành/);
    c.send({ t: 'talk', npc: 'han_thiet' });
    await c.waitFor('quests', (m) => m.log.active.nhap_mon?.[0] === 1);
    c.send({ t: 'qturnin', q: 'nhap_mon' });
    const inv = await c.waitFor('inv', (m) => m.gold === 20);
    expect(inv.bag.some((s) => s?.id === 'w_u_minh_1')).toBe(true);
    const done = await c.waitFor('quests', (m) => m.log.done.includes('nhap_mon'));
    expect(done.log.active).toEqual({});
    await c.waitFor('notice', (n) => n.kind === 'exp');
    // Không nhận lại được nhiệm vụ đã xong
    await goTo(c, 'van_hac');
    c.send({ t: 'qaccept', q: 'nhap_mon' });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Đã hoàn thành/);
  });

  it('giết quái tính tiến độ nhiệm vụ và rơi vàng; trả nhiệm vụ nhận thưởng', async () => {
    const { c } = await env.join('Tuần Sơn');
    await c.dev('quest nhap_mon done');
    await goTo(c, 'ly_tuan_son');
    c.send({ t: 'qaccept', q: 'nan_lon_rung' });
    await c.waitFor('quests', (m) => !!m.log.active.nan_lon_rung);
    await c.dev('level 60');
    await c.dev('tp 0 60');
    for (let i = 0; i < 6; i++) {
      const id = await spawnMonster(c, 'da_tru', 1);
      const m = (await c.snap((sn) => sn.ms.some((t) => t[0] === id))).ms.find((t) => t[0] === id)!;
      await c.dev(`tp ${m[1] + 1} ${m[3]}`);
      c.send({ t: 'auto', d: id });
      await c.event((e) => e.k === 'die' && e.d === id, 8000);
      await c.waitFor('quests', (m) => m.log.active.nan_lon_rung?.[0] === i + 1);
    }
    await c.waitFor('notice', (n) => n.kind === 'quest' && /đã xong/.test(n.text));
    const inv = c.inbox.filter((m) => m.t === 'inv').pop() as { gold: number } | undefined;
    expect(inv?.gold ?? 0).toBeGreaterThanOrEqual(6); // mỗi con Dã Trư rơi ít nhất 1 vàng
    await goTo(c, 'ly_tuan_son');
    c.inbox = c.inbox.filter((m) => m.t !== 'inv');
    c.send({ t: 'qturnin', q: 'nan_lon_rung' });
    const after = await c.waitFor('inv');
    expect(after.bag.some((s) => s?.id === 'feet_1')).toBe(true);
    expect(after.gold).toBe((inv?.gold ?? 0) + 30);
  });

  it('nhiệm vụ thu thập: đủ vật phẩm thì trả được, vật phẩm bị nộp đi', async () => {
    const { c } = await env.join('Hái Thuốc');
    await c.dev('quest duoc_diem done');
    await goTo(c, 'ba_to');
    c.send({ t: 'qaccept', q: 'thit_tru' });
    await c.waitFor('quests', (m) => !!m.log.active.thit_tru);
    await c.dev('item q_thit_tru 4');
    c.send({ t: 'qturnin', q: 'thit_tru' });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/chưa hoàn thành/);
    await c.dev('item q_thit_tru 1');
    c.send({ t: 'qturnin', q: 'thit_tru' });
    const inv = await c.waitFor('inv', (m) => countItem(m.bag, 'pot_hp_1') === 5);
    expect(countItem(inv.bag, 'q_thit_tru')).toBe(0);
    expect(inv.gold).toBe(25);
    await c.waitFor('quests', (m) => m.log.done.includes('thit_tru'));
  });

  it('túi đầy thì từ chối trả nhiệm vụ, giữ nguyên vật phẩm nộp', async () => {
    const { c } = await env.join('Túi Đầy');
    await c.dev('quest duoc_diem done');
    await goTo(c, 'ba_to');
    c.send({ t: 'qaccept', q: 'thit_tru' });
    await c.waitFor('quests', (m) => !!m.log.active.thit_tru);
    await c.dev('item q_thit_tru 6'); // ô 0: 6 thịt; nộp 5 vẫn còn 1 nên ô không trống
    await c.dev(`item head_1 ${BAG_SIZE - 1}`);
    c.inbox = c.inbox.filter((m) => m.t !== 'inv');
    c.send({ t: 'qturnin', q: 'thit_tru' });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/không đủ chỗ/);
    c.send({ t: 'destroy', slot: 5 });
    const inv = await latestInv(c);
    expect(countItem(inv.bag, 'q_thit_tru')).toBe(6);
  });

  it('mua bán ở tiệm; mặc trang bị tăng chỉ số; dùng thuốc hồi máu và có hồi chiêu', async () => {
    const { c } = await env.join('Khách Hàng');
    await c.dev('gold 100');
    await c.dev('level 6');
    await goTo(c, 'ba_to');
    c.send({ t: 'buy', npc: 'ba_to', item: 'pot_hp_1', n: 3 });
    let inv = await c.waitFor('inv', (m) => countItem(m.bag, 'pot_hp_1') === 3);
    expect(inv.gold).toBe(100 - 3 * getItem('pot_hp_1')!.buy);
    c.send({ t: 'buy', npc: 'ba_to', item: 'w_lang_tieu_1', n: 1 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/không bán/);
    c.send({ t: 'buy', npc: 'ba_to', item: 'pot_hp_2', n: 9 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Không đủ vàng/);

    // Mặc áo: máu tối đa tăng đúng bằng chỉ số áo
    const before = (await c.snap()).me.maxHp;
    await c.dev('item body_2 1');
    inv = await c.waitFor('inv', (m) => m.bag.some((s) => s?.id === 'body_2'));
    c.send({ t: 'equip', slot: inv.bag.findIndex((s) => s?.id === 'body_2') });
    inv = await c.waitFor('inv', (m) => m.eq.body === 'body_2');
    expect(inv.bag.some((s) => s?.id === 'body_2')).toBe(false);
    const s1 = await c.snap((m) => m.me.maxHp !== before);
    expect(s1.me.maxHp).toBe(before + getItem('body_2')!.bonus!.maxHp!);
    // Vũ khí phái khác: từ chối
    await c.dev('item w_huyet_anh_1 1');
    inv = await c.waitFor('inv', (m) => m.bag.some((s) => s?.id === 'w_huyet_anh_1'));
    c.send({ t: 'equip', slot: inv.bag.findIndex((s) => s?.id === 'w_huyet_anh_1') });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/Huyết Ảnh/);

    // Dùng thuốc
    await c.dev('hp 50');
    const slot = inv.bag.findIndex((s) => s?.id === 'pot_hp_1');
    c.send({ t: 'use', slot });
    const healed = await c.snap((m) => m.me.hp >= 50 + 150);
    expect(healed.me.cds['item:pot_hp']).toBeGreaterThan(healed.tick);
    c.send({ t: 'use', slot });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/chưa hồi/);

    // Bán lại: tháo áo rồi bán
    c.inbox = c.inbox.filter((m) => m.t !== 'inv');
    c.send({ t: 'unequip', eq: 'body' });
    inv = await c.waitFor('inv', (m) => !m.eq.body);
    const goldBefore = inv.gold;
    await goTo(c, 'han_thiet');
    c.send({ t: 'sell', npc: 'han_thiet', slot: inv.bag.findIndex((s) => s?.id === 'body_2'), n: 1 });
    inv = await c.waitFor('inv', (m) => m.gold === goldBefore + getItem('body_2')!.sell);
    // Vật phẩm nhiệm vụ không bán được
    await c.dev('item q_moc_tinh 1');
    inv = await c.waitFor('inv', (m) => m.bag.some((s) => s?.id === 'q_moc_tinh'));
    c.send({ t: 'sell', npc: 'han_thiet', slot: inv.bag.findIndex((s) => s?.id === 'q_moc_tinh'), n: 1 });
    expect((await c.waitFor('notice', (n) => n.kind === 'fail')).text).toMatch(/không bán được/);
  });

  it('đổi chỗ và gộp ô túi; dữ liệu bỏ qua tham số rác', async () => {
    const { c } = await env.join('Sắp Xếp');
    await c.dev('item pot_hp_1 15');
    await c.dev('item head_1 1');
    await c.dev('item pot_hp_1 15'); // ô 0: 20, ô 2: 10 (ô 1 là mũ)
    let inv = await c.waitFor('inv', (m) => countItem(m.bag, 'pot_hp_1') === 30);
    expect(inv.bag[2]).toEqual({ id: 'pot_hp_1', n: 10 });
    c.send({ t: 'move', from: 2, to: 1 });
    inv = await c.waitFor('inv', (m) => m.bag[1]?.id === 'pot_hp_1');
    expect(inv.bag[2]?.id).toBe('head_1');
    c.send({ t: 'move', from: 0, to: 1 });
    inv = await c.waitFor('inv', (m) => m.bag[1]?.n === 20);
    expect(inv.bag[0]).toEqual({ id: 'pot_hp_1', n: 10 });
    for (const bad of [{ t: 'move', from: -1, to: 99 }, { t: 'use', slot: 'x' }, { t: 'equip', slot: 1.5 }, { t: 'buy', npc: {}, item: 1, n: -5 }]) c.send(bad);
    c.send({ t: 'ping', c: 1 });
    await c.waitFor('pong');
  });

  it('lưu túi đồ, trang bị, nhiệm vụ, HP khi thoát và nạp lại khi vào', async () => {
    const { c } = await env.join('Ghi Nhớ');
    await c.dev('level 10');
    await c.dev('item body_2 1');
    let inv = await c.waitFor('inv', (m) => m.bag.some((s) => s?.id === 'body_2'));
    c.send({ t: 'equip', slot: inv.bag.findIndex((s) => s?.id === 'body_2') });
    await c.waitFor('inv', (m) => m.eq.body === 'body_2');
    await c.dev('gold 77');
    await c.dev('quest nhap_mon done');
    await c.dev('hp 123');
    c.close();
    await new Promise((r) => setTimeout(r, 200));
    const { c: c2 } = await env.join('Ghi Nhớ');
    inv = await c2.waitFor('inv');
    expect(inv.gold).toBe(77);
    expect(inv.eq.body).toBe('body_2');
    expect((await c2.waitFor('quests')).log.done).toContain('nhap_mon');
    expect((await c2.snap()).me.hp).toBe(123);
  });
});
