import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { nameKey, nowIso, type Db } from './db';
import type { Logger } from './logger';

const scrypt = promisify(crypto.scrypt) as (pass: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;

/** Tham số scrypt (ghi kèm trong chuỗi băm để sau này tăng được mà không làm hỏng mật khẩu cũ). */
const SCRYPT = { N: 16384, r: 8, p: 1 };
const KEY_LEN = 32;
/** Phiên đăng nhập ("ghi nhớ") hết hạn sau chừng này ngày. */
export const TOKEN_DAYS = 30;
/** Sai mật khẩu quá chừng này lần trong cửa sổ thời gian thì tạm khóa. */
const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 60_000;

export interface Account {
  id: number;
  username: string;
  admin: boolean;
}

export async function hashPassword(pass: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pass, salt, KEY_LEN, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(pass: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, key] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !key) return false;
  const want = Buffer.from(key, 'base64');
  const got = await scrypt(pass, Buffer.from(salt, 'base64'), want.length, { N: Number(n), r: Number(r), p: Number(p) });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Tên tài khoản: 3–20 ký tự a-z, 0-9, gạch dưới (tên đăng nhập, không phải tên nhân vật). */
export function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const u = raw.trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(u) ? u : null;
}

export function passwordError(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length < 6) return 'Mật khẩu phải có ít nhất 6 ký tự.';
  if (raw.length > 72) return 'Mật khẩu tối đa 72 ký tự.';
  return null;
}

type Row = { id: number; username: string; admin: number; pass_hash: string };

/**
 * Tài khoản và phiên đăng nhập. Mật khẩu băm bằng scrypt (muối riêng từng tài khoản).
 * Token phiên chỉ lưu dạng SHA-256 trong cơ sở dữ liệu, client giữ bản gốc.
 */
export class AccountStore {
  private fails = new Map<string, number[]>();
  /** Lượt kiểm tra mật khẩu cuối cùng đang chờ của từng khóa giới hạn. */
  private queues = new Map<string, Promise<unknown>>();

  constructor(
    private db: Db,
    private log: Logger,
  ) {}

  private toAccount(r: Row): Account {
    return { id: r.id, username: r.username, admin: r.admin === 1 };
  }

  get(id: number): Account | undefined {
    const r = this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(id) as Row | undefined;
    return r && this.toAccount(r);
  }

  byName(username: string): Account | undefined {
    const r = this.db.prepare('SELECT * FROM accounts WHERE username_key = ?').get(nameKey(username)) as Row | undefined;
    return r && this.toAccount(r);
  }

  count(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM accounts').get() as { n: number }).n;
  }

  /** Bị tạm khóa vì sai nhiều lần (theo tên tài khoản hoặc theo địa chỉ IP). */
  locked(keys: string[]): boolean {
    const now = Date.now();
    return keys.some((k) => (this.fails.get(k) ?? []).filter((t) => now - t < FAIL_WINDOW_MS).length >= MAX_FAILS);
  }

  private fail(keys: string[]): void {
    const now = Date.now();
    for (const k of keys) this.fails.set(k, [...(this.fails.get(k) ?? []).filter((t) => now - t < FAIL_WINDOW_MS), now]);
  }

  /**
   * Chạy lần lượt các lượt kiểm tra mật khẩu cùng tài khoản hoặc cùng IP. Băm scrypt là bất đồng bộ, nên nếu chạy
   * song song thì mọi lượt đều qua `locked()` trước khi lượt nào kịp ghi nhận là sai.
   */
  private async inTurn<T>(keys: string[], check: () => Promise<T>): Promise<T> {
    const before = keys.map((k) => this.queues.get(k));
    const run = Promise.all(before).then(check);
    const settled = run.catch(() => undefined);
    for (const k of keys) this.queues.set(k, settled);
    try {
      return await run;
    } finally {
      for (const k of keys) if (this.queues.get(k) === settled) this.queues.delete(k);
    }
  }

  async register(username: string, pass: string, admin = false): Promise<Account | 'taken'> {
    if (this.byName(username)) return 'taken';
    const hash = await hashPassword(pass);
    try {
      const info = this.db
        .prepare('INSERT INTO accounts (username, username_key, pass_hash, admin, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(username, nameKey(username), hash, admin ? 1 : 0, nowIso());
      this.log.info(`Tạo tài khoản ${username}${admin ? ' (quản trị)' : ''}`);
      return { id: Number(info.lastInsertRowid), username, admin };
    } catch {
      return 'taken'; // hai người đăng ký cùng tên cùng lúc
    }
  }

  /** Kiểm tra mật khẩu. `rateKeys` (tên tài khoản, IP) dùng để giới hạn số lần sai. */
  login(username: string, pass: string, rateKeys: string[]): Promise<Account | 'locked' | 'bad'> {
    return this.inTurn(rateKeys, () => this.checkLogin(username, pass, rateKeys));
  }

  private async checkLogin(username: string, pass: string, rateKeys: string[]): Promise<Account | 'locked' | 'bad'> {
    if (this.locked(rateKeys)) return 'locked';
    const r = this.db.prepare('SELECT * FROM accounts WHERE username_key = ?').get(nameKey(username)) as Row | undefined;
    // Vẫn băm khi không có tài khoản, để thời gian phản hồi không lộ tên nào tồn tại.
    const ok = r ? await verifyPassword(pass, r.pass_hash) : (await hashPassword(pass), false);
    if (!ok || !r) {
      this.fail(rateKeys);
      return 'bad';
    }
    this.db.prepare('UPDATE accounts SET last_login_at = ? WHERE id = ?').run(nowIso(), r.id);
    return this.toAccount(r);
  }

  issueToken(accountId: number): string {
    const token = crypto.randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + TOKEN_DAYS * 86400_000).toISOString();
    this.db.prepare('INSERT INTO tokens (hash, account_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), accountId, expires);
    return token;
  }

  byToken(token: unknown): Account | undefined {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return undefined;
    const row = this.db
      .prepare('SELECT a.*, t.expires_at FROM tokens t JOIN accounts a ON a.id = t.account_id WHERE t.hash = ?')
      .get(sha256(token)) as (Row & { expires_at: string }) | undefined;
    if (!row) return undefined;
    if (row.expires_at < nowIso()) {
      this.revoke(token);
      return undefined;
    }
    this.db.prepare('UPDATE accounts SET last_login_at = ? WHERE id = ?').run(nowIso(), row.id);
    return this.toAccount(row);
  }

  revoke(token: string): void {
    this.db.prepare('DELETE FROM tokens WHERE hash = ?').run(sha256(token));
  }

  /** Xóa phiên hết hạn (gọi lúc khởi động). */
  pruneTokens(): void {
    const n = this.db.prepare('DELETE FROM tokens WHERE expires_at < ?').run(nowIso()).changes;
    if (n) this.log.info(`Đã xóa ${n} phiên đăng nhập hết hạn`);
  }

  /**
   * Đổi mật khẩu: phải đúng mật khẩu cũ (tính vào giới hạn sai như đăng nhập).
   * Thành công thì thu hồi mọi phiên "ghi nhớ đăng nhập" của tài khoản.
   */
  changePassword(accountId: number, oldPass: string, newPass: string, rateKeys: string[]): Promise<'ok' | 'bad' | 'locked'> {
    return this.inTurn(rateKeys, () => this.checkAndChange(accountId, oldPass, newPass, rateKeys));
  }

  private async checkAndChange(accountId: number, oldPass: string, newPass: string, rateKeys: string[]): Promise<'ok' | 'bad' | 'locked'> {
    if (this.locked(rateKeys)) return 'locked';
    const r = this.db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as Row | undefined;
    if (!r || !(await verifyPassword(oldPass, r.pass_hash))) {
      this.fail(rateKeys);
      return 'bad';
    }
    const hash = await hashPassword(newPass);
    this.db.transaction(() => {
      this.db.prepare('UPDATE accounts SET pass_hash = ? WHERE id = ?').run(hash, accountId);
      this.db.prepare('DELETE FROM tokens WHERE account_id = ?').run(accountId);
    })();
    this.log.info(`Đổi mật khẩu tài khoản ${r.username}; đã thu hồi mọi phiên đăng nhập`);
    return 'ok';
  }

  setAdmin(username: string, admin: boolean): boolean {
    return this.db.prepare('UPDATE accounts SET admin = ? WHERE username_key = ?').run(admin ? 1 : 0, nameKey(username)).changes > 0;
  }
}
