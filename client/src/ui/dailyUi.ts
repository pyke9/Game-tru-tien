import { dailyById, dailyReward, DAILY_MIN_LEVEL } from '../../../shared/data/dailyQuests';
import type { SelfCombat } from '../../../shared/protocol';
import { GameWindow, esc } from './window';

export class DailyUi extends GameWindow {
  private me?: SelfCombat;
  private level = 1;
  private seconds = 0;
  private key = '';
  constructor(root: HTMLElement) { super(root,'Nhiệm vụ ngày (I)','daily-window'); }

  update(me: SelfCombat, level: number, now: number) {
    this.me = me;
    this.level = level;
    this.seconds = Math.max(0,Math.ceil(((me.dailyResetAt ?? now)-now)/1000));
    if (!this.isOpen) return;
    const key = JSON.stringify([level,me.daily,this.seconds]);
    if (key !== this.key) this.render();
    this.key = key;
  }

  render() {
    const d = this.me?.daily;
    if (!d) { this.body.textContent = 'Mở từ cấp '+DAILY_MIN_LEVEL+'.'; return; }
    const t = this.seconds;
    const left = [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(n => String(n).padStart(2,'0')).join(':');
    const reward = dailyReward(this.level);
    this.body.innerHTML = '<strong>Làm mới sau '+left+'</strong><p>Mỗi nhiệm vụ · '+reward.exp+' kinh nghiệm · '+reward.gold+' vàng</p>'+
      d.quests.map(q => {
        const def = dailyById.get(q.id)!;
        return '<section><b>'+esc(def.name)+'</b><span>'+(q.done?'✓ ': '')+q.progress+' / '+def.goal.count+'</span>'+
          '<progress max="'+def.goal.count+'" value="'+q.progress+'"></progress></section>';
      }).join('')+'<p>Rương cảnh giới · '+(d.chestClaimed?'Đã phát':d.quests.filter(q => q.done).length+' / 5')+'</p>';
  }
}
