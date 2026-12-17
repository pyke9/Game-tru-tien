import { getSect } from '../../../shared/data/sects';
import {
  GUILD_CREATE_GOLD,
  GUILD_CREATE_LEVEL,
  GUILD_MAX_MEMBERS,
  GUILD_NAME_MAX,
  GUILD_NOTICE_MAX,
  GUILD_NPC,
  GUILD_RANK_NAMES,
  WAR_DURATION_SEC,
  WAR_MAX_ACTIVE,
  WAR_RESULT_NAMES,
  canDeclareWar,
  canInvite,
  canManage,
  guildNameError,
  type GuildRank,
  type GuildView,
} from '../../../shared/guild';
import type { UiActions, UiState } from './inventoryUi';
import { GameWindow, confirmBox, esc } from './window';

/**
 * Cửa sổ bang hội (phím G): chưa có bang thì hướng dẫn / form lập bang (khi đứng cạnh NPC),
 * có bang thì thông báo, danh sách thành viên, nút quản lý theo chức vụ.
 */
export class GuildWindow extends GameWindow {
  guild: GuildView | null = null;
  /** Đang mở form lập bang từ hội thoại NPC. */
  private creating = false;
  private editingNotice = false;
  /** Mốc kết thúc từng trận theo đồng hồ máy này (performance.now), tính từ `left` lúc nhận. */
  private warEnds = new Map<number, number>();
  private timer = 0;

  constructor(
    root: HTMLElement,
    private st: UiState,
    private act: UiActions,
    private selfName: () => string,
    private onSelectMember: (id: number) => void,
  ) {
    super(root, 'Bang hội (G)', 'guild-window');
    // Đếm ngược bang chiến: chỉ sửa chữ, không vẽ lại cả cửa sổ (giữ nguyên ô đang gõ).
    this.timer = window.setInterval(() => {
      if (!this.el.isConnected) return clearInterval(this.timer);
      if (this.isOpen) this.updateTimers();
    }, 1000);
  }

  setGuild(g: GuildView | null): void {
    this.guild = g;
    if (g) this.creating = false;
    const now = performance.now();
    this.warEnds.clear();
    for (const w of g?.wars ?? []) this.warEnds.set(w.id, now + w.left * 1000);
    this.render();
  }

  /** Id các bang đang bang chiến với bang mình. */
  get enemyIds(): number[] {
    return this.guild?.wars.map((w) => w.enemyId) ?? [];
  }

  private updateTimers(): void {
    this.body.querySelectorAll<HTMLElement>('.war-left').forEach((el) => {
      const end = this.warEnds.get(Number(el.dataset.id));
      if (end !== undefined) el.textContent = fmtLeft(end - performance.now());
    });
  }

  openCreate(): void {
    this.creating = true;
    this.open();
    this.render();
  }

  get myRank(): GuildRank | null {
    const me = this.selfName().toLowerCase();
    return this.guild?.members.find((m) => m.name.toLowerCase() === me)?.rank ?? null;
  }

  close(): void {
    this.creating = false;
    this.editingNotice = false;
    super.close();
  }

  render(): void {
    if (!this.isOpen) return;
    if (!this.guild) return this.renderNoGuild();
    const g = this.guild;
    const rank = this.myRank ?? 'member';
    this.setTitle(`Bang hội: ${g.name} (G)`);
    const online = g.members.filter((m) => m.online).length;
    const rows = g.members
      .map((m) => {
        const sect = getSect(m.sectId);
        const isMe = m.name.toLowerCase() === this.selfName().toLowerCase();
        const tools: string[] = [];
        if (!isMe && rank === 'leader') {
          if (m.rank === 'member') tools.push(`<button data-act="officer" title="Phong phó bang">▲</button>`);
          if (m.rank === 'officer') tools.push(`<button data-act="member" title="Hạ làm thành viên">▼</button>`);
          tools.push(`<button data-act="lead" title="Chuyển chức bang chủ">♛</button>`);
        }
        if (!isMe && canManage(rank, m.rank)) tools.push(`<button data-act="kick" title="Mời ra khỏi bang">✕</button>`);
        return `<tr class="gm ${m.online ? '' : 'off'}" data-name="${esc(m.name)}" data-id="${m.id ?? ''}">
          <td><span class="gm-dot ${m.online ? 'on' : ''}"></span>${esc(m.name)}${isMe ? ' <span class="tip-meta">(bạn)</span>' : ''}</td>
          <td class="rank-${m.rank}">${GUILD_RANK_NAMES[m.rank]}</td>
          <td>${m.level}</td><td class="tip-meta">${esc(sect?.name ?? '')}</td>
          <td class="gm-tools">${tools.join('')}</td></tr>`;
      })
      .join('');
    const canEdit = canInvite(rank);
    const notice = this.editingNotice
      ? `<textarea class="g-notice-input" maxlength="${GUILD_NOTICE_MAX}">${esc(g.notice)}</textarea>
         <div class="npc-buttons"><button class="primary g-notice-save">Lưu</button><button class="g-notice-cancel">Hủy</button></div>`
      : `<div class="g-notice">${g.notice ? esc(g.notice) : '<span class="tip-meta">Chưa có thông báo.</span>'}</div>
         ${canEdit ? '<button class="g-small g-notice-edit">Sửa thông báo</button>' : ''}`;
    this.body.innerHTML = `
      <div class="g-head"><b class="g-name">«${esc(g.name)}»</b>
        <span class="tip-meta">${g.members.length}/${GUILD_MAX_MEMBERS} thành viên · ${online} trực tuyến · Bạn là ${GUILD_RANK_NAMES[rank]}</span></div>
      <div class="q-title">Thông báo bang</div>${notice}
      <table class="g-table"><thead><tr><th>Tên</th><th>Chức vụ</th><th>Cấp</th><th>Môn phái</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      ${this.warSection(rank)}
      ${canEdit ? `<form class="g-invite"><input placeholder="Tên người chơi để mời vào bang" maxlength="16" /><button class="primary">Mời</button></form>` : ''}
      <div class="tip-meta">Kênh bang: /b nội dung (hoặc chọn kênh "Bang hội"). Bấm tên thành viên đang trực tuyến để chọn làm mục tiêu.</div>
      <div class="npc-buttons">${rank === 'leader' ? '<button class="g-disband">Giải tán bang</button>' : ''}<button class="g-leave">Rời bang</button></div>`;
    this.bind();
  }

  private warSection(rank: GuildRank): string {
    const g = this.guild!;
    const lead = canDeclareWar(rank);
    const wars = g.wars
      .map(
        (w) => `<tr><td>⚔ «${esc(w.enemy)}»</td><td class="war-score"><b class="tip-good">${w.kills}</b> – <b class="tip-bad">${w.deaths}</b></td>
          <td class="war-left" data-id="${w.id}">${fmtLeft((this.warEnds.get(w.id) ?? 0) - performance.now())}</td>
          <td>${lead ? `<button class="g-small war-surrender" data-enemy="${w.enemyId}" data-name="${esc(w.enemy)}">Đầu hàng</button>` : ''}</td></tr>`,
      )
      .join('');
    const hist = g.history
      .map((h) => `<li><span class="war-res war-${h.result}">${WAR_RESULT_NAMES[h.result]}</span> «${esc(h.enemy)}» ${h.kills}–${h.deaths}
        <span class="tip-meta">${new Date(h.endedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</span></li>`)
      .join('');
    return `<div class="q-title">Bang chiến</div>
      ${wars ? `<table class="g-table war-table"><thead><tr><th>Bang địch</th><th>Hạ – Bị hạ</th><th>Còn lại</th><th></th></tr></thead><tbody>${wars}</tbody></table>` : '<div class="tip-meta">Không có trận nào đang diễn ra.</div>'}
      ${
        lead && g.wars.length < WAR_MAX_ACTIVE
          ? `<form class="g-war"><input placeholder="Tên bang muốn tuyên chiến" maxlength="16" /><button class="primary">Tuyên chiến</button></form>`
          : ''
      }
      <div class="tip-meta">Trận kéo dài ${Math.round(WAR_DURATION_SEC / 60)} phút: ngoài vùng an toàn, thành viên hai bang đánh được nhau bất kể phe; hạ một người địch được 1 điểm.
        Bên kia phải có bang chủ / phó bang trực tuyến để nhận lời.</div>
      ${hist ? `<ul class="war-history">${hist}</ul>` : ''}`;
  }

  private renderNoGuild(): void {
    this.setTitle('Bang hội (G)');
    if (!this.creating) {
      this.body.innerHTML = `<p>Bạn chưa có bang hội.</p>
        <p class="tip-meta">Nhận lời mời của bang chủ / phó bang, hoặc tự lập bang: gặp trưởng lão <b>Vân Hạc</b> ở quảng trường,
        cần đạt cấp ${GUILD_CREATE_LEVEL} và ${GUILD_CREATE_GOLD.toLocaleString('vi-VN')} vàng.</p>`;
      return;
    }
    const lowLevel = this.st.level < GUILD_CREATE_LEVEL;
    const poor = this.st.gold < GUILD_CREATE_GOLD;
    this.body.innerHTML = `<p>Lập bang hội mới</p>
      <form class="g-create"><input class="g-create-name" placeholder="Tên bang (2–${GUILD_NAME_MAX} ký tự)" maxlength="${GUILD_NAME_MAX}" />
      <div class="g-create-err tip-bad"></div>
      <div class="${lowLevel ? 'tip-bad' : 'tip-meta'}">Cần cấp ${GUILD_CREATE_LEVEL} (bạn cấp ${this.st.level})</div>
      <div class="${poor ? 'tip-bad' : 'tip-meta'}">Phí: ${GUILD_CREATE_GOLD.toLocaleString('vi-VN')} vàng (có ${this.st.gold.toLocaleString('vi-VN')})</div>
      <div class="npc-buttons"><button class="primary" ${lowLevel || poor ? 'disabled' : ''}>Lập bang</button></div></form>`;
    const input = this.body.querySelector<HTMLInputElement>('.g-create-name')!;
    const err = this.body.querySelector<HTMLElement>('.g-create-err')!;
    input.addEventListener('input', () => (err.textContent = input.value ? guildNameError(input.value) ?? '' : ''));
    this.body.querySelector('.g-create')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const why = guildNameError(input.value);
      if (why) return void (err.textContent = why);
      this.act.send({ t: 'guild_create', npc: GUILD_NPC, name: input.value });
    });
    input.focus();
  }

  private bind(): void {
    const g = this.guild!;
    this.body.querySelectorAll<HTMLElement>('.gm').forEach((row) => {
      const name = row.dataset.name!;
      row.querySelectorAll<HTMLButtonElement>('.gm-tools button').forEach((b) =>
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const act = b.dataset.act;
          if (act === 'officer' || act === 'member') this.act.send({ t: 'guild_rank', name, rank: act });
          if (act === 'kick' && (await confirmBox(`Mời ${name} ra khỏi bang?`, 'Mời ra'))) this.act.send({ t: 'guild_kick', name });
          if (act === 'lead' && (await confirmBox(`Chuyển chức bang chủ cho ${name}? Bạn sẽ thành phó bang.`, 'Chuyển chức'))) {
            this.act.send({ t: 'guild_lead', name });
          }
        }),
      );
      row.addEventListener('click', () => row.dataset.id && this.onSelectMember(Number(row.dataset.id)));
    });
    this.body.querySelector('.g-notice-edit')?.addEventListener('click', () => {
      this.editingNotice = true;
      this.render();
    });
    this.body.querySelector('.g-notice-cancel')?.addEventListener('click', () => {
      this.editingNotice = false;
      this.render();
    });
    this.body.querySelector('.g-notice-save')?.addEventListener('click', () => {
      const text = this.body.querySelector<HTMLTextAreaElement>('.g-notice-input')!.value;
      this.editingNotice = false;
      this.act.send({ t: 'guild_notice', text });
    });
    this.body.querySelector('.g-invite')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.body.querySelector<HTMLInputElement>('.g-invite input')!;
      if (input.value.trim()) this.act.send({ t: 'guild_invite', name: input.value.trim() });
      input.value = '';
    });
    this.body.querySelector('.g-war')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = this.body.querySelector<HTMLInputElement>('.g-war input')!;
      const name = input.value.trim();
      if (!name) return;
      if (await confirmBox(`Tuyên chiến với bang «${name}»? Nếu họ nhận lời, hai bang đánh nhau trong ${Math.round(WAR_DURATION_SEC / 60)} phút.`, 'Tuyên chiến')) {
        this.act.send({ t: 'war_declare', guild: name });
        input.value = '';
      }
    });
    this.body.querySelectorAll<HTMLButtonElement>('.war-surrender').forEach((b) =>
      b.addEventListener('click', async () => {
        if (await confirmBox(`Đầu hàng bang «${b.dataset.name}»? Trận kết thúc ngay, bang bạn bị tính thua.`, 'Đầu hàng')) {
          this.act.send({ t: 'war_surrender', enemy: Number(b.dataset.enemy) });
        }
      }),
    );
    this.body.querySelector('.g-leave')?.addEventListener('click', async () => {
      if (await confirmBox(`Rời bang ${g.name}?`, 'Rời bang')) this.act.send({ t: 'guild_leave' });
    });
    this.body.querySelector('.g-disband')?.addEventListener('click', async () => {
      if (await confirmBox(`Giải tán bang ${g.name}? Mọi thành viên sẽ mất bang, không thể hoàn tác.`, 'Giải tán')) {
        this.act.send({ t: 'guild_disband' });
      }
    });
  }
}

/** mm:ss */
function fmtLeft(ms: number): string {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
