import fs from 'node:fs';
import path from 'node:path';
import { normalizeGuildName } from '../shared/guild';
import { migrateRecord, type CharacterRecord } from './characterStore';
import { getMeta, nameKey, nowIso, setMeta, type Db } from './db';
import type { Logger } from './logger';

/**
 * Chuyển dữ liệu cũ (characters.json, guilds.json từ trước Milestone 7) vào SQLite — chỉ chạy một lần.
 * Nhân vật cũ chưa có tài khoản (account_id NULL); người chơi nhận lại ở màn hình chọn nhân vật.
 * File gốc được đổi tên thành *.imported-<thời gian>, không xóa.
 */
export function importLegacyJson(db: Db, dataDir: string, log: Logger): void {
  if (getMeta(db, 'json_imported')) return;
  const charFile = path.join(dataDir, 'characters.json');
  const guildFile = path.join(dataDir, 'guilds.json');
  if (!fs.existsSync(charFile) && !fs.existsSync(guildFile)) {
    setMeta(db, 'json_imported', 'none');
    return;
  }
  const readList = (file: string): unknown[] => {
    if (!fs.existsSync(file)) return [];
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(v)) throw new Error(`${path.basename(file)} không phải mảng`);
    return v;
  };
  // Đọc lỗi thì dừng hẳn (ném lỗi): không đánh dấu đã nhập, không đổi tên file — sửa file rồi chạy lại.
  const chars = readList(charFile) as (Partial<CharacterRecord> & { name: string })[];
  const guilds = readList(guildFile) as { name?: string; notice?: string; createdAt?: string; members?: { name?: string; rank?: string; joinedAt?: string }[] }[];

  let nChars = 0;
  let nGuilds = 0;
  db.transaction(() => {
    const insChar = db.prepare('INSERT OR IGNORE INTO characters (account_id, name, name_key, data, created_at, updated_at) VALUES (NULL, ?, ?, ?, ?, ?)');
    for (const raw of chars) {
      if (!raw || typeof raw.name !== 'string') continue;
      const r = migrateRecord(raw, log);
      // Nhân vật cũ đã từng chơi: không coi là "lần đầu vào game".
      if (!r.lastLoginAt) r.lastLoginAt = r.createdAt || nowIso();
      const { id: _id, accountId: _acc, ...data } = r;
      const now = nowIso();
      nChars += insChar.run(r.name, nameKey(r.name), JSON.stringify(data), r.createdAt || now, now).changes;
    }
    const charId = (name: string) => (db.prepare('SELECT id FROM characters WHERE name_key = ?').get(nameKey(name)) as { id: number } | undefined)?.id;
    for (const g of guilds) {
      const name = normalizeGuildName(g?.name);
      if (!name || !Array.isArray(g.members)) continue;
      const members = g.members
        .map((m) => ({ id: typeof m?.name === 'string' ? charId(m.name) : undefined, rank: m?.rank, joinedAt: m?.joinedAt }))
        .filter((m): m is { id: number; rank: string | undefined; joinedAt: string | undefined } => m.id !== undefined);
      if (members.length === 0) continue;
      const info = db.prepare('INSERT OR IGNORE INTO guilds (name, name_key, notice, created_at) VALUES (?, ?, ?, ?)').run(name, nameKey(name), String(g.notice ?? ''), g.createdAt || nowIso());
      if (!info.changes) continue;
      const gid = Number(info.lastInsertRowid);
      for (const m of members) {
        const rank = m.rank === 'leader' || m.rank === 'officer' ? m.rank : 'member';
        db.prepare('INSERT OR IGNORE INTO guild_members (char_id, guild_id, rank, joined_at) VALUES (?, ?, ?, ?)').run(m.id, gid, rank, m.joinedAt || nowIso());
      }
      nGuilds++;
    }
    setMeta(db, 'json_imported', nowIso());
  })();
  const stamp = nowIso().replace(/[:.]/g, '-');
  for (const f of [charFile, guildFile]) if (fs.existsSync(f)) fs.renameSync(f, `${f}.imported-${stamp}`);
  log.info(`Đã chuyển dữ liệu JSON cũ vào cơ sở dữ liệu: ${nChars} nhân vật, ${nGuilds} bang hội (chờ người chơi nhận lại)`);
}
