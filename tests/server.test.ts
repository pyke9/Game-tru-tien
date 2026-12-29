import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sleep, startTestServer, TestClient, type TestEnv } from './helpers';

let env: TestEnv;

beforeEach(async () => {
  env = await startTestServer();
});

afterEach(async () => {
  await env.close();
});

describe('server', () => {
  it('tạo nhân vật mới và vào thế giới', async () => {
    const { w } = await env.join('Tiểu Phong');
    expect(w.isNew).toBe(true);
    expect(w.character).toMatchObject({ name: 'Tiểu Phong', sectId: 'lang_tieu', level: 1 });
    expect(w.state.grounded).toBe(true);
  });

  it('từ chối tên sai, môn phái sai, phiên bản sai và đăng nhập trùng', async () => {
    const bad = await env.connect('!');
    expect((await bad.waitFor('lobby_error')).code).toBe('bad_name');
    const badSect = await env.connect('Ai Đó', 'khong_co');
    expect((await badSect.waitFor('lobby_error')).code).toBe('bad_sect');
    const oldClient = new TestClient(env.server.port);
    await oldClient.open();
    oldClient.send({ t: 'auth', v: 999, mode: 'login', user: 'ai_do', pass: 'x' });
    expect((await oldClient.waitFor('error')).code).toBe('version');
    oldClient.close();
    await env.join('Trùng Tên');
    const b = await env.connect('trùng tên');
    expect((await b.waitFor('lobby_error')).code).toBe('online');
  });

  it('server tính vị trí từ input và người chơi khác nhìn thấy', async () => {
    const { c: a, w: wa } = await env.join('Người A');
    const { c: b, w: wb } = await env.join('Người B', 'u_minh');
    expect(wb.roster.map((p) => p.name)).toContain('Người A');
    expect((await a.waitFor('pjoin')).player.name).toBe('Người B');

    // Điểm sinh ngẫu nhiên quanh quảng trường đôi khi làm đường đi chạm tường công trình
    // (đi thiếu quãng đường), nên dịch tới chỗ trống trước khi đo.
    await a.dev('tp 30 30');
    const start = await a.snap((m) => Math.abs(m.you.x - 30) < 0.01 && Math.abs(m.you.z - 30) < 0.01);

    // Gửi theo nhịp tick (server chỉ giữ 4 input chờ; gửi dồn lúc máy bận sẽ bị bỏ bớt và đi thiếu quãng đường).
    for (let i = 0; i < 30; i++) {
      a.input({ mz: 1 });
      await sleep(34);
    }
    const snap = await a.waitFor('snap', (m) => m.ack === 29, 5000);
    expect(start.you.z - snap.you.z).toBeCloseTo(6, 0);

    await sleep(200);
    const aRow = b.latestSnap()!.ps.find((p) => p[0] === wa.selfId)!;
    expect(aRow[3]).toBeCloseTo(snap.you.z, 1);

    a.close();
    expect((await b.waitFor('pleave')).name).toBe('Người A');
  });

  it('giới hạn tốc độ xử lý input: gửi dồn không chạy nhanh hơn', async () => {
    const { c: a, w } = await env.join('Tốc Độ');
    for (let i = 0; i < 30; i++) a.input({ mz: 1 });
    await sleep(200);
    const snap = a.latestSnap()!;
    expect(snap.ack).toBeLessThan(29);
    expect(w.state.z - snap.you.z).toBeLessThan(3);
  });

  it('ngự kiếm cần cấp 20; lệnh dev đổi cấp và lưu lại', async () => {
    const { c: a } = await env.join('Kiếm Tiên');
    for (let i = 0; i < 10; i++) a.input({ up: true, fly: true });
    expect((await a.waitFor('snap', (m) => m.ack === 9)).you.flying).toBe(false);

    await a.dev('level 20');
    for (let i = 0; i < 10; i++) a.input({ up: true, fly: true });
    expect((await a.waitFor('snap', (m) => m.ack === 19)).you.flying).toBe(true);

    a.close();
    await sleep(200);
    const { w } = await env.join('Kiếm Tiên');
    expect(w.isNew).toBe(false);
    expect(w.character.level).toBe(20);
  });

  it('bỏ qua tin nhắn rác mà không sập', async () => {
    const { c: a } = await env.join('Chống Rác');
    a.ws.send('không phải json');
    a.ws.send('null');
    a.send({ t: 'input', seq: 'x', mx: 'y' });
    a.send({ t: 'input', seq: 1, mx: 999, mz: 0, camYaw: 0 });
    a.send({ t: 'skill', sk: 42, d: 'x' });
    a.send({ t: 'skill', sk: 'khong_co', d: null });
    a.send({ t: 'auto', d: 99999999 });
    a.send({ t: 'khong_ton_tai' });
    a.send({ t: 'ping', c: 123 });
    expect((await a.waitFor('pong')).c).toBe(123);
  });

  it('sinh quái theo vùng và gửi quái ở gần trong snapshot', async () => {
    const { c: a } = await env.join('Thám Hiểm');
    expect(env.server.world.monsters.monsters.size).toBeGreaterThan(30);
    // Quảng trường cách vùng quái gần nhất ~90 m: nằm trong bán kính gửi 200 m.
    const snap = await a.snap();
    expect(snap.ms.length).toBeGreaterThan(0);
    await a.dev('tp 480 -480');
    const far = await a.snap((m) => m.you.x > 400);
    expect(far.ms.length).toBe(0);
  });
});
