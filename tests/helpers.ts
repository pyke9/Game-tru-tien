import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { defaultAppearance, encodeAppearance } from '../shared/appearance';
import { PROTOCOL_VERSION } from '../shared/constants';
import type { ServerMessage } from '../shared/protocol';
import { createLogger } from '../server/logger';
import { startServer, type RunningServer } from '../server/server';

type Msg<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

/** Appearance hợp lệ (mặc định của phái) đã mã hóa, gửi kèm `char_create` trong kiểm thử. */
export const testAp = (sectId = 'lang_tieu'): string => encodeAppearance(defaultAppearance(sectId));

/** Client giả lập dùng WebSocket thật để kiểm tra server từ đầu đến cuối. */
export class TestClient {
  ws: WebSocket;
  inbox: ServerMessage[] = [];
  seq = 0;
  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}`);
    this.ws.on('message', (d) => {
      this.inbox.push(JSON.parse(d.toString()));
      if (this.inbox.length > 2000) this.inbox.splice(0, 1000);
    });
  }
  open() {
    return new Promise<void>((res, rej) => {
      this.ws.once('open', () => res());
      this.ws.once('error', rej);
    });
  }
  send(m: object) {
    this.ws.send(JSON.stringify(m));
  }
  async waitFor<T extends ServerMessage['t']>(t: T, pred: (m: Msg<T>) => boolean = () => true, ms = 5000): Promise<Msg<T>> {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const i = this.inbox.findIndex((m) => m.t === t && pred(m as Msg<T>));
      if (i >= 0) return this.inbox.splice(i, 1)[0] as Msg<T>;
      await sleep(10);
    }
    throw new Error(`Không nhận được tin "${t}" sau ${ms} ms`);
  }
  /** Chờ một snapshot mới (nhận sau thời điểm gọi) thỏa điều kiện. */
  async snap(pred: (m: Msg<'snap'>) => boolean = () => true, ms = 5000): Promise<Msg<'snap'>> {
    this.inbox = this.inbox.filter((m) => m.t !== 'snap');
    return this.waitFor('snap', pred, ms);
  }
  /** Chờ sự kiện chiến đấu trong các snapshot. */
  async event(pred: (e: Msg<'snap'>['ev'][number]) => boolean, ms = 5000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      for (const m of this.inbox) {
        if (m.t !== 'snap') continue;
        const e = m.ev.find(pred);
        if (e) {
          m.ev = m.ev.filter((x) => x !== e);
          return e;
        }
      }
      await sleep(10);
    }
    throw new Error(`Không thấy sự kiện chiến đấu sau ${ms} ms`);
  }
  latestSnap() {
    const snaps = this.inbox.filter((m) => m.t === 'snap');
    return snaps[snaps.length - 1] as Msg<'snap'> | undefined;
  }
  async dev(cmd: string) {
    this.send({ t: 'dev', cmd });
    return this.waitFor('sys', () => true);
  }
  input(o: Partial<{ mx: number; mz: number; camYaw: number; jump: boolean; up: boolean; down: boolean; fly: boolean }> = {}) {
    this.send({ t: 'input', seq: this.seq++, mx: 0, mz: 0, camYaw: 0, jump: false, up: false, down: false, fly: false, ...o });
  }
  close() {
    this.ws.close();
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mật khẩu dùng cho mọi tài khoản thử nghiệm (chỉ tồn tại trong thư mục dữ liệu tạm). */
export const TEST_PASS = 'test-pass-123';

export interface TestEnv {
  server: RunningServer;
  /**
   * Đăng nhập tài khoản riêng của nhân vật (tự đăng ký lần đầu), tạo nhân vật nếu chưa có, rồi chọn vào game.
   * Lỗi ở sảnh (tên sai, đang trực tuyến...) để lại trong inbox dưới dạng `lobby_error`.
   */
  connect(name: string, sectId?: string): Promise<TestClient>;
  /** Kết nối và chờ vào game xong. */
  join(name: string, sectId?: string): Promise<{ c: TestClient; w: Msg<'welcome'> }>;
  /** Mở kết nối và đăng nhập tài khoản, dừng ở sảnh. */
  login(user: string, mode?: 'login' | 'register', pass?: string): Promise<{ c: TestClient; ok: Msg<'auth_ok'> }>;
  close(): Promise<void>;
}

export async function startTestServer(opts: { spawnMonsters?: boolean; newBeasts?: readonly string[]; adminAll?: boolean; dataDir?: string; keepData?: boolean } = {}): Promise<TestEnv> {
  const dataDir = opts.dataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-test-'));
  const server = await startServer({
    port: 0,
    dev: true,
    dataDir,
    log: createLogger({ level: 'warn', console: false }),
    spawnMonsters: opts.spawnMonsters,
    newBeasts: opts.newBeasts,
    adminAll: opts.adminAll ?? true,
  });
  const clients: TestClient[] = [];
  const accounts = new Map<string, string>();
  const login = async (user: string, mode: 'login' | 'register' = 'login', pass = TEST_PASS) => {
    const c = new TestClient(server.port);
    clients.push(c);
    await c.open();
    c.send({ t: 'auth', v: PROTOCOL_VERSION, mode, user, pass });
    const ok = await c.waitFor('auth_ok');
    return { c, ok };
  };
  const connect = async (name: string, sectId = 'lang_tieu') => {
    const key = name.normalize('NFC').trim().toLowerCase();
    let user = accounts.get(key);
    const fresh = !user;
    if (!user) {
      user = `test_${accounts.size + 1}`;
      accounts.set(key, user);
    }
    const { c, ok } = await login(user, fresh ? 'register' : 'login');
    let ch = ok.chars.find((x) => x.name.toLowerCase() === key);
    if (!ch) {
      c.send({ t: 'char_create', name, sectId, ap: testAp(sectId) });
      const end = Date.now() + 5000;
      for (;;) {
        if (c.inbox.some((m) => m.t === 'lobby_error')) return c;
        const i = c.inbox.findIndex((m) => m.t === 'chars');
        if (i >= 0) {
          const m = c.inbox.splice(i, 1)[0] as Msg<'chars'>;
          ch = m.chars.find((x) => x.name.toLowerCase() === key)!;
          break;
        }
        if (Date.now() > end) throw new Error('Không tạo được nhân vật');
        await sleep(10);
      }
    }
    c.send({ t: 'play', id: ch.id });
    return c;
  };
  return {
    server,
    connect,
    login,
    join: async (name, sectId) => {
      const c = await connect(name, sectId);
      const w = await c.waitFor('welcome');
      return { c, w };
    },
    close: async () => {
      for (const c of clients) c.close();
      await server.close();
      if (!opts.keepData) fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
