import { ServerStateStore } from './serverState';
import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';
import { MAX_MESSAGE_BYTES, SIM_DT, TERRAIN_SEED } from '../shared/constants';
import { DEFAULT_DAY_MINUTES, DEFAULT_TZ } from '../shared/gameClock';
import { getHeightfield } from '../shared/terrain';
import { CharacterStore } from './characterStore';
import { GuildStore } from './guildStore';
import { AccountStore } from './accounts';
import { openDb } from './db';
import { importLegacyJson } from './importJson';
import type { Logger } from './logger';
import { World } from './world';

export interface ServerOptions {
  /** Chia sẻ cổng web khi chơi thử LAN. Máy chủ HTTP chưa được gọi listen. */
  lan?: { server: import('node:http').Server; host: string };
  port: number;
  dev: boolean;
  dataDir: string;
  log: Logger;
  /** Mặc định true. Kiểm thử tắt để tự sinh quái đúng chỗ cần. */
  spawnMonsters?: boolean;
  /** Loài mới có hình trên máy chủ này (dev, LAN); bỏ trống thì không thả con nào. */
  newBeasts?: readonly string[];
  /** Mọi tài khoản là quản trị (chỉ kiểm thử). */
  adminAll?: boolean;
  dayMinutes?: number;
  tz?: string;
  worldSeed?: number;
}

export interface RunningServer {
  port: number;
  world: World;
  close(): Promise<void>;
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const { log } = opts;
  const t0 = performance.now();
  const hf = getHeightfield();
  log.info(`Đã dựng địa hình ${hf.res}x${hf.res} trong ${Math.round(performance.now() - t0)} ms`);

  const db = openDb(opts.dataDir, log.child('db'));
  try {
    importLegacyJson(db, opts.dataDir, log.child('db'));
  } catch (e) {
    db.close();
    log.error('Không chuyển được dữ liệu JSON cũ — server dừng, file gốc giữ nguyên. Sửa file rồi chạy lại.', e);
    throw e;
  }
  const store = new CharacterStore(db, log.child('store'));
  const guilds = new GuildStore(db, log.child('guilds'));
  const accounts = new AccountStore(db, log.child('accounts'));
  const dayMinutes = Number.isFinite(opts.dayMinutes) && opts.dayMinutes! > 0 ? opts.dayMinutes! : DEFAULT_DAY_MINUTES;
  const world = new World(store, hf, log, {
    dev: opts.dev,
    spawnMonsters: opts.spawnMonsters,
    newBeasts: opts.newBeasts,
    serverState: new ServerStateStore(db),
    guilds,
    accounts,
    adminAll: opts.adminAll,
    environment: { dayMinutes, tz: opts.tz || DEFAULT_TZ, worldSeed: opts.worldSeed ?? TERRAIN_SEED },
  });

  const lan = opts.adminAll ? undefined : opts.lan;
  const wss = new WebSocketServer({
    ...(lan ? { server: lan.server } : { port: opts.port, host: opts.adminAll ? '127.0.0.1' : undefined }),
    maxPayload: MAX_MESSAGE_BYTES,
  });
  await new Promise<void>((resolve, reject) => {
    wss.once('listening', resolve);
    wss.once('error', reject);
    if (lan) lan.server.listen(opts.port, lan.host);
  });
  const port = (wss.address() as AddressInfo).port;
  wss.on('connection', (ws, req) => world.attach(ws, `${req.socket.remoteAddress}:${req.socket.remotePort}`));

  // Vòng tick bước cố định, bù trễ của setTimeout bằng bộ tích lũy thời gian.
  const stepMs = SIM_DT * 1000;
  let last = performance.now();
  let acc = 0;
  let stopped = false;
  let timer: NodeJS.Timeout;
  const loop = () => {
    if (stopped) return;
    const now = performance.now();
    acc += now - last;
    last = now;
    let steps = 0;
    while (acc >= stepMs && steps < 5) {
      const s = performance.now();
      // Lỗi trong một tick không được làm dừng vòng lặp (nếu không cả thế giới đứng im).
      try {
        world.step();
      } catch (e) {
        log.error(`Lỗi ở tick ${world.tick}`, e);
      }
      const cost = performance.now() - s;
      if (cost > stepMs * 0.5) log.warn(`Tick ${world.tick} chậm: ${cost.toFixed(1)} ms`);
      acc -= stepMs;
      steps++;
    }
    if (acc > stepMs * 5) {
      log.warn(`Server tụt ${Math.round(acc)} ms, bỏ qua để bắt kịp`);
      acc = 0;
    }
    timer = setTimeout(loop, Math.max(1, stepMs - acc));
  };
  timer = setTimeout(loop, stepMs);

  const autosave = setInterval(() => {
    try {
      world.saveAll();
    } catch (e) {
      log.error('Lưu tự động thất bại', e);
    }
  }, 30_000);

  log.info(`Server lắng nghe ws://${lan?.host ?? 'localhost'}:${port}${opts.dev ? ' (chế độ phát triển)' : ''}`);

  return {
    port,
    world,
    close: async () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(autosave);
      world.shutdown();
      for (const c of wss.clients) c.terminate();
      await new Promise<void>((r) => wss.close(() => r()));
      if (lan) await new Promise<void>((resolve) => lan.server.close(() => resolve()));
      db.close();
      log.info('Server đã dừng');
    },
  };
}
