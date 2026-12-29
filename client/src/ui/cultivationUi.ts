import { INJURY, MIND, TRIB, breakthroughAt, breakthroughRate, isReady, type CultivationView, type TribView } from '../../../shared/breakthrough';
import { SIM_HZ } from '../../../shared/constants';
import { getItem } from '../../../shared/data/items';
import { RECIPES } from '../../../shared/data/recipes';
import type { SectDef } from '../../../shared/data/sects';
import { ELEMENTS, ROOT_LEVEL, SECT_ELEMENTS, readRoot, rootChangeCost, type ElementId } from '../../../shared/elements';
import { ALTAR } from '../../../shared/journey';
import { REALMS, expToNext, realmForLevel } from '../../../shared/progression';
import { REALM_TINT } from '../entities/tribulationScene';
import { rootPanel } from './rootPanel';
import { GameWindow, confirmBox, esc } from './window';

export type CultAction = 'start' | 'cancel' | 'guide' | 'meditate' | 'target';

export interface CultState {
  cult?: CultivationView;
  level: number;
  exp: number;
  /** Số viên đan phá cảnh trong túi. */
  pills: number;
  /** Khoảng cách tới giữa lôi đài. */
  distance: number;
  now: number;
  tick: number;
  sect: SectDef;
  gold: number;
  root: ElementId | null;
  dao: string | null;
}

const pct = (v: number) => Math.round(v * 100) + '%';
const num = (n: number) => n.toLocaleString('vi-VN');
const PHASE_TEXT: Record<TribView['phase'], string> = {
  gather: 'Dẫn khí xung quan, đứng yên giữa lôi đài',
  lightning: 'Đứng ngoài vệt sáng khi sét giáng',
  demon: 'Hạ tâm ma, vẫn coi chừng sét',
};

/** Bảng tu luyện và đột phá (P), dải báo trận kiếp, và màn chữ khi bước vào cảnh giới mới. */
export class CultivationWindow extends GameWindow {
  private st?: CultState;
  private usePill = true;
  private key = '';
  private bannerKey = '';
  private banner = document.createElement('div');
  private chip = document.createElement('button');
  private rootChip = document.createElement('button');
  private tab: 'cult' | 'root' = 'cult';
  private pick: ElementId | null = null;

  constructor(private uiRoot: HTMLElement, stack: HTMLElement, private act: (a: CultAction, pill: boolean) => void, private awaken: (root: ElementId) => void) {
    super(uiRoot, 'Tu luyện và đột phá (P)', 'cult-window');
    this.banner.className = 'trib-banner';
    this.banner.hidden = true;
    uiRoot.appendChild(this.banner);
    this.chip.className = 'panel cult-chip';
    this.chip.hidden = true;
    this.chip.textContent = 'Tu vi viên mãn · Đột phá (P)';
    this.chip.onclick = () => this.open();
    stack.prepend(this.chip);
    this.rootChip.className = 'panel cult-chip';
    this.rootChip.hidden = true;
    this.rootChip.textContent = 'Linh căn thức tỉnh · Chọn hệ (P)';
    this.rootChip.onclick = () => this.openRoot();
    stack.prepend(this.rootChip);
    this.el.addEventListener('click', (e) => void this.onRootClick(e.target as HTMLElement));
    this.el.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]')?.dataset.act;
      if (a) this.act(a as CultAction, this.pillOn());
    });
    this.el.addEventListener('change', (e) => {
      this.usePill = (e.target as HTMLInputElement).checked;
      this.render();
    });
    this.banner.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]')?.dataset.act;
      if (a) this.act(a as CultAction, false);
    });
  }

  private pillOn(): boolean {
    return this.usePill && (this.st?.pills ?? 0) > 0;
  }

  openRoot(): void {
    this.tab = 'root';
    this.key = '';
    this.open();
    this.render();
  }

  toggle(): void {
    if (!this.isOpen && !this.rootChip.hidden) this.openRoot();
    else super.toggle();
  }

  private async onRootClick(el: HTMLElement): Promise<void> {
    const tab = el.closest<HTMLElement>('[data-tab]')?.dataset.tab;
    const pick = readRoot(el.closest<HTMLElement>('[data-root]')?.dataset.root);
    const root = readRoot(el.closest<HTMLElement>('[data-awaken]')?.dataset.awaken);
    if (tab) this.tab = tab as 'cult' | 'root';
    if (pick) this.pick = pick;
    if (tab || pick) this.render();
    if (!root || !this.st) return;
    const text = this.st.root
      ? `Tẩy ${ELEMENTS[this.st.root].name} linh căn sang ${ELEMENTS[root].name}, tốn ${num(rootChangeCost(this.st.level))} vàng?`
      : `Chọn ${ELEMENTS[root].name} linh căn? Lần đầu miễn phí, đổi lại sau này tốn vàng.`;
    if (await confirmBox(text, 'Xác nhận')) this.awaken(root);
  }

  update(st: CultState): void {
    this.st = st;
    const trib = st.cult?.trib;
    this.chip.hidden = !!trib || !isReady(st.level, st.exp);
    this.rootChip.hidden = !!trib || !!st.root || st.level < ROOT_LEVEL;
    this.drawBanner(trib, st.tick);
    if (trib && this.isOpen) this.close();
    if (!this.isOpen) return;
    const c = st.cult;
    const key = JSON.stringify([c?.mind, c?.fails, c?.meditating, this.hurt(), st.level, st.exp, st.pills, st.distance <= TRIB.startRange, Math.round(st.distance), st.root, st.gold, st.dao]);
    if (key === this.key) return;
    this.key = key;
    this.render();
  }

  private hurt(): number {
    return Math.max(0, Math.ceil(((this.st?.cult?.hurtUntil ?? 0) - (this.st?.now ?? 0)) / 1000));
  }

  private drawBanner(trib: TribView | undefined, tick: number): void {
    this.banner.hidden = !trib;
    this.uiRoot.classList.toggle('in-trib', !!trib);
    this.banner.classList.toggle('side', trib?.phase === 'demon');
    if (!trib) {
      this.bannerKey = '';
      return;
    }
    const left = Math.max(0, Math.ceil((trib.until - tick) / SIM_HZ));
    const key = [trib.phase, trib.wave, left, trib.enemy].join('/');
    if (key === this.bannerKey) return;
    this.bannerKey = key;
    const def = breakthroughAt(this.st!.level);
    const done = trib.phase === 'demon' ? trib.waves : trib.wave;
    const pips = Array.from({ length: trib.waves }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('');
    this.banner.style.setProperty('--tint', (REALM_TINT[trib.realm] ?? REALM_TINT.truc_co).css);
    this.banner.innerHTML = `<b>${esc(def?.title ?? 'Thiên kiếp')}</b><div class="pips" aria-label="Đợt ${done} trên ${trib.waves}">${pips}</div>
      <span>${PHASE_TEXT[trib.phase]} · ${left} giây</span>
      <div>${trib.enemy ? '<button data-act="target">Chọn tâm ma</button>' : ''}<button data-act="cancel">${trib.phase === 'gather' ? 'Dừng, chưa mất gì' : 'Bỏ cuộc'}</button></div>`;
  }

  render(): void {
    const st = this.st;
    if (!st?.cult) return;
    const scroll = this.body.scrollTop;
    const tabs = `<div class="cult-tabs"><button data-tab="cult" class="${this.tab === 'cult' ? 'on' : ''}">Đột phá</button><button data-tab="root" class="${this.tab === 'root' ? 'on' : ''}">Linh căn</button></div>`;
    this.body.innerHTML = tabs + (this.tab === 'root' ? rootPanel(st, this.pick ?? st.root ?? SECT_ELEMENTS[st.sect.id]) : this.cultPanel(st, st.cult));
    this.body.scrollTop = scroll;
  }

  private cultPanel(st: CultState, c: CultivationView): string {
    const realm = realmForLevel(st.level);
    const next = REALMS[REALMS.indexOf(realm) + 1];
    const hurt = this.hurt();
    const mindRow = `<div class="cult-row"><span>Tâm cảnh</span><b>${Math.round(c.mind)} / ${MIND.max}</b></div>
      <progress max="${MIND.max}" value="${c.mind}"></progress>
      <p class="tip-meta">Thiền nuôi tâm cảnh tới ${MIND.meditateCap}. Phần còn lại đến từ nhiệm vụ (+${MIND.quest}), nhiệm vụ ngày (+${MIND.daily}) và hạ thủ lĩnh (+${MIND.boss}). Gục ngã mất ${-MIND.death}.</p>
      <button data-act="meditate">${c.meditating ? 'Đứng dậy (V)' : 'Ngồi thiền (V)'}</button>
      ${hurt ? `<p class="cult-hurt">Kinh mạch tổn thương còn ${Math.floor(hurt / 60)}:${String(hurt % 60).padStart(2, '0')} · sát thương ${INJURY.damagePct}%. Thiền giúp lành nhanh gấp ba.</p>` : ''}`;

    if (!next) {
      return `<h3>${realm.name}</h3>${mindRow}<p>Đã tới cảnh giới cao nhất hiện có.</p>`;
    }
    const def = breakthroughAt(realm.maxLevel)!;
    const capped = st.level === realm.maxLevel;
    const need = expToNext(realm.maxLevel);
    const ready = isReady(st.level, st.exp);
    const { total, parts } = breakthroughRate(realm.maxLevel, capped ? st.exp : 0, c, this.pillOn());
    const pill = getItem(def.pill)!;
    const recipe = RECIPES.find((r) => r.out === def.pill)!;
    const near = st.distance <= TRIB.startRange;
    const why = !capped ? `Đạt cấp ${realm.maxLevel} để chạm bình cảnh.`
      : !ready ? `Tích thêm ${num(need - st.exp)} kinh nghiệm để viên mãn.`
      : hurt ? 'Chờ kinh mạch lành hẳn.'
      : !near ? `Lôi đài cách ${Math.round(st.distance)} m (${ALTAR.x}, ${ALTAR.z}).` : '';
    return `
      <h3>${realm.name} <span>→</span> <em style="color:${REALM_TINT[def.realmId].css}">${next.name}</em></h3>
      <div class="cult-row"><span>Tu vi</span><b>${capped ? `${num(st.exp)} / ${num(need)}` : `Cấp ${st.level} / ${realm.maxLevel}`}</b></div>
      <progress max="1" value="${capped ? Math.min(1, st.exp / need) : (st.level - realm.minLevel) / (realm.maxLevel - realm.minLevel)}"></progress>
      ${mindRow}
      <div class="cult-rate"><strong>${pct(total)}</strong><span>tỉ lệ dẫn kiếp${capped ? '' : ' nếu đột phá ngay khi viên mãn'}</span></div>
      <table>${parts.map((p) => `<tr class="${p.value ? '' : 'off'}"><td>${p.name}</td><td>+${pct(p.value)}</td><td>tối đa ${pct(p.max)}</td></tr>`).join('')}</table>
      <label class="cult-pill"><input type="checkbox" ${this.pillOn() ? 'checked' : ''} ${st.pills ? '' : 'disabled'} /> Dùng ${esc(pill.name)} (có ${st.pills})</label>
      <p class="tip-meta">Thanh Y luyện từ cấp ${recipe.level}: ${recipe.inputs.map((i) => `${esc(getItem(i.id)!.name)} ×${i.n}`).join(', ')}, ${num(recipe.gold)} vàng.</p>
      <p><b>Dẫn kiếp xong</b> phải vượt ${esc(def.title)}: ${def.waves.length} đợt sét rồi hạ tâm ma. Tâm cảnh cao thì tâm ma yếu.</p>
      <p><b>Thành công</b> mở: ${def.unlocks.map(esc).join('; ')}.</p>
      <p><b>Thất bại</b> mất đan đã dùng, ${-MIND.fail} tâm cảnh, tổn thương ${INJURY.seconds / 60} phút. Giữ nguyên cấp và tu vi, lần sau thêm 10% tỉ lệ.</p>
      <div class="cult-actions">${why ? `<p class="cult-why">${why}</p>` : ''}${near || !ready ? '' : '<button data-act="guide">Tự đi tới lôi đài</button>'}
        <button class="primary" data-act="start" ${why ? 'disabled' : ''}>Đột phá</button></div>`;
  }

  /** Chữ báo khi linh căn thức tỉnh hoặc đổi hệ. */
  announceRoot(root: ElementId): void {
    this.pick = root;
    const el = document.createElement('div');
    el.className = 'ascend-title';
    el.style.setProperty('--tint', ELEMENTS[root].css);
    el.innerHTML = `<small>Linh căn thức tỉnh</small><strong>${ELEMENTS[root].name} linh căn</strong><small>Đánh thường giờ mang hệ ${ELEMENTS[root].name}</small>`;
    this.uiRoot.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  /** Chữ lớn giữa màn hình khi đột phá xong; tự tắt và không chặn thao tác. */
  announce(realmIndex: number, ok: boolean): void {
    const el = document.createElement('div');
    el.className = 'ascend-title' + (ok ? '' : ' fail');
    const realm = REALMS[realmIndex];
    el.style.setProperty('--tint', REALM_TINT[realm.id]?.css ?? '#fff');
    el.innerHTML = ok ? `<small>Bước vào cảnh giới</small><strong>${realm.name}</strong><small>Cấp ${realm.minLevel} · thọ nguyên kéo dài, đất trời rộng mở</small>`
      : '<strong>Đột phá thất bại</strong><small>Tu vi còn nguyên. Dưỡng thương rồi thử lại.</small>';
    this.uiRoot.appendChild(el);
    setTimeout(() => el.remove(), ok ? 6000 : 3500);
  }

  dispose(): void {
    this.banner.remove();
    this.chip.remove();
    this.rootChip.remove();
  }
}
