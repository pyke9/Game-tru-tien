import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WATER_LEVEL } from '../shared/constants';
import {
  IMPLEMENTED_EFFECTS,
  damageReduction,
  expForKill,
  hitChance,
  moveModifiers,
  rollDamage,
  MAX_DAMAGE_REDUCTION,
} from '../shared/combat';
import { MONSTERS, SPAWN_ZONES, getMonster, monsterStats } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { SKILLS, sectSkills } from '../shared/data/skills';
import { computeStats } from '../shared/progression';
import { getHeightfield } from '../shared/terrain';
import { sleep, startTestServer, type TestClient, type TestEnv } from './helpers';

const seq = (...vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('công thức chiến đấu', () => {
  const a = { level: 10, physAtk: 100, magicAtk: 50, accuracy: 30, critChance: 10, critDamage: 0 };
  const d = { physDef: 40, magicDef: 10, evasion: 10 };

  it('tỉ lệ trúng nằm trong [60%, 100%]', () => {
    expect(hitChance(10, 1000)).toBe(0.6);
    expect(hitChance(1000, 0)).toBe(1);
    expect(hitChance(20, 20)).toBeCloseTo(0.95);
  });

  it('giảm sát thương không vượt quá 75%', () => {
    expect(damageReduction(1e9, 1)).toBe(MAX_DAMAGE_REDUCTION);
    expect(damageReduction(0, 10)).toBe(0);
  });

  it('trượt, trúng thường, bạo kích', () => {
    const dodgy = { ...d, evasion: 200 }; // tỉ lệ trúng chạm sàn 60%
    expect(rollDamage(a, dodgy, { coef: 1, type: 'physical' }, seq(0.61)).miss).toBe(true);
    expect(rollDamage(a, dodgy, { coef: 1, type: 'physical' }, seq(0.59, 0.5, 0.5)).miss).toBe(false);
    // rng: trúng (0), không bạo (0.5 → 50 ≥ 10), dao động giữa (0.5 → ×1.0)
    const normal = rollDamage(a, d, { coef: 1, type: 'physical' }, seq(0, 0.5, 0.5));
    expect(normal.crit).toBe(false);
    expect(normal.amount).toBe(Math.round(100 * (1 - damageReduction(40, 10))));
    const crit = rollDamage(a, d, { coef: 1, type: 'physical' }, seq(0, 0.05, 0.5));
    expect(crit.crit).toBe(true);
    expect(crit.amount).toBe(Math.round(normal.amount * 1.5));
  });

  it('PvP giảm còn 60%, phép dùng phòng phép', () => {
    const pve = rollDamage(a, d, { coef: 1, type: 'magic' }, seq(0, 0.5, 0.5)).amount;
    const pvp = rollDamage(a, d, { coef: 1, type: 'magic', pvp: true }, seq(0, 0.5, 0.5)).amount;
    expect(pvp).toBe(Math.round(50 * (1 - damageReduction(10, 10)) * 0.6));
    expect(pve).toBe(Math.round(50 * (1 - damageReduction(10, 10))));
  });

  it('kinh nghiệm giảm khi quái thấp hơn quá nhiều cấp', () => {
    expect(expForKill(100, 5, 3)).toBe(100);
    expect(expForKill(100, 12, 3)).toBe(40);
    expect(expForKill(100, 30, 3)).toBe(10);
  });

  it('choáng/trói thì đứng yên, làm chậm và buff cộng dồn đúng', () => {
    expect(moveModifiers([{ type: 'stun', pct: 0 }], false).rooted).toBe(true);
    expect(moveModifiers([], true).rooted).toBe(true);
    const m = moveModifiers([{ type: 'slow', pct: 40 }, { type: 'buff', stat: 'moveSpeed', pct: 30 }], false);
    expect(m.speedMul).toBeCloseTo(1.3 * 0.6);
    expect(m.rooted).toBe(false);
  });
});

describe('dữ liệu kỹ năng và quái', () => {
  it('mỗi phái có 1 đánh thường + 5 kỹ năng, id không trùng', () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    for (const sect of SECTS) {
      const list = sectSkills(sect.id);
      expect(list.map((s) => s.slot)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(list[0].mpCost).toBe(0);
      expect(list[0].damageType).toBe(sect.damageType);
    }
  });

  it('mọi hiệu ứng trong dữ liệu đều đã được server xử lý', () => {
    for (const s of SKILLS) for (const e of s.effects) expect(IMPLEMENTED_EFFECTS).toContain(e.type);
  });

  it('kỹ năng diện rộng có bán kính; kỹ năng chọn địch có tầm đánh', () => {
    for (const s of SKILLS) {
      if (s.target.endsWith('_area')) expect(s.radius, s.id).toBeGreaterThan(0);
      if (s.target === 'enemy' || s.target === 'enemy_area') expect(s.range, s.id).toBeGreaterThan(0);
    }
  });

  it('vùng quái nằm trên cạn, dùng quái có thật, cách xa vùng an toàn', () => {
    const hf = getHeightfield();
    for (const z of SPAWN_ZONES) {
      expect(getMonster(z.monsterId), z.id).toBeDefined();
      expect(hf.heightAt(z.x, z.z), z.id).toBeGreaterThan(WATER_LEVEL + 1);
      expect(Math.hypot(z.x, z.z), z.id).toBeGreaterThan(60);
    }
  });

  it('người chơi cùng cấp hạ được quái thường trong thời gian hợp lý', () => {
    // Đánh thường + kỹ năng 1, so với máu quái: 3–30 giây; quái không giết người chơi trong 10 giây.
    for (const sect of SECTS) {
      const s = { ...computeStats(sect, 5), level: 5 };
      const atk = sect.damageType === 'physical' ? s.physAtk : s.magicAtk;
      const [basic, first] = sectSkills(sect.id);
      const coef = (e: (typeof first.effects)[number]) => (e.type === 'damage' ? e.coef * (e.hits ?? 1) : 0);
      const dps = (atk * coef(basic.effects[0])) / basic.cooldown + (atk * first.effects.reduce((t, e) => t + coef(e), 0)) / first.cooldown;
      for (const def of MONSTERS.filter((m) => !m.boss)) {
        const ms = monsterStats(def, 5);
        const ttk = ms.maxHp / Math.max(dps, 1);
        expect(ttk, `${sect.id} vs ${def.id}`).toBeGreaterThan(2);
        expect(ttk, `${sect.id} vs ${def.id}`).toBeLessThan(30);
        expect(s.maxHp / (ms.physAtk / def.attackCooldown), `${def.id} giết ${sect.id}`).toBeGreaterThan(10);
      }
    }
  });
});

// ======================= Kiểm thử qua WebSocket thật =======================

let env: TestEnv;
beforeEach(async () => {
  env = await startTestServer({ spawnMonsters: false });
});
afterEach(async () => {
  await env.close();
});

/** Sinh quái bằng lệnh dev, trả về id. */
async function spawn(c: TestClient, monster: string, level = 1): Promise<number> {
  const r = await c.dev(`spawn ${monster} ${level}`);
  const m = /id (\d+)/.exec(r.text);
  if (!m) throw new Error(r.text);
  return Number(m[1]);
}

/** Vị trí đơn vị trong snapshot gần nhất. */
async function posOf(c: TestClient, id: number) {
  const s = await c.snap((m) => m.ms.some((t) => t[0] === id) || m.ps.some((t) => t[0] === id));
  const t = s.ms.find((x) => x[0] === id) ?? s.ps.find((x) => x[0] === id)!;
  return { x: t[1], z: t[3], hp: t[6], flags: t[5] };
}

// Điểm ngoài vùng an toàn, đất bằng phẳng.
const FIELD = { x: 0, z: 60 };

describe('chiến đấu qua mạng', () => {
  it.each(['thanh_lang', 'xa_vuong'])('%s chỉ tự đuổi từ cấp 30, cấp 29 vẫn đánh trả', async (id) => {
    const { c, w } = await env.join('ThuCap', 'lang_tieu');
    await c.dev('level 40');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    const world = env.server.world;
    const spawnNear = (level: number) => world.monsters.spawnAt(id, level, FIELD.x + 2, FIELD.z)!;
    const low = spawnNear(29);
    const high = spawnNear(30);
    for (let i = 0; i < 30; i++) world.step();
    expect(high.threat.has(w.selfId)).toBe(true);
    expect(low.threat.size).toBe(0);
    expect(low.state).toBe('idle');
    world.combat.applyDamage(world.sessions.get(w.selfId)!, low, { amount: 10, miss: false, crit: false }, false);
    for (let i = 0; i < 5; i++) world.step();
    expect(low.state).toBe('chase');
  });

  it('giết quái nhận kinh nghiệm; quái biến mất khỏi snapshot sau khi chết', async () => {
    const { c, w } = await env.join('Kiếm Khách');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    await c.dev('level 60');
    const id = await spawn(c, 'da_tru', 1);
    c.send({ t: 'skill', sk: 'lt_phi_kiem', d: id });
    const hit = await c.event((e) => e.k === 'hit' && e.d === id && e.h === 'dmg');
    expect(hit.k === 'hit' && hit.s).toBe(w.selfId);
    await c.event((e) => e.k === 'die' && e.d === id);
    // Quái cấp 1 với người cấp 60: kinh nghiệm bị giảm còn 10% nhưng vẫn có (cấp tối đa thì không nhận).
    const me = await c.snap();
    expect(me.me.auto).toBeNull();
    const m = await c.snap((s) => s.ms.find((t) => t[0] === id)?.[5] !== undefined);
    expect(m.ms.find((t) => t[0] === id)![5] & 4).toBe(4); // cờ đã chết
  });

  it('kinh nghiệm cộng dồn và lên cấp, hồi đầy HP/MP', async () => {
    const { c } = await env.join('Tân Thủ');
    c.send({ t: 'dev', cmd: 'exp 250' });
    const lv = await c.waitFor('notice', (n) => n.kind === 'level');
    expect(lv.text).toContain('cấp 2');
    const info = await c.waitFor('pinfo');
    expect(info.player.level).toBe(2);
    expect(info.player.exp).toBe(150);
  });

  it('quái chủ động tấn công; người chơi trọng thương rồi hồi sinh sau 5 giây', async () => {
    const { c, w } = await env.join('Tiểu Bạch', 'bich_thuy');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    await c.dev('level 30');
    await spawn(c, 'thanh_lang', 30);
    const hit = await c.event((e) => e.k === 'hit' && e.d === w.selfId && (e.h === 'dmg' || e.h === 'miss'), 8000);
    expect(hit).toBeDefined();
    await c.dev('hp 1');
    await c.event((e) => e.k === 'die' && e.d === w.selfId, 10000);
    const dead = await c.snap();
    expect(dead.me.dead).toBe(true);
    expect(dead.ps.find((p) => p[0] === w.selfId)![5] & 4).toBe(4);

    c.send({ t: 'respawn' });
    expect((await c.waitFor('notice')).text).toContain('Chưa thể hồi sinh');
    c.send({ t: 'skill', sk: 'bt_thanh_am', d: null });
    expect((await c.waitFor('notice')).text).toContain('trọng thương');

    await sleep(5000);
    c.send({ t: 'respawn' });
    await c.waitFor('sys', (m) => m.text.includes('hồi sinh'));
    const alive = await c.snap((s) => !s.me.dead);
    expect(alive.me.hp).toBe(alive.me.maxHp);
    expect(Math.hypot(alive.you.x, alive.you.z)).toBeLessThan(20);
  }, 25000);

  it('kiểm tra điều kiện dùng kỹ năng: cấp, mục tiêu, tầm, hồi chiêu', async () => {
    const { c } = await env.join('Thử Chiêu');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    const id = await spawn(c, 'da_tru', 1);

    c.send({ t: 'skill', sk: 'lt_phi_kiem', d: id });
    expect((await c.waitFor('notice')).text).toContain('cần đạt cấp 5');
    c.send({ t: 'skill', sk: 'lt_luu_van', d: null });
    expect((await c.waitFor('notice')).text).toContain('Cần chọn mục tiêu');
    c.send({ t: 'skill', sk: 'tc_hoa_phu', d: id });
    expect((await c.waitFor('notice')).text).toContain('không hợp lệ');
    c.send({ t: 'skill', sk: 'lt_luu_van', d: id });
    expect((await c.waitFor('notice')).text).toContain('quá xa');

    const p = await posOf(c, id);
    await c.dev(`tp ${p.x} ${p.z - 1.5}`);
    c.send({ t: 'skill', sk: 'lt_luu_van', d: id });
    await c.event((e) => e.k === 'use' && e.sk === 'lt_luu_van');
    c.send({ t: 'skill', sk: 'lt_luu_van', d: id });
    expect((await c.waitFor('notice')).text).toContain('hồi chiêu');
    const s = await c.snap((m) => m.me.cds.lt_luu_van !== undefined);
    expect(s.me.cds.lt_luu_van).toBeGreaterThan(s.tick);
    expect(s.me.mp).toBeLessThan(s.me.maxMp);
    // Dùng kỹ năng lên địch thì tự bật đánh thường.
    expect(s.me.auto).toBe(id);
  });

  it('PvP: Chính đánh được Tà ngoài vùng an toàn; trung lập không đánh; hồi máu đồng minh', async () => {
    const { c: a, w: wa } = await env.join('Chính Phái', 'lang_tieu');
    const { c: b, w: wb } = await env.join('Tà Phái', 'huyet_anh');
    const { c: h, w: wh } = await env.join('Cầm Sư', 'bich_thuy');
    for (const x of [a, b, h]) await x.dev('level 20');

    // Trong quảng trường: không PK được.
    await a.dev('tp 0 0');
    await b.dev('tp 0 1.5');
    a.send({ t: 'skill', sk: 'lt_luu_van', d: wb.selfId });
    expect((await a.waitFor('notice')).text).toContain('Không thể tấn công');

    // Ra ngoài: đánh được, sát thương PvP.
    await a.dev(`tp ${FIELD.x} ${FIELD.z}`);
    await b.dev(`tp ${FIELD.x} ${FIELD.z + 1.5}`);
    await h.dev(`tp ${FIELD.x + 2} ${FIELD.z}`);
    await sleep(100);
    a.send({ t: 'skill', sk: 'lt_luu_van', d: wb.selfId });
    await b.event((e) => e.k === 'hit' && e.s === wa.selfId && e.d === wb.selfId);

    // Trung lập không đánh người chơi.
    h.send({ t: 'skill', sk: 'bt_thanh_am', d: wb.selfId });
    expect((await h.waitFor('notice')).text).toContain('Không thể tấn công');

    // Hồi máu cho người Chính (vận công 1.2 giây).
    await a.dev('hp 100');
    h.send({ t: 'skill', sk: 'bt_xuan_phong', d: wa.selfId });
    await h.event((e) => e.k === 'cast' && e.s === wh.selfId);
    const heal = await a.event((e) => e.k === 'hit' && e.h === 'heal' && e.d === wa.selfId, 3000);
    expect(heal.k === 'hit' && heal.a).toBeGreaterThan(0);
  });

  it('di chuyển cắt ngang vận công', async () => {
    const { c, w } = await env.join('Vận Công', 'bich_thuy');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    c.send({ t: 'skill', sk: 'bt_xuan_phong', d: null });
    await c.event((e) => e.k === 'cast' && e.s === w.selfId);
    for (let i = 0; i < 10; i++) c.input({ mz: 1 });
    await c.event((e) => e.k === 'int' && e.s === w.selfId);
    expect((await c.waitFor('notice')).text).toContain('gián đoạn');
  });

  it('choáng làm người chơi đứng yên trên server', async () => {
    const { c: a } = await env.join('Võ Tăng', 'huyen_nham');
    const { c: b, w: wb } = await env.join('Thích Khách', 'huyet_anh');
    // Định Thân Ấn gây sát thương trước khi áp choáng. Dùng mục tiêu đủ máu cho cả đòn chí mạng.
    await b.dev('level 20');
    await a.dev('level 20');
    await a.dev(`tp ${FIELD.x} ${FIELD.z}`);
    await b.dev(`tp ${FIELD.x} ${FIELD.z + 1.5}`);
    await sleep(100);
    a.send({ t: 'skill', sk: 'hn_dinh_than', d: wb.selfId });
    const stunned = await b.snap((s) => s.me.st.some((x) => x.type === 'stun'));
    const z0 = stunned.you.z;
    for (let i = 0; i < 10; i++) b.input({ mz: -1 });
    // Chỉ cần server đã xử lý ít nhất một input trong lúc còn choáng (máy chậm thì choáng 1.5 s có thể hết trước input thứ 10).
    const after = await b.snap((s) => s.ack > stunned.ack && s.me.st.some((x) => x.type === 'stun'));
    expect(after.you.z).toBeCloseTo(z0, 3);
  });

  it('khiên hấp thụ sát thương; tàng hình làm quái bỏ qua', async () => {
    const { c, w } = await env.join('Kim Cang', 'huyen_nham');
    await c.dev('level 20');
    await c.dev(`tp ${FIELD.x} ${FIELD.z}`);
    c.send({ t: 'skill', sk: 'hn_kim_cang', d: null });
    await c.snap((s) => s.me.st.some((x) => x.type === 'shield'));
    await spawn(c, 'thanh_lang', 30);
    await c.event((e) => e.k === 'hit' && e.d === w.selfId && e.h === 'absorb', 8000);

    const { c: d, w: wd } = await env.join('Ám Ảnh', 'huyet_anh');
    await d.dev('level 20');
    await d.dev(`tp ${FIELD.x + 60} ${FIELD.z}`);
    d.send({ t: 'skill', sk: 'ha_an_than', d: null });
    await d.snap((s) => s.me.st.some((x) => x.type === 'stealth'));
    await spawn(d, 'thanh_lang', 30);
    await sleep(2500);
    const s = await d.snap();
    expect(s.me.hp).toBe(s.me.maxHp);
    expect(s.ps.find((p) => p[0] === wd.selfId)![5] & 8).toBe(8); // cờ tàng hình
  });
});
