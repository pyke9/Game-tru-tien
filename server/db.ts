import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Logger } from './logger';

export type Db = Database.Database;

/**
 * Các bước nâng cấp lược đồ, chạy theo thứ tự. `PRAGMA user_version` ghi số bước đã chạy.
 * Không sửa bước cũ đã phát hành — muốn đổi thì thêm bước mới.
 */
const MIGRATIONS: string[] = [
  // 1: tài khoản, phiên đăng nhập, nhân vật, bang hội
  `
  CREATE TABLE accounts (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL,
    username_key  TEXT NOT NULL UNIQUE,
    pass_hash     TEXT NOT NULL,
    admin         INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL,
    last_login_at TEXT
  );
  CREATE TABLE tokens (
    hash       TEXT PRIMARY KEY,
    account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE INDEX tokens_account ON tokens(account_id);
  CREATE TABLE characters (
    id         INTEGER PRIMARY KEY,
    account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    name       TEXT NOT NULL,
    name_key   TEXT NOT NULL UNIQUE,
    data       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX characters_account ON characters(account_id);
  CREATE TABLE guilds (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    name_key   TEXT NOT NULL UNIQUE,
    notice     TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE guild_members (
    char_id   INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
    guild_id  INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
    rank      TEXT NOT NULL,
    joined_at TEXT NOT NULL
  );
  CREATE INDEX guild_members_guild ON guild_members(guild_id);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
  // 2: AUTOINCREMENT để id tài khoản / nhân vật / bang không bao giờ bị dùng lại sau khi xóa
  //    (không có nó SQLite cấp lại id lớn nhất vừa bị xóa). Dựng lại bảng, giữ nguyên dữ liệu và id.
  `
  CREATE TABLE accounts_v2 (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL,
    username_key  TEXT NOT NULL UNIQUE,
    pass_hash     TEXT NOT NULL,
    admin         INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL,
    last_login_at TEXT
  );
  INSERT INTO accounts_v2 SELECT id, username, username_key, pass_hash, admin, created_at, last_login_at FROM accounts;
  CREATE TABLE characters_v2 (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    name       TEXT NOT NULL,
    name_key   TEXT NOT NULL UNIQUE,
    data       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  INSERT INTO characters_v2 SELECT id, account_id, name, name_key, data, created_at, updated_at FROM characters;
  CREATE TABLE guilds_v2 (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    name_key   TEXT NOT NULL UNIQUE,
    notice     TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  INSERT INTO guilds_v2 SELECT id, name, name_key, notice, created_at FROM guilds;
  DROP TABLE accounts;
  DROP TABLE characters;
  DROP TABLE guilds;
  ALTER TABLE accounts_v2 RENAME TO accounts;
  ALTER TABLE characters_v2 RENAME TO characters;
  ALTER TABLE guilds_v2 RENAME TO guilds;
  CREATE INDEX characters_account ON characters(account_id);
  `,
  // 3: bang chiến. Giữ tên hai bang tại thời điểm đánh để lịch sử còn đọc được sau khi bang giải tán.
  //    ends_at tính bằng ms (đồng hồ thật) để trận tiếp tục đúng giờ qua lần khởi động lại server.
  `
  CREATE TABLE guild_wars (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_a    INTEGER REFERENCES guilds(id) ON DELETE SET NULL,
    guild_b    INTEGER REFERENCES guilds(id) ON DELETE SET NULL,
    name_a     TEXT NOT NULL,
    name_b     TEXT NOT NULL,
    kills_a    INTEGER NOT NULL DEFAULT 0,
    kills_b    INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    ends_at    INTEGER NOT NULL,
    ended_at   TEXT,
    result     TEXT
  );
  CREATE INDEX guild_wars_a ON guild_wars(guild_a);
  CREATE INDEX guild_wars_b ON guild_wars(guild_b);
  `,
  // 4. Persistent world event outcomes, keyed by schedule and spawn instant.
  `CREATE TABLE server_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
];

/** Mở (hoặc tạo) cơ sở dữ liệu `game.db` trong thư mục dữ liệu và chạy các bước nâng cấp còn thiếu. */
export function openDb(dataDir: string, log: Logger): Db {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'game.db');
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 3000');
  const current = db.pragma('user_version', { simple: true }) as number;
  if (current < MIGRATIONS.length) {
    // Dựng lại bảng cần tắt khóa ngoại (không đổi được trong giao dịch); kiểm tra lại toàn vẹn trước khi ghi nhận.
    if (current > 0) {
      const backup = `${file}.before-v${MIGRATIONS.length}-${nowIso().replace(/[:.]/g, '-')}`;
      db.pragma('wal_checkpoint(TRUNCATE)');
      fs.copyFileSync(file, backup);
      log.info(`Đã sao lưu cơ sở dữ liệu trước khi nâng cấp: ${path.basename(backup)}`);
    }
    db.pragma('foreign_keys = OFF');
    for (let v = current; v < MIGRATIONS.length; v++) {
      db.transaction(() => {
        db.exec(MIGRATIONS[v]);
        const broken = db.pragma('foreign_key_check') as unknown[];
        if (broken.length) throw new Error(`Nâng cấp lên phiên bản ${v + 1} làm hỏng ${broken.length} khóa ngoại`);
        db.pragma(`user_version = ${v + 1}`);
      })();
      log.info(`Đã nâng cấp cơ sở dữ liệu lên phiên bản ${v + 1}`);
    }
    db.pragma('foreign_keys = ON');
  }
  log.info('Đã mở cơ sở dữ liệu', { file, version: MIGRATIONS.length });
  return db;
}

export const nowIso = () => new Date().toISOString();
/** Khóa so sánh tên không phân biệt hoa thường (cả chữ có dấu). */
export const nameKey = (name: string) => name.normalize('NFC').toLowerCase();

export function getMeta(db: Db, key: string): string | undefined {
  return (db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)?.value;
}

export function setMeta(db: Db, key: string, value: string): void {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}
