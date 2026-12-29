import { afterEach, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../shared/data/achievements';
import { ITEM_TIERS } from '../shared/data/items';
import { MAX_LEVEL } from '../shared/progression';
import { countItem } from '../shared/inventory';
import { startTestServer, type TestClient, type TestEnv } from './helpers';

let env: TestEnv | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const reply = async (c: TestClient, cmd: string, re: RegExp) => {
  c.inbox = c.inbox.filter((m) => m.t !== 'sys');
  c.send({ t: 'dev', cmd });
  return (await c.waitFor('sys', (m) => re.test(m.text))).text;
};
const session = (name: string) => [...env!.server.world.sessions.values()].find((s) => s.name === name)!;

it('unlock mở thú cưỡi, linh thú, danh hiệu, trang bị; giữ đồ đang mặc; gọi lại không nhân đôi; còn sau khi vào lại', async () => {
  env = await startTestServer({ spawnMonsters: false });
  const { c } = await env.join('Mở Khóa', 'u_minh');
  const s = session('Mở Khóa');
  s.record.eq = { weapon: 'w_u_minh_3' };
  s.record.enh = { weapon: 10 };
  await reply(c, 'unlock', /Đã mở mọi/);
  const again = structuredClone(s.record);
  await reply(c, 'unlock', /Đã mở mọi/);
  expect(s.record).toEqual(again);
  expect(s.level).toBe(MAX_LEVEL);
  expect(s.record.mounts).toEqual(['van_ma', 'ngoc_loc', 'tu_lan']);
  expect(s.record.pets!.map((p) => [p.id, p.level])).toEqual([['tuyet_tho', MAX_LEVEL], ['linh_ho', MAX_LEVEL], ['thanh_dieu', MAX_LEVEL]]);
  expect(s.pet?.id).toBe('tuyet_tho');
  expect(s.record.achievements!.earned).toHaveLength(ACHIEVEMENTS.length);
  expect(s.record.eq.weapon).toBe('w_u_minh_3');
  expect(s.record.enh.weapon).toBe(10);
  expect(countItem(s.record.bag, `w_u_minh_${ITEM_TIERS}`)).toBe(1);

  c.send({ t: 'mount', id: 'tu_lan' });
  await c.snap((m) => m.companions?.[s.id]?.mount === 'tu_lan');
  c.close();
  const end = Date.now() + 3000;
  while (session('Mở Khóa') && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
  await env.join('Mở Khóa');
  const back = session('Mở Khóa').record;
  expect(back.mounts).toHaveLength(3);
  expect(back.pets).toHaveLength(3);
  expect(back.achievements!.earned).toHaveLength(ACHIEVEMENTS.length);
});

it('unlock khi túi đầy báo món còn thiếu và không làm mất đồ', async () => {
  env = await startTestServer({ spawnMonsters: false });
  const { c } = await env.join('Túi Chật');
  const s = session('Túi Chật');
  for (let i = 0; i < 30; i++) s.record.bag[i] = { id: 'head_1', n: 1 };
  expect(await reply(c, 'unlock', /Đã mở mọi/)).toMatch(/Túi đầy, còn thiếu/);
  expect(countItem(s.record.bag, 'head_1')).toBe(30);
});

it('journey done mở pháp bảo, reset làm lại; người thường không dùng được', async () => {
  env = await startTestServer({ spawnMonsters: false });
  const { c } = await env.join('Kể Chuyện');
  const s = session('Kể Chuyện');
  await reply(c, 'journey done', /Đã xong/);
  c.send({ t: 'journey', stage: 'done', action: 'storm' });
  await c.snap((m) => m.me.journey?.relic === 'storm');
  await reply(c, 'journey reset', /từ đầu/);
  expect(s.record.journey).toEqual({ stage: 'alarm' });
  s.admin = false;
  await reply(c, 'unlock', /quản trị/);
  expect(s.record.mounts ?? []).toHaveLength(0);
});
