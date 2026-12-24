import {
  GUILD_CREATE_GOLD,
  GUILD_CREATE_LEVEL,
  GUILD_MAX_MEMBERS,
  GUILD_MAX_OFFICERS,
  GUILD_NPC,
  GUILD_RANK_NAMES,
  INVITE_TIMEOUT_SEC_GUILD,
  canInvite,
  canManage,
  guildNameError,
  normalizeGuildName,
  sortMembers,
  type GuildRank,
  type GuildView,
} from '../shared/guild';
import { sanitizeChat } from '../shared/social';
import type { GuildRecord, GuildStore } from './guildStore';
import { nameKey } from './guildStore';
import type { Logger } from './logger';
import type { PlayerSession } from './player';
import type { SocialWorld } from './social';
import type { ItemSystem } from './items';
import { secToTicks } from './units';
import { WarSystem } from './guildWar';

export interface GuildWorld extends SocialWorld {
  achievements?: Pick<import('./achievement').AchievementSystem,'check'>;
  /** Báo cho mọi người thông tin nhân vật đã đổi (tên bang trên bảng tên). */
  broadcastInfo(p: PlayerSession): void;
}

/**
 * Bang hội: lập bang ở NPC, mời / nhận, rời, mời ra, đổi chức, chuyển bang chủ, giải tán, thông báo.
 * Dữ liệu bang nằm trong GuildStore (lưu file); PlayerSession chỉ giữ id + tên bang để tính PvP và hiện bảng tên.
 */
export class GuildSystem {
  private invites = new Map<number, { from: number; guild: number; expires: number }>();
  readonly wars: WarSystem;

  constructor(
    private w: GuildWorld,
    private store: GuildStore,
    private items: ItemSystem,
    private log: Logger,
  ) {
    this.wars = new WarSystem(w, store, this, log.child('war'));
  }

  // ---------- Tiện ích ----------

  guildOf(p: PlayerSession): GuildRecord | undefined {
    return p.guild === null ? undefined : this.store.get(p.guild);
  }

  rankOf(g: GuildRecord, name: string): GuildRank | null {
    return g.members.find((m) => nameKey(m.name) === nameKey(name))?.rank ?? null;
  }

  /** Thành viên đang trực tuyến của bang. */
  online(g: GuildRecord): PlayerSession[] {
    const out: PlayerSession[] = [];
    for (const m of g.members) {
      const s = this.w.findPlayer(m.name);
      if (s) out.push(s);
    }
    return out;
  }

  membersOf(p: PlayerSession): PlayerSession[] {
    const g = this.guildOf(p);
    return g ? this.online(g) : [];
  }

  view(g: GuildRecord): GuildView {
    return {
      id: g.id,
      name: g.name,
      notice: g.notice,
      createdAt: g.createdAt,
      wars: this.wars.view(g.id),
      history: this.wars.history(g.id),
      members: sortMembers(
        g.members.map((m) => {
          const s = this.w.findPlayer(m.name);
          return { name: m.name, rank: m.rank, online: !!s, level: s?.level ?? m.level, sectId: m.sectId, id: s?.id ?? null };
        }),
      ),
    };
  }

  /** Gửi lại thông tin bang cho mọi thành viên đang trực tuyến. */
  broadcast(g: GuildRecord): void {
    const v = this.view(g);
    for (const s of this.online(g)) this.w.send(s, { t: 'guild', g: v });
  }

  private sysAll(g: GuildRecord, text: string): void {
    for (const s of this.online(g)) this.w.sys(s, text);
  }

  /** Gán / bỏ bang cho phiên đang chơi và báo cho mọi người (bảng tên). */
  private attach(p: PlayerSession, g: GuildRecord | null): void {
    p.guild = g?.id ?? null;
    p.guildName = g?.name ?? null;
    this.wars.refresh(p);
    if (g) this.w.achievements?.check(p,'guild',1);
    // Cùng bang thì không đánh nhau nữa: dừng đánh thường đang nhắm vào nhau.
    if (g) {
      for (const o of this.online(g)) {
        if (o.auto === p.id) o.auto = null;
        if (p.auto === o.id) p.auto = null;
      }
    }
    this.w.broadcastInfo(p);
    if (!g) this.w.send(p, { t: 'guild', g: null });
  }

  // ---------- Vòng đời phiên ----------

  /** Gán bang cho phiên mới (trước khi gửi welcome, để bảng tên có tên bang ngay). */
  bind(p: PlayerSession): void {
    const g = this.store.ofMember(p.record.id);
    p.guild = g?.id ?? null;
    p.guildName = g?.name ?? null;
    this.wars.refresh(p);
  }

  /** Sau welcome: gửi thông tin bang, báo thành viên khác là người này đã trực tuyến. */
  onLogin(p: PlayerSession): void {
    this.wars.sendPairs(p);
    const g = this.guildOf(p);
    if (!g) return;
    this.store.setLevel(g, p.record.id, p.level);
    this.broadcast(g);
    if (g.notice) this.w.sys(p, `[Bang ${g.name}] Thông báo: ${g.notice}`);
  }

  onLogout(p: PlayerSession): void {
    this.invites.delete(p.id);
    for (const [k, v] of this.invites) if (v.from === p.id) this.invites.delete(k);
    const g = this.guildOf(p);
    if (!g) return;
    // Phiên đã bị gỡ khỏi danh sách trước khi gọi: các thành viên khác thấy người này ngoại tuyến.
    this.broadcast(g);
  }

  onLevel(p: PlayerSession): void {
    const g = this.guildOf(p);
    if (!g) return;
    this.store.setLevel(g, p.record.id, p.level);
    this.broadcast(g);
  }

  /**
   * Trước khi xóa nhân vật (ở màn hình chọn nhân vật): rời bang. Bang chủ còn thành viên thì không cho xóa.
   * Trả về lý do từ chối hoặc null.
   */
  beforeDelete(charId: number, name: string): string | null {
    const g = this.store.ofMember(charId);
    if (!g) return null;
    const m = this.store.member(g, charId)!;
    if (m.rank === 'leader' && g.members.length > 1) return `${name} đang là bang chủ "${g.name}". Hãy chuyển chức trước khi xóa.`;
    if (g.members.length <= 1) {
      this.wars.onDisband(g.id);
      this.store.remove(g);
      this.log.info(`Giải tán bang "${g.name}" vì bang chủ xóa nhân vật`);
    } else {
      this.store.removeMember(g, charId);
      this.sysAll(g, `${name} đã rời bang.`);
      this.broadcast(g);
    }
    return null;
  }

  // ---------- Thao tác ----------

  create(p: PlayerSession, npcRaw: unknown, nameRaw: unknown): void {
    if (npcRaw !== GUILD_NPC || !this.items.npcInRange(p, npcRaw)) return;
    if (p.guild !== null) return this.w.notify(p, 'Bạn đã ở trong một bang hội.', 'fail');
    if (p.level < GUILD_CREATE_LEVEL) return this.w.notify(p, `Cần đạt cấp ${GUILD_CREATE_LEVEL} mới lập được bang.`, 'fail');
    const err = guildNameError(nameRaw);
    if (err) return this.w.notify(p, err, 'fail');
    const name = normalizeGuildName(nameRaw);
    if (this.store.byName(name)) return this.w.notify(p, `Tên bang "${name}" đã có người dùng.`, 'fail');
    if (p.record.gold < GUILD_CREATE_GOLD) return this.w.notify(p, `Cần ${GUILD_CREATE_GOLD} vàng để lập bang.`, 'fail');
    p.record.gold -= GUILD_CREATE_GOLD;
    const g = this.store.create(name, { charId: p.record.id, name: p.name, level: p.level, sectId: p.record.sectId });
    this.w.persist(p);
    this.w.sendInv(p);
    this.attach(p, g);
    this.broadcast(g);
    for (const s of this.w.sessions.values()) this.w.sys(s, `${p.name} đã lập bang hội "${name}".`);
    this.log.info(`${p.name} lập bang "${name}" (id ${g.id})`);
  }

  invite(p: PlayerSession, nameRaw: unknown): void {
    const g = this.guildOf(p);
    if (!g) return this.w.notify(p, 'Bạn chưa có bang hội.', 'fail');
    if (!canInvite(this.rankOf(g, p.name)!)) return this.w.notify(p, 'Chỉ bang chủ và phó bang mới mời được.', 'fail');
    const target = typeof nameRaw === 'string' ? this.w.findPlayer(nameRaw) : undefined;
    if (!target) return this.w.notify(p, 'Người chơi không trực tuyến.', 'fail');
    if (target === p) return;
    if (target.guild !== null) return this.w.notify(p, `${target.name} đã có bang hội.`, 'fail');
    if (g.members.length >= GUILD_MAX_MEMBERS) return this.w.notify(p, `Bang đã đủ ${GUILD_MAX_MEMBERS} người.`, 'fail');
    this.invites.set(target.id, { from: p.id, guild: g.id, expires: this.w.tick + secToTicks(INVITE_TIMEOUT_SEC_GUILD) });
    this.w.send(target, { t: 'guild_invite', fromId: p.id, from: p.name, guild: g.name });
    this.w.sys(p, `Đã mời ${target.name} vào bang.`);
  }

  answer(p: PlayerSession, fromRaw: unknown, accept: unknown): void {
    const inv = this.invites.get(p.id);
    if (!inv || inv.from !== fromRaw) return;
    this.invites.delete(p.id);
    const g = this.store.get(inv.guild);
    const inviter = this.w.sessions.get(inv.from);
    if (!g || inv.expires < this.w.tick) return this.w.notify(p, 'Lời mời đã hết hạn.', 'fail');
    if (accept !== true) {
      if (inviter) this.w.sys(inviter, `${p.name} đã từ chối vào bang.`);
      return;
    }
    if (p.guild !== null) return this.w.notify(p, 'Bạn đã có bang hội.', 'fail');
    if (g.members.length >= GUILD_MAX_MEMBERS) return this.w.notify(p, 'Bang đã đủ người.', 'fail');
    this.store.addMember(g, { charId: p.record.id, name: p.name, level: p.level, sectId: p.record.sectId });
    this.attach(p, g);
    this.sysAll(g, `${p.name} đã gia nhập bang.`);
    this.broadcast(g);
    this.log.info(`${p.name} vào bang "${g.name}"`, { members: g.members.length });
  }

  leave(p: PlayerSession): void {
    const g = this.guildOf(p);
    if (!g) return;
    if (this.rankOf(g, p.name) === 'leader') {
      if (g.members.length > 1) return this.w.notify(p, 'Bang chủ phải chuyển chức cho người khác trước khi rời bang (hoặc giải tán bang).', 'fail');
      return this.disband(p);
    }
    this.store.removeMember(g, p.record.id);
    this.attach(p, null);
    this.w.sys(p, `Bạn đã rời bang ${g.name}.`);
    this.sysAll(g, `${p.name} đã rời bang.`);
    this.broadcast(g);
  }

  kick(p: PlayerSession, nameRaw: unknown): void {
    const g = this.guildOf(p);
    if (!g || typeof nameRaw !== 'string') return;
    const targetRank = this.rankOf(g, nameRaw);
    if (!targetRank) return this.w.notify(p, 'Không có người này trong bang.', 'fail');
    if (!canManage(this.rankOf(g, p.name)!, targetRank)) return this.w.notify(p, 'Bạn không có quyền mời người này ra.', 'fail');
    const member = g.members.find((m) => nameKey(m.name) === nameKey(nameRaw))!;
    this.store.removeMember(g, member.charId);
    const s = this.w.findPlayer(member.name);
    if (s) {
      this.attach(s, null);
      this.w.sys(s, `Bạn đã bị mời ra khỏi bang ${g.name}.`);
    }
    this.sysAll(g, `${member.name} đã bị ${p.name} mời ra khỏi bang.`);
    this.broadcast(g);
    this.log.info(`${p.name} mời ${member.name} ra khỏi bang "${g.name}"`);
  }

  setRank(p: PlayerSession, nameRaw: unknown, rankRaw: unknown): void {
    const g = this.guildOf(p);
    if (!g || typeof nameRaw !== 'string' || (rankRaw !== 'officer' && rankRaw !== 'member')) return;
    if (this.rankOf(g, p.name) !== 'leader') return this.w.notify(p, 'Chỉ bang chủ mới đổi được chức vụ.', 'fail');
    const m = g.members.find((x) => nameKey(x.name) === nameKey(nameRaw));
    if (!m || m.rank === 'leader' || m.rank === rankRaw) return;
    if (rankRaw === 'officer' && g.members.filter((x) => x.rank === 'officer').length >= GUILD_MAX_OFFICERS) {
      return this.w.notify(p, `Tối đa ${GUILD_MAX_OFFICERS} phó bang.`, 'fail');
    }
    this.store.setRank(g, m.charId, rankRaw);
    this.sysAll(g, `${m.name} giờ là ${GUILD_RANK_NAMES[rankRaw]}.`);
    this.broadcast(g);
  }

  transfer(p: PlayerSession, nameRaw: unknown): void {
    const g = this.guildOf(p);
    if (!g || typeof nameRaw !== 'string') return;
    if (this.rankOf(g, p.name) !== 'leader') return this.w.notify(p, 'Chỉ bang chủ mới chuyển chức được.', 'fail');
    const m = g.members.find((x) => nameKey(x.name) === nameKey(nameRaw));
    if (!m || m.rank === 'leader') return;
    const me = g.members.find((x) => nameKey(x.name) === nameKey(p.name))!;
    this.store.setRank(g, me.charId, 'officer');
    this.store.setRank(g, m.charId, 'leader');
    this.sysAll(g, `${p.name} đã chuyển chức bang chủ cho ${m.name}.`);
    this.broadcast(g);
    this.log.info(`Bang "${g.name}": bang chủ ${p.name} → ${m.name}`);
  }

  disband(p: PlayerSession): void {
    const g = this.guildOf(p);
    if (!g) return;
    if (this.rankOf(g, p.name) !== 'leader') return this.w.notify(p, 'Chỉ bang chủ mới giải tán được bang.', 'fail');
    const online = this.online(g);
    this.wars.onDisband(g.id);
    this.store.remove(g);
    for (const s of online) {
      this.attach(s, null);
      this.w.sys(s, `Bang ${g.name} đã giải tán.`);
    }
    for (const [k, v] of this.invites) if (v.guild === g.id) this.invites.delete(k);
    this.log.info(`${p.name} giải tán bang "${g.name}"`);
  }

  setNotice(p: PlayerSession, textRaw: unknown): void {
    const g = this.guildOf(p);
    if (!g) return;
    if (!canInvite(this.rankOf(g, p.name)!)) return this.w.notify(p, 'Chỉ bang chủ và phó bang mới sửa được thông báo.', 'fail');
    this.store.setNotice(g, typeof textRaw === 'string' && textRaw.trim() ? sanitizeChat(textRaw) ?? '' : '');
    this.sysAll(g, g.notice ? `[Bang ${g.name}] Thông báo mới: ${g.notice}` : `[Bang ${g.name}] Đã xóa thông báo.`);
    this.broadcast(g);
  }
}
