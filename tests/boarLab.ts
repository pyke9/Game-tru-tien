import { startTestServer, testAp, TEST_PASS } from './helpers';

// Bản thử một người, tài khoản chỉ tồn tại trong thư mục tạm của phiên này.
const env = await startTestServer({ spawnMonsters: false });
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await env.close();
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
try {
  const entries: { user: string; id: number; level: number; sect: string }[] = [];
  for (const sect of ['lang_tieu', 'thien_co']) {
    for (const level of [1, 5, 12]) {
      const user = 'lab_' + sect;
      const { c } = await env.login(user, level === 1 ? 'register' : 'login');
      const name = 'ThuNghiem' + entries.length;
      c.send({ t: 'char_create', name, sectId: sect, ap: testAp(sect) });
      const { id } = (await c.waitFor('chars')).chars.find(ch => ch.name === name)!;
      entries.push({ user, id, level, sect });
      c.send({ t: 'play', id });
      const w = await c.waitFor('welcome');
      await c.dev('level ' + level);
      await c.dev('tp -74 60.51');
      const p = env.server.world.sessions.get(w.selfId)!;
      if (p.level !== level || Math.abs(p.state.x + 74) > 0.1) throw Error('Không đặt được nhân vật thử');
      c.close();
      console.log(user, name, 'cấp', level);
    }
  }
  const boar = env.server.world.monsters.spawnAt('da_tru', 3, -69, 60.51)!;
  boar.nextWanderTick = Infinity;
  console.log('Mật khẩu thử', TEST_PASS);
  console.log('Thêm vào URL client: ?server=ws://127.0.0.1:' + env.server.port);
  console.log('Ctrl+C để đóng. Chạy lại lệnh để đặt lại trận.');
  if (process.argv.includes('--check')) {
    for (const entry of entries) {
      const { c } = await env.login(entry.user);
      c.send({ t: 'play', id: entry.id });
      const w = await c.waitFor('welcome');
      const p = env.server.world.sessions.get(w.selfId)!;
      if (p.level !== entry.level || p.sect.id !== entry.sect
          || Math.abs(p.state.x + 74) > 0.1) throw Error('Sai dữ liệu sau đăng nhập lại');
      c.close();
    }
    await close();
  }
} catch (err) {
  await close();
  throw err;
}
