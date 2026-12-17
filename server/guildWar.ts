import {
  WAR_DURATION_SEC,
  WAR_MAX_ACTIVE,
  WAR_MIN_MEMBERS,
  WAR_REQUEST_TIMEOUT_SEC,
  WAR_SURRENDER_AFTER_SEC,
  canDeclareWar,
  type WarHistoryView,
  type WarResult,
  type WarView,
} from '../shared/guild';
import { nowIso, type Db } from './db';
import type { GuildSystem, GuildWorld } from './guild';
import type { GuildRecord, GuildStore } from './guildStore';
import type { Logger } from './logger';
import { PlayerSession } from './player';
import { isHostile, type Unit } from './units';

/** Một trận đang diễn ra. Bên A là bang tuyên chiến. */
interface War {
  id: number;
  a: number;
  b: number;
  nameA: string;
  nameB: string;
  killsA: number;
  killsB: number;
  startedAt: number;
  endsAt: number;
}

/** Kết quả lưu DB, theo góc nhìn trung lập (a / b). */
type StoredResult = 'a' | 'b' | 'draw' | 'surrender_a' | 'surrender_b' | 'disbanded';

interface Row {
  id: number;
  guild_a: number | null;
  guild_b: number | null;
  name_a: string;
  name_b: string;
  kills_a: number;
  kills_b: number;
  started_at: string;
  ends_at: number;
  ended_at: string | null;
  result: StoredResult | null;
}

/**
 * Bang chiến: bang chủ / phó bang tuyên chiến, bên kia chấp nhận → trong WAR_DURATION_SEC, thành viên hai bang
 * đánh được nhau ở ngoài vùng an toàn bất kể phe. Mỗi lần hạ thành viên bang địch được một điểm.
 * Hết giờ: nhiều điểm hơn thắng; một bên có thể đầu hàng. Trận lưu trong SQLite (bảng guild_wars), qua được lần khởi động lại.
 */
export class WarSystem {
  private active = new Map<number, War>();
  /** Lời tuyên chiến chờ trả lời: khóa `${từ bang}>${tới bang}`. */
  private requests = new Map<string, { from: number; to: number; by: string; expires: number }>();
  private db: Db;

  constructor(
    private w: GuildWorld,
    private store: GuildStore,
    private guilds: GuildSystem,
    private log: Logger,
  ) {
    this.db = store.db;
    const rows = this.db.prepare('SELECT * FROM guild_wars WHERE ended_at IS NULL').all() as Row[];
    for (const r of rows) {
      if (r.guild_a === null || r.guild_b === null || !store.get(r.guild_a) || !store.get(r.guild_b)) {
        this.finishRow(r.id, 'disbanded');
        continue;
      }
      this.active.set(r.id, {
        id: r.id,
        a: r.guild_a,
        b: r.guild_b,
        nameA: r.name_a,
        nameB: r.name_b,
        killsA: r.kills_a,
        killsB: r.kills_b,
        startedAt: Date.parse(r.started_at),
        endsAt: r.ends_at,
      });
    }
    if (this.active.size) log.info(`Đã nạp ${this.active.size} trận bang chiến đang diễn ra`);
  }

  // ---------- Truy vấn ----------

  /** Id các bang đang đánh nhau với bang này. */
  enemiesOf(guildId: number | null): number[] {
    if (guildId === null) return [];
    const out: number[] = [];
    for (const war of this.active.values()) {
      if (war.a === guildId) out.push(war.b);
      else if (war.b === guildId) out.push(war.a);
    }
    return out;
  }

  private between(g1: number, g2: number): War | undefined {
    for (const war of this.active.values()) if ((war.a === g1 && war.b === g2) || (war.a === g2 && war.b === g1)) return war;
    return undefined;
  }

  private countOf(guildId: number): number {
    return this.enemiesOf(guildId).length;
  }

  /** Các trận của bang, nhìn từ phía bang đó. */
  view(guildId: number): WarView[] {
    const out: WarView[] = [];
    for (const war of this.active.values()) {
      const left = Math.max(0, Math.round((war.endsAt - Date.now()) / 1000));
      if (war.a === guildId) out.push({ id: war.id, enemyId: war.b, enemy: war.nameB, kills: war.killsA, deaths: war.killsB, endsAt: war.endsAt, left });
      else if (war.b === guildId) out.push({ id: war.id, enemyId: war.a, enemy: war.nameA, kills: war.killsB, deaths: war.killsA, endsAt: war.endsAt, left });
    }
    return out;
  }

  history(guildId: number, limit = 5): WarHistoryView[] {
    const rows = this.db
      .prepare('SELECT * FROM guild_wars WHERE ended_at IS NOT NULL AND (guild_a = ? OR guild_b = ?) ORDER BY id DESC LIMIT ?')
      .all(guildId, guildId, limit) as Row[];
    return rows.map((r) => {
      const isA = r.guild_a === guildId;
      return {
        enemy: isA ? r.name_b : r.name_a,
        kills: isA ? r.kills_a : r.kills_b,
        deaths: isA ? r.kills_b : r.kills_a,
        result: perspective(r.result ?? 'draw', isA),
        endedAt: r.ended_at!,
      };
    });
  }

  pairs(): [number, number][] {
    return [...this.active.values()].map((war) => [war.a, war.b]);
  }

  // ---------- Vòng đời phiên ----------

  /** Cập nhật danh sách bang địch trên phiên (dùng khi tính thù địch). */
  refresh(p: PlayerSession): void {
    p.wars = this.enemiesOf(p.guild);
  }

  private refreshGuild(g: GuildRecord | undefined): void {
    if (!g) return;
    for (const s of this.guilds.online(g)) {
      this.refresh(s);
      // Hết chiến thì không còn đánh nhau: dừng đánh thường đang nhắm vào người bang kia.
      if (s.auto !== null) {
        const t = this.w.sessions.get(s.auto);
        if (t && !isHostile(s, t)) s.auto = null;
      }
    }
    this.guilds.broadcast(g);
  }

  sendPairs(p?: PlayerSession): void {
    const msg = { t: 'wars' as const, pairs: this.pairs() };
    if (p) return this.w.send(p, msg);
    for (const s of this.w.sessions.values()) this.w.send(s, msg);
  }

  private announce(text: string): void {
    for (const s of this.w.sessions.values()) this.w.sys(s, text);
  }

  private sysGuild(guildId: number, text: string): void {
    const g = this.store.get(guildId);
    if (g) for (const s of this.guilds.online(g)) this.w.sys(s, text);
  }

  // ---------- Thao tác ----------

  declare(p: PlayerSession, nameRaw: unknown): void {
    const g = this.guilds.guildOf(p);
    if (!g) return this.w.notify(p, 'Bạn chưa có bang hội.', 'fail');
    if (!canDeclareWar(this.guilds.rankOf(g, p.name)!)) return this.w.notify(p, 'Chỉ bang chủ và phó bang mới tuyên chiến được.', 'fail');
    const target = typeof nameRaw === 'string' ? this.store.byName(nameRaw) : undefined;
    if (!target) return this.w.notify(p, 'Không có bang hội tên này.', 'fail');
    if (target.id === g.id) return this.w.notify(p, 'Không thể tuyên chiến với chính bang mình.', 'fail');
    if (this.between(g.id, target.id)) return this.w.notify(p, `Đang bang chiến với ${target.name} rồi.`, 'fail');
    if (g.members.length < WAR_MIN_MEMBERS || target.members.length < WAR_MIN_MEMBERS) {
      return this.w.notify(p, `Mỗi bang cần ít nhất ${WAR_MIN_MEMBERS} thành viên.`, 'fail');
    }
    if (this.countOf(g.id) >= WAR_MAX_ACTIVE) return this.w.notify(p, `Bang đang đánh ${WAR_MAX_ACTIVE} trận, không mở thêm được.`, 'fail');
    if (this.countOf(target.id) >= WAR_MAX_ACTIVE) return this.w.notify(p, `${target.name} đang đánh đủ ${WAR_MAX_ACTIVE} trận.`, 'fail');
    // Người nhận lời: bang chủ / phó bang bên kia đang trực tuyến.
    const deciders = this.guilds.online(target).filter((s) => canDeclareWar(this.guilds.rankOf(target, s.name) ?? 'member'));
    if (deciders.length === 0) return this.w.notify(p, `Bang chủ và phó bang của ${target.name} đều không trực tuyến.`, 'fail');
    const key = `${g.id}>${target.id}`;
    const now = this.w.tick;
    const old = this.requests.get(key);
    if (old && old.expires > now) return this.w.notify(p, `Đã gửi lời tuyên chiến tới ${target.name}, đang chờ trả lời.`, 'fail');
    this.requests.set(key, { from: g.id, to: target.id, by: p.name, expires: now + WAR_REQUEST_TIMEOUT_SEC * 30 });
    for (const s of deciders) this.w.send(s, { t: 'war_request', fromGuild: g.id, guild: g.name, by: p.name });
    this.sysGuild(g.id, `[Bang chiến] ${p.name} đã gửi lời tuyên chiến tới bang ${target.name}.`);
    this.log.info(`${p.name} (${g.name}) tuyên chiến ${target.name}`);
  }

  answer(p: PlayerSession, fromRaw: unknown, accept: unknown): void {
    const g = this.guilds.guildOf(p);
    if (!g || typeof fromRaw !== 'number') return;
    const key = `${fromRaw}>${g.id}`;
    const req = this.requests.get(key);
    if (!req) return;
    if (!canDeclareWar(this.guilds.rankOf(g, p.name)!)) return this.w.notify(p, 'Chỉ bang chủ và phó bang mới trả lời được.', 'fail');
    this.requests.delete(key);
    const from = this.store.get(req.from);
    if (!from || req.expires < this.w.tick) return this.w.notify(p, 'Lời tuyên chiến đã hết hạn.', 'fail');
    if (accept !== true) {
      this.sysGuild(from.id, `[Bang chiến] Bang ${g.name} đã từ chối lời tuyên chiến.`);
      this.sysGuild(g.id, `[Bang chiến] ${p.name} đã từ chối lời tuyên chiến của ${from.name}.`);
      return;
    }
    if (this.between(from.id, g.id)) return;
    if (this.countOf(from.id) >= WAR_MAX_ACTIVE || this.countOf(g.id) >= WAR_MAX_ACTIVE) {
      return this.w.notify(p, `Một trong hai bang đã đánh đủ ${WAR_MAX_ACTIVE} trận.`, 'fail');
    }
    this.start(from, g);
  }

  private start(a: GuildRecord, b: GuildRecord): void {
    const now = Date.now();
    const endsAt = now + WAR_DURATION_SEC * 1000;
    const info = this.db
      .prepare('INSERT INTO guild_wars (guild_a, guild_b, name_a, name_b, started_at, ends_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(a.id, b.id, a.name, b.name, new Date(now).toISOString(), endsAt);
    const war: War = { id: Number(info.lastInsertRowid), a: a.id, b: b.id, nameA: a.name, nameB: b.name, killsA: 0, killsB: 0, startedAt: now, endsAt };
    this.active.set(war.id, war);
    // Đã đánh nhau thì lời tuyên chiến ngược chiều cũng bỏ.
    this.requests.delete(`${b.id}>${a.id}`);
    this.refreshGuild(a);
    this.refreshGuild(b);
    this.sendPairs();
    this.announce(`[Bang chiến] Bang ${a.name} và bang ${b.name} bắt đầu bang chiến! Trận kéo dài ${Math.round(WAR_DURATION_SEC / 60)} phút.`);
    this.log.info(`Bang chiến #${war.id} bắt đầu: ${a.name} ⚔ ${b.name}`);
  }

  surrender(p: PlayerSession, enemyRaw: unknown): void {
    const g = this.guilds.guildOf(p);
    if (!g || typeof enemyRaw !== 'number') return;
    if (!canDeclareWar(this.guilds.rankOf(g, p.name)!)) return this.w.notify(p, 'Chỉ bang chủ và phó bang mới đầu hàng được.', 'fail');
    const war = this.between(g.id, enemyRaw);
    if (!war) return;
    const wait = Math.ceil((war.startedAt + WAR_SURRENDER_AFTER_SEC * 1000 - Date.now()) / 1000);
    if (wait > 0) return this.w.notify(p, `Trận vừa bắt đầu, đợi ${wait} giây nữa mới đầu hàng được.`, 'fail');
    this.log.info(`${p.name} (${g.name}) đầu hàng trận #${war.id}`);
    this.end(war, war.a === g.id ? 'surrender_a' : 'surrender_b');
  }

  /** Người chơi hạ người chơi: cộng điểm nếu hai bang đang đánh nhau. */
  onKill(killer: Unit | null, victim: Unit): void {
    if (!(killer instanceof PlayerSession) || !(victim instanceof PlayerSession)) return;
    if (killer.guild === null || victim.guild === null) return;
    const war = this.between(killer.guild, victim.guild);
    if (!war) return;
    if (war.a === killer.guild) war.killsA++;
    else war.killsB++;
    this.db.prepare('UPDATE guild_wars SET kills_a = ?, kills_b = ? WHERE id = ?').run(war.killsA, war.killsB, war.id);
    const score = `${war.nameA} ${war.killsA} – ${war.killsB} ${war.nameB}`;
    this.sysGuild(war.a, `[Bang chiến] ${killer.name} hạ ${victim.name} (${score}).`);
    this.sysGuild(war.b, `[Bang chiến] ${killer.name} hạ ${victim.name} (${score}).`);
    this.guilds.broadcast(this.store.get(war.a)!);
    this.guilds.broadcast(this.store.get(war.b)!);
    this.log.info(`Bang chiến #${war.id}: ${killer.name} hạ ${victim.name}`, { score });
  }

  /** Mỗi giây: kết thúc trận hết giờ, bỏ lời tuyên chiến quá hạn. */
  update(): void {
    const now = Date.now();
    for (const war of [...this.active.values()]) {
      if (war.endsAt <= now) this.end(war, war.killsA > war.killsB ? 'a' : war.killsB > war.killsA ? 'b' : 'draw');
    }
    for (const [k, r] of this.requests) if (r.expires < this.w.tick) this.requests.delete(k);
  }

  /** Trước khi bang giải tán / bị xóa: kết thúc mọi trận của bang. */
  onDisband(guildId: number): void {
    for (const war of [...this.active.values()]) if (war.a === guildId || war.b === guildId) this.end(war, 'disbanded', guildId);
    for (const [k, r] of this.requests) if (r.from === guildId || r.to === guildId) this.requests.delete(k);
  }

  /** Lệnh dev: đặt thời gian còn lại của mọi trận (giây). */
  devSetRemaining(sec: number): number {
    for (const war of this.active.values()) {
      war.endsAt = Date.now() + sec * 1000;
      this.db.prepare('UPDATE guild_wars SET ends_at = ? WHERE id = ?').run(war.endsAt, war.id);
    }
    for (const id of new Set(this.pairs().flat())) {
      const g = this.store.get(id);
      if (g) this.guilds.broadcast(g);
    }
    return this.active.size;
  }

  private finishRow(id: number, result: StoredResult): void {
    this.db.prepare('UPDATE guild_wars SET ended_at = ?, result = ? WHERE id = ?').run(nowIso(), result, id);
  }

  private end(war: War, result: StoredResult, disbanded?: number): void {
    this.active.delete(war.id);
    this.finishRow(war.id, result);
    const score = `${war.nameA} ${war.killsA} – ${war.killsB} ${war.nameB}`;
    const text =
      result === 'a'
        ? `Bang ${war.nameA} thắng bang ${war.nameB}`
        : result === 'b'
          ? `Bang ${war.nameB} thắng bang ${war.nameA}`
          : result === 'draw'
            ? `Bang ${war.nameA} và bang ${war.nameB} hòa`
            : result === 'surrender_a'
              ? `Bang ${war.nameA} đầu hàng bang ${war.nameB}`
              : result === 'surrender_b'
                ? `Bang ${war.nameB} đầu hàng bang ${war.nameA}`
                : `Trận giữa ${war.nameA} và ${war.nameB} bị hủy vì bang giải tán`;
    // Bang sắp giải tán: các thành viên được dọn trạng thái ở GuildSystem, chỉ làm mới bên còn lại.
    if (disbanded !== war.a) this.refreshGuild(this.store.get(war.a));
    if (disbanded !== war.b) this.refreshGuild(this.store.get(war.b));
    this.sendPairs();
    this.announce(`[Bang chiến] Kết thúc: ${text} (${score}).`);
    this.log.info(`Bang chiến #${war.id} kết thúc: ${result}`, { score });
  }
}

function perspective(r: StoredResult, isA: boolean): WarResult {
  switch (r) {
    case 'a':
      return isA ? 'win' : 'loss';
    case 'b':
      return isA ? 'loss' : 'win';
    case 'surrender_a':
      return isA ? 'surrender' : 'enemy_surrender';
    case 'surrender_b':
      return isA ? 'enemy_surrender' : 'surrender';
    case 'disbanded':
      return 'disbanded';
    default:
      return 'draw';
  }
}
