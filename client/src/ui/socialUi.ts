import { RARITY_COLORS, getItem } from '../../../shared/data/items';
import { getSect } from '../../../shared/data/sects';
import type { PartyTuple } from '../../../shared/protocol';
import { TRADE_MAX_ITEMS, type ChatChannel, type PartyView, type TradeSideView, type TradeView } from '../../../shared/social';
import type { UiActions, UiState } from './inventoryUi';
import { GameWindow, bindTooltip, esc, itemIconHtml, itemTooltip } from './window';

// ======================= Lệnh chat =======================

export type ChatAction =
  | { kind: 'send'; ch: ChatChannel; text: string; to?: string }
  | { kind: 'invite'; name: string }
  | { kind: 'ginvite'; name: string }
  | { kind: 'leave' }
  | { kind: 'trade'; name: string }
  | { kind: 'pk' }
  | { kind: 'help' }
  | { kind: 'error'; text: string };

export const CHAT_HELP = [
  'Lệnh chat:',
  '/s nội dung — kênh khu vực (60 m)',
  '/tg nội dung — kênh thế giới (mỗi 5 giây một tin)',
  '/d nội dung — kênh tổ đội',
  '/b nội dung — kênh bang hội; /bang Tên — mời vào bang (bang chủ, phó bang)',
  '/m Tên nội dung — nói mật; /r nội dung — trả lời người vừa nói mật',
  '/moi Tên — mời vào tổ đội; /roi — rời tổ đội',
  '/gd Tên — mời giao dịch (phải đứng gần)',
  '/pk — bật/tắt chế độ PK (chỉ Trung lập)',
];

/** Tìm tên người chơi ở đầu chuỗi (tên có thể có khoảng trắng): chọn tên dài nhất khớp. */
function splitName(rest: string, names: string[]): [string, string] | null {
  const lower = rest.toLowerCase();
  const hit = names
    .filter((n) => lower === n.toLowerCase() || lower.startsWith(`${n.toLowerCase()} `))
    .sort((a, b) => b.length - a.length)[0];
  if (hit) return [hit, rest.slice(hit.length).trim()];
  // Không ai trực tuyến khớp: lấy từ đầu tiên làm tên để server báo lỗi rõ ràng.
  const i = rest.indexOf(' ');
  return i < 0 ? null : [rest.slice(0, i), rest.slice(i + 1).trim()];
}

/** Hiểu một dòng người chơi gõ: lệnh /... hoặc tin nhắn trên kênh đang chọn. */
export function parseChat(raw: string, channel: ChatChannel, online: string[], lastWhisper: string | null): ChatAction {
  const text = raw.trim();
  if (!text.startsWith('/')) return { kind: 'send', ch: channel, text };
  const sp = text.indexOf(' ');
  const cmd = (sp < 0 ? text : text.slice(0, sp)).toLowerCase();
  const rest = sp < 0 ? '' : text.slice(sp + 1).trim();
  switch (cmd) {
    case '/s':
      return rest ? { kind: 'send', ch: 'say', text: rest } : { kind: 'error', text: 'Cú pháp: /s nội dung' };
    case '/tg':
      return rest ? { kind: 'send', ch: 'world', text: rest } : { kind: 'error', text: 'Cú pháp: /tg nội dung' };
    case '/d':
      return rest ? { kind: 'send', ch: 'party', text: rest } : { kind: 'error', text: 'Cú pháp: /d nội dung' };
    case '/b':
      return rest ? { kind: 'send', ch: 'guild', text: rest } : { kind: 'error', text: 'Cú pháp: /b nội dung' };
    case '/bang':
      return rest ? { kind: 'ginvite', name: rest } : { kind: 'error', text: 'Cú pháp: /bang Tên' };
    case '/m': {
      const sn = splitName(rest, online);
      if (!sn || !sn[1]) return { kind: 'error', text: 'Cú pháp: /m Tên nội dung' };
      return { kind: 'send', ch: 'whisper', to: sn[0], text: sn[1] };
    }
    case '/r':
      if (!lastWhisper) return { kind: 'error', text: 'Chưa có ai nói mật với bạn.' };
      return rest ? { kind: 'send', ch: 'whisper', to: lastWhisper, text: rest } : { kind: 'error', text: 'Cú pháp: /r nội dung' };
    case '/moi':
      return rest ? { kind: 'invite', name: rest } : { kind: 'error', text: 'Cú pháp: /moi Tên' };
    case '/roi':
      return { kind: 'leave' };
    case '/gd':
      return rest ? { kind: 'trade', name: rest } : { kind: 'error', text: 'Cú pháp: /gd Tên' };
    case '/pk':
      return { kind: 'pk' };
    case '/?':
    case '/help':
      return { kind: 'help' };
    default:
      return { kind: 'error', text: `Không có lệnh ${cmd}. Gõ /? để xem lệnh.` };
  }
}

// ======================= Khung tổ đội =======================

export class PartyFrame {
  private el: HTMLElement;
  private party: PartyView | null = null;
  private tuples = new Map<number, PartyTuple>();
  private lastHtml = '';

  constructor(
    root: HTMLElement,
    private selfId: () => number,
    private act: UiActions,
    private onSelect: (id: number) => void,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'party-frame';
    root.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const btn = t.closest<HTMLElement>('[data-act]');
      if (btn) {
        e.stopPropagation();
        const id = Number(btn.dataset.id);
        if (btn.dataset.act === 'leave') this.act.send({ t: 'party_leave' });
        if (btn.dataset.act === 'kick') this.act.send({ t: 'party_kick', id });
        if (btn.dataset.act === 'lead') this.act.send({ t: 'party_lead', id });
        return;
      }
      const row = t.closest<HTMLElement>('.pm');
      if (row) this.onSelect(Number(row.dataset.id));
    });
  }

  get view(): PartyView | null {
    return this.party;
  }

  setParty(p: PartyView | null): void {
    this.party = p;
    this.render();
  }

  setTuples(list: PartyTuple[] | undefined): void {
    this.tuples.clear();
    for (const t of list ?? []) this.tuples.set(t[0], t);
    this.render();
  }

  render(): void {
    const p = this.party;
    if (!p) {
      if (this.lastHtml) this.el.innerHTML = this.lastHtml = '';
      return;
    }
    const me = this.selfId();
    const lead = p.leader === me;
    const rows = p.members
      .filter((m) => m.id !== me)
      .map((m) => {
        const t = this.tuples.get(m.id);
        const hp = t?.[1] ?? 0;
        const mp = t?.[2] ?? 0;
        const dead = t?.[5] === 1;
        const level = t?.[6] ?? m.level;
        const sect = getSect(m.sectId);
        const color = sect ? `#${sect.color.toString(16).padStart(6, '0')}` : '#888';
        return `<div class="pm ${dead ? 'dead' : ''}" data-id="${m.id}">
          <div class="pm-name"><span class="pm-dot" style="background:${color}"></span>${p.leader === m.id ? '♛ ' : ''}${esc(m.name)} <span class="tip-meta">Cấp ${level}</span>
          ${lead ? `<span class="pm-tools"><button data-act="lead" data-id="${m.id}" title="Chuyển đội trưởng">♛</button><button data-act="kick" data-id="${m.id}" title="Mời ra khỏi đội">✕</button></span>` : ''}</div>
          <div class="bar hp mini"><div class="fill" style="width:${dead ? 0 : hp}%"></div></div>
          <div class="bar mp mini"><div class="fill" style="width:${mp}%"></div></div></div>`;
      })
      .join('');
    const html = `<div class="panel party-inner"><div class="pf-head">Tổ đội ${p.members.length}/5${lead ? ' · bạn là đội trưởng' : ''}<button data-act="leave" title="Rời tổ đội">Rời</button></div>${rows}</div>`;
    if (html !== this.lastHtml) this.el.innerHTML = this.lastHtml = html;
  }
}

// ======================= Lời mời (tổ đội, giao dịch) =======================

export class RequestPrompts {
  private el: HTMLElement;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'request-prompts';
    root.appendChild(this.el);
  }

  /** Hiện một lời mời có hai nút; tự ẩn sau `timeoutSec` (tính là từ chối). */
  show(text: string, onAnswer: (accept: boolean) => void, timeoutSec = 60): void {
    const box = document.createElement('div');
    box.className = 'panel request';
    box.innerHTML = `<p></p><div class="row"><button class="yes">Đồng ý</button><button class="no">Từ chối</button></div>`;
    box.querySelector('p')!.textContent = text;
    let done = false;
    const answer = (v: boolean) => {
      if (done) return;
      done = true;
      box.remove();
      onAnswer(v);
    };
    box.querySelector('.yes')!.addEventListener('click', () => answer(true));
    box.querySelector('.no')!.addEventListener('click', () => answer(false));
    setTimeout(() => answer(false), timeoutSec * 1000);
    this.el.appendChild(box);
  }

  get count(): number {
    return this.el.children.length;
  }
}

// ======================= Giao dịch =======================

export class TradeWindow extends GameWindow {
  private goldInput!: HTMLInputElement;

  constructor(
    root: HTMLElement,
    private st: UiState,
    private act: UiActions,
  ) {
    super(root, 'Giao dịch', 'trade-window', () => {
      // Đóng cửa sổ khi còn giao dịch = hủy.
      if (this.st.trade) this.act.send({ t: 'trade_cancel' });
    });
  }

  /** Thêm / bỏ một ô túi khỏi đề nghị (chuột phải trong túi khi đang giao dịch). */
  toggleSlot(slot: number): void {
    const t = this.st.trade;
    if (!t) return;
    const slots = t.mine.items.map((i) => i.slot);
    const i = slots.indexOf(slot);
    if (i >= 0) slots.splice(i, 1);
    else if (slots.length >= TRADE_MAX_ITEMS) return this.act.flash(`Tối đa ${TRADE_MAX_ITEMS} món.`);
    else slots.push(slot);
    this.act.send({ t: 'trade_offer', slots, gold: t.mine.gold });
  }

  render(): void {
    const t = this.st.trade;
    if (!t) return this.close();
    if (!this.isOpen) return;
    this.setTitle(`Giao dịch với ${t.partnerName}`);
    const sideHtml = (s: TradeSideView, mine: boolean) => {
      const items = s.items
        .map((i) => {
          const def = getItem(i.id);
          return def
            ? `<div class="trade-item" data-slot="${i.slot}" data-mine="${mine ? 1 : 0}" data-id="${i.id}" data-n="${i.n}" data-e="${i.e ?? 0}">${itemIconHtml(def, i.n, i.e)}<span style="color:${RARITY_COLORS[def.rarity]}">${esc(def.name)}${i.e ? ` +${i.e}` : ''}</span></div>`
            : '';
        })
        .join('');
      const state = s.confirmed ? '<span class="tip-good">Đã xác nhận</span>' : s.locked ? '<span class="tip-hint">Đã khóa</span>' : '<span class="tip-meta">Đang chọn đồ</span>';
      const gold = mine
        ? `<label class="trade-gold">Vàng: <input type="number" min="0" max="${this.st.gold}" value="${s.gold}" /></label>`
        : `<div class="trade-gold">Vàng: <b class="gold">${s.gold.toLocaleString('vi-VN')}</b></div>`;
      return `<div class="trade-side ${s.locked ? 'locked' : ''}"><div class="q-title">${mine ? 'Bạn đưa' : esc(t.partnerName) + ' đưa'} · ${state}</div>
        <div class="trade-items">${items || '<span class="tip-meta">Chưa có món nào</span>'}</div>${gold}</div>`;
    };
    const bothLocked = t.mine.locked && t.theirs.locked;
    this.body.innerHTML = `<div class="trade-cols">${sideHtml(t.mine, true)}${sideHtml(t.theirs, false)}</div>
      <div class="tip-meta">Chuột phải vật phẩm trong túi để thêm/bỏ. Đổi đề nghị thì cả hai phải khóa lại.</div>
      <div class="npc-buttons">
        <button class="lock" ${t.mine.locked ? 'disabled' : ''}>Khóa đề nghị</button>
        <button class="primary confirm" ${!bothLocked || t.mine.confirmed ? 'disabled' : ''}>Xác nhận</button>
        <button class="cancel">Hủy</button></div>`;
    this.goldInput = this.body.querySelector('.trade-gold input') as HTMLInputElement;
    this.goldInput?.addEventListener('change', () => {
      const v = Math.max(0, Math.min(this.st.gold, Math.floor(Number(this.goldInput.value) || 0)));
      this.act.send({ t: 'trade_offer', slots: t.mine.items.map((i) => i.slot), gold: v });
    });
    this.body.querySelector('.lock')!.addEventListener('click', () => this.act.send({ t: 'trade_lock' }));
    this.body.querySelector('.confirm')!.addEventListener('click', () => this.act.send({ t: 'trade_confirm' }));
    this.body.querySelector('.cancel')!.addEventListener('click', () => this.act.send({ t: 'trade_cancel' }));
    this.body.querySelectorAll<HTMLElement>('.trade-item').forEach((el) => {
      if (el.dataset.mine === '1') el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.toggleSlot(Number(el.dataset.slot));
      });
      bindTooltip(el, () => {
        const def = getItem(el.dataset.id!);
        return def ? itemTooltip(def, this.st.sect, this.st.level, { count: Number(el.dataset.n), e: Number(el.dataset.e) }) : null;
      });
    });
  }
}

export function tradeHasSlot(t: TradeView | null, slot: number): boolean {
  return !!t?.mine.items.some((i) => i.slot === slot);
}
