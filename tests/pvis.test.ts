import { afterEach, describe, expect, it } from 'vitest';
import { characterStats } from '../shared/inventory';
import { getSect } from '../shared/data/sects';
import { visOf } from '../shared/data/visuals';
import { startTestServer, sleep, type TestEnv } from './helpers';

/** Task 5.8: hình trang bị gửi qua `pvis` (Yêu cầu 2.3, 2.10, 3.1). */

describe('visOf', () => {
  it('trả id hình từng ô, nhẫn epic và cấp cường hóa vũ khí', () => {
    expect(visOf({}, {})).toEqual({ w: null, h: null, b: null, f: null, ring: 0, e: 0, dao: null });
    const v = visOf(
      { weapon: 'w_lang_tieu_2', head: 'head_moc_linh', body: 'body_1', feet: 'feet_3', ring: 'ring_lang_vuong' },
      { weapon: 7, body: 3 },
      'lang_tieu',
    );
    expect(v).toEqual({ w: 'w_lang_tieu_t2', h: 'h_moc_linh', b: 'b_t1', f: 'f_t3', ring: 1, e: 7, dao: null });
    // Nhẫn thường không sáng; cấp cường hóa chỉ tính khi có vũ khí.
    expect(visOf({ ring: 'ring_1' }, { weapon: 4 })).toMatchObject({ ring: 0, e: 0 });
  });

  it('hình không đổi chỉ số (2.10)', () => {
    const sect = getSect('lang_tieu')!;
    const eq = { body: 'body_1' };
    const before = characterStats(sect, 5, eq, {});
    visOf(eq, {});
    expect(characterStats(sect, 5, eq, {})).toEqual(before);
  });
});

describe('pvis qua WebSocket', () => {
  let env: TestEnv | null = null;
  afterEach(async () => {
    await env?.close();
    env = null;
  });

  it('mặc đồ → người ở gần nhận pvis, người ở xa không nhận', async () => {
    env = await startTestServer({ spawnMonsters: false });
    const { c: a } = await env.join('Gan Mot');
    const { c: b, w: wb } = await env.join('Mac Do');
    const { c: far } = await env.join('O Xa');
    const bid = wb.selfId;

    // Vào AOI: A nhận pvis của B trước snapshot có B; B nhận pvis của chính mình.
    await a.waitFor('pvis', (m) => m.id === bid);
    await b.waitFor('pvis', (m) => m.id === bid);

    await far.dev('tp 420 420');
    await far.snap((m) => !m.ps.some((p) => p[0] === bid));
    await a.snap();
    a.inbox = a.inbox.filter((m) => m.t !== 'pvis');
    far.inbox = far.inbox.filter((m) => m.t !== 'pvis');

    await b.dev('item body_1 1');
    const inv = await b.waitFor('inv', (m) => m.bag.some((s) => s?.id === 'body_1'));
    b.send({ t: 'equip', slot: inv.bag.findIndex((s) => s?.id === 'body_1') });

    const got = await a.waitFor('pvis', (m) => m.id === bid && m.v.b === 'b_t1');
    expect(got.v.dao).toBeNull();
    expect((await b.waitFor('pvis', (m) => m.id === bid)).v.b).toBe('b_t1');

    b.send({ t: 'unequip', eq: 'body' });
    expect((await a.waitFor('pvis', (m) => m.id === bid && m.v.b === null)).v.b).toBeNull();

    await sleep(200);
    expect(far.inbox.some((m) => m.t === 'pvis' && m.id === bid)).toBe(false);

    // Người ở xa quay lại gần: nhận pvis của B (đúng hình hiện tại) trước snapshot đầu tiên có B.
    const bs = (await b.snap()).you;
    await far.dev(`tp ${Math.round(bs.x)} ${Math.round(bs.z)}`);
    const end = Date.now() + 5000;
    let snapIdx = -1;
    while (snapIdx < 0 && Date.now() < end) {
      snapIdx = far.inbox.findIndex((m) => m.t === 'snap' && m.ps.some((p) => p[0] === bid));
      if (snapIdx < 0) await sleep(10);
    }
    expect(snapIdx).toBeGreaterThan(0);
    const visIdx = far.inbox.findIndex((m) => m.t === 'pvis' && m.id === bid);
    expect(visIdx).toBeGreaterThanOrEqual(0);
    expect(visIdx).toBeLessThan(snapIdx);
    const seen = far.inbox[visIdx];
    expect(seen.t === 'pvis' && seen.v.b).toBeNull();
  });
});
