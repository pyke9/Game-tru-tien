import { SIM_HZ } from '../../../shared/constants';
import { STATUS_NAMES } from '../../../shared/combat';
import { getSkill, type SkillDef } from '../../../shared/data/skills';
import { BEATS, ELEMENTS, beatenBy, dealsDamage, edge, harmonyOf, skillElement, type ElementId } from '../../../shared/elements';
import type { SelfCombat, StatusView } from '../../../shared/protocol';
import { glyph, SKILL_GLYPHS, STATUS_GLYPHS, type Glyph } from './icons';
import { photo, skillPhoto } from './jadeIcons';

const TARGET_LABELS: Record<SkillDef['target'], string> = {
  enemy: 'Một kẻ địch',
  enemy_area: 'Vùng quanh kẻ địch',
  self_area: 'Vùng quanh mình',
  ally: 'Mình hoặc đồng minh',
  ally_area: 'Đồng minh quanh mình',
  self: 'Bản thân',
};

export interface TargetAction {
  label: string;
  run: () => void;
}

export interface TargetInfo {
  /** Đổi id thì vẽ lại các nút hành động. */
  id: number;
  actions?: TargetAction[];
  name: string;
  level: number;
  hpPct: number;
  hostile: boolean;
  dead: boolean;
  subtitle: string;
  element?: ElementId | null;
}

/**
 * Giao diện chiến đấu: thanh kỹ năng (phím 1–6), khung mục tiêu, thanh vận công,
 * biểu tượng trạng thái, thông báo lỗi giữa màn hình, màn hình trọng thương.
 */
export class CombatUi {
  private bar: HTMLElement;
  private slots: { el: HTMLElement; cd: HTMLElement; skill: SkillDef }[] = [];
  private tooltip: HTMLElement;
  private target: HTMLElement;
  private castBar: HTMLElement;
  private statuses: HTMLElement;
  private flash: HTMLElement;
  private flashTimer = 0;
  private death: HTMLElement;
  private banner: HTMLElement;
  private bannerTimer = 0;
  private lastStatusKey = '';
  private potions: { el: HTMLElement; cd: HTMLElement; group: string }[] = [];
  private toast: HTMLElement;
  private toastTimer = 0;

  constructor(
    root: HTMLElement,
    skills: SkillDef[],
    private onUse: (index: number) => void,
    private onRespawn: () => void,
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'combat-ui';
    wrap.innerHTML = `
      <div class="panel target-frame" style="display:none">
        <div class="t-name"></div><div class="t-sub"></div><div class="t-el"></div>
        <div class="bar hp"><div class="fill"></div><span></span></div>
        <div class="t-actions"></div>
      </div>
      <div class="cast-bar" style="display:none"><div class="fill"></div><span></span></div>
      <div class="statuses"></div>
      <div class="flash-msg"></div>
      <div class="level-banner"></div>
      <div class="quest-toast"></div>
      <div class="panel skill-bar"></div>
      <div class="panel skill-tip" style="display:none"></div>
      <div class="overlay death" style="display:none">
        <div class="panel dialog"><h2>Bạn đã trọng thương</h2><p class="death-text"></p>
        <button class="primary">Hồi sinh tại quảng trường</button></div>
      </div>`;
    root.appendChild(wrap);
    const q = (s: string) => wrap.querySelector<HTMLElement>(s)!;
    this.bar = q('.skill-bar');
    this.tooltip = q('.skill-tip');
    this.target = q('.target-frame');
    this.castBar = q('.cast-bar');
    this.statuses = q('.statuses');
    this.flash = q('.flash-msg');
    this.banner = q('.level-banner');
    this.toast = q('.quest-toast');
    this.death = q('.death');
    q('.death button').addEventListener('click', () => this.onRespawn());

    this.setSkills(skills);
  }

  setSkills(skills: SkillDef[]): void {
    this.tooltip.style.display = 'none';
    this.bar.replaceChildren();
    this.slots = [];
    skills.forEach((sk, i) => {
      const el = document.createElement('button');
      el.className = 'slot';
      el.innerHTML = `<span class="key">${i + 1}</span>${glyph(SKILL_GLYPHS[sk.id])}${photo(skillPhoto(sk.id))}<span class="mp">${sk.mpCost ? sk.mpCost : ''}</span><i class="el"></i><b class="edge"></b><div class="cd"></div>`;
      el.setAttribute('aria-label', sk.name);
      el.addEventListener('click', () => this.onUse(i));
      el.addEventListener('mouseenter', () => this.showTip(sk, el));
      el.addEventListener('mouseleave', () => (this.tooltip.style.display = 'none'));
      this.bar.appendChild(el);
      this.slots.push({ el, cd: el.querySelector('.cd')!, skill: sk });
    });
    for (let i = skills.length; i < 9; i++) {
      const el = document.createElement('button');
      el.className = 'slot locked';
      el.innerHTML = `<span class="key">${i + 1}</span><span class="sname">Đạo</span>`;
      el.title = 'Chọn Đạo từ cấp 31 (K)';
      el.onclick = () => this.onUse(i);
      this.bar.append(el);
    }
    for (const potion of this.potions) this.bar.append(potion.el);
    if (this.dharma) this.bar.append(this.dharma);
    this.elementKey = '';
  }

  private root: ElementId | null = null;
  private elementKey = '';
  /** Vạch màu hệ dưới mỗi ô chiêu; có mục tiêu thì thêm ▲ (khắc chế) hoặc ▼ (bị khắc). */
  setElements(root: ElementId | null, target: ElementId | null): void {
    const key = `${root}/${target}`;
    if (key === this.elementKey) return;
    this.elementKey = key;
    this.root = root;
    for (const { el, skill } of this.slots) {
      const e = skillElement(skill, root);
      const bar = el.querySelector<HTMLElement>('.el')!;
      bar.className = 'el' + (e === 'all' ? ' all' : '');
      bar.style.background = e && e !== 'all' ? ELEMENTS[e].css : '';
      el.style.setProperty('--el', e === 'all' ? 'var(--gold)' : e ? ELEMENTS[e].css : 'var(--text)');
      const x = dealsDamage(skill) && e !== 'all' ? edge(e, target) : 0;
      const mark = el.querySelector<HTMLElement>('.edge')!;
      mark.textContent = x > 0 ? '▲' : x < 0 ? '▼' : '';
      mark.className = 'edge' + (x < 0 ? ' weak' : '');
    }
  }

  /** Ô thuốc phím H (sinh lực) và J (linh lực): tự dùng viên đầu tiên tìm thấy trong túi. */
  addPotionSlots(onUse: (kind: 'hp' | 'mp') => void): void {
    for (const [key, kind, label] of [['H', 'hp', 'Đan hồi sinh lực'], ['J', 'mp', 'Đan hồi linh lực']] as const) {
      const el = document.createElement('button');
      el.className = `slot potion ${kind}`;
      el.innerHTML = `<span class="key">${key}</span>${glyph(kind === 'hp' ? 'pill' : 'gourd')}<span class="mp count"></span><div class="cd"></div>`;
      el.title = `${label} (phím ${key})`;
      el.addEventListener('click', () => onUse(kind));
      this.bar.appendChild(el);
      this.potions.push({ el, cd: el.querySelector('.cd')!, group: `item:pot_${kind}` });
    }
  }

  private dharma: HTMLElement | null = null;
  /** Ô pháp tướng (T), chỉ hiện từ Hóa Thần: viền đầy dần theo khí thế. */
  addDharmaSlot(onUse: () => void): void {
    const el = document.createElement('button');
    el.className = 'slot dharma';
    el.hidden = true;
    el.innerHTML = '<span class="key">T</span><i class="dh-gl"></i><div class="cd"></div>';
    el.addEventListener('click', onUse);
    this.bar.append(el);
    this.dharma = el;
  }

  updateDharma(me: SelfCombat | null, form: { name: string; css: string; glyph: Glyph } | null, nowTick: number): void {
    const el = this.dharma;
    if (!el) return;
    el.hidden = !me?.dh;
    if (!me?.dh) return;
    const [gauge, until] = me.dh;
    const left = (until - nowTick) / SIM_HZ;
    const key = form?.name ?? '';
    if (el.dataset.form !== key) {
      el.dataset.form = key;
      el.querySelector('.dh-gl')!.innerHTML = glyph(form?.glyph ?? 'person');
      el.style.setProperty('--el', form?.css ?? 'var(--text)');
      el.title = form ? `${form.name} (phím T)` : 'Chọn pháp tướng trong Đạo đồ (R)';
    }
    el.classList.toggle('locked', !form);
    el.classList.toggle('full', gauge >= 100 && left <= 0);
    el.classList.toggle('active', left > 0);
    el.style.setProperty('--k', `${left > 0 ? 100 : gauge}%`);
    const text = left > 0 ? String(Math.ceil(left)) : form ? (gauge >= 100 ? '' : gauge + '%') : 'Chọn';
    const cd = el.querySelector('.cd')!;
    if (cd.textContent !== text) cd.textContent = text;
  }

  updatePotions(counts: { hp: number; mp: number }, me: SelfCombat | null, nowTick: number): void {
    for (const p of this.potions) {
      const n = p.group.endsWith('hp') ? counts.hp : counts.mp;
      const countEl = p.el.querySelector('.count')!;
      if (countEl.textContent !== String(n)) countEl.textContent = String(n);
      p.el.classList.toggle('locked', n === 0);
      const ready = me?.cds[p.group] ?? 0;
      const frac = ready > nowTick ? Math.min(1, (ready - nowTick) / (10 * SIM_HZ)) : 0;
      p.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,0.7) ${frac * 360}deg, transparent 0)` : '';
    }
  }

  questToast(text: string): void {
    this.toast.textContent = text;
    this.toast.style.opacity = '1';
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast.style.opacity = '0'), 2500);
  }

  private showTip(sk: SkillDef, anchor: HTMLElement): void {
    const lines = [
      `<b>${sk.name}</b>${sk.slot === 0 ? ' <i>(đánh thường)</i>' : ''}`,
      `<span class="tip-meta">Cấp ${sk.unlockLevel} · ${TARGET_LABELS[sk.target]}${sk.range ? ` · Tầm ${sk.range} m` : ''}${sk.radius ? ` · Bán kính ${sk.radius} m` : ''}</span>`,
      `<span class="tip-meta">${sk.mpCost ? `${sk.mpCost} linh lực · ` : ''}${sk.castTime ? `Vận công ${sk.castTime}s` : 'Tức thì'}</span>`,
      this.elementLine(sk),
      sk.description,
      sk.note ? `<span class="tip-note">${sk.note}</span>` : '',
    ];
    this.tooltip.innerHTML = lines.filter(Boolean).join('<br/>');
    this.tooltip.style.display = '';
    const r = anchor.getBoundingClientRect();
    this.tooltip.style.left = `${Math.max(8, r.left + r.width / 2 - 140)}px`;
    this.tooltip.style.bottom = `${window.innerHeight - r.top + 8}px`;
  }

  private elementLine(sk: SkillDef): string {
    const e = skillElement(sk, this.root);
    if (!e) return sk.slot === 0 ? '<span class="tip-meta">Chưa có hệ: thức tỉnh linh căn (P)</span>' : '';
    if (e === 'all') return '<span class="tip-meta">Hệ: đủ ngũ hành, mỗi đòn một hệ</span>';
    const h = harmonyOf(sk, this.root);
    return `<span class="el-tag" style="--el:${ELEMENTS[e].css}">${ELEMENTS[e].name}</span> khắc ${ELEMENTS[BEATS[e]].name}${h ? ` · <b>${h.name}</b>: ${h.text}` : ''}`;
  }

  /** Cập nhật mỗi khung hình: hồi chiêu, khóa theo cấp, đánh thường đang bật. */
  updateSkills(me: SelfCombat | null, level: number, nowTick: number): void {
    for (const s of this.slots) {
      const locked = level < s.skill.unlockLevel;
      s.el.classList.toggle('locked', locked);
      s.el.classList.toggle('auto-on', s.skill.slot === 0 && me?.auto != null);
      s.el.classList.toggle('no-mp', !!me && me.mp < s.skill.mpCost);
      let frac = 0;
      if (me && !locked) {
        const ready = Math.max(me.cds[s.skill.id] ?? 0, s.skill.slot === 0 ? 0 : me.gcd);
        const total = s.skill.slot === 0 ? s.skill.cooldown * SIM_HZ : Math.max(s.skill.cooldown * SIM_HZ, ready - nowTick);
        if (ready > nowTick) frac = Math.min(1, (ready - nowTick) / total);
      }
      s.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,0.7) ${frac * 360}deg, transparent 0)` : '';
      // Đếm giây chỉ hiện khi còn hơn một giây, tránh nhấp nháy ở hồi chiêu chung.
      const left = me && !locked ? ((me.cds[s.skill.id] ?? 0) - nowTick) / SIM_HZ : 0;
      const text = locked ? `Cấp ${s.skill.unlockLevel}` : s.skill.slot && left > 1 ? String(Math.ceil(left)) : '';
      if (s.cd.textContent !== text) s.cd.textContent = text;
    }
  }

  private actionsKey = '';
  setTarget(t: TargetInfo | null): void {
    if (!t) {
      this.target.style.display = 'none';
      this.actionsKey = '';
      return;
    }
    const key = `${t.id}|${(t.actions ?? []).map((a) => a.label).join(',')}`;
    if (key !== this.actionsKey) {
      this.actionsKey = key;
      const box = this.target.querySelector('.t-actions') as HTMLElement;
      box.innerHTML = '';
      for (const a of t.actions ?? []) {
        const b = document.createElement('button');
        b.textContent = a.label;
        b.addEventListener('click', a.run);
        box.appendChild(b);
      }
    }
    this.target.style.display = '';
    this.target.classList.toggle('hostile', t.hostile);
    this.target.querySelector('.t-name')!.textContent = `${t.name}  ·  Cấp ${t.level}`;
    this.target.querySelector('.t-sub')!.textContent = t.dead ? 'Đã gục' : t.subtitle;
    const elKey = t.element ?? '';
    const elBox = this.target.querySelector<HTMLElement>('.t-el')!;
    if (elBox.dataset.el !== elKey) {
      elBox.dataset.el = elKey;
      elBox.innerHTML = t.element ? `<span class="el-tag" style="--el:${ELEMENTS[t.element].css}">${ELEMENTS[t.element].name}</span> sợ ${ELEMENTS[beatenBy(t.element)].name}, khắc ${ELEMENTS[BEATS[t.element]].name}` : '';
    }
    (this.target.querySelector('.fill') as HTMLElement).style.width = `${t.dead ? 0 : t.hpPct}%`;
    this.target.querySelector('.bar span')!.textContent = `${t.dead ? 0 : t.hpPct}%`;
  }

  updateCast(me: SelfCombat | null, nowTick: number): void {
    const c = me?.cast;
    if (!c) {
      this.castBar.style.display = 'none';
      return;
    }
    const p = Math.min(1, Math.max(0, (nowTick - c.start) / (c.end - c.start)));
    this.castBar.style.display = '';
    (this.castBar.querySelector('.fill') as HTMLElement).style.width = `${p * 100}%`;
    this.castBar.querySelector('span')!.textContent = getSkill(c.sk)?.name ?? '';
  }

  updateStatuses(st: StatusView[], nowTick: number): void {
    const key = st.map((s) => `${s.key}:${Math.ceil((s.endTick - nowTick) / SIM_HZ)}`).join('|');
    if (key === this.lastStatusKey) return;
    this.lastStatusKey = key;
    this.statuses.innerHTML = st
      .map((s) => {
        const sec = Math.max(0, Math.ceil((s.endTick - nowTick) / SIM_HZ));
        return `<span class="status ${s.debuff ? 'debuff' : 'buff'}" title="${STATUS_NAMES[s.type]}">${glyph(STATUS_GLYPHS[s.type])}${s.name} ${sec}s</span>`;
      })
      .join('');
  }

  updateDeath(me: SelfCombat | null, nowTick: number): void {
    if (!me?.dead) {
      this.death.style.display = 'none';
      return;
    }
    this.death.style.display = '';
    const wait = Math.ceil((me.respawnTick - nowTick) / SIM_HZ);
    const btn = this.death.querySelector('button') as HTMLButtonElement;
    btn.disabled = wait > 0;
    this.death.querySelector('.death-text')!.textContent =
      wait > 0 ? `Có thể hồi sinh sau ${wait} giây.` : 'Bạn có thể hồi sinh tại quảng trường.';
  }

  flashMessage(text: string): void {
    this.flash.textContent = text;
    this.flash.style.opacity = '1';
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => (this.flash.style.opacity = '0'), 1600);
  }

  levelBanner(text: string): void {
    this.banner.textContent = text;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth; // chạy lại animation
    this.banner.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('show'), 3000);
  }
}
