import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateRecord } from '../server/characterStore';
import type { Monster } from '../server/monsters';
import type { PlayerSession } from '../server/player';
import { SIM_HZ } from '../shared/constants';
import { getQuest, objectiveProgress, questComplete } from '../shared/data/quests';
import { AID, ALWAYS_HERB, ESCORT, FIELD_NODES, HERB, LEAD, SENSE, VEINS, doneCount, fieldNode, readField } from '../shared/field';
import { addItem, countItem } from '../shared/inventory';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';
import { WATER_LEVEL } from '../shared/constants';
import { sleep, startTestServer, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => { env = await startTestServer({ spawnMonsters: false }); });
afterEach(async () => { vi.restoreAllMocks(); await env.close(); });

const world = () => env.server.world;
const put = (p: PlayerSession, x: number, z: number) => { p.state = spawnState(getHeightfield(), x, z); };
async function join(name: string, level = 24, sect = 'lang_tieu') {
  const { c, w } = await env.join(name, sect);
  const p = world().sessions.get(w.selfId)!;
  p.level = level;
  p.refreshStats(true);
  return { p, c };
}
const run = (sec: number, each?: () => void) => { for (let i = 0; i < sec * SIM_HZ; i++) { each?.(); world().step(); } };
const act = (p: PlayerSession, id: string, pick?: number) => world()['handleMessage'](p, { t: 'field', id, pick });
const bag = (p: PlayerSession, id: string) => countItem(p.record.bag, id);
const view = (p: PlayerSession) => world().field.view(p);

it('mọi điểm thực địa nằm trên cạn, đủ phẳng và hồ sơ hỏng được làm sạch', () => {
  const hf = getHeightfield();
  for (const n of FIELD_NODES) {
    expect(hf.heightAt(...n.at), n.id).toBeGreaterThan(WATER_LEVEL + 0.3);
    expect(hf.slopeAt(...n.at), n.id).toBeLessThan(0.7);
  }
  expect(readField({ veins: ['mach_cua_dong', 'mach_cua_dong', 'bay'], herbs: { thao_rung_truc: NaN, la: 1 }, aid: { from: 'x' as never, left: true } }))
    .toEqual({ veins: ['mach_cua_dong'], herbs: {} });
});

describe('H1 · việc tại chỗ thay vòng săn rồi nhặt', () => {
  it('nhật ký cũ đang nhặt dở vẫn tính tín vật và nộp được', async () => {
    const { p } = await join('NguoiCu');
    const old = migrateRecord({ name: 'Cu', level: 24, quests: { active: { loi_dinh_relic: [0] }, done: ['loi_dinh_hunt'] } });
    expect(old.quests.active.loi_dinh_relic).toEqual([0]);
    p.record.quests = { active: { loi_dinh_relic: [0] }, done: ['loi_dinh_hunt'] };
    addItem(p.record.bag, 'q_loi_dinh', 2);
    const q = getQuest('loi_dinh_relic')!;
    const count = (id: string) => bag(p, id);
    expect(objectiveProgress(q, [0], count)).toEqual([2]);
    world().quests.onField(p, 'loi_dinh', 1);
    world().quests.onField(p, 'loi_dinh', 1);
    expect(p.record.quests.active.loi_dinh_relic).toEqual([2]);
    expect(questComplete(q, [2], count)).toBe(true);
    put(p, -5, 17);
    const tier = bag(p, 'mat_tier_4');
    world().quests.turnIn(p, 'loi_dinh_relic');
    world().quests.turnIn(p, 'loi_dinh_relic');
    expect(bag(p, 'mat_tier_4')).toBe(tier + 3);
    expect(bag(p, 'q_loi_dinh')).toBe(0);
    expect(p.record.quests.done).toContain('loi_dinh_relic');
  });

  it('dẫn sét: rời vòng đúng lúc thì cột nhận, đứng lì thì cháy mà không chết, đồng đội cùng được tính', async () => {
    const { p } = await join('DanSet'), { p: q } = await join('DongDoi'), { p: o } = await join('NguoiNgoai');
    world().party.invite(p, q.name);
    world().party.answer(q, p.id, true);
    for (const u of [p, q, o]) {
      u.record.quests.active.loi_dinh_relic = [0];
      put(u, 101 + 3, -301);
    }
    put(q, 101 + 12, -301);
    const [rod] = FIELD_NODES.filter((n) => n.kind === 'rod');
    act(p, rod.id);
    run(LEAD.gap + LEAD.windup + 0.3);
    expect(p.hp).toBeLessThan(p.maxHp);
    expect(view(p).run?.step).toBe(0);
    p.hp = 2;
    run(LEAD.gap + LEAD.windup + 0.2);
    expect(p.alive).toBe(true);
    p.hp = p.maxHp;
    // Thấy vòng sáng thì bước sang phía bên kia cột.
    let guard = 0;
    while (doneCount(p.record.quests.active.loi_dinh_relic[0]) === 0 && guard++ < 40 * SIM_HZ) {
      const b = view(p).run?.bolt;
      if (b && b.hit - world().tick < 10) put(p, 101 - Math.sign(b.at[0] - 101) * 3, -301);
      if (!view(p).run) act(p, rod.id);
      world().step();
    }
    expect(p.record.quests.active.loi_dinh_relic).toEqual([1]);
    expect(q.record.quests.active.loi_dinh_relic).toEqual([1]);
    expect(o.record.quests.active.loi_dinh_relic).toEqual([0]);
    act(p, rod.id);
    expect(view(p).run).toBeUndefined();
  });

  it('giải ảo: dấu hiệu chỉ đúng một bông, chọn sai bị phản lại, rớt mạng vào lại vẫn tiếp tục', async () => {
    const { p, c } = await join('GiaiMong', 36);
    p.record.quests.active.hoa_mong_relic = [0];
    const lamps = FIELD_NODES.filter((n) => n.kind === 'lamp');
    const real = () => {
      const { flowers, id } = view(p2).run!;
      const rule = lamps.findIndex((n) => n.id === id);
      const ok = flowers!.map((f, i) => ({ i, yes: [f.petals === 5, f.still, f.shade][rule] })).filter((x) => x.yes);
      expect(ok).toHaveLength(1);
      return ok[0].i;
    };
    let p2 = p;
    put(p, ...(lamps[0].at as [number, number]));
    act(p, lamps[0].id);
    const wrong = (real() + 1) % 4;
    const far = p.hp;
    act(p, lamps[0].id, real());
    expect(view(p).run!.step).toBe(0);
    put(p, ...(view(p).run!.flowers![wrong].at as [number, number]));
    act(p, lamps[0].id, wrong);
    expect(p.hp).toBeLessThan(far);
    run(3);
    put(p, ...(view(p).run!.flowers![real()].at as [number, number]));
    act(p, lamps[0].id, real());
    expect(view(p).run!.step).toBe(1);
    p.lastCombatTick = -100000;
    c.close();
    await sleep(150);
    await env.join('GiaiMong');
    p2 = [...world().sessions.values()].find((s) => s.name === 'GiaiMong')!;
    expect(view(p2).run!.step).toBe(1);
    put(p2, ...(view(p2).run!.flowers![real()].at as [number, number]));
    act(p2, lamps[0].id, real());
    expect(p2.record.quests.active.hoa_mong_relic).toEqual([1]);
    for (const lamp of lamps.slice(1)) {
      put(p2, ...(lamp.at as [number, number]));
      act(p2, lamp.id);
      for (let i = 0; i < 2; i++) {
        const n = real();
        put(p2, ...(view(p2).run!.flowers![n].at as [number, number]));
        act(p2, lamp.id, n);
      }
    }
    expect(questComplete(getQuest('hoa_mong_relic')!, p2.record.quests.active.hoa_mong_relic, () => 0)).toBe(true);
  });
});

describe('H2 · người cũ gặp lại', () => {
  it.each(['rescue', 'gate'] as const)('nhánh %s giúp một lần, lưu qua đăng nhập, không nhận hai lần', async (branch) => {
    const { p, c } = await join('AnNhan', 12);
    const at = fieldNode('nguoi_cu')!.at;
    put(p, ...(at as [number, number]));
    p.record.journey = { stage: 'chief', branch };
    expect(view(p).nodes.some((n) => n.kind === 'friend')).toBe(false);
    p.record.journey = { stage: 'done', branch };
    const gift = AID.gifts[branch].id;
    act(p, 'nguoi_cu');
    act(p, 'nguoi_cu');
    expect(bag(p, gift)).toBe(3);
    p.lastCombatTick = -100000;
    c.close();
    await sleep(150);
    await env.join('AnNhan');
    const r = [...world().sessions.values()].find((s) => s.name === 'AnNhan')!;
    expect(r.record.field!.aid).toEqual({ from: branch, left: true });
    act(r, 'nguoi_cu');
    expect(bag(r, gift)).toBe(3);

    r.level = 12;
    r.refreshStats(true);
    put(r, -234, -130);
    const boss = world().monsters.spawnAt(AID.boss, 12, -234, -135)!;
    boss.addThreat(r.id, 1);
    boss.state = 'chase';
    boss.hp = Math.floor(boss.maxHp * 0.35);
    boss.phase = 2;
    r.hp = Math.floor(r.maxHp * 0.3);
    r.lastCombatTick = world().tick;
    const hp = r.hp;
    world().field['aid'](r);
    if (branch === 'rescue') {
      expect(r.hp).toBeGreaterThan(hp + r.maxHp * 0.35);
      expect(boss.statuses).toHaveLength(0);
    } else {
      expect(r.hp).toBe(hp);
      expect(boss.statuses.some((s) => s.name === 'Phá thế')).toBe(true);
    }
    expect(r.record.field!.aid!.left).toBe(false);
    boss.statuses = [];
    boss.breakReady = 0;
    r.hp = hp;
    world().field['aid'](r);
    expect(r.hp).toBe(hp);
    expect(boss.statuses).toHaveLength(0);
  });
});

describe('H3 · Săn Mồi của Lang Vương', () => {
  async function arena() {
    const { p } = await join('ThoSan', 12);
    put(p, -234, -129);
    const boss = world().monsters.spawnAt(AID.boss, 12, -234, -135)!;
    boss.addThreat(p.id, 1);
    boss.state = 'chase';
    boss.phase = 2;
    boss.hp = Math.floor(boss.maxHp * 0.6);
    boss.specialReadyTick = 1e9;
    return { p, boss };
  }
  const windup = (boss: Monster) => { for (let i = 0; i < 60 && boss.pendingSpecial?.skill.name !== 'Săn Mồi'; i++) world().step(); };

  it('báo trước, né ngang thì trượt', async () => {
    const { p, boss } = await arena();
    windup(boss);
    expect(boss.pendingSpecial!.atTick - world().tick).toBeGreaterThan(SIM_HZ);
    put(p, -229, -129);
    const hp = p.hp;
    while (boss.pendingSpecial || boss.charge) world().step();
    expect(p.hp).toBe(hp);
  });
  it('đánh dồn khi nó lấy đà thì phá thế', async () => {
    const { p, boss } = await arena();
    windup(boss);
    for (let i = 0; i < 2; i++) world().combat.applyDamage(p, boss, { amount: 5, miss: false, crit: false }, false);
    expect(boss.pendingSpecial).toBeNull();
    expect(boss.statuses.some((s) => s.name === 'Phá thế')).toBe(true);
  });
  it('dụ vào đá thì nó choáng', async () => {
    const { p, boss } = await arena();
    put(p, -230, -135);
    windup(boss);
    put(p, -230, -129);
    for (let i = 0; i < 90 && !boss.statuses.some((s) => s.name === 'Choáng sau va chạm'); i++) world().step();
    expect(boss.statuses.some((s) => s.name === 'Choáng sau va chạm')).toBe(true);
  });

  /** Mọi đòn đều qua phép tung né tránh: cấp 12 né được khoảng 2% số đòn. `0.5` là trúng thường, `0.999` là né được. */
  const roll = (v: number) => { world().combat['rng'] = () => v; };
  /** Tụ Hắc Phong Tuyệt Sát với người chơi đứng tại chỗ; trả kết quả của đòn đó lên người chơi. */
  async function finale(x: number, z: number, luck: number) {
    const { p, boss } = await arena();
    roll(luck);
    put(p, x, z);
    boss.hp = Math.floor(boss.maxHp * 0.15);
    boss.attackReadyTick = 1e9;
    p.hp = 20;
    const hits: string[] = [];
    const emit = world().combat.emit.bind(world().combat);
    vi.spyOn(world().combat, 'emit').mockImplementation((e, at) => { if (e.k === 'hit' && e.d === p.id && e.s === boss.id) hits.push(e.h); emit(e, at); });
    world().step();
    expect(boss.pendingSpecial!.skill.name).toBe('Hắc Phong Tuyệt Sát');
    // Bỏ hai con sói con để chỉ còn đúng một đòn.
    for (const [id, m] of world().monsters.monsters) if (m !== boss) world().monsters.monsters.delete(id);
    while (boss.pendingSpecial) world().step();
    return { alive: p.alive, hits };
  }
  it('tuyệt kỹ: đứng trống thì gục', async () => {
    expect(await finale(-234, -129, 0.5)).toEqual({ alive: false, hits: ['dmg'] });
  });
  it.each([['đông', -222], ['tây', -246]])('tuyệt kỹ: núp sau đá phía %s thì sống mà không cần may mắn', async (_, x) => {
    expect(await finale(x as number, -135, 0.5)).toEqual({ alive: true, hits: [] });
  });
  it('tuyệt kỹ: đứng trống mà sống thì chỉ có thể do chỉ số né, và máy chủ báo là trượt', async () => {
    expect(await finale(-234, -129, 0.999)).toEqual({ alive: true, hits: ['miss'] });
  });

  /** Ba lượt thua cố ý: mỗi lượt bỏ qua một cảnh báo, máy chủ phải gọi đúng tên đòn kết liễu. */
  it.each([
    ['đứng yên trước vệt đỏ', 'Săn Mồi', 2, 0.4],
    ['đứng trong vòng hống', 'Phong Lang Hống', 1, 0.6],
    ['không núp khi tụ tuyệt kỹ', 'Hắc Phong Tuyệt Sát', 2, 0.15],
  ])('ghi nguyên nhân chết: %s → %s', async (_, move, phase, part) => {
    const { p, boss } = await arena();
    roll(0.5);
    const notes: string[] = [];
    vi.spyOn(world(), 'notify').mockImplementation((who, text) => { if (who === p) notes.push(text); });
    boss.phase = phase as number;
    boss.hp = Math.floor(boss.maxHp * (part as number));
    boss.attackReadyTick = 1e9;
    if (move === 'Phong Lang Hống') [boss.specialReadyTick, boss.huntReady] = [0, 1e9];
    for (const [id, m] of world().monsters.monsters) if (m !== boss) world().monsters.monsters.delete(id);
    p.hp = Math.min(p.hp, 20);
    for (let i = 0; i < 9 * SIM_HZ && p.alive; i++) world().step();
    expect(p.alive).toBe(false);
    const cause = notes.find((n) => n.startsWith('Gục vì'))!;
    console.log(`[lượt thử] ${_}: ${cause}`);
    expect(cause).toContain(move as string);
    expect(cause.length).toBeGreaterThan(50);
  });
});

describe('H4 · linh thức', () => {
  const tap = (p: PlayerSession, id: string) => {
    for (let i = 0; i < SENSE.hits; i++) {
      run(SENSE.period - (i ? 0 : 0.3));
      act(p, id);
    }
  };
  it('chỉ mở từ Trúc Cơ, khai được ở hai nơi, độn mạch và lưu qua đăng nhập', async () => {
    const { p, c } = await join('LinhThuc', 15);
    const [a, b] = VEINS;
    put(p, ...(a.at as [number, number]));
    act(p, a.id);
    expect(view(p).run).toBeUndefined();
    p.level = 16;
    act(p, a.id);
    tap(p, a.id);
    expect(p.record.field!.veins).toEqual([a.id]);
    act(p, a.id);
    expect(p.state.x).toBeCloseTo(a.at[0], 0);
    put(p, ...(b.at as [number, number]));
    act(p, b.id);
    tap(p, b.id);
    expect(p.record.field!.veins).toHaveLength(2);
    p.hp = 10;
    p.lastCombatTick = -100000;
    run(1.1);
    expect(p.hp).toBeGreaterThan(10 + p.maxHp * SENSE.heal * 0.9);
    act(p, b.id);
    expect(p.state.x).toBeCloseTo(a.at[0], 0);
    act(p, a.id);
    expect(p.state.x, 'còn hồi').toBeCloseTo(a.at[0], 0);
    c.close();
    await sleep(150);
    await env.join('LinhThuc');
    expect([...world().sessions.values()].find((s) => s.name === 'LinhThuc')!.record.field!.veins).toHaveLength(2);
  });
  it('lỡ nhịp mất linh lực và phải đợi; rớt mạng giữa chừng không bị phạt', async () => {
    const { p, c } = await join('LoNhip', 20);
    const [a] = VEINS;
    put(p, ...(a.at as [number, number]));
    act(p, a.id);
    run(0.5);
    act(p, a.id);
    expect(view(p).run).toBeUndefined();
    expect(p.mp).toBeLessThan(p.maxMp * 0.85);
    act(p, a.id);
    expect(view(p).run).toBeUndefined();
    run(SENSE.pause + 1);
    act(p, a.id);
    run(SENSE.period - 0.3);
    act(p, a.id);
    expect(view(p).run!.step).toBe(1);
    p.lastCombatTick = -100000;
    c.close();
    await sleep(150);
    world().step();
    await env.join('LoNhip');
    const r = [...world().sessions.values()].find((s) => s.name === 'LoNhip')!;
    expect(view(r).run).toBeUndefined();
    act(r, a.id);
    expect(view(r).run!.step).toBe(0);
    expect(r.record.field?.veins ?? []).toEqual([]);
  });
});

describe('H5 · khống chế mở sơ hở', () => {
  it('đồng đội được cộng hai đòn rồi hết, không cộng dồn, đi một mình vẫn phá thế được', async () => {
    const { p } = await join('KhongChe', 24, 'huyen_nham'), { p: q } = await join('PhaThe');
    for (const u of [p, q]) put(u, -234, -133);
    const boss = world().monsters.spawnAt(AID.boss, 12, -234, -135)!;
    boss.hp = boss.maxHp *= 50;
    expect(world().combat.useSkill(p, 'hn_dinh_than', boss.id)).toBeNull();
    expect(boss.statuses.some((s) => s.type === 'stun' || s.type === 'root')).toBe(false);
    expect(boss.opening?.by).toBe(p.id);
    expect(boss.encounter(q, world().tick)).toMatchObject({ open: boss.opening!.until, mine: false });
    expect(world().combat.events.some((e) => e.ev.k === 'open')).toBe(true);
    boss.guard = 0;
    const hit = (u: PlayerSession) => {
      const before = boss.guard;
      world().combat.applyDamage(u, boss, { amount: 1, miss: false, crit: false }, false);
      return boss.guard - before;
    };
    expect(hit(q)).toBe(50);
    boss.guard = 0;
    expect([hit(q), hit(q)]).toEqual([50, 25]);
    boss.guard = 0;
    const until = boss.opening!.until;
    world().combat['expose'](p, boss);
    world().combat['expose'](q, boss);
    expect(boss.opening!.until, 'chưa hết hồi thì không mở lại').toBe(until);
    // Đi một mình: bốn đòn như cũ, sơ hở tự mở chỉ rút ngắn chút ít.
    boss.opening = null;
    boss.guard = 0;
    for (let i = 0; i < 4; i++) hit(p);
    expect(boss.statuses.some((s) => s.name === 'Phá thế')).toBe(true);
  });
});

describe('H6 · thảo theo thời tiết', () => {
  it('khô thì khép lá, ẩm thì hái một lần mỗi đợt, sau thác luôn có, luyện được đan', async () => {
    const { p } = await join('HaiThao', 12);
    const climate = vi.spyOn(world().environment, 'climate', 'get');
    const set = (kind: string, startMs: number) => climate.mockReturnValue({ zoneId: 'world', kind, startMs, endMs: startMs + 1e6, intensity: 0.6 } as never);
    set('clear', 1);
    const at = (id: string) => put(p, ...(fieldNode(id)!.at as [number, number]));
    at('thao_rung_truc');
    act(p, 'thao_rung_truc');
    expect(bag(p, HERB.item)).toBe(0);
    at(ALWAYS_HERB);
    act(p, ALWAYS_HERB);
    act(p, ALWAYS_HERB);
    expect(bag(p, HERB.item)).toBe(1);
    set('rain', 2);
    at('thao_rung_truc');
    act(p, 'thao_rung_truc');
    act(p, 'thao_rung_truc');
    expect(bag(p, HERB.item)).toBe(3);
    set('fog', 3);
    act(p, 'thao_rung_truc');
    expect(bag(p, HERB.item)).toBe(5);
    at('thao_duong_tay');
    act(p, 'thao_rung_truc');
    expect(bag(p, HERB.item), 'đứng xa không hái được').toBe(5);
    addItem(p.record.bag, 'mat_moc_dich', 2);
    p.record.gold = 100;
    put(p, -5, 16);
    world()['handleMessage'](p, { t: 'craft', npc: 'thanh_y', recipe: 'dan_vu_lo', n: 1 });
    expect(bag(p, 'dan_vu_lo')).toBe(2);
    expect(bag(p, HERB.item)).toBe(3);
  });
});

describe('H7 · hộ tống dược xa', () => {
  async function crew() {
    const a = await join('TienPhong'), b = await join('HoVe');
    for (const { p } of [a, b]) {
      p.guild = 7;
      put(p, -44, 1);
    }
    world().expeditions.action(a.p, 'escort');
    world().expeditions.action(b.p, 'escort');
    expect(world().escort.busy(a.p) && world().escort.busy(b.p)).toBe(true);
    return { a, b };
  }
  const kill = (p: PlayerSession) => {
    for (const m of [...world().monsters.monsters.values()]) world().combat.applyDamage(p, m, { amount: 1e6, miss: false, crit: false }, false);
  };

  it('ba vai đều được ghi công, rớt mạng vào lại vẫn trong đoàn, thưởng đúng một lần', async () => {
    const { a, b } = await crew();
    let guard = b.p;
    const gold = [a.p.record.gold, b.p.record.gold];
    let dropped = false;
    for (let t = 0; t < 200 * SIM_HZ && world().escort.busy(a.p); t++) {
      const v = world().escort.view(a.p)!;
      if (!v.lamps[v.next]) {
        put(a.p, ...(ESCORT.route[v.next] as [number, number]));
        act(a.p, 'escort_scout');
      }
      put(guard, v.at[0] + 2, v.at[1]);
      if (v.wolves && !dropped) {
        dropped = true;
        guard.lastCombatTick = -100000;
        b.c.close();
        await sleep(150);
        expect(world().escort.view(a.p)!.crew.find((m) => m.name === 'HoVe')!.here).toBe(false);
        await env.join('HoVe');
        guard = [...world().sessions.values()].find((s) => s.name === 'HoVe')!;
        guard.level = 24;
        guard.guild = 7;
        guard.refreshStats(true);
        expect(world().escort.busy(guard)).toBe(true);
        // Vào lại thì thành tựu cấp được đối chiếu và phát vàng riêng, nên đo từ đây.
        gold[1] = guard.record.gold;
        world().step();
      }
      if (v.wolves) kill(guard);
      if (v.broken) act(guard, 'escort_rescue');
      for (const u of [a.p, guard]) u.hp = u.maxHp;
      if (v.next === 4) {
        const of = (name: string) => v.crew.find((m) => m.name === name)!;
        expect(of('TienPhong')).toMatchObject({ scout: 4 - (v.lamps[4] ? 0 : 1), guard: 0, rescue: 0 });
        expect(of('HoVe')).toMatchObject({ scout: 0, rescue: 1 });
        expect(of('HoVe').guard).toBeGreaterThanOrEqual(2);
      }
      world().step();
    }
    expect(world().escort.busy(guard)).toBe(false);
    expect(a.p.record.travel!.won).toContain('escort');
    expect(guard.record.travel!.won).toContain('escort');
    expect([a.p.record.gold - gold[0], guard.record.gold - gold[1]]).toEqual([100, 100]);
    expect(world().monsters.monsters.size).toBe(0);
    world().expeditions.award(a.p, 'escort');
    world().escort['finish']({ crew: new Map([[a.p.record.id, { name: '', scout: 1, guard: 0, rescue: 0 }]]), wolves: new Set(), x: a.p.state.x, z: a.p.state.z } as never, 'Thắng');
    expect(a.p.record.gold - gold[0]).toBe(100);
  });

  it('bỏ mặc sói thì vỡ xe, không ai được thưởng; người ngoài bang không vào được', async () => {
    const { a, b } = await crew();
    const { p: o } = await join('KhachLa');
    put(o, -44, 1);
    world().expeditions.action(o, 'escort');
    expect(world().escort.busy(o)).toBe(false);
    for (let t = 0; t < 120 * SIM_HZ && world().escort.busy(a.p); t++) {
      const v = world().escort.view(a.p)!;
      if (!v.lamps[v.next]) {
        put(a.p, ...(ESCORT.route[v.next] as [number, number]));
        act(a.p, 'escort_scout');
      }
      put(b.p, v.at[0] + 3, v.at[1]);
      for (const u of [a.p, b.p]) u.hp = u.maxHp;
      world().step();
    }
    expect(world().escort.busy(a.p)).toBe(false);
    expect(a.p.record.travel?.won ?? []).not.toContain('escort');
    expect(world().monsters.monsters.size).toBe(0);
  });
});
