import { BONUS_NAMES, EQUIP_SLOTS, EQUIP_SLOT_NAMES, RARITY_COLORS, getItem, type BonusStat, type EquipSlot } from '../../../shared/data/items';
import { getNpc } from '../../../shared/data/npcs';
import { recipesOf, type RecipeDef } from '../../../shared/data/recipes';
import { PERK } from '../../../shared/kin';
import { perkOf } from './kinUi';
import { ENHANCE_CHARM, ENHANCE_STONE, MAX_ENHANCE, enhanceCost, enhancedBonus } from '../../../shared/forge';
import { countItem } from '../../../shared/inventory';
import type { UiActions, UiState } from './inventoryUi';
import { GameWindow, bindTooltip, esc, itemIconHtml, itemTooltip } from './window';
import { isGlowUp } from '../../../shared/glow';
import { audio } from '../audio/audio';

type Tab = 'enhance' | 'craft';
/** Thời lượng hiệu ứng lên mốc trong cửa sổ lò rèn, khớp `GLOW_UP_TIME` của model. */
const GLOW_UP_MS = 1200;

/** Lò rèn / lò luyện của NPC: thẻ cường hóa (nếu NPC có lò rèn) và thẻ chế tạo (công thức của NPC). */
export class ForgeWindow extends GameWindow {
  npc: string | null = null;
  private tab: Tab = 'enhance';
  /** Món đang chọn để cường hóa. */
  private src: number | EquipSlot | null = null;
  private charm = false;
  private result: { ok: boolean; text: string } | null = null;
  /** Hạn hiệu ứng lên mốc Enhance_Glow trong cửa sổ (ms, `performance.now`). */
  private glowUpUntil = 0;

  constructor(
    root: HTMLElement,
    private st: UiState,
    private act: UiActions,
    onClose: () => void,
  ) {
    super(root, 'Lò rèn', 'forge-window', () => {
      this.st.forgeOpen = false;
      onClose();
    });
  }

  openFor(npcId: string, tab: Tab): void {
    const npc = getNpc(npcId);
    if (!npc) return;
    this.npc = npcId;
    this.tab = tab === 'enhance' && npc.forge ? 'enhance' : 'craft';
    this.result = null;
    this.setTitle(`${npc.name} · ${this.tab === 'enhance' ? 'Cường hóa' : 'Chế tạo'}`);
    this.open();
    this.syncState();
    this.render();
  }

  private syncState(): void {
    this.st.forgeOpen = this.isOpen && this.tab === 'enhance';
  }

  select(src: number | EquipSlot): void {
    this.src = src;
    this.result = null;
    this.render();
  }

  /**
   * Kết quả cường hóa. Vũ khí lên mốc Enhance_Glow mới (3.8): cửa sổ phát hiệu ứng lên mốc và âm `glowUp`.
   * Trả true khi lên mốc để Game phát hiệu ứng trên Character_Model.
   */
  showResult(ok: boolean, text: string, item?: string, from = 0, to = 0): boolean {
    const up = ok && !!item && getItem(item)?.slot === 'weapon' && isGlowUp(from, to);
    this.result = { ok, text };
    this.glowUpUntil = up ? performance.now() + GLOW_UP_MS : 0;
    if (up) audio.play('glowUp');
    this.render();
    return up;
  }

  /** Món đang chọn: id + cấp, hoặc null nếu ô đã trống / đổi món. */
  private selected(): { id: string; e: number } | null {
    if (this.src === null) return null;
    if (typeof this.src === 'number') {
      const s = this.st.bag[this.src];
      return s && getItem(s.id)?.kind === 'equip' ? { id: s.id, e: s.e ?? 0 } : null;
    }
    const id = this.st.eq[this.src];
    return id ? { id, e: this.st.enh[this.src] ?? 0 } : null;
  }

  render(): void {
    if (!this.isOpen || !this.npc) return;
    const npc = getNpc(this.npc)!;
    const tabs = [npc.forge ? 'enhance' : null, recipesOf(npc.id).length ? 'craft' : null].filter(Boolean) as Tab[];
    const head = tabs.length > 1
      ? `<div class="forge-tabs">${tabs.map((t) => `<button data-tab="${t}" class="${t === this.tab ? 'on' : ''}">${t === 'enhance' ? 'Cường hóa' : 'Chế tạo'}</button>`).join('')}</div>`
      : '';
    this.body.innerHTML = head + (this.tab === 'enhance' ? this.enhanceHtml() : this.craftHtml());
    this.body.querySelectorAll<HTMLButtonElement>('.forge-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        this.tab = b.dataset.tab as Tab;
        this.setTitle(`${npc.name} · ${this.tab === 'enhance' ? 'Cường hóa' : 'Chế tạo'}`);
        this.syncState();
        this.render();
      }),
    );
    if (this.tab === 'enhance') this.bindEnhance();
    else this.bindCraft();
  }

  // ---------- Cường hóa ----------

  private enhanceHtml(): string {
    const st = this.st;
    // Danh sách: đồ đang mặc trước, rồi trang bị trong túi.
    const rows: string[] = [];
    for (const slot of EQUIP_SLOTS) {
      const id = st.eq[slot];
      const def = id ? getItem(id) : undefined;
      if (!def) continue;
      rows.push(this.pickRow(`eq:${slot}`, def.id, st.enh[slot] ?? 0, `Đang mặc · ${EQUIP_SLOT_NAMES[slot]}`, this.src === slot));
    }
    st.bag.forEach((s, i) => {
      const def = s && getItem(s.id);
      if (def?.kind === 'equip') rows.push(this.pickRow(`bag:${i}`, def.id, s!.e ?? 0, 'Trong túi', this.src === i));
    });
    const list = `<div class="forge-list">${rows.join('') || '<span class="tip-meta">Không có trang bị nào.</span>'}</div>`;

    const sel = this.selected();
    let detail = '<div class="forge-detail tip-meta">Chọn một trang bị bên trái (hoặc chuột phải trang bị trong túi / khung nhân vật).</div>';
    if (sel) {
      const def = getItem(sel.id)!;
      const cost = enhanceCost(def, sel.e, perkOf(st) === 'han_thiet' ? PERK.enhanceGold : 1);
      // Lên mốc Enhance_Glow (3.8): khung chi tiết lóe sáng và dòng báo vũ khí phát sáng mới.
      const glowUp = performance.now() < this.glowUpUntil;
      const banner = glowUp ? '<div class="forge-glow-banner">✦ Vũ khí đạt mốc phát sáng mới ✦</div>' : '';
      const name = `${banner}<div class="tip-name" style="color:${RARITY_COLORS[def.rarity]}">${esc(def.name)}${sel.e ? ` <span class="enh">+${sel.e}</span>` : ''}</div>`;
      const cls = `forge-detail${glowUp ? ' forge-glow-up' : ''}`;
      if (!cost) {
        detail = `<div class="${cls}">${name}<p class="tip-good">Đã đạt +${MAX_ENHANCE}, không thể cường hóa thêm.</p></div>`;
      } else {
        const now = enhancedBonus(def, sel.e);
        const next = enhancedBonus(def, sel.e + 1);
        const stats = (Object.keys(now) as BonusStat[])
          .map((k) => `<tr><td>${BONUS_NAMES[k]}</td><td>${now[k]}</td><td class="tip-good">→ ${next[k]}</td></tr>`)
          .join('');
        const stones = countItem(st.bag, ENHANCE_STONE);
        const charms = countItem(st.bag, ENHANCE_CHARM);
        const okStone = stones >= cost.stones;
        const okGold = st.gold >= cost.gold;
        if (this.charm && (!cost.risky || charms === 0)) this.charm = false;
        const risk = cost.risky
          ? `<div class="tip-bad">Thất bại sẽ tụt xuống +${sel.e - 1}.</div>
             <label class="forge-charm ${charms ? '' : 'tip-meta'}"><input type="checkbox" ${this.charm ? 'checked' : ''} ${charms ? '' : 'disabled'} />
             Dùng Hộ Mạch Phù (có ${charms}) — chỉ mất khi thất bại, giữ nguyên cấp</label>`
          : '<div class="tip-meta">Thất bại chỉ mất nguyên liệu, không tụt cấp.</div>';
        detail = `<div class="${cls}">${name}
          <div class="tip-meta">+${sel.e} → +${sel.e + 1} · Tỉ lệ thành công <b class="${cost.rate < 0.5 ? 'tip-bad' : 'tip-good'}">${Math.round(cost.rate * 100)}%</b></div>
          <table class="stat-table forge-stats">${stats}</table>
          <div class="${okStone ? '' : 'tip-bad'}">Luyện Khí Thạch: ${stones} / ${cost.stones}</div>
          <div class="${okGold ? '' : 'tip-bad'}">Vàng: ${cost.gold.toLocaleString('vi-VN')} (có ${st.gold.toLocaleString('vi-VN')})</div>
          ${risk}
          ${this.result ? `<div class="forge-result ${this.result.ok ? 'ok' : 'fail'}">${esc(this.result.text)}</div>` : ''}
          <div class="npc-buttons"><button class="primary do-enhance" ${okStone && okGold ? '' : 'disabled'}>Cường hóa</button></div>
          <div class="tip-meta">Luyện Khí Thạch: chế tạo ở thẻ Chế tạo hoặc nhặt từ quái. Hộ Mạch Phù: Thanh Y luyện.</div></div>`;
      }
    }
    return `<div class="forge-cols">${list}${detail}</div>`;
  }

  private pickRow(key: string, id: string, e: number, where: string, active: boolean): string {
    const def = getItem(id)!;
    return `<div class="forge-pick ${active ? 'on' : ''}" data-key="${key}" data-id="${id}" data-e="${e}">${itemIconHtml(def, 1, e)}
      <div><span style="color:${RARITY_COLORS[def.rarity]}">${esc(def.name)}${e ? ` +${e}` : ''}</span><br/><span class="tip-meta">${where}</span></div></div>`;
  }

  private bindEnhance(): void {
    this.body.querySelectorAll<HTMLElement>('.forge-pick').forEach((el) => {
      el.addEventListener('click', () => {
        const [kind, v] = el.dataset.key!.split(':');
        this.select(kind === 'bag' ? Number(v) : (v as EquipSlot));
      });
      bindTooltip(el, () => {
        const def = getItem(el.dataset.id!);
        return def ? itemTooltip(def, this.st.sect, this.st.level, { e: Number(el.dataset.e) }) : null;
      });
    });
    this.body.querySelector<HTMLInputElement>('.forge-charm input')?.addEventListener('change', (e) => {
      this.charm = (e.target as HTMLInputElement).checked;
    });
    this.body.querySelector('.do-enhance')?.addEventListener('click', () => {
      if (this.src === null || !this.npc) return;
      this.result = null;
      this.act.send({ t: 'enhance', npc: this.npc, src: this.src, charm: this.charm });
    });
  }

  // ---------- Chế tạo ----------

  private craftable(r: RecipeDef): number {
    let max = Math.floor(this.st.gold / Math.max(1, r.gold));
    for (const i of r.inputs) max = Math.min(max, Math.floor(countItem(this.st.bag, i.id, true) / i.n));
    return Math.max(0, max);
  }

  private craftHtml(): string {
    const list = recipesOf(this.npc!).filter((r) => !r.sectId || r.sectId === this.st.sect.id);
    const rows = list
      .map((r) => {
        const out = getItem(r.out)!;
        const max = this.craftable(r);
        const lowLevel = this.st.level < r.level;
        const inputs = r.inputs
          .map((i) => {
            const have = countItem(this.st.bag, i.id, true);
            return `<span class="${have >= i.n ? '' : 'tip-bad'}">${esc(getItem(i.id)!.name)} ${have}/${i.n}</span>`;
          })
          .join(' · ');
        return `<div class="craft-row" data-id="${r.id}" data-out="${r.out}">${itemIconHtml(out, r.outN)}
          <div class="craft-info"><span style="color:${RARITY_COLORS[out.rarity]}">${esc(out.name)}${r.outN > 1 ? ` ×${r.outN}` : ''}</span>
          ${r.level > 1 ? `<span class="tip-meta ${lowLevel ? 'tip-bad' : ''}"> · cấp ${r.level}</span>` : ''}
          <div class="craft-inputs">${inputs}${r.gold ? ` · <span class="${this.st.gold >= r.gold ? '' : 'tip-bad'}">${r.gold} vàng</span>` : ''}</div></div>
          <button data-n="1" ${max >= 1 && !lowLevel ? '' : 'disabled'}>Chế</button>
          ${out.stack > 1 ? `<button data-n="${Math.max(1, Math.min(max, 50))}" ${max >= 2 && !lowLevel ? '' : 'disabled'}>Tất cả${max >= 2 ? ` (${Math.min(max, 50)})` : ''}</button>` : ''}</div>`;
      })
      .join('');
    return `<div class="craft-list">${rows}</div><div class="tip-meta">Nguyên liệu là trang bị thì chỉ dùng món chưa cường hóa.</div>`;
  }

  private bindCraft(): void {
    this.body.querySelectorAll<HTMLElement>('.craft-row').forEach((row) => {
      row.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => this.act.send({ t: 'craft', npc: this.npc!, recipe: row.dataset.id!, n: Number(b.dataset.n) })),
      );
      bindTooltip(row.querySelector('.icon')!, () => {
        const def = getItem(row.dataset.out!);
        return def ? itemTooltip(def, this.st.sect, this.st.level) : null;
      });
    });
  }
}
