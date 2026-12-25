import { ACHIEVEMENTS, GROUP_NAMES, TITLES, WOLF_CLUE, type AchievementView } from '../../../shared/data/achievements';
import { getItem } from '../../../shared/data/items';
import { GameWindow, esc } from './window';

export class AchievementUi extends GameWindow {
  private state?: AchievementView;
  private key = '';
  constructor(root: HTMLElement, private choose: (id:string|null)=>void) {
    super(root,'Thành tựu và danh hiệu (Y)','achievement-window');
  }
  update(state?: AchievementView) {
    this.state = state;
    if (!this.isOpen) return;
    const key = JSON.stringify(state);
    if (this.key !== key) this.render();
    this.key = key;
  }
  render() {
    const a = this.state;
    if (!a) return;
    const scroll = this.body.scrollTop;
    this.body.innerHTML = '<strong>Đã đạt '+a.earned.length+' / '+ACHIEVEMENTS.length+'</strong>'+
      ACHIEVEMENTS.map(d => {
        const has = a.earned.includes(d.id);
        const reward = has && d.group === 'wolf' ? WOLF_CLUE : d.reward.gold ? d.reward.gold+' vàng' :
          d.reward.items?.map(i => getItem(i.id)!.name+' ×'+i.n).join(', ');
        const button = has ? '<button data-title="'+d.titleId+'">'+(a.title === d.titleId?'Tắt':'Bật')+'</button>' : '';
        return '<section>'+button+'<b>'+(has?'✓ ':'')+esc(TITLES.get(d.titleId)!)+'</b><br>'+
          GROUP_NAMES[d.group]+' · '+Math.min(a.progress[d.group] ?? 0,d.threshold)+' / '+d.threshold+(reward ? '<br>'+esc(reward) : '')+'</section>';
      }).join('');
    this.body.querySelectorAll('button').forEach(b => {
      b.onclick = () => this.choose(a.title === b.dataset.title ? null : b.dataset.title!);
    });
    this.body.scrollTop = scroll;
  }
}
