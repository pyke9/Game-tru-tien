import type { BossView, GroundDropTuple, ServerMessage } from '../../../shared/protocol';
import { getItem, RARITY_COLORS } from '../../../shared/data/items';
import { PICKUP_RANGE } from '../../../shared/loot';
import { GameWindow, esc } from './window';

type Schedule = Extract<ServerMessage, { t: 'bossSchedule' }>;

function remaining(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export class BossUi extends GameWindow {
  private schedule?: Schedule;
  private received = 0;
  private lastSecond = -1;
  private boss?: BossView;
  private banner = document.createElement('div');
  private rewards = document.createElement('div');
  private dropKey = '';
  private bossKey = '';

  constructor(root: HTMLElement, private nameOf: (id: number) => string, private pickup: (id: number) => void) {
    super(root, 'Lịch boss thế giới (N)', 'boss-window');
    this.banner.className = 'panel boss-banner';
    this.rewards.className = 'panel boss-drops';
    this.banner.hidden = this.rewards.hidden = true;
    root.append(this.banner, this.rewards);
  }

  setSchedule(msg: Schedule): void {
    this.schedule = msg;
    this.received = performance.now();
    this.render();
  }

  private now(): number {
    return this.schedule ? this.schedule.serverMs + performance.now() - this.received : Date.now();
  }

  render(): void {
    if (!this.isOpen) return;
    const data = this.schedule;
    if (!data) { this.body.textContent = 'Đang tải lịch…'; return; }
    this.body.innerHTML = '<div>Giờ máy chủ · ' + esc(data.tz) + '</div>' +
      data.entries.map(e => {
        const live = this.boss?.id === e.id ? ' · Đang giao chiến' : '';
        return '<section><strong>' + esc(e.name) + ' · Cấp ' + e.level + live + '</strong><br>' +
          esc(e.zone) + ' (' + e.x + ', ' + e.z + ')<br>' + e.times.map(esc).join(' · ') +
          '<span>Còn ' + remaining(e.nextMs - this.now()) + '</span></section>';
      }).join('');
  }

  update(boss: BossView | undefined, drops: GroundDropTuple[] | undefined, pos: { x: number; z: number }): void {
    const second = Math.floor(this.now() / 1000);
    const changed = this.boss?.id !== boss?.id;
    this.boss = boss;
    if (second !== this.lastSecond || changed) {
      this.lastSecond = second;
      this.render();
    }
    this.banner.hidden = !boss;
    const key = boss ? JSON.stringify([second, boss]) : '';
    if (key !== this.bossKey && boss) {
      const ranks = boss.top.map(([id, score], i) => '<li>' + (i + 1) + '. ' + esc(this.nameOf(id)) +
        '<span>' + score.toLocaleString('vi-VN') + '</span></li>').join('');
      this.banner.innerHTML = '<strong>' + esc(boss.name) + '</strong> · ' + remaining(boss.endsAt - this.now()) +
        '<progress value="' + boss.hp + '" max="' + boss.maxHp + '"></progress>' +
        boss.hp + ' / ' + boss.maxHp + ' HP · Hạng của bạn ' + (boss.myRank ?? '—') +
        (ranks ? '<ol>' + ranks + '</ol>' : '');
    }
    this.bossKey = key;
    const distances = drops?.map(([, x, z]) => Math.ceil(Math.hypot(x - pos.x, z - pos.z))) ?? [];
    const next = drops?.length ? JSON.stringify([drops, distances]) : '';
    if (this.dropKey === next) return;
    this.dropKey = next;
    this.rewards.hidden = !next;
    this.rewards.replaceChildren();
    drops?.forEach(([id, x, z, item, n, rarity], i) => {
      const button = document.createElement('button');
      button.disabled = distances[i] > PICKUP_RANGE;
      button.textContent = (button.disabled ? distances[i] + ' m · ' : 'Nhặt · ') +
        (item ? getItem(item)?.name : 'Vàng') + ' ×' + n + ' (' + Math.round(x) + ', ' + Math.round(z) + ')';
      button.style.color = RARITY_COLORS[rarity];
      button.onclick = () => this.pickup(id);
      this.rewards.append(button);
    });
  }
}
