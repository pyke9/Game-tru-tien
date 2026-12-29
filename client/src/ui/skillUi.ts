import { sectSkills } from '../../../shared/data/skills';
import { countItem } from '../../../shared/inventory';
import { ELEMENTS, harmonyOf, skillElement } from '../../../shared/elements';
import { maxSkillLevel, skillResetCost, skillUpgradeCost } from '../../../shared/skillScaling';
import { skillText } from '../../../shared/skillText';
import type { UiActions, UiState } from './inventoryUi';
import { skillIcon } from './icons';
import { confirmBox, GameWindow } from './window';

export class SkillWindow extends GameWindow {
  private preview?: string;

  constructor(root: HTMLElement, private st: UiState, private act: UiActions) {
    super(root, 'Kỹ năng và nhánh Đạo (K)', 'skill-window');
  }

  open(): void {
    this.preview = this.st.me?.dao ?? this.st.sect.daoPaths[0].id;
    super.open();
  }

  render(): void {
    if (!this.isOpen) return;
    const { me, sect, level, gold, bag } = this.st;
    const points = me?.skillPoints ?? 0;
    const pills = countItem(bag, 'tay_tuy_dan');
    const cap = maxSkillLevel(level);
    const reset = skillResetCost(level, me?.skillResets ?? 0);
    const path = sect.daoPaths.find(d => d.id === this.preview) ?? sect.daoPaths[0];
    const active = me?.dao === path.id;
    const scroll = this.body.scrollTop;
    this.body.replaceChildren();
    const line = (parent: HTMLElement, text = '') => {
      const el = document.createElement('div');
      el.textContent = text;
      parent.append(el);
      return el;
    };
    const button = (parent: HTMLElement, label: string, disabled: boolean, run: () => void) => {
      const el = document.createElement('button');
      el.textContent = label;
      el.disabled = disabled;
      el.onclick = run;
      parent.append(el);
    };
    line(this.body, sect.name + ' · ' + points + ' điểm · Trần ' + cap + '/10 · ' + gold + ' vàng').className = 'skill-summary';
    const tabs = line(this.body);
    for (const d of sect.daoPaths) {
      button(tabs, (me?.dao === d.id ? '✓ ' : '') + d.name, path === d, () => {
        this.preview = d.id;
        this.render();
      });
    }
    const actions = line(this.body);
    if (!active) {
      const switching = !!me?.dao;
      const label = level < 31 ? 'Mở Đạo ở cấp 31' : switching ? 'Đổi · 1 Tẩy Tủy Đan (có ' + pills + ')' : 'Chọn ' + path.name;
      button(actions, label, !me || level < 31 || (switching && !pills), async () => {
        if (await confirmBox(switching ? 'Dùng 1 Tẩy Tủy Đan và hoàn điểm Đạo cũ?' : 'Chọn ' + path.name + '? Đổi sau này cần Tẩy Tủy Đan.', 'Xác nhận')) {
          this.act.send({ t: switching ? 'daoswitch' : 'dao', id: path.id });
        }
      });
    }
    const cost = reset ? reset + ' vàng' : 'miễn phí';
    button(actions, 'Đặt lại · ' + cost, !me || gold < reset || points === level - 1, async () => {
      if (await confirmBox('Hoàn toàn bộ điểm kỹ năng (' + cost + ')?', 'Đặt lại')) this.act.send({ t: 'skillreset' });
    });
    for (const sk of sectSkills(sect.id, path.id).filter(s => s.slot)) {
      const lv = me?.skillLevels?.[sk.id] ?? 0;
      const price = skillUpgradeCost(lv + 1, level);
      const row = line(this.body);
      row.className = 'skill-entry';
      row.insertAdjacentHTML('beforeend', skillIcon(sk, this.st.root));
      const status = level < sk.unlockLevel ? 'Cần cấp ' + sk.unlockLevel : !lv ? 'Chưa chọn Đạo' : lv >= cap ? 'Đạt trần' : '+1 · ' + price + ' vàng';
      button(row, status, !lv || lv >= cap || !points || gold < price, () => this.act.send({ t: 'skillup', id: sk.id }));
      line(row, sk.name + (lv ? ' · Bậc ' + lv : '') + ' · Mở cấp ' + sk.unlockLevel).className = 'skill-heading';
      const e = skillElement(sk, this.st.root), h = harmonyOf(sk, this.st.root);
      if (e) line(row, (e === 'all' ? 'Đủ ngũ hành' : 'Hệ ' + ELEMENTS[e].name) + (h ? ' · ' + h.name + ': ' + h.text : '')).style.color = e === 'all' ? '#f0d78c' : ELEMENTS[e].css;
      line(row, sk.mpCost + ' linh lực · ' + skillText(sk, lv || 1));
    }
    this.body.scrollTop = scroll;
  }
}
