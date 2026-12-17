import path from 'node:path';
import { AccountStore } from './accounts';
import { openDb } from './db';
import { createLogger } from './logger';

/**
 * Công cụ quản trị chạy trên máy server (không qua mạng):
 *   npm run admin -- list                 liệt kê tài khoản
 *   npm run admin -- grant <tài khoản>    cấp quyền quản trị (dùng lệnh dev)
 *   npm run admin -- revoke <tài khoản>   bỏ quyền quản trị
 * Có thể chạy khi server đang bật (SQLite WAL); quyền mới có hiệu lực từ lần vào game sau.
 */
const [cmd, user] = process.argv.slice(2);
const log = createLogger({ level: 'warn' });
const db = openDb(process.env.GAME_DATA_DIR ? path.resolve(process.env.GAME_DATA_DIR) : path.join(process.cwd(), 'server-data'), log);
const accounts = new AccountStore(db, log);

if (cmd === 'list') {
  const rows = db
    .prepare(
      `SELECT a.username, a.admin, a.created_at, a.last_login_at, COUNT(c.id) AS chars
       FROM accounts a LEFT JOIN characters c ON c.account_id = a.id GROUP BY a.id ORDER BY a.id`,
    )
    .all() as { username: string; admin: number; created_at: string; last_login_at: string | null; chars: number }[];
  for (const r of rows) console.log(`${r.username.padEnd(20)} ${r.admin ? 'QUẢN TRỊ' : '        '}  ${r.chars} nhân vật  tạo ${r.created_at.slice(0, 10)}  vào ${r.last_login_at?.slice(0, 16) ?? '-'}`);
  const legacy = (db.prepare('SELECT name FROM characters WHERE account_id IS NULL').all() as { name: string }[]).map((r) => r.name);
  console.log(`${rows.length} tài khoản. Nhân vật cũ chưa ai nhận (${legacy.length}): ${legacy.join(', ') || '-'}`);
} else if ((cmd === 'grant' || cmd === 'revoke') && user) {
  if (!accounts.setAdmin(user, cmd === 'grant')) {
    console.error(`Không có tài khoản "${user}".`);
    process.exitCode = 1;
  } else console.log(`${cmd === 'grant' ? 'Đã cấp' : 'Đã bỏ'} quyền quản trị cho ${user}.`);
} else {
  console.log('Dùng: npm run admin -- list | grant <tài khoản> | revoke <tài khoản>');
}
db.close();
