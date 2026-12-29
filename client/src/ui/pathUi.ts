import { DHARMA, FORMS, VOW, VOWS, formSeconds, formText, getForm, goals, vowMods, vowReward, type Goal, type PathView } from '../../../shared/path';
import { REALMS } from '../../../shared/progression';
import type { MenuId } from './hud';
import { glyph, type Glyph } from './icons';
import type { UiState } from './inventoryUi';
import { GameWindow, esc } from './window';

export const FORM_GLYPHS: Record<string, Glyph> = { tram: 'swordStar', tran: 'mountain', sinh: 'lotus' };

const TABS = [['goals', 'Mục tiêu'], ['vow', 'Chí nguyện'], ['form', 'Pháp tướng']] as const;
type Tab = (typeof TABS)[number][0];

const bar = (k: number) => `<div class="path-bar"><div style="width:${Math.round(Math.max(0, Math.min(1, k)) * 100)}%"></div></div>`;
const dec = (n: number) => String(n).replace('.', ',');

/** Bảng Đạo đồ (R): mục tiêu gần, vừa, xa; chí nguyện nhiều ngày; pháp tướng của Hóa Thần. */
export class PathWindow extends GameWindow {
  private tab: Tab = 'goals';
  private html = '';
  private asking = false;

  constructor(
    root: HTMLElement,
    private st: UiState,
    private act: { open(id: MenuId): void; vow(id: string | null): void; form(id: string): void; exp(): number },
  ) {
    super(root, 'Đạo đồ (R)', 'kin-window path-window');
    this.body.addEventListener('click', (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset;
      if (!d) return;
      if (d.menu === 'path') this.tab = d.to as Tab;
      else if (d.menu) return this.act.open(d.menu as MenuId);
      if (d.tab) this.tab = d.tab as Tab;
      if (d.vow) this.act.vow(d.vow);
      if (d.form) this.act.form(d.form);
      if (d.drop === 'ask') this.asking = true;
      else {
        if (d.drop === 'yes') this.act.vow(null);
        this.asking = false;
      }
      this.render();
    });
  }

  render(): void {
    const { path } = this.st;
    if (!this.isOpen || !path) return;
    const html = `<div class="kin-tabs">${TABS.map(([id, name]) => `<button data-tab="${id}" class="${this.tab === id ? 'on' : ''}">${name}</button>`).join('')}</div>`
      + (this.tab === 'goals' ? this.goals(path) : this.tab === 'vow' ? this.vows(path) : this.forms(path));
    // Cửa sổ được gọi vẽ mỗi giây: chỉ thay khi có đổi, để không mất chỗ đang bấm.
    if (html === this.html) return;
    this.html = html;
    const top = this.body.scrollTop;
    this.body.innerHTML = html;
    this.body.scrollTop = top;
  }

  private goals(path: PathView): string {
    const { me, level, quests, bag, kin } = this.st;
    const g = goals({ level, exp: this.act.exp(), quests, bag, daily: me?.daily, cult: me?.cult, kin, path });
    const part = (title: string, note: string, list: Goal[]) => `<section class="kin-row"><header><h4>${title}</h4><span>${note}</span></header>${list.map((x) =>
      `<div class="goal"><div><b>${esc(x.title)}</b><p>${esc(x.text)}</p>${bar(x.k)}</div><button data-menu="${x.menu}" data-to="${x.title.startsWith('Pháp tướng') ? 'form' : 'vow'}">Xem</button></div>`).join('')}</section>`;
    return part('Gần', 'vài phút', g.near) + part('Vừa', 'một buổi', g.mid) + part('Xa', 'nhiều ngày', g.far);
  }

  private vows(path: PathView): string {
    const { vow } = path;
    const { level } = this.st;
    const why = level < VOW.level ? `Cấp ${VOW.level} mới lập được.` : path.dropDay === path.now ? 'Mỗi ngày chỉ một chí. Mai hãy lập chí mới.' : '';
    const head = `<p class="kin-note">Chọn một chí và giữ đủ <b>${VOW.days} ngày</b>. Ngày nào bận thì chỉ chậm lại, không mất ngày đã giữ. Đã viên mãn: ${path.vows}.${vow || !why ? '' : `<br>${why}`}</p>`;
    return head + VOWS.map((v) => {
      const on = vow?.id === v.id;
      const m = vowMods(v);
      const n = on && vow.day === path.now ? vow.n : 0;
      const state = on
        ? `<p class="kin-next">Hôm nay ${n}/${v.count} · đã giữ ${vow.kept}/${VOW.days} ngày</p>${bar(n / v.count)}<div class="vow-days">${Array.from({ length: VOW.days }, (_, i) => `<i class="${i < vow.kept ? 'on' : ''}"></i>`).join('')}</div>`
          + (this.asking ? `<p>Bỏ chí sẽ mất ${vow.kept} ngày đã giữ. <button data-drop="yes">Bỏ chí</button> <button data-drop="no">Giữ tiếp</button></p>` : '<p><button data-drop="ask">Bỏ chí này</button></p>')
        : '';
      return `<section class="kin-row${vow && !on ? ' dim' : ''}"><header><h4>${v.name}</h4><span>${esc(v.motto)}</span>${vow ? '' : `<button data-vow="${v.id}"${why ? ' disabled' : ''}>Lập chí</button>`}</header>
        <p>Mỗi ngày: ${v.task} (${v.count})</p>
        <p><span class="good">${m.good}</span> · <span class="bad">${m.bad}</span></p>
        <p class="tip-meta">Viên mãn: ${vowReward(v.id, level)}${level >= DHARMA.level ? `, ${VOW.spirit} thần niệm` : ''}</p>${state}</section>`;
    }).join('');
  }

  private forms(path: PathView): string {
    const open = this.st.level >= DHARMA.level;
    const spirit = path.today.day === path.now ? path.today.n : 0;
    const max = path.tier >= DHARMA.tiers;
    const need = DHARMA.need(path.tier);
    const head = open
      ? `<p class="kin-note">Đánh và chịu đòn để tụ khí thế, đầy thì nhấn <b>T</b>. Đổi pháp tướng phải rời giao tranh ${DHARMA.calmSec} giây và mất khí thế đang có.</p>
        <section class="kin-row"><header><h4>Tầng ${path.tier}/${DHARMA.tiers}</h4><span>hiện ${dec(formSeconds(path.tier))} giây</span></header>
        ${max ? '<p>Pháp tướng đã viên mãn.</p>' : `<p>Thần niệm ${path.spirit}/${need} · hôm nay đã nhận ${spirit}/${DHARMA.perDay}</p>${bar(path.spirit / need)}<p class="tip-meta">Mỗi tầng thêm ${dec(DHARMA.secondsPerTier)} giây và tụ khí nhanh thêm ${DHARMA.gaugePerTier * 100}%. Thần niệm đến từ quái ngang sức, nhiệm vụ ngày, thủ lĩnh và chí nguyện viên mãn.</p>`}</section>`
      : `<p class="kin-note">Mở khi bước vào ${REALMS[REALMS.length - 1].name} (cấp ${DHARMA.level}). Ba pháp tướng, mỗi lúc chỉ mang một.</p>`;
    return head + FORMS.map((f) => {
      const t = formText(f);
      const on = path.form === f.id;
      return `<section class="kin-row form-row" style="--form:${f.css}"><div class="form-mark">${glyph(FORM_GLYPHS[f.id])}</div><div><header><h4>${f.name}</h4><span></span>${open ? (on ? '<b class="good">Đang mang</b>' : `<button data-form="${f.id}">Ngưng tụ</button>`) : ''}</header>
        <p><span class="good">${t.good}</span> · <span class="bad">${t.bad}</span></p><p class="tip-meta">${f.use}</p></div></section>`;
    }).join('');
  }
}

/** Màu pháp tướng đang mang, cho ô phím T. */
export const formCss = (id: string | null | undefined): string => getForm(id)?.css ?? 'var(--text)';
