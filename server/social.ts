import { getItem } from '../shared/data/items';
import { addItem, type Bag } from '../shared/inventory';
import {
  CHAT_BURST,
  INVITE_TIMEOUT_SEC,
  PARTY_MAX,
  SAY_RADIUS,
  TRADE_MAX_ITEMS,
  TRADE_RANGE,
  WORLD_CHAT_COOLDOWN_SEC,
  sanitizeChat,
  type ChatChannel,
  type PartyView,
  type TradeItemView,
  type TradeSideView,
} from '../shared/social';
import type { GameServices } from './items';
import { MAX_GOLD, intIn } from './items';
import type { Logger } from './logger';
import type { PlayerSession } from './player';
import { dist2, secToTicks } from './units';

/** Những gì hệ xã hội cần từ World. */
export interface SocialWorld extends GameServices {
  readonly sessions: Map<number, PlayerSession>;
  findPlayer(name: string): PlayerSession | undefined;
  /** Gửi một dòng thông báo hệ thống (khung chat) cho riêng người này. */
  sys(p: PlayerSession, text: string): void;
  sendInv(p: PlayerSession): void;
}

// ======================= Chat =======================

const CHANNELS: readonly ChatChannel[] = ['say', 'world', 'party', 'guild', 'whisper'];

export class ChatSystem {
  constructor(
    private w: SocialWorld,
    private parties: PartySystem,
    private log: Logger,
    /** Thành viên bang đang trực tuyến (kể cả người gửi); rỗng nếu không có bang. */
    private guildMembers: (p: PlayerSession) => PlayerSession[] = () => [],
  ) {}

  handle(p: PlayerSession, chRaw: unknown, textRaw: unknown, toRaw: unknown): void {
    const ch = CHANNELS.includes(chRaw as ChatChannel) ? (chRaw as ChatChannel) : null;
    const text = sanitizeChat(textRaw);
    if (!ch || !text) return;
    const now = Date.now();
    p.chatTimes = p.chatTimes.filter((t) => now - t < 5000);
    if (p.chatTimes.length >= CHAT_BURST) return this.w.notify(p, 'Bạn chat quá nhanh, đợi một chút.', 'fail');
    p.chatTimes.push(now);
    const msg = { t: 'chat' as const, ch, from: p.name, fromId: p.id, text };

    switch (ch) {
      case 'say':
        for (const o of this.w.sessions.values()) if (dist2(o.state, p.state) <= SAY_RADIUS) this.w.send(o, msg);
        break;
      case 'world': {
        const wait = p.lastWorldChat + WORLD_CHAT_COOLDOWN_SEC * 1000 - now;
        if (wait > 0) {
          p.chatTimes.pop();
          return this.w.notify(p, `Kênh thế giới: đợi ${Math.ceil(wait / 1000)} giây nữa.`, 'fail');
        }
        p.lastWorldChat = now;
        for (const o of this.w.sessions.values()) this.w.send(o, msg);
        break;
      }
      case 'party': {
        const members = this.parties.members(p);
        if (members.length === 0) return this.w.notify(p, 'Bạn chưa ở trong tổ đội.', 'fail');
        for (const o of members) this.w.send(o, msg);
        break;
      }
      case 'guild': {
        const members = this.guildMembers(p);
        if (members.length === 0) return this.w.notify(p, 'Bạn chưa có bang hội.', 'fail');
        for (const o of members) this.w.send(o, msg);
        break;
      }
      case 'whisper': {
        const target = typeof toRaw === 'string' ? this.w.findPlayer(toRaw) : undefined;
        if (!target) return this.w.notify(p, `Không tìm thấy "${typeof toRaw === 'string' ? toRaw.slice(0, 16) : ''}" đang trực tuyến.`, 'fail');
        if (target === p) return this.w.notify(p, 'Không thể nói mật với chính mình.', 'fail');
        this.w.send(target, msg);
        this.w.send(p, { ...msg, to: target.name });
        break;
      }
    }
    this.log.debug(`[${ch}] ${p.name}${ch === 'whisper' ? ` → ${String(toRaw)}` : ''}: ${text}`);
  }
}

// ======================= Tổ đội =======================

interface Party {
  id: number;
  leader: number;
  members: number[];
}

export class PartySystem {
  private parties = new Map<number, Party>();
  /** Lời mời đang chờ: id người được mời → người mời + hạn. */
  private invites = new Map<number, { from: number; expires: number }>();
  private nextId = 1;

  constructor(
    private w: SocialWorld,
    private log: Logger,
  ) {}

  get(p: PlayerSession): Party | undefined {
    return p.party === null ? undefined : this.parties.get(p.party);
  }

  /** Thành viên đang trực tuyến của tổ đội người này (kể cả chính họ); rỗng nếu không trong tổ đội. */
  members(p: PlayerSession): PlayerSession[] {
    const party = this.get(p);
    if (!party) return [];
    return party.members.map((id) => this.w.sessions.get(id)).filter((s): s is PlayerSession => !!s);
  }

  view(party: Party): PartyView {
    return {
      id: party.id,
      leader: party.leader,
      members: party.members
        .map((id) => this.w.sessions.get(id))
        .filter((s): s is PlayerSession => !!s)
        .map((s) => ({ id: s.id, name: s.name, sectId: s.record.sectId, level: s.level })),
    };
  }

  /** Gửi lại thông tin tổ đội cho mọi thành viên (khi đổi thành viên, đội trưởng, cấp). */
  broadcast(party: Party): void {
    const v = this.view(party);
    for (const id of party.members) {
      const s = this.w.sessions.get(id);
      if (s) this.w.send(s, { t: 'party', p: v });
    }
  }

  private sysAll(party: Party, text: string): void {
    for (const id of party.members) {
      const s = this.w.sessions.get(id);
      if (s) this.w.sys(s, text);
    }
  }

  invite(p: PlayerSession, nameRaw: unknown): void {
    const target = typeof nameRaw === 'string' ? this.w.findPlayer(nameRaw) : undefined;
    if (!target) return this.w.notify(p, 'Người chơi không trực tuyến.', 'fail');
    if (target === p) return this.w.notify(p, 'Không thể mời chính mình.', 'fail');
    const party = this.get(p);
    if (party && party.leader !== p.id) return this.w.notify(p, 'Chỉ đội trưởng mới mời được.', 'fail');
    if (party && party.members.length >= PARTY_MAX) return this.w.notify(p, `Tổ đội đã đủ ${PARTY_MAX} người.`, 'fail');
    if (target.party !== null) {
      return this.w.notify(p, target.party === p.party ? `${target.name} đã ở trong tổ đội.` : `${target.name} đã ở tổ đội khác.`, 'fail');
    }
    const pending = this.invites.get(target.id);
    if (pending && pending.expires > this.w.tick && pending.from !== p.id) {
      return this.w.notify(p, `${target.name} đang có lời mời khác.`, 'fail');
    }
    this.invites.set(target.id, { from: p.id, expires: this.w.tick + secToTicks(INVITE_TIMEOUT_SEC) });
    this.w.send(target, { t: 'party_invite', fromId: p.id, from: p.name });
    this.w.sys(p, `Đã mời ${target.name} vào tổ đội.`);
  }

  answer(p: PlayerSession, fromRaw: unknown, accept: unknown): void {
    const inv = this.invites.get(p.id);
    if (!inv || inv.from !== fromRaw) return;
    this.invites.delete(p.id);
    const inviter = this.w.sessions.get(inv.from);
    if (inv.expires < this.w.tick || !inviter) return this.w.notify(p, 'Lời mời đã hết hạn.', 'fail');
    if (accept !== true) {
      this.w.sys(inviter, `${p.name} đã từ chối lời mời tổ đội.`);
      return;
    }
    if (p.party !== null) return this.w.notify(p, 'Bạn đã ở trong tổ đội khác.', 'fail');
    let party = this.get(inviter);
    if (party && party.leader !== inviter.id) return this.w.notify(p, 'Người mời không còn là đội trưởng.', 'fail');
    if (!party) {
      party = { id: this.nextId++, leader: inviter.id, members: [inviter.id] };
      this.parties.set(party.id, party);
      inviter.party = party.id;
    }
    if (party.members.length >= PARTY_MAX) return this.w.notify(p, 'Tổ đội đã đủ người.', 'fail');
    party.members.push(p.id);
    p.party = party.id;
    this.dropAutoBetweenMembers(party);
    this.sysAll(party, `${p.name} đã vào tổ đội.`);
    this.broadcast(party);
    this.log.info(`${p.name} vào tổ đội ${party.id}`, { members: party.members.length });
  }

  leave(p: PlayerSession, reason = 'đã rời tổ đội'): void {
    const party = this.get(p);
    p.party = null;
    this.w.send(p, { t: 'party', p: null });
    if (!party) return;
    if (reason === 'đã rời tổ đội') this.w.sys(p, 'Bạn đã rời tổ đội.');
    party.members = party.members.filter((id) => id !== p.id);
    if (party.members.length <= 1) {
      // Còn một người thì giải tán.
      for (const id of party.members) {
        const s = this.w.sessions.get(id);
        if (!s) continue;
        s.party = null;
        this.w.send(s, { t: 'party', p: null });
        this.w.sys(s, `${p.name} ${reason}. Tổ đội đã giải tán.`);
      }
      this.parties.delete(party.id);
      return;
    }
    if (party.leader === p.id) party.leader = party.members[0];
    this.sysAll(party, `${p.name} ${reason}.`);
    this.broadcast(party);
  }

  kick(p: PlayerSession, idRaw: unknown): void {
    const party = this.get(p);
    if (!party || party.leader !== p.id) return this.w.notify(p, 'Chỉ đội trưởng mới mời ra được.', 'fail');
    const target = typeof idRaw === 'number' ? this.w.sessions.get(idRaw) : undefined;
    if (!target || target === p || target.party !== party.id) return;
    this.w.sys(target, 'Bạn đã bị mời ra khỏi tổ đội.');
    this.leave(target, 'bị mời ra khỏi tổ đội');
  }

  promote(p: PlayerSession, idRaw: unknown): void {
    const party = this.get(p);
    if (!party || party.leader !== p.id) return this.w.notify(p, 'Chỉ đội trưởng mới chuyển quyền được.', 'fail');
    if (typeof idRaw !== 'number' || !party.members.includes(idRaw) || idRaw === p.id) return;
    party.leader = idRaw;
    this.sysAll(party, `${this.w.sessions.get(idRaw)?.name} trở thành đội trưởng.`);
    this.broadcast(party);
  }

  onDisconnect(p: PlayerSession): void {
    this.invites.delete(p.id);
    for (const [k, v] of this.invites) if (v.from === p.id) this.invites.delete(k);
    if (p.party !== null) this.leave(p, 'đã thoát game');
  }

  /** Cùng tổ đội thì không còn đánh nhau: tắt đánh thường đang nhắm vào đồng đội. */
  private dropAutoBetweenMembers(party: Party): void {
    for (const id of party.members) {
      const s = this.w.sessions.get(id);
      if (s && s.auto !== null && party.members.includes(s.auto)) s.auto = null;
    }
  }
}

// ======================= Giao dịch =======================

interface Offer {
  items: TradeItemView[];
  gold: number;
  locked: boolean;
  confirmed: boolean;
}

/**
 * Giao dịch hai bước: hai bên đặt đồ → cùng khóa → cùng xác nhận. Đổi đề nghị thì mất khóa.
 * Khi thực hiện, server kiểm tra lại từng món còn nguyên trong túi và đủ chỗ ở cả hai bên rồi mới đổi một lần.
 */
export class TradeSystem {
  private requests = new Map<number, { from: number; expires: number }>();
  private offers = new Map<number, Offer>();

  constructor(
    private w: SocialWorld,
    private log: Logger,
  ) {}

  private partner(p: PlayerSession): PlayerSession | undefined {
    return p.tradeWith === null ? undefined : this.w.sessions.get(p.tradeWith);
  }

  private inRange(a: PlayerSession, b: PlayerSession): boolean {
    return dist2(a.state, b.state) <= TRADE_RANGE;
  }

  request(p: PlayerSession, idRaw: unknown): void {
    const target = typeof idRaw === 'number' ? this.w.sessions.get(idRaw) : undefined;
    if (!target || target === p) return;
    if (!p.alive || !target.alive) return this.w.notify(p, 'Không thể giao dịch lúc này.', 'fail');
    if (p.tradeWith !== null) return this.w.notify(p, 'Bạn đang giao dịch.', 'fail');
    if (target.tradeWith !== null) return this.w.notify(p, `${target.name} đang giao dịch với người khác.`, 'fail');
    if (!this.inRange(p, target)) return this.w.notify(p, `Phải đứng trong ${TRADE_RANGE} m để giao dịch.`, 'fail');
    this.requests.set(target.id, { from: p.id, expires: this.w.tick + secToTicks(INVITE_TIMEOUT_SEC) });
    this.w.send(target, { t: 'trade_req', fromId: p.id, from: p.name });
    this.w.sys(p, `Đã gửi yêu cầu giao dịch tới ${target.name}.`);
  }

  answer(p: PlayerSession, fromRaw: unknown, accept: unknown): void {
    const req = this.requests.get(p.id);
    if (!req || req.from !== fromRaw) return;
    this.requests.delete(p.id);
    const other = this.w.sessions.get(req.from);
    if (!other || req.expires < this.w.tick) return this.w.notify(p, 'Yêu cầu giao dịch đã hết hạn.', 'fail');
    if (accept !== true) return this.w.sys(other, `${p.name} đã từ chối giao dịch.`);
    if (p.tradeWith !== null || other.tradeWith !== null) return this.w.notify(p, 'Một bên đang giao dịch.', 'fail');
    if (!p.alive || !other.alive || !this.inRange(p, other)) return this.w.notify(p, 'Không thể giao dịch lúc này.', 'fail');
    p.tradeWith = other.id;
    other.tradeWith = p.id;
    this.offers.set(p.id, emptyOffer());
    this.offers.set(other.id, emptyOffer());
    this.sendBoth(p);
    this.log.info(`Giao dịch bắt đầu: ${other.name} ⇄ ${p.name}`);
  }

  offer(p: PlayerSession, slotsRaw: unknown, goldRaw: unknown): void {
    const other = this.partner(p);
    if (!other) return;
    if (!Array.isArray(slotsRaw) || slotsRaw.length > TRADE_MAX_ITEMS) return this.w.notify(p, `Tối đa ${TRADE_MAX_ITEMS} món.`, 'fail');
    const items: TradeItemView[] = [];
    for (const raw of slotsRaw) {
      const slot = intIn(raw, 0, p.record.bag.length - 1);
      const stack = slot === null ? null : p.record.bag[slot];
      if (!stack || items.some((i) => i.slot === slot)) return;
      if (getItem(stack.id)?.kind === 'quest') return this.w.notify(p, 'Không thể giao dịch vật phẩm nhiệm vụ.', 'fail');
      items.push(stack.e ? { slot: slot!, id: stack.id, n: stack.n, e: stack.e } : { slot: slot!, id: stack.id, n: stack.n });
    }
    const gold = intIn(goldRaw, 0, MAX_GOLD);
    if (gold === null || gold > p.record.gold) return this.w.notify(p, 'Không đủ vàng.', 'fail');
    this.offers.set(p.id, { items, gold, locked: false, confirmed: false });
    // Đổi đề nghị: bên kia cũng phải khóa lại để tránh bị đổi đồ phút chót.
    const o = this.offers.get(other.id)!;
    o.locked = false;
    o.confirmed = false;
    this.sendBoth(p);
  }

  lock(p: PlayerSession): void {
    const o = this.offers.get(p.id);
    if (!o || !this.partner(p)) return;
    o.locked = true;
    this.sendBoth(p);
  }

  confirm(p: PlayerSession): void {
    const other = this.partner(p);
    const mine = this.offers.get(p.id);
    const theirs = other && this.offers.get(other.id);
    if (!other || !mine || !theirs) return;
    if (!mine.locked || !theirs.locked) return this.w.notify(p, 'Cả hai bên phải khóa đề nghị trước.', 'fail');
    mine.confirmed = true;
    if (theirs.confirmed) this.execute(p, other);
    else this.sendBoth(p);
  }

  cancel(p: PlayerSession, reason: string): void {
    const other = this.partner(p);
    p.tradeWith = null;
    this.offers.delete(p.id);
    this.w.send(p, { t: 'trade', v: null, reason });
    if (other) {
      other.tradeWith = null;
      this.offers.delete(other.id);
      this.w.send(other, { t: 'trade', v: null, reason });
    }
  }

  /** Mỗi giây: hủy giao dịch nếu một bên đi xa, gục, hoặc thoát. */
  update(): void {
    for (const p of this.w.sessions.values()) {
      if (p.tradeWith === null) continue;
      const other = this.partner(p);
      if (!other) this.cancel(p, 'Người kia đã thoát game.');
      else if (!p.alive || !other.alive) this.cancel(p, 'Giao dịch bị hủy vì có người trọng thương.');
      else if (dist2(p.state, other.state) > TRADE_RANGE + 5) this.cancel(p, 'Giao dịch bị hủy vì hai bên đi quá xa.');
    }
  }

  onDisconnect(p: PlayerSession): void {
    this.requests.delete(p.id);
    if (p.tradeWith !== null) this.cancel(p, 'Người kia đã thoát game.');
  }

  private execute(a: PlayerSession, b: PlayerSession): void {
    const oa = this.offers.get(a.id)!;
    const ob = this.offers.get(b.id)!;
    // Kiểm tra lại: món đề nghị còn đúng chỗ, đủ số lượng; đủ vàng.
    const valid = (p: PlayerSession, o: Offer) =>
      o.gold <= p.record.gold &&
      o.items.every((i) => {
        const s = p.record.bag[i.slot];
        return s?.id === i.id && s.n >= i.n && (s.e ?? 0) === (i.e ?? 0);
      });
    if (!valid(a, oa) || !valid(b, ob)) return this.cancel(a, 'Đồ trong túi đã thay đổi, giao dịch bị hủy.');
    const after = (p: PlayerSession, give: Offer, get: Offer): Bag | null => {
      const bag = p.record.bag.map((s) => (s ? { ...s } : null));
      for (const i of give.items) {
        bag[i.slot]!.n -= i.n;
        if (bag[i.slot]!.n === 0) bag[i.slot] = null;
      }
      for (const i of get.items) if (addItem(bag, i.id, i.n, i.e ?? 0) > 0) return null;
      return bag;
    };
    const bagA = after(a, oa, ob);
    const bagB = after(b, ob, oa);
    if (!bagA || !bagB) return this.cancel(a, `Túi của ${!bagA ? a.name : b.name} không đủ chỗ, giao dịch bị hủy.`);
    if (a.record.gold - oa.gold + ob.gold > MAX_GOLD || b.record.gold - ob.gold + oa.gold > MAX_GOLD) {
      return this.cancel(a, 'Vượt quá số vàng tối đa.');
    }
    a.record.bag = bagA;
    b.record.bag = bagB;
    a.record.gold += ob.gold - oa.gold;
    b.record.gold += oa.gold - ob.gold;
    for (const p of [a, b]) {
      this.w.persist(p);
      this.w.sendInv(p);
    }
    const desc = (o: Offer) => [...o.items.map((i) => `${i.id}${i.e ? `+${i.e}` : ''}×${i.n}`), `${o.gold} vàng`].join(', ');
    this.log.info(`Giao dịch xong: ${a.name} đưa [${desc(oa)}] ⇄ ${b.name} đưa [${desc(ob)}]`);
    this.cancel(a, 'Giao dịch thành công.');
  }

  private sendBoth(p: PlayerSession): void {
    const other = this.partner(p);
    if (!other) return;
    for (const [me, them] of [
      [p, other],
      [other, p],
    ]) {
      this.w.send(me, {
        t: 'trade',
        v: { partnerId: them.id, partnerName: them.name, mine: side(this.offers.get(me.id)!), theirs: side(this.offers.get(them.id)!) },
      });
    }
  }

  isTrading(p: PlayerSession): boolean {
    return p.tradeWith !== null;
  }
}

function emptyOffer(): Offer {
  return { items: [], gold: 0, locked: false, confirmed: false };
}

function side(o: Offer): TradeSideView {
  return { items: o.items, gold: o.gold, locked: o.locked, confirmed: o.confirmed };
}
