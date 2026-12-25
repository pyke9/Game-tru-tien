import { FACTION_NAMES, getSect } from '../../../shared/data/sects';
import { computeStats, expToNext, realmForLevel } from '../../../shared/progression';
import type { CharacterInfo } from '../../../shared/protocol';
import { CHAT_CHANNEL_NAMES, CHAT_MAX_LENGTH, type ChatChannel } from '../../../shared/social';

export type MessageKind = 'system' | 'join' | 'leave' | 'warn' | 'combat' | 'exp' | 'loot' | 'quest';

/** Giao diện trong game: khung nhân vật, khung tin hệ thống, số người online, phím tắt. */
export class Hud {
  private el: HTMLElement;
  private encounterLabel = '';
  private nameEl: HTMLElement;
  private metaEl: HTMLElement;
  private hpBar: HTMLElement;
  private mpBar: HTMLElement;
  private staminaBar: HTMLElement;
  private lastStamina = -1;
  private expBar: HTMLElement;
  private hpText: HTMLElement;
  private mpText: HTMLElement;
  private resourceBar: HTMLElement;
  private resourceText: HTMLElement;
  private expText: HTMLElement;
  private flyEl: HTMLElement;
  private onlineEl: HTMLElement;
  private logEl: HTMLElement;
  private coordsEl: HTMLElement;
  private flying: boolean | null = null;
  private chatInput: HTMLInputElement;
  private chBtn: HTMLButtonElement;
  channel: ChatChannel = 'say';
  /** Người chơi gửi một dòng chat (Enter). Game xử lý lệnh / gửi lên server. */
  onChat: ((text: string, channel: ChatChannel) => void) | null = null;
  /** Nút ⚙ mở cửa sổ Hệ thống. */
  onSettings: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="charge-hint" role="status"></div>
      <div class="encounter" hidden><div></div><progress max="100" aria-label="Phá thế"></progress></div>
      <div class="panel portrait">
        <div class="pname"></div>
        <div class="pmeta"></div>
        <div class="bar hp"><div class="fill"></div><span></span></div>
        <div class="bar mp"><div class="fill"></div><span></span></div>
        <div class="bar stamina"><div class="fill"></div><span>Thể lực 100 · Shift né</span></div>
        <div class="bar resource" hidden><div class="fill"></div><span></span></div>
        <div class="bar exp"><div class="fill"></div><span></span></div>
        <div class="fly-state"></div>
        <button class="pk-btn" style="display:none" title="Chế độ PK (Trung lập): đánh được mọi người ngoài vùng an toàn"></button>
      </div>
      <div class="top-right"><div class="panel online"></div><button class="panel gear-btn" title="Hệ thống: âm thanh, đồ họa, đổi mật khẩu, về chọn nhân vật (O)">⚙</button></div>
      <div class="panel syslog"><div class="log"></div>
        <form class="chat-row"><button type="button" class="chat-ch" title="Đổi kênh (Tab trong ô chat)"></button>
        <input class="chat-input" maxlength="${CHAT_MAX_LENGTH}" placeholder="Enter để chat · /? xem lệnh" /></form></div>
      <div class="panel help">
        <b>WASD</b> đi · <b>Chuột</b> giữ xoay camera, click chọn mục tiêu · <b>Tab</b> chọn quái gần ·
        <b>1</b> đánh thường · <b>2–9</b> kỹ năng · <b>K</b> Đạo · <b>V</b> thiền · <b>M</b> thú cưỡi · <b>I</b> nhiệm vụ ngày · <b>Y</b> thành tựu · <b>N</b> lịch boss · <b>H/J</b> đan dược · <b>E</b> nói chuyện · <b>B</b> túi · <b>C</b> nhân vật · <b>L</b> nhiệm vụ · <b>G</b> bang hội · <b>Enter</b> chat ·
        <b>Esc</b> đóng/bỏ chọn · <b>Space</b> nhảy/bay · <b>F</b> ngự kiếm · <b>O</b> hệ thống · <b>F3</b> debug · <b>F4</b> đồ họa
      </div>
      <div class="coords"></div>`;
    root.appendChild(this.el);
    const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    this.nameEl = q('.pname');
    this.metaEl = q('.pmeta');
    this.hpBar = q('.bar.hp .fill');
    this.mpBar = q('.bar.mp .fill');
    this.staminaBar = q('.bar.stamina');
    this.expBar = q('.bar.exp .fill');
    this.hpText = q('.bar.hp span');
    this.mpText = q('.bar.mp span');
    this.resourceBar = q('.bar.resource .fill');
    this.resourceText = q('.bar.resource span');
    this.expText = q('.bar.exp span');
    this.flyEl = q('.fly-state');
    this.onlineEl = q('.online');
    q('.gear-btn').addEventListener('click', () => this.onSettings?.());
    this.logEl = q('.syslog .log');
    this.chatInput = q('.chat-input') as HTMLInputElement;
    this.chBtn = q('.chat-ch') as HTMLButtonElement;
    this.setChannel('say');
    this.chBtn.addEventListener('click', () => this.cycleChannel());
    q('.chat-row').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInput.value.trim();
      this.chatInput.value = '';
      this.chatInput.blur();
      if (text) this.onChat?.(text, this.channel);
    });
    this.chatInput.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        this.chatInput.value = '';
        this.chatInput.blur();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        this.cycleChannel();
      }
    });
    this.coordsEl = q('.coords');
  }

  setCharacter(c: CharacterInfo): void {
    const sect = getSect(c.sectId)!;
    const stats = computeStats(sect, c.level);
    this.nameEl.textContent = c.name;
    this.metaEl.innerHTML = `${sect.name} · <span class="faction-${sect.faction}">${FACTION_NAMES[sect.faction]}</span><br/>${realmForLevel(c.level).name} · Cấp ${c.level}`;
    // HP/MP thật đến từ server qua setVitals; trước snapshot đầu tiên hiện giá trị tối đa.
    if (this.lastVitals === '') this.setVitals(stats.maxHp, stats.maxMp, stats.maxHp, stats.maxMp);
    const need = expToNext(c.level);
    this.expBar.style.width = need ? `${Math.min(100, (c.exp / need) * 100)}%` : '100%';
    this.expText.textContent = need ? `Kinh nghiệm ${c.exp} / ${need}` : 'Đạt cấp tối đa';
  }

  private lastVitals = '';
  encounter(label: string, guard: number): void {
    const key = label + '/' + guard;
    if (this.encounterLabel === key) return;
    this.encounterLabel = key;
    const panel = this.el.querySelector<HTMLElement>('.encounter')!;
    panel.hidden = !label;
    panel.querySelector('div')!.textContent = label;
    const bar = panel.querySelector('progress')!;
    bar.hidden = guard < 0;
    bar.value = guard;
  }

  chargeHint(text: string): void {
    const hint = this.el.querySelector<HTMLElement>('.charge-hint')!;
    hint.textContent = text;
    for (const anim of hint.getAnimations()) anim.cancel();
    hint.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 1400);
  }

  setStamina(value: number, flying: boolean): void {
    const pct = Math.floor(value);
    if (pct === this.lastStamina && this.staminaBar.hidden === flying) return;
    this.lastStamina = pct;
    this.staminaBar.hidden = flying;
    this.staminaBar.querySelector<HTMLElement>('.fill')!.style.width = pct + '%';
    this.staminaBar.querySelector('span')!.textContent = 'Thể lực ' + pct + ' · Shift né';
  }

  setResource(resource: import('../../../shared/protocol').SelfCombat['resource']): void {
    this.resourceBar.parentElement!.hidden = !resource;
    if (!resource) return;
    const { name, value, max } = resource;
    this.resourceBar.style.width = (100 * value / max) + '%';
    const text = name + ' ' + Math.floor(value * 10) / 10 + ' / ' + max;
    if (this.resourceText.textContent !== text) this.resourceText.textContent = text;
  }

  setVitals(hp: number, mp: number, maxHp: number, maxMp: number): void {
    const key = `${hp}/${maxHp}/${mp}/${maxMp}`;
    if (key === this.lastVitals) return;
    this.lastVitals = key;
    this.hpBar.style.width = `${(hp / maxHp) * 100}%`;
    this.mpBar.style.width = `${(mp / maxMp) * 100}%`;
    this.hpText.textContent = `${hp} / ${maxHp}`;
    this.mpText.textContent = `${mp} / ${maxMp}`;
  }

  setFlying(flying: boolean): void {
    if (flying === this.flying) return;
    this.flying = flying;
    this.flyEl.textContent = flying ? '⚔ Đang ngự kiếm' : '';
  }

  setOnline(n: number): void {
    this.onlineEl.textContent = `Trực tuyến: ${n}`;
  }

  setCoords(x: number, y: number, z: number): void {
    this.coordsEl.textContent = `${x.toFixed(0)}, ${z.toFixed(0)} · cao ${y.toFixed(0)}`;
  }

  message(text: string, kind: MessageKind): void {
    const line = document.createElement('div');
    line.className = `msg ${kind}`;
    const t = new Date();
    line.textContent = `[${t.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}] ${text}`;
    this.logEl.appendChild(line);
    while (this.logEl.children.length > 100) this.logEl.firstChild!.remove();
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  setChannel(ch: ChatChannel): void {
    this.channel = ch;
    this.chBtn.textContent = CHAT_CHANNEL_NAMES[ch];
    this.chBtn.className = `chat-ch ch-${ch}`;
  }

  private cycleChannel(): void {
    const order: ChatChannel[] = ['say', 'world', 'party', 'guild'];
    this.setChannel(order[(order.indexOf(this.channel) + 1) % order.length] ?? 'say');
  }

  /** Mở ô chat; `prefill` để điền sẵn (ví dụ "/m Tên "). */
  focusChat(prefill = ''): void {
    if (prefill) this.chatInput.value = prefill;
    this.chatInput.focus();
  }

  get chatFocused(): boolean {
    return document.activeElement === this.chatInput;
  }

  /** Một dòng chat: [Kênh] Tên: nội dung. Tên bấm được để nói mật. */
  chat(ch: ChatChannel, from: string, text: string, to?: string, onName?: (name: string) => void): void {
    const line = document.createElement('div');
    line.className = `msg chat ch-${ch}`;
    const t = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const who = document.createElement('span');
    who.className = 'chat-name';
    const other = to ?? from;
    who.textContent = ch === 'whisper' ? (to ? `Bạn → ${to}` : `${from} → Bạn`) : from;
    if (onName) who.addEventListener('click', () => onName(other));
    line.append(`[${t}] [${CHAT_CHANNEL_NAMES[ch]}] `, who, `: ${text}`);
    this.logEl.appendChild(line);
    while (this.logEl.children.length > 100) this.logEl.firstChild!.remove();
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  /** Nút PK chỉ hiện với Trung lập. */
  setPk(available: boolean, on: boolean, onToggle: () => void): void {
    const b = this.el.querySelector<HTMLButtonElement>('.pk-btn')!;
    b.style.display = available ? '' : 'none';
    b.textContent = on ? '⚔ PK: BẬT' : 'PK: tắt';
    b.classList.toggle('on', on);
    b.onclick = onToggle;
  }

  disconnected(reason: string): void {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="panel dialog"><h2>Mất kết nối</h2><p></p><button class="primary">Kết nối lại</button></div>`;
    ov.querySelector('p')!.textContent = `Lý do: ${reason}`;
    ov.querySelector('button')!.addEventListener('click', () => location.reload());
    this.el.appendChild(ov);
  }
}
