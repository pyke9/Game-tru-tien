import { afterEach, expect, it } from 'vitest';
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

it('lệnh dev boss mở boss hợp cấp ngoài lịch, không mở trùng, từ chối id sai; spawn vẫn chặn boss', async () => {
  env = await startTestServer({ spawnMonsters: false });
  const { c } = await env.join('Gọi Boss');
  const bosses = env.server.world.bosses.active;
  await reply(c, 'level 60', /cấp 60/);
  expect(await reply(c, 'boss', /Tới gần/)).toMatch(/Trấn Thiên Cự Linh cấp 60 đã mở.*tp -349 -78/);
  const monster = bosses.get('tran_thien')!.monster;
  expect(await reply(c, 'boss tran_thien', /Tới gần/)).toMatch(/đang có mặt/);
  expect(bosses.get('tran_thien')!.monster).toBe(monster);
  await reply(c, 'boss khong_co', /Cú pháp: boss/);
  await reply(c, 'spawn bach_nha 15', /chỉ xuất hiện theo lịch/);
  expect([...bosses.keys()]).toEqual(['tran_thien']);
});

it('lệnh dev boss cần quyền quản trị', async () => {
  env = await startTestServer({ spawnMonsters: false, adminAll: false });
  await env.join('Chủ Server');
  const { c } = await env.join('Người Thường');
  await reply(c, 'boss', /quản trị/);
  expect(env.server.world.bosses.active.size).toBe(0);
});
