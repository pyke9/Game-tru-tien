import { afterEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestEnv } from './helpers';
import { migrateRecord } from '../server/characterStore';
import { SIM_HZ } from '../shared/constants';
import { FATES, getFate } from '../shared/data/fates';
import { getItem } from '../shared/data/items';
import { NPCS, getNpc } from '../shared/data/npcs';
import { TASTES, TOPICS } from '../shared/data/npcStory';
import { QUESTS, getQuest, questAvailability } from '../shared/data/quests';
import { addItem, countItem, emptyBag } from '../shared/inventory';
import {
  BOND, BOND_LEVELS, FATE, LOST, PERK, activePerk, addBond, bondLevel, bondOf, choiceNotes, fatePool, giftTaste, questBond, readKin, topicLock, validateKin,
} from '../shared/kin';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';

let env: TestEnv | undefined;
afterEach(async () => { await env?.close(); env = undefined; });

const at = (x: number, z: number) => spawnState(getHeightfield(), x, z);

async function setup(level = 12) {
  env = await startTestServer({ spawnMonsters: false });
  const { c, w } = await env.join('NhanDuyen', 'lang_tieu');
  const world = env.server.world;
  const p = world.sessions.get(w.selfId)!;
  p.level = level;
  p.refreshStats(true);
  const goto = (npc: string) => { const n = getNpc(npc)!; p.state = at(n.x + 2, n.z); };
  const bond = (npc: string, n: number) => world.kin.dev(p, ['bond', npc, String(n)]);
  const steps = (n: number) => { for (let i = 0; i < n; i++) world.step(); };
  /** Dựng một kỳ ngộ rồi bước tới đúng chỗ. */
  const meet = (id: string) => {
    p.state = at(-150, 40);
    expect(world.kin.appear(p, getFate(id)!)).toBe(true);
    const f = world.kin.view(p).fate!;
    p.state = at(f.x + 1, f.z);
  };
  return { c, world, p, goto, bond, steps, meet };
}

describe('dữ liệu nhân duyên', () => {
  it('không trỏ tới thứ không có, ai cũng có tính cách, ơn và nhiệm vụ riêng', () => {
    expect(validateKin((id) => !!getItem(id))).toEqual([]);
    for (const n of NPCS) {
      expect(TOPICS.filter((t) => t.npc === n.id && !t.fate)).toHaveLength(3);
      const own = QUESTS.filter((q) => q.bond && q.giver === n.id);
      expect(own).toHaveLength(1);
      expect(TOPICS.some((t) => t.quest === own[0].id)).toBe(true);
      for (const l of TASTES[n.id].likes) expect(giftTaste(n.id, getItem(l.id))!.taste).toBe('liked');
    }
  });

  it('chuyện chính nào cũng có đoạn sau cho mọi lựa chọn có hậu quả, không chuyện nào vòng lại chính nó', () => {
    const roots = FATES.filter((f) => !f.after && !f.again);
    expect(roots).toHaveLength(4);
    for (const r of roots) expect(FATES.filter((f) => f.after?.id === r.id).length).toBeGreaterThanOrEqual(2);
    for (const f of FATES) if (f.after) expect(roots).toContain(getFate(f.after.id));
  });

  it('không lựa chọn nào trội hẳn: trong một chuyện không có hai hướng cùng lợi giống hệt', () => {
    for (const f of FATES) expect(new Set(f.choices.map((c) => JSON.stringify([c.out, c.cost, c.odds, c.fight]))).size).toBe(f.choices.length);
  });
});

describe('luật hảo cảm', () => {
  it('nhân vật cũ được tính điểm từ nhiệm vụ đã trả, có trần', () => {
    const old = migrateRecord({ name: 'Cũ', sectId: 'lang_tieu', quests: { active: {}, done: QUESTS.map((q) => q.id) } });
    expect(old.kin).toBeUndefined();
    expect(bondOf(old.kin, old.quests.done, 'ly_tuan_son')).toBe(BOND.questCap);
    expect(bondOf(old.kin, [], 'ly_tuan_son')).toBe(0);
  });

  it('dữ liệu lưu hỏng được dọn, dữ liệu đúng giữ nguyên', () => {
    const good = readKin({ bond: { ba_to: 12 }, talks: { to_1: 'du' }, gifts: { day: 5, to: ['ba_to'] }, pick: 'ba_to', pickDay: 5, fates: { xe_hang: { c: 'lay', at: 9 }, kiem_doi_xac: { c: LOST, at: 1 } }, fateDay: { day: 5, n: 2 } });
    expect(readKin(JSON.parse(JSON.stringify(good)))).toEqual(good);
    expect(good.fates.kiem_doi_xac.c).toBe(LOST);
    const bad = readKin({ bond: { ai_do: 5, ba_to: NaN, han_thiet: 1e9 }, talks: { to_1: 'x', khong: 'du' }, gifts: { day: 'a', to: ['ba_to', 'ba_to', 3] }, pick: 'ai', fates: { xe_hang: { c: 'zz', at: 1 }, suoi_linh: { c: 'uong', at: 1 }, soi_con: null } });
    expect(bad).toEqual({ bond: { han_thiet: BOND.max }, talks: {}, gifts: { day: 0, to: ['ba_to'] }, fates: {}, fateDay: { day: 0, n: 0 } });
    for (const x of [null, 3, 'a', []]) expect(readKin(x)).toEqual(readKin());
  });

  it('điểm nằm trong 0..100 và không dồn nợ', () => {
    const k = readKin();
    expect(addBond(k, [], 'ba_to', -30)).toBe(0);
    expect(addBond(k, [], 'ba_to', 4)).toBe(4);
    expect(addBond(k, [], 'ba_to', 500)).toBe(96);
    expect(bondLevel(bondOf(k, [], 'ba_to'))).toBe(3);
  });

  it('mô phỏng: chăm một người thì vài ngày thành tri kỷ, không thể xong trong một ngày', () => {
    for (const n of NPCS) {
      const k = readKin();
      const main = QUESTS.filter((q) => !q.bond).map((q) => q.id);
      const own = QUESTS.find((q) => q.bond && q.giver === n.id)!;
      const done = [...main];
      let days = 0;
      while (bondLevel(bondOf(k, done, n.id)) < 3 && days < 60) {
        days++;
        addBond(k, done, n.id, BOND.giftLiked);
        if (bondLevel(bondOf(k, done, n.id)) >= own.bond! && !done.includes(own.id)) done.push(own.id);
        for (const t of TOPICS) if (t.npc === n.id && !t.fate && !k.talks[t.id] && topicLock(t, k, done) === null) {
          const best = [...t.choices].sort((a, b) => (b.bond?.[n.id] ?? 0) - (a.bond?.[n.id] ?? 0))[0];
          k.talks[t.id] = best.id;
          addBond(k, done, n.id, best.bond?.[n.id] ?? 0);
        }
      }
      expect(days, `${n.name} ${days} ngày`).toBeGreaterThanOrEqual(3);
      expect(days, `${n.name} ${days} ngày`).toBeLessThanOrEqual(8);
    }
  });

  it('nhiệm vụ riêng chỉ nhận được khi đã thân, và không chen vào tuyến chính', () => {
    const q = getQuest('kin_ba_to')!;
    const log = { active: {}, done: [] };
    expect(questAvailability(q, log, 60)).toMatch(/thân thiết/);
    expect(questAvailability(q, log, 60, () => 1)).toMatch(/thân thiết/);
    expect(questAvailability(q, log, 60, () => 2)).toBeNull();
    expect(QUESTS.findIndex((x) => x.bond)).toBe(QUESTS.length - NPCS.length);
  });
});

describe('hảo cảm trên máy chủ', () => {
  it('trò chuyện: một lần, đúng người, làm người này vui và người kia buồn', async () => {
    const { world, p, goto, bond } = await setup();
    const k = world.kin;
    bond('han_thiet', 30);
    bond('ly_tuan_son', 30);
    p.state = at(-150, 40);
    k.talk(p, 'thiet_2', 'lenh');
    expect(k.points(p, 'han_thiet')).toBe(30); // đứng xa
    goto('han_thiet');
    k.talk(p, 'thiet_3', 'noi'); // chưa đủ thân
    k.talk(p, 'thiet_2', 'khong_co');
    expect(k.data(p).talks).toEqual({});
    k.talk(p, 'thiet_2', 'lenh');
    expect([k.points(p, 'han_thiet'), k.points(p, 'ly_tuan_son')]).toEqual([37, 26]);
    k.talk(p, 'thiet_2', 'lua');
    expect(k.data(p).talks).toEqual({ thiet_2: 'lenh' });
    expect(k.points(p, 'han_thiet')).toBe(37);
  });

  it('quà: tính theo khẩu vị, trừ đúng số, mỗi người mỗi ngày một món', async () => {
    const { world, p, goto } = await setup();
    const k = world.kin;
    p.record.bag = emptyBag();
    addItem(p.record.bag, 'mat_da_tru', 7);
    addItem(p.record.bag, 'pot_hp_1', 3);
    addItem(p.record.bag, 'head_1', 1);
    const slot = (id: string) => p.record.bag.findIndex((s) => s?.id === id);
    goto('ba_to');
    k.gift(p, 'ba_to', slot('head_1'));
    k.gift(p, 'ba_to', 999);
    k.gift(p, 'ba_to', '0');
    expect(k.data(p).gifts.to).toEqual([]);
    k.gift(p, 'ba_to', slot('mat_da_tru'));
    expect(countItem(p.record.bag, 'mat_da_tru')).toBe(2);
    expect(k.points(p, 'ba_to')).toBe(BOND.giftLiked);
    k.gift(p, 'ba_to', slot('pot_hp_1'));
    expect(k.points(p, 'ba_to')).toBe(BOND.giftLiked);
    k.data(p).gifts.day = 1; // sang ngày mới
    k.gift(p, 'ba_to', slot('pot_hp_1'));
    expect(k.points(p, 'ba_to')).toBe(BOND.giftLiked + BOND.giftDisliked);
    expect(countItem(p.record.bag, 'pot_hp_1')).toBe(2);
  });

  it('ơn tri kỷ: mỗi lúc một người, đổi mỗi ngày một lần, có tác dụng thật', async () => {
    const { world, p, goto, bond } = await setup();
    const k = world.kin;
    goto('ba_to');
    k.pick(p, 'ba_to');
    expect(k.data(p).pick).toBeUndefined();
    bond('ba_to', 80);
    bond('van_hac', 80);
    p.record.gold = 1000;
    p.record.bag = emptyBag();
    world.items.buy(p, 'ba_to', 'pot_hp_2', 10);
    expect(p.record.gold).toBe(700);
    k.pick(p, 'ba_to');
    world.items.buy(p, 'ba_to', 'pot_hp_2', 10);
    expect(p.record.gold).toBe(700 - 300 * PERK.shop);
    goto('van_hac');
    k.pick(p, 'van_hac');
    expect(k.data(p).pick).toBe('ba_to');
    k.data(p).pickDay = 1;
    k.pick(p, 'van_hac');
    expect([k.perk(p, 'van_hac'), k.perk(p, 'ba_to')]).toEqual([true, false]);
    const c = world.cultivation;
    c.data(p).mind = 10;
    c.addMind(p, 4);
    expect(c.data(p).mind).toBe(16);
    c.addMind(p, 1);
    expect(c.data(p).mind).toBe(17);
    // Mất lòng thì mất ơn.
    bond('van_hac', 50);
    expect(activePerk(k.data(p), p.record.quests.done)).toBeNull();
  });

  it('ơn Tố Lam: thêm điểm cho món được thích ở mọi người, không đổi món thường hay món bị ghét', async () => {
    const { world, p, goto, bond } = await setup();
    const k = world.kin;
    const give = (npc: string, id: string, n: number) => {
      goto(npc);
      k.data(p).gifts = { day: 0, to: [] };
      p.record.bag = emptyBag();
      addItem(p.record.bag, id, n);
      const before = k.points(p, npc);
      k.gift(p, npc, p.record.bag.findIndex((s) => s?.id === id));
      return k.points(p, npc) - before;
    };
    const liked = TASTES.ba_to.likes[0];
    bond('ba_to', 30);
    expect(give('ba_to', liked.id, liked.n)).toBe(BOND.giftLiked);
    bond('to_lam', 80);
    goto('to_lam');
    k.pick(p, 'to_lam');
    expect(k.perk(p, 'to_lam')).toBe(true);
    expect(give('ba_to', liked.id, liked.n)).toBe(BOND.giftLiked + PERK.gift);
    expect(give('ba_to', TASTES.ba_to.dislikes[0], 1)).toBe(BOND.giftDisliked);
    expect(give('to_lam', 'pot_hp_1', 1)).toBe(BOND.giftPlain);
  });

  it('nhiệm vụ của Tố Lam: thân mới nhận được, hỏi đủ hai người rồi mới trả', async () => {
    const { world, p, goto, bond } = await setup();
    const q = world.quests, has = () => !!p.record.quests.active.kin_to_lam;
    goto('to_lam');
    q.accept(p, 'kin_to_lam');
    expect(has()).toBe(false);
    bond('to_lam', 50);
    q.accept(p, 'kin_to_lam');
    expect(has()).toBe(true);
    for (const npc of ['van_hac', 'ly_tuan_son']) {
      goto('to_lam');
      q.turnIn(p, 'kin_to_lam');
      expect(p.record.quests.done).not.toContain('kin_to_lam');
      goto(npc);
      q.talk(p, npc);
    }
    goto('to_lam');
    q.turnIn(p, 'kin_to_lam');
    expect(p.record.quests.done).toContain('kin_to_lam');
    expect(countItem(p.record.bag, 'pot_mp_2')).toBe(2);
    expect(world.kin.points(p, 'to_lam')).toBe(50 + BOND.perQuest);
    world.kin.talk(p, 'lam_3', 'moi');
    expect(world.kin.data(p).talks.lam_3).toBe('moi');
  });

  it('trả nhiệm vụ cộng điểm và báo khi lên bậc', async () => {
    const { world, p, bond } = await setup();
    const q = getQuest('kin_ba_to')!;
    bond('ba_to', 44);
    p.record.quests.done.push(q.id);
    expect(questBond(p.record.quests.done, 'ba_to')).toBe(BOND.perQuest);
    expect(world.kin.points(p, 'ba_to')).toBe(49);
    expect(bondLevel(49)).toBe(BOND_LEVELS.findIndex((l) => l.name === 'Thân thiết'));
  });
});

describe('kỳ ngộ', () => {
  it('chỉ gặp khi đang đi ngoài vùng an toàn, có trần mỗi ngày', async () => {
    const { world, p, steps } = await setup();
    const k = world.kin;
    steps((FATE.firstSec + 5) * SIM_HZ);
    expect(k.view(p).fate).toBeUndefined();
    const walk = (sec: number) => { for (let i = 0; i < sec && !k.view(p).fate; i++) { p.lastInputAt = Date.now(); steps(SIM_HZ); } };
    p.state = at(-150, 40);
    walk(FATE.firstSec + 5);
    const f = k.view(p).fate!;
    expect(f).toBeDefined();
    const d = Math.hypot(f.x - p.state.x, f.z - p.state.z);
    expect(d).toBeGreaterThan(FATE.range);
    expect(d).toBeLessThan(FATE.distance[1] + 1);
    steps((FATE.waitSec + 2) * SIM_HZ);
    expect(k.view(p).fate).toBeUndefined();
    expect(k.data(p).fates).toEqual({}); // lỡ hẹn thì chưa mất chuyện
    k.data(p).fateDay = { day: world.daily.resetAt, n: FATE.perDay };
    walk(FATE.gapSec[1] + 5);
    expect(k.view(p).fate).toBeUndefined();
  }, 30_000);

  it('giá phải trả, kết quả và dấu ấn được lưu; phải lại gần mới chọn được', async () => {
    const { world, p, meet } = await setup();
    const k = world.kin;
    p.record.gold = 0;
    meet('lao_an_xin');
    k.choose(p, 'vang');
    expect(k.view(p).fate).toBeDefined(); // không đủ vàng
    p.record.gold = 1000;
    const here = p.state;
    p.state = at(here.x + 14, here.z);
    k.choose(p, 'vang');
    expect(p.record.gold).toBe(1000);
    p.state = here;
    k.choose(p, 'vang');
    expect(p.record.gold).toBe(1000 - 6 * FATE.gold(p.level));
    expect(k.data(p).fates.lao_an_xin.c).toBe('vang');
    expect(k.view(p).fate).toBeUndefined();
    k.choose(p, 'vang');
    expect(p.record.gold).toBe(1000 - 6 * FATE.gold(p.level));
    expect(readKin(JSON.parse(JSON.stringify(p.record.kin)))).toEqual(p.record.kin);
  });

  it('hậu quả đến sau đúng hạn, theo đúng hướng đã chọn, và NPC cũng nhắc lại', () => {
    const now = 1e12;
    const k = readKin({ fates: { xe_hang: { c: 'lay', at: now } } });
    const ids = (t: number) => fatePool(k, 30, t).map((x) => x.def.id);
    expect(ids(now)).not.toContain('xe_doi_no');
    const later = ids(now + FATE.followUpMin * 60_000);
    expect(later).toContain('xe_doi_no');
    expect(later).not.toContain('xe_ta_on');
    expect(later).not.toContain('xe_hang');
    const topic = TOPICS.find((t) => t.id === 'du_xe')!;
    expect(topicLock(topic, k, [])).toBeNull();
    expect(topicLock(topic, readKin(), [])).toBeUndefined();
    expect(fatePool(readKin(), 1, now).every((x) => x.def.level === 1)).toBe(true);
    // Hết chuyện chính vẫn còn chuyện nhỏ.
    const all = readKin({ fates: Object.fromEntries(FATES.filter((f) => !f.again).map((f) => [f.id, { c: f.choices[0].id, at: 1 }])) });
    expect(fatePool(all, 30, now).length).toBe(FATES.filter((f) => f.again).length);
  });

  it('đánh thắng thì nhận kết cục thắng, quái là của riêng và được dọn sạch', async () => {
    const { world, p, meet } = await setup();
    const k = world.kin;
    meet('xe_hang');
    const gold = p.record.gold;
    k.choose(p, 'danh');
    const ids = k.view(p).fate!.enemies!;
    expect(ids).toHaveLength(2);
    expect(world.inTrial(p)).toBe(true);
    for (const id of ids) {
      const m = world.monsters.monsters.get(id)!;
      expect(m.trialOwner).toBe(p.id);
      m.alive = false;
      world.onKill(p, m);
    }
    expect(k.data(p).fates.xe_hang.c).toBe('danh');
    expect(p.record.gold).toBe(gold + 6 * FATE.gold(p.level));
    expect(world.inTrial(p)).toBe(false);
    for (const id of ids) expect(world.monsters.monsters.has(id)).toBe(false);
  });

  it('gục, bỏ chạy hay thoát game đều dọn quái; hai trường hợp đầu ghi là thua', async () => {
    for (const how of ['death', 'flee', 'leave'] as const) {
      const { world, p, meet, steps } = await setup();
      const k = world.kin;
      meet('kiem_doi_xac');
      k.choose(p, 'danh');
      const [id] = k.view(p).fate!.enemies!;
      if (how === 'death') world.onKill(null, p);
      else if (how === 'flee') {
        p.state = at(-150 + 90, 40);
        steps(SIM_HZ + 1);
      } else k.disconnect(p);
      expect(world.monsters.monsters.has(id), how).toBe(false);
      expect(k.data(p).fates.kiem_doi_xac?.c, how).toBe(how === 'leave' ? undefined : LOST);
      await env!.close();
      env = undefined;
    }
  });

  it('mất máu trong kỳ ngộ không bao giờ làm gục', async () => {
    const { world, p, meet } = await setup();
    const def = getFate('ruong_cu')!;
    const k = world.kin;
    (k as unknown as { rng: () => number }).rng = () => 0.5;
    meet('ruong_cu');
    (k as unknown as { rng: () => number }).rng = () => 0.99;
    p.hp = 3;
    k.choose(p, 'mo');
    expect(def.choices[0].lose!.hp).toBeLessThan(0);
    expect(p.hp).toBe(1);
    expect(k.data(p).fates).toEqual({});
    expect(k.data(p).fateDay.n).toBe(1);
  });

  it('lựa chọn nói trước cái giá và rủi ro', () => {
    const name = (id: string) => getItem(id)!.name;
    const c = (f: string, id: string) => getFate(f)!.choices.find((x) => x.id === id)!;
    expect(choiceNotes(c('lao_an_xin', 'vang'), 10, 0, emptyBag(), name)).toEqual({ notes: ['Tốn 600 vàng'], missing: true });
    expect(choiceNotes(c('suoi_linh', 'uong'), 10, 0, emptyBag(), name).notes).toEqual(['Thành 65%']);
    expect(choiceNotes(c('xe_hang', 'danh'), 10, 0, emptyBag(), name).notes[0]).toMatch(/Phải đánh.*×2/);
  });

  it('gửi trạng thái cho máy khách và nhận lựa chọn qua giao thức', async () => {
    const { c, world, p, goto } = await setup();
    await c.waitFor('kin');
    goto('thanh_y');
    c.send({ t: 'kin_talk', topic: 'y_1', choice: 'thu' });
    const m = await c.waitFor('kin', (x) => !!x.view.talks.y_1);
    expect(m.view.today).toBe(world.daily.resetAt);
    expect(world.kin.points(p, 'thanh_y')).toBe(6);
  });
});
