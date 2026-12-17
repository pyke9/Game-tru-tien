import { GUILD_NOTICE_MAX, normalizeGuildName, type GuildRank } from '../shared/guild';
import { nameKey, nowIso, type Db } from './db';
import type { Logger } from './logger';

export interface GuildMemberRecord {
  /** Id nhân vật (bền vững) — khóa chính của thành viên. */
  charId: number;
  name: string;
  rank: GuildRank;
  joinedAt: string;
  /** Lấy từ dữ liệu nhân vật khi nạp, cập nhật khi lên cấp: hiện cả khi người đó ngoại tuyến. */
  level: number;
  sectId: string;
}

export interface GuildRecord {
  id: number;
  name: string;
  notice: string;
  createdAt: string;
  members: GuildMemberRecord[];
}

export { nameKey };

/**
 * Bang hội trong SQLite (bảng `guilds`, `guild_members`), có bản sao trong bộ nhớ để đọc nhanh.
 * Mọi thay đổi ghi ngay vào cơ sở dữ liệu (ít và quan trọng, không cần ghi trễ).
 */
export class GuildStore {
  private guilds = new Map<number, GuildRecord>();
  /** Id nhân vật → id bang. */
  private byMember = new Map<number, number>();

  constructor(
    readonly db: Db,
    log: Logger,
  ) {
    const gs = db.prepare('SELECT id, name, notice, created_at FROM guilds').all() as { id: number; name: string; notice: string; created_at: string }[];
    for (const g of gs) this.guilds.set(g.id, { id: g.id, name: g.name, notice: g.notice, createdAt: g.created_at, members: [] });
    const ms = db
      .prepare(
        `SELECT m.char_id, m.guild_id, m.rank, m.joined_at, c.name,
                json_extract(c.data, '$.level') AS level, json_extract(c.data, '$.sectId') AS sectId
         FROM guild_members m JOIN characters c ON c.id = m.char_id ORDER BY m.joined_at`,
      )
      .all() as { char_id: number; guild_id: number; rank: GuildRank; joined_at: string; name: string; level: number; sectId: string }[];
    for (const m of ms) {
      const g = this.guilds.get(m.guild_id);
      if (!g) continue;
      g.members.push({ charId: m.char_id, name: m.name, rank: m.rank, joinedAt: m.joined_at, level: m.level ?? 1, sectId: m.sectId ?? '' });
      this.byMember.set(m.char_id, g.id);
    }
    // Bang không còn ai (nhân vật bị xóa) thì bỏ; bang mất bang chủ thì phong người vào sớm nhất.
    for (const g of [...this.guilds.values()]) {
      if (g.members.length === 0) {
        this.remove(g);
        continue;
      }
      const leaders = g.members.filter((m) => m.rank === 'leader');
      for (const extra of leaders.slice(1)) {
        this.setRank(g, extra.charId, 'officer');
        log.warn(`Bang "${g.name}" có nhiều bang chủ, hạ ${extra.name} xuống phó bang`);
      }
      if (leaders.length === 0) {
        this.setRank(g, g.members[0].charId, 'leader');
        log.warn(`Bang "${g.name}" không có bang chủ, đã phong ${g.members[0].name}`);
      }
    }
    log.info(`Đã nạp ${this.guilds.size} bang hội`);
  }

  get(id: number): GuildRecord | undefined {
    return this.guilds.get(id);
  }

  ofMember(charId: number): GuildRecord | undefined {
    const id = this.byMember.get(charId);
    return id === undefined ? undefined : this.guilds.get(id);
  }

  byName(name: string): GuildRecord | undefined {
    const k = nameKey(normalizeGuildName(name));
    for (const g of this.guilds.values()) if (nameKey(g.name) === k) return g;
    return undefined;
  }

  member(g: GuildRecord, charId: number): GuildMemberRecord | undefined {
    return g.members.find((m) => m.charId === charId);
  }

  create(name: string, leader: Omit<GuildMemberRecord, 'rank' | 'joinedAt'>): GuildRecord {
    const now = nowIso();
    const g = this.db.transaction(() => {
      const info = this.db.prepare('INSERT INTO guilds (name, name_key, notice, created_at) VALUES (?, ?, ?, ?)').run(name, nameKey(name), '', now);
      const id = Number(info.lastInsertRowid);
      this.db.prepare('INSERT INTO guild_members (char_id, guild_id, rank, joined_at) VALUES (?, ?, ?, ?)').run(leader.charId, id, 'leader', now);
      return { id, name, notice: '', createdAt: now, members: [{ ...leader, rank: 'leader' as GuildRank, joinedAt: now }] };
    })();
    this.guilds.set(g.id, g);
    this.byMember.set(leader.charId, g.id);
    return g;
  }

  addMember(g: GuildRecord, m: Omit<GuildMemberRecord, 'rank' | 'joinedAt'>): void {
    const now = nowIso();
    this.db.prepare('INSERT INTO guild_members (char_id, guild_id, rank, joined_at) VALUES (?, ?, ?, ?)').run(m.charId, g.id, 'member', now);
    g.members.push({ ...m, rank: 'member', joinedAt: now });
    this.byMember.set(m.charId, g.id);
  }

  removeMember(g: GuildRecord, charId: number): void {
    this.db.prepare('DELETE FROM guild_members WHERE char_id = ?').run(charId);
    g.members = g.members.filter((m) => m.charId !== charId);
    this.byMember.delete(charId);
  }

  remove(g: GuildRecord): void {
    this.db.prepare('DELETE FROM guilds WHERE id = ?').run(g.id); // thành viên xóa theo (ON DELETE CASCADE)
    for (const m of g.members) this.byMember.delete(m.charId);
    this.guilds.delete(g.id);
  }

  setRank(g: GuildRecord, charId: number, rank: GuildRank): void {
    this.db.prepare('UPDATE guild_members SET rank = ? WHERE char_id = ?').run(rank, charId);
    const m = this.member(g, charId);
    if (m) m.rank = rank;
  }

  setNotice(g: GuildRecord, notice: string): void {
    g.notice = notice.slice(0, GUILD_NOTICE_MAX);
    this.db.prepare('UPDATE guilds SET notice = ? WHERE id = ?').run(g.notice, g.id);
  }

  /** Cấp chỉ giữ trong bộ nhớ (nguồn chính là dữ liệu nhân vật). */
  setLevel(g: GuildRecord, charId: number, level: number): void {
    const m = this.member(g, charId);
    if (m) m.level = level;
  }

  get size(): number {
    return this.guilds.size;
  }
}
