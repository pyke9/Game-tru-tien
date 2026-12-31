import { ELEMENTS, applyRoot, type ElementId } from '../../../shared/elements';
import { petBonus } from '../../../shared/data/spiritPets';
import { EQUIP_SLOTS, EQUIP_SLOT_NAMES, RARITY_COLORS, getItem, type EquipSlot } from '../../../shared/data/items';
import { getNpc } from '../../../shared/data/npcs';
import type { QuestLog } from '../../../shared/data/quests';
import type { SectDef } from '../../../shared/data/sects';
import { BAG_SIZE, characterStats, emptyBag, equipError, type Bag, type EnhanceMap, type Equipment } from '../../../shared/inventory';
import { computeStats, expToNext, realmForLevel } from '../../../shared/progression';
import { activePerk, shopPrice, type KinView } from '../../../shared/kin';
import type { ClientMessage, SelfCombat } from '../../../shared/protocol';
import type { TradeView } from '../../../shared/social';
import { GameWindow, bindTooltip, confirmBox, esc, itemIconHtml, itemTooltip } from './window';
import type { Wearer } from '../../../shared/itemInsight';
import { glyph, type Glyph } from './icons';

/** Hình mờ gợi ý loại đồ của ô đang trống. */
const EMPTY_SLOT_GLYPHS: Record<EquipSlot, Glyph> = { weapon: 'sword', head: 'hood', body: 'robe', feet: 'boots', ring: 'ring' };

/** Trạng thái phía client mà các cửa sổ đọc để vẽ. Game cập nhật khi server gửi tin. */
export interface UiState {
  sect: SectDef;
  root?: ElementId | null;
  level: number;
  exp: number;
  gold: number;
  bag: Bag;
  eq: Equipment;
  enh: EnhanceMap;
  quests: QuestLog;
  me: SelfCombat | null;
  kin: KinView | null;
  sketch: import('../../../shared/sketch').SketchSave | null;
  path: import('../../../shared/path').PathView | null;
  /** Việc ngoài thực địa quanh chỗ đứng. */
  field?: import('../../../shared/field').FieldView | null;
  /** NPC đang mở cửa hàng (để chuột phải trong túi = bán). */
  shopNpc: string | null;
  /** Giao dịch đang diễn ra (chuột phải trong túi = thêm/bỏ khỏi đề nghị). */
  trade: TradeView | null;
  /** Lò rèn đang mở ở thẻ cường hóa (chuột phải trang bị trong túi = chọn để cường hóa). */
  forgeOpen: boolean;
  /** Tên bang (null nếu chưa có). */
  guild: string | null;
}

export function initialUiState(sect: SectDef, level: number, exp: number): UiState {
  return { sect, level, exp, gold: 0, bag: emptyBag(), eq: {}, enh: {}, quests: { active: {}, done: [] }, me: null, kin: null, sketch: null, path: null, shopNpc: null, trade: null, forgeOpen: false, guild: null };
}

/** Người đang xem món đồ, để tính món đó đổi chiêu và sức chịu đòn ra sao. */
export function wearerOf(st: UiState): Wearer {
  return {
    sect: st.sect, level: st.level, eq: st.eq, enh: st.enh, root: st.root, dao: st.me?.dao,
    pet: petBonus(st.me?.pets?.find((p) => p.id === st.me?.activePet)),
  };
}

export interface UiActions {
  send(msg: ClientMessage): void;
  flash(text: string): void;
  /** Thêm/bỏ ô túi khỏi đề nghị giao dịch. */
  tradeToggle?(slot: number): void;
  /** Chọn món để cường hóa (ô túi hoặc ô trang bị). */
  forgeSelect?(src: number | EquipSlot): void;
}

// ======================= Túi đồ =======================

export class BagWindow extends GameWindow {
  private slots: HTMLElement[] = [];
  private goldEl: HTMLElement;
  private dragFrom: number | null = null;

  constructor(root: HTMLElement, private st: UiState, private act: UiActions) {
    super(root, 'Túi đồ (B)', 'bag-window');
    this.body.innerHTML = `<div class="bag-grid"></div><div class="bag-foot"><span class="gold"></span><span class="bag-help">Chuột phải: dùng / mặc / bán · Kéo: đổi chỗ · Kéo ra ngoài: hủy</span></div>`;
    const grid = this.body.querySelector('.bag-grid')!;
    this.goldEl = this.body.querySelector('.gold')!;
    for (let i = 0; i < BAG_SIZE; i++) {
      const el = document.createElement('div');
      el.className = 'bag-slot';
      el.draggable = true;
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        void this.rightClick(i);
      });
      el.addEventListener('dblclick', () => void this.rightClick(i));
      el.addEventListener('dragstart', (e) => {
        if (!this.st.bag[i]) return e.preventDefault();
        this.dragFrom = i;
        e.dataTransfer!.setData('text/plain', `bag:${i}`);
        e.dataTransfer!.effectAllowed = 'move';
      });
      el.addEventListener('dragover', (e) => e.preventDefault());
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        const src = e.dataTransfer!.getData('text/plain');
        if (src.startsWith('bag:')) this.act.send({ t: 'move', from: Number(src.slice(4)), to: i });
        else if (src.startsWith('eq:')) this.act.send({ t: 'unequip', eq: src.slice(3) as EquipSlot });
        this.dragFrom = null;
      });
      el.addEventListener('dragend', (e) => {
        const from = this.dragFrom;
        this.dragFrom = null;
        if (from === null || e.dataTransfer!.dropEffect !== 'none') return;
        // Thả ra ngoài mọi cửa sổ (vào vùng game) = hủy vật phẩm
        const under = document.elementFromPoint(e.clientX, e.clientY);
        if (under?.closest('.window')) return;
        const s = this.st.bag[from];
        const def = s && getItem(s.id);
        if (!def) return;
        void confirmBox(`Hủy ${def.name}${s!.n > 1 ? ` ×${s!.n}` : ''}? Vật phẩm sẽ mất vĩnh viễn.`, 'Hủy vật phẩm').then((ok) => {
          if (ok) this.act.send({ t: 'destroy', slot: from });
        });
      });
      bindTooltip(el, () => {
        const s = this.st.bag[i];
        const def = s && getItem(s.id);
        if (!def) return null;
        const hint = this.st.trade
          ? 'Chuột phải: thêm/bỏ khỏi giao dịch'
          : this.st.forgeOpen && def.kind === 'equip'
          ? 'Chuột phải: chọn để cường hóa'
          : this.st.shopNpc
          ? def.sell > 0 ? 'Chuột phải: bán' : ''
          : def.kind === 'equip' ? 'Chuột phải: trang bị' : def.use ? 'Chuột phải: dùng' : '';
        return itemTooltip(def, this.st.sect, this.st.level, {
          count: s!.n,
          e: s!.e,
          compare: def.slot ? this.st.eq[def.slot] : undefined,
          compareE: def.slot ? this.st.enh[def.slot] : undefined,
          wearer: wearerOf(this.st),
          hint,
        });
      });
      grid.appendChild(el);
      this.slots.push(el);
    }
  }

  private async rightClick(i: number): Promise<void> {
    const s = this.st.bag[i];
    const def = s && getItem(s.id);
    if (!def) return;
    if (this.st.trade) {
      if (def.kind === 'quest') return this.act.flash('Không thể giao dịch vật phẩm nhiệm vụ.');
      return this.act.tradeToggle?.(i);
    }
    if (this.st.forgeOpen && def.kind === 'equip') return this.act.forgeSelect?.(i);
    if (this.st.shopNpc) {
      if (def.sell <= 0) return this.act.flash('Món này không bán được.');
      // Trang bị luôn hỏi lại: tránh bán nhầm khi định chuột phải để mặc.
      if (def.kind === 'equip' || def.rarity === 'rare' || def.rarity === 'epic') {
        if (!(await confirmBox(`Bán ${def.name}${s!.e ? ` +${s!.e} (mất cấp cường hóa)` : ''} với giá ${def.sell * s!.n} vàng?`, 'Bán'))) return;
      }
      this.act.send({ t: 'sell', npc: this.st.shopNpc, slot: i, n: s!.n });
      return;
    }
    if (def.kind === 'equip') {
      const err = equipError(def, this.st.sect, this.st.level);
      if (err) return this.act.flash(err);
      this.act.send({ t: 'equip', slot: i });
    } else if (def.use) this.act.send({ t: 'use', slot: i });
    else this.act.flash('Không dùng được vật phẩm này.');
  }

  render(): void {
    if (!this.isOpen) return;
    this.goldEl.textContent = `${this.st.gold.toLocaleString('vi-VN')} vàng`;
    this.st.bag.forEach((s, i) => {
      const def = s && getItem(s.id);
      const html = def ? itemIconHtml(def, s!.n, s!.e) : '';
      if (this.slots[i].dataset.html !== html) {
        this.slots[i].innerHTML = html;
        this.slots[i].dataset.html = html;
      }
      const unusable = def?.kind === 'equip' && !!equipError(def, this.st.sect, this.st.level);
      this.slots[i].classList.toggle('unusable', unusable);
      this.slots[i].classList.toggle('offered', !!this.st.trade?.mine.items.some((x) => x.slot === i));
    });
  }
}

// ======================= Nhân vật =======================

const STAT_ROWS: [string, (s: ReturnType<typeof computeStats>) => string | number][] = [
  ['Sinh lực', (s) => s.maxHp],
  ['Linh lực', (s) => s.maxMp],
  ['Ngoại công', (s) => s.physAtk],
  ['Nội công', (s) => s.magicAtk],
  ['Ngoại phòng', (s) => s.physDef],
  ['Nội phòng', (s) => s.magicDef],
  ['Chính xác', (s) => s.accuracy],
  ['Né tránh', (s) => s.evasion],
  ['Bạo kích', (s) => `${s.critChance.toFixed(1)}%`],
  ['ST bạo kích', (s) => `${150 + s.critDamage}%`],
  ['Tốc độ chạy', (s) => `${s.moveSpeed} m/s`],
  ['Tầm đánh', (s) => `${s.attackRange} m`],
];

export class CharacterWindow extends GameWindow {
  constructor(root: HTMLElement, private st: UiState, private act: UiActions, private name: () => string) {
    super(root, 'Nhân vật (C)', 'char-window');
  }

  render(): void {
    if (!this.isOpen) return;
    const { sect, level, eq, enh } = this.st;
    const base = computeStats(sect, level);
    const { root } = this.st;
    const full = applyRoot(characterStats(sect, level, eq, enh, petBonus(this.st.me?.pets?.find(p => p.id === this.st.me?.activePet))), root);
    const slots = EQUIP_SLOTS.map((slot) => {
      const id = eq[slot];
      const def = id ? getItem(id) : undefined;
      return `<div class="eq-row" data-slot="${slot}" draggable="${!!def}">
        ${def ? itemIconHtml(def) : `<div class="icon empty">${glyph(EMPTY_SLOT_GLYPHS[slot])}</div>`}
        <span class="eq-name">${EQUIP_SLOT_NAMES[slot]}</span>
        <span class="eq-item" style="color:${def ? RARITY_COLORS[def.rarity] : 'var(--muted)'}">${def ? esc(def.name) : '— trống —'}${def && enh[slot] ? ` <span class="enh">+${enh[slot]}</span>` : ''}</span></div>`;
    }).join('');
    const stats = STAT_ROWS.map(([label, f]) => {
      const a = f(base);
      const b = f(full);
      const up = b !== a;
      return `<tr><td>${label}</td><td class="${up ? 'tip-good' : ''}">${b}</td></tr>`;
    }).join('');
    const a = full.attributes;
    const need = expToNext(level);
    this.body.innerHTML = `
      <div class="char-head"><b>${esc(this.name())}</b><br/>${esc(sect.name)} · ${realmForLevel(level).name} · Cấp ${level}
      <br/>${root ? `<span class="el-tag" style="--el:${ELEMENTS[root].css}">${ELEMENTS[root].name}</span> linh căn` : '<span class="tip-meta">Chưa thức tỉnh linh căn (P)</span>'}
      <br/><span class="tip-meta">Kinh nghiệm ${this.st.exp.toLocaleString('vi-VN')} / ${need ? need.toLocaleString('vi-VN') : 'tối đa'}</span></div>
      <div class="char-cols">
        <div class="eq-list">${slots}<div class="tip-meta">Chuột phải hoặc kéo vào túi để tháo.</div></div>
        <div><table class="stat-table">${stats}</table>
        <div class="tip-meta">Thể ${a.the.toFixed(0)} · Lực ${a.luc.toFixed(0)} · Linh ${a.linh.toFixed(0)} · Thân ${a.than.toFixed(0)}</div></div>
      </div>`;
    this.body.querySelectorAll<HTMLElement>('.eq-row').forEach((row) => {
      const slot = row.dataset.slot as EquipSlot;
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!this.st.eq[slot]) return;
        if (this.st.forgeOpen) this.act.forgeSelect?.(slot);
        else this.act.send({ t: 'unequip', eq: slot });
      });
      row.addEventListener('dblclick', () => this.st.eq[slot] && this.act.send({ t: 'unequip', eq: slot }));
      row.addEventListener('dragstart', (e) => e.dataTransfer!.setData('text/plain', `eq:${slot}`));
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const src = e.dataTransfer!.getData('text/plain');
        if (src.startsWith('bag:')) this.act.send({ t: 'equip', slot: Number(src.slice(4)) });
      });
      bindTooltip(row, () => {
        const id = this.st.eq[slot];
        const def = id ? getItem(id) : undefined;
        return def
          ? itemTooltip(def, this.st.sect, this.st.level, {
              e: this.st.enh[slot],
              hint: this.st.forgeOpen ? 'Chuột phải: chọn để cường hóa' : 'Chuột phải: tháo ra',
            })
          : null;
      });
    });
  }
}

// ======================= Cửa hàng =======================

export class ShopWindow extends GameWindow {
  constructor(root: HTMLElement, private st: UiState, private act: UiActions, onClose: () => void) {
    super(root, 'Cửa hàng', 'shop-window', onClose);
  }

  openFor(npcId: string): void {
    const npc = getNpc(npcId);
    if (!npc?.shop) return;
    this.st.shopNpc = npcId;
    this.setTitle(`${npc.name} · ${npc.title}`);
    this.open();
    this.render();
  }

  render(): void {
    if (!this.isOpen || !this.st.shopNpc) return;
    const npc = getNpc(this.st.shopNpc)!;
    // Vũ khí phái khác vẫn có trong tiệm nhưng ẩn đi cho gọn.
    const list = npc.shop!.map((id) => getItem(id)!).filter((d) => !d.sectId || d.sectId === this.st.sect.id);
    const perk = activePerk(this.st.kin ?? undefined, this.st.quests.done);
    this.body.innerHTML = `<div class="shop-list">${list
      .map((d) => {
        const err = d.kind === 'equip' ? equipError(d, this.st.sect, this.st.level) : null;
        const price = shopPrice(npc.id, d, perk);
        const poor = this.st.gold < price;
        return `<div class="shop-row" data-id="${d.id}">${itemIconHtml(d)}
          <div class="shop-info"><span style="color:${RARITY_COLORS[d.rarity]}">${esc(d.name)}</span>
          <span class="tip-meta ${err ? 'tip-bad' : ''}">${d.level && d.level > 1 ? `Cấp ${d.level} · ` : ''}${price < d.buy ? `<s>${d.buy}</s> ` : ''}${price} vàng</span></div>
          <button data-n="1" ${poor ? 'disabled' : ''}>Mua</button>${d.stack > 1 ? `<button data-n="5" ${this.st.gold < price * 5 ? 'disabled' : ''}>×5</button>` : ''}</div>`;
      })
      .join('')}</div><div class="tip-meta shop-help">Có ${this.st.gold.toLocaleString('vi-VN')} vàng · Chuột phải vật phẩm trong túi để bán.</div>`;
    this.body.querySelectorAll<HTMLElement>('.shop-row').forEach((row) => {
      const id = row.dataset.id!;
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => this.act.send({ t: 'buy', npc: this.st.shopNpc!, item: id, n: Number(b.dataset.n) })),
      );
      bindTooltip(row, () => {
        const def = getItem(id)!;
        return itemTooltip(def, this.st.sect, this.st.level, {
          compare: def.slot ? this.st.eq[def.slot] : undefined,
          compareE: def.slot ? this.st.enh[def.slot] : undefined,
          wearer: wearerOf(this.st),
        });
      });
    });
  }
}
