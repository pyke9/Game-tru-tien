import { BONUS_NAMES, EQUIP_SLOT_NAMES, RARITY_COLORS, RARITY_NAMES, getItem, type BonusStat, type ItemDef } from '../../../shared/data/items';
import { getSect, type SectDef } from '../../../shared/data/sects';
import { enhancedBonus } from '../../../shared/forge';
import { equipError } from '../../../shared/inventory';
import { itemImpact, itemSources, type Impact, type Wearer } from '../../../shared/itemInsight';
import { glyph, itemGlyph } from './icons';
import { itemPhoto, photo } from './jadeIcons';

/** Cửa sổ kéo được, có tiêu đề và nút đóng. Các cửa sổ túi đồ, nhân vật, nhiệm vụ, cửa hàng kế thừa. */
export class GameWindow {
  readonly el: HTMLElement;
  protected body: HTMLElement;
  private static z = 20;

  constructor(root: HTMLElement, title: string, cls: string, private onClose?: () => void) {
    this.el = document.createElement('div');
    this.el.className = `panel window ${cls}`;
    this.el.style.display = 'none';
    this.el.innerHTML = `<div class="win-title"><span></span><button class="win-close" title="Đóng (Esc)">✕</button></div><div class="win-body"></div>`;
    this.el.querySelector('.win-title span')!.textContent = title;
    this.body = this.el.querySelector('.win-body')!;
    this.el.querySelector('.win-close')!.addEventListener('click', () => this.close());
    this.el.addEventListener('mousedown', () => this.focus());
    this.makeDraggable(this.el.querySelector('.win-title')!);
    root.appendChild(this.el);
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  setTitle(t: string): void {
    this.el.querySelector('.win-title span')!.textContent = t;
  }

  open(): void {
    if (!this.isOpen) {
      this.el.style.display = '';
      this.render();
    }
    this.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.el.style.display = 'none';
    hideTooltip();
    this.onClose?.();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  focus(): void {
    this.el.style.zIndex = String(++GameWindow.z);
  }

  get zIndex(): number {
    return Number(this.el.style.zIndex || 0);
  }

  /** Vẽ lại nội dung; lớp con ghi đè. */
  render(): void {}

  private makeDraggable(handle: HTMLElement): void {
    handle.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).tagName === 'BUTTON') return;
      const r = this.el.getBoundingClientRect();
      const dx = e.clientX - r.left;
      const dy = e.clientY - r.top;
      const move = (ev: MouseEvent) => {
        this.el.style.left = `${Math.max(0, Math.min(window.innerWidth - 60, ev.clientX - dx))}px`;
        this.el.style.top = `${Math.max(0, Math.min(window.innerHeight - 30, ev.clientY - dy))}px`;
        this.el.style.right = 'auto';
        this.el.style.bottom = 'auto';
      };
      const up = () => {
        window.removeEventListener('mousemove', move);
        window.removeEventListener('mouseup', up);
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      e.preventDefault();
    });
  }
}

// ---------- Tooltip dùng chung ----------

let tip: HTMLElement | null = null;

export function showTooltip(html: string, x: number, y: number): void {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'panel item-tip';
    document.getElementById('ui')!.appendChild(tip);
  }
  tip.innerHTML = html;
  tip.style.display = '';
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  // Hết chỗ bên phải thì lật sang trái con trỏ, không che món đang xem.
  tip.style.left = `${x + 16 + w > window.innerWidth - 8 ? Math.max(8, x - 16 - w) : x + 16}px`;
  tip.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y - h / 2))}px`;
}

export function hideTooltip(): void {
  if (tip) tip.style.display = 'none';
}

/** Gắn tooltip cho một phần tử; html tính lúc rê chuột để luôn đúng trạng thái mới nhất. */
export function bindTooltip(el: HTMLElement, html: () => string | null): void {
  el.addEventListener('mousemove', (e) => {
    const h = html();
    if (h) showTooltip(h, e.clientX, e.clientY);
    else hideTooltip();
  });
  el.addEventListener('mouseleave', hideTooltip);
}

// ---------- Hiển thị vật phẩm ----------

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const KIND_NAMES = { equip: 'Trang bị', consumable: 'Đan dược', material: 'Nguyên liệu', quest: 'Vật phẩm nhiệm vụ' } as const;

/** Hai món cùng tốt hơn thì vẫn phải biết món nào nghiêng về lối chơi nào. */
const leaning = (i: Impact): string =>
  i.damage >= i.toughness * 2 ? ' · thiên về tấn công' : i.toughness >= i.damage * 2 ? ' · thiên về phòng thủ' : ' · cả công lẫn thủ';
const FITS: Record<Impact['fits'], [string, string]> = {
  better: ['tip-good', 'Tốt hơn món đang mặc'],
  attack: ['tip-pick', 'Hợp lối tấn công: mạnh tay hơn, đỡ đòn kém hơn'],
  defense: ['tip-pick', 'Hợp lối thủ: trụ lâu hơn, sát thương thấp hơn'],
  worse: ['tip-bad', 'Kém món đang mặc'],
  same: ['tip-meta', 'Không đổi sức chiến đấu'],
};
const num = (v: number) => Math.abs(v).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
const change = (v: number) => (Math.abs(v) < 0.5 ? '<span class="tip-meta">không đổi</span>' : `<span class="${v > 0 ? 'tip-good' : 'tip-bad'}">${v > 0 ? '+' : '−'}${num(v)}%</span>`);

/** Tác động lên chiêu và sức chịu đòn, ước tính với quái cùng cấp. */
function impactHtml(i: Impact, worn: boolean): string {
  const [cls, text] = FITS[i.fits];
  const skill = i.skill && i.skill.before !== i.skill.after ? `<div class="tip-meta">${esc(i.skill.name)}: ${num(i.skill.before)} → ${num(i.skill.after)}</div>` : '';
  return `<div class="tip-impact"><div class="tip-head">Khi mặc · ước tính với quái cùng cấp</div>
    <div>Sát thương chiêu <b>${change(i.damage)}</b></div>${skill}
    <div>Sức chịu đòn <b>${change(i.toughness)}</b></div>${i.heal === null ? '' : `<div>Trị thương <b>${change(i.heal)}</b></div>`}
    <div class="${cls}">${worn ? text : i.fits === 'better' ? 'Ô này đang trống, nên mặc' : text}${worn && i.fits === 'better' ? leaning(i) : ''}</div></div>`;
}

const sourceCache = new Map<string, string[]>();
function sourcesOf(def: ItemDef): string[] {
  let s = sourceCache.get(def.id);
  if (!s) sourceCache.set(def.id, (s = itemSources(def)));
  return s;
}

/** Nội dung tooltip của vật phẩm; `compare` là món đang mặc cùng ô để so sánh. */
export function itemTooltip(
  def: ItemDef,
  sect: SectDef,
  level: number,
  opts: { count?: number; compare?: string; compareE?: number; e?: number; hint?: string; wearer?: Wearer } = {},
): string {
  const lines: string[] = [];
  const e = opts.e ?? 0;
  lines.push(
    `${photo(itemPhoto(def))}<div class="tip-name" style="color:${RARITY_COLORS[def.rarity]}">${esc(def.name)}${e ? ` <span class="enh">+${e}</span>` : ''}${opts.count && opts.count > 1 ? ` ×${opts.count}` : ''}</div>`,
  );
  const kind = def.kind === 'equip' && def.slot ? EQUIP_SLOT_NAMES[def.slot] : KIND_NAMES[def.kind];
  lines.push(`<div class="tip-meta">${kind} · ${RARITY_NAMES[def.rarity]}</div>`);
  if (def.kind === 'equip') {
    const err = equipError(def, sect, level);
    if (def.level && def.level > 1) lines.push(`<div class="${def.level > level ? 'tip-bad' : ''}">Cần cấp ${def.level}</div>`);
    if (def.sectId) lines.push(`<div class="${def.sectId !== sect.id ? 'tip-bad' : ''}">Môn phái: ${esc(getSect(def.sectId)?.name ?? '')}</div>`);
    const cmpDef = opts.compare ? getItem(opts.compare) : undefined;
    const cmp = cmpDef ? enhancedBonus(cmpDef, opts.compareE ?? 0) : null;
    const mine = enhancedBonus(def, e);
    for (const [k, v] of Object.entries(mine) as [BonusStat, number][]) {
      let diff = '';
      if (cmp) {
        const d = v - (cmp[k] ?? 0);
        if (d !== 0) diff = ` <span class="${d > 0 ? 'tip-good' : 'tip-bad'}">(${d > 0 ? '+' : ''}${d})</span>`;
      }
      lines.push(`<div class="tip-stat">+${v} ${BONUS_NAMES[k]}${diff}</div>`);
    }
    if (cmp) {
      // Chỉ số món cũ có mà món mới không có
      for (const [k, v] of Object.entries(cmp) as [BonusStat, number][]) {
        if (!mine[k]) lines.push(`<div class="tip-stat tip-bad">${BONUS_NAMES[k]} (−${v})</div>`);
      }
      lines.push(`<div class="tip-meta">So với đang mặc: ${esc(cmpDef!.name)}${opts.compareE ? ` +${opts.compareE}` : ''}</div>`);
    }
    const impact = opts.wearer && (!def.sectId || def.sectId === sect.id) ? itemImpact(def, e, opts.wearer) : null;
    if (impact) lines.push(impactHtml(impact, !!cmp));
    if (err && !err.startsWith('Cần đạt') && !err.startsWith('Chỉ đệ tử')) lines.push(`<div class="tip-bad">${esc(err)}</div>`);
  }
  if (def.use && (def.use.hp || def.use.mp)) {
    const parts = [def.use.hp ? `${def.use.hp} sinh lực` : '', def.use.mp ? `${def.use.mp} linh lực` : ''].filter(Boolean);
    lines.push(`<div class="tip-stat">Hồi ${parts.join(', ')} · hồi chiêu ${def.use.cooldown}s</div>`);
  }
  const from = sourcesOf(def);
  if (from.length) lines.push(`<div class="tip-from"><b>Nguồn:</b> ${from.map(esc).join('; ')}.</div>`);
  lines.push(`<div class="tip-desc">${esc(def.description)}</div>`);
  if (def.sell > 0) lines.push(`<div class="tip-meta">Giá bán: ${def.sell} vàng</div>`);
  else if (def.kind !== 'quest') lines.push(`<div class="tip-meta">Không bán được</div>`);
  if (opts.hint) lines.push(`<div class="tip-hint">${opts.hint}</div>`);
  return lines.join('');
}

/** Ô vật phẩm: hình trên nền màu theo loại, viền và nét theo độ hiếm, số lượng ở góc. */
export function itemIconHtml(def: ItemDef, n = 1, e = 0): string {
  const g = itemGlyph(def);
  const potion = def.use?.hp ? ' life' : def.use?.mp ? ' mana' : '';
  return `<div class="icon kind-${def.kind}${potion}${def.slot ? ` slot-${def.slot}` : ''}" aria-label="${esc(def.name)}" style="border-color:${RARITY_COLORS[def.rarity]};color:${RARITY_COLORS[def.rarity]}">${g ? glyph(g) : `<span>${esc(def.name)}</span>`}${photo(itemPhoto(def))}${n > 1 ? `<b>${n}</b>` : ''}${e ? `<i class="enh">+${e}</i>` : ''}</div>`;
}

// ---------- Hộp xác nhận ----------

export function confirmBox(text: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ov = document.createElement('div');
    ov.className = 'overlay confirm';
    ov.innerHTML = `<div class="panel dialog"><p></p><div class="row"><button class="primary">${esc(okLabel)}</button><button>Hủy</button></div></div>`;
    ov.querySelector('p')!.textContent = text;
    const [ok, cancel] = ov.querySelectorAll('button');
    const done = (v: boolean) => {
      ov.remove();
      resolve(v);
    };
    ok.addEventListener('click', () => done(true));
    cancel.addEventListener('click', () => done(false));
    document.getElementById('ui')!.appendChild(ov);
  });
}
