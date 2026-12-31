import { speechTime, type Speech } from '../entities/motion/manner';
import { PORTRAITS } from '../assets';
import { SKETCHES } from '../../../shared/data/npcStory';
import { beastName, SKETCH_IDS, SKETCH_NPC, toSketch } from '../../../shared/sketch';
import { sketchHtml } from './bestiary';
import { assetUrl } from '../assetCatalog';
import { comfort } from '../comfort';
import { placeAt } from './places';
import { GUILD_NPC } from '../../../shared/guild';
import { recipesOf } from '../../../shared/data/recipes';
import { getItem, weaponFor } from '../../../shared/data/items';
import { LOOT } from '../../../shared/data/loot';
import { SPAWN_ZONES, getMonster } from '../../../shared/data/monsters';
import { npcPlaces } from '../npcPlaces';
import { NPCS, getNpc, type NpcDef } from '../../../shared/data/npcs';
import {
  QUESTS,
  getQuest,
  objectiveProgress,
  objectiveTarget,
  questAvailability,
  questComplete,
  type Objective,
  type QuestDef,
} from '../../../shared/data/quests';
import { countItem } from '../../../shared/inventory';
import type { NpcMarker } from '../entities/npcView';
import type { UiActions, UiState } from './inventoryUi';
import { GameWindow, esc, itemIconHtml } from './window';
import { chapterText } from './journeyUi';
import { bondHtml, bondLevelOf, giftedToday, perkOf } from './kinUi';
import { TASTES, TOPICS, getTopic } from '../../../shared/data/npcStory';
import { BOND, PERKS, activePerk, giftTaste, topicLock } from '../../../shared/kin';
import { FIELD_NODES } from '../../../shared/field';
import { destination, episodes } from '../../../shared/journey';

const bagCounter = (st: UiState) => (id: string) => countItem(st.bag, id);

function progressOf(st: UiState, q: QuestDef): number[] {
  return objectiveProgress(q, st.quests.active[q.id] ?? [], bagCounter(st));
}

export function isComplete(st: UiState, q: QuestDef): boolean {
  const p = st.quests.active[q.id];
  return !!p && questComplete(q, p, bagCounter(st));
}

export function objectiveText(o: Objective): string {
  if (o.type === 'kill') return `Hạ ${getMonster(o.monster)?.name}`;
  if (o.type === 'collect') return `Thu thập ${getItem(o.item)?.name}`;
  if (o.type === 'field') return o.site === 'loi_dinh' ? 'Dẫn sét vào cột sắt' : 'Giải mộng bên lư hương';
  return `Gặp ${getNpc(o.npc)?.name}`;
}

function rewardsHtml(st: UiState, q: QuestDef): string {
  const r = q.rewards;
  const parts: string[] = [];
  if (r.exp) parts.push(`${r.exp.toLocaleString('vi-VN')} kinh nghiệm`);
  if (r.gold) parts.push(`${r.gold} vàng`);
  for (const it of r.items ?? []) parts.push(`${esc(getItem(it.id)?.name ?? it.id)}${it.n > 1 ? ` ×${it.n}` : ''}`);
  if (r.weaponTier) parts.push(esc(getItem(weaponFor(st.sect.id, r.weaponTier))?.name ?? 'Vũ khí'));
  return `<div class="q-rewards"><b>Phần thưởng:</b> ${parts.join(' · ')}</div>`;
}

function objectivesHtml(st: UiState, q: QuestDef, withProgress: boolean): string {
  const prog = withProgress ? progressOf(st, q) : null;
  return `<ul class="q-obj">${q.objectives
    .map((o, i) => {
      const target = objectiveTarget(o);
      const have = prog?.[i] ?? 0;
      const done = !!prog && have >= target;
      const count = o.type === 'talk' ? '' : ` ${prog ? have : 0}/${target}`;
      return `<li class="${done ? 'done' : ''}">${objectiveText(o)}${count}</li>`;
    })
    .join('')}</ul>`;
}

/** Dấu trên đầu NPC: ! có nhiệm vụ mới, ? vàng trả được (hoặc cần gặp), ? xám đang làm. */
export function npcMarker(st: UiState, npcId: string): NpcMarker {
  let pending = false;
  for (const id of Object.keys(st.quests.active)) {
    const q = getQuest(id)!;
    const talkHere = q.objectives.some((o, i) => o.type === 'talk' && o.npc === npcId && !st.quests.active[id][i]);
    if (talkHere) return 'ready';
    if (q.turnIn === npcId) {
      if (isComplete(st, q)) return 'ready';
      pending = true;
    }
  }
  if (QUESTS.some((q) => q.giver === npcId && !questAvailability(q, st.quests, st.level, bondLevelOf(st)))) return 'available';
  return pending ? 'pending' : null;
}

/** Vị trí nên tới để làm tiếp nhiệm vụ: NPC trả nếu đã xong, nếu không thì vùng quái / NPC cần gặp. */
export function questDestination(st: UiState, q: QuestDef, from: { x: number; z: number }): { x: number; z: number; label: string } | null {
  if (isComplete(st, q)) {
    const { x, z } = npcPlaces.at(q.turnIn);
    return { x, z, label: getNpc(q.turnIn)!.name };
  }
  const prog = progressOf(st, q);
  for (let i = 0; i < q.objectives.length; i++) {
    const o = q.objectives[i];
    if (prog[i] >= objectiveTarget(o)) continue;
    if (o.type === 'talk') {
      const { x, z } = npcPlaces.at(o.npc);
      return { x, z, label: getNpc(o.npc)!.name };
    }
    if (o.type === 'field') {
      const mask = st.quests.active[q.id]?.[i] ?? 0;
      const n = FIELD_NODES.find((x) => x.site === o.site && !(mask & (1 << x.index!)));
      if (n) return { x: n.at[0], z: n.at[1], label: o.site === 'loi_dinh' ? 'Cột sắt' : 'Lư hương' };
      continue;
    }
    const monster = o.type === 'kill' ? o.monster : Object.entries(LOOT).find(([, t]) => t.drops.some((d) => d.item === o.item))?.[0];
    const zones = SPAWN_ZONES.filter((z) => z.monsterId === monster);
    let best: (typeof zones)[number] | null = null;
    for (const z of zones) if (!best || Math.hypot(z.x - from.x, z.z - from.z) < Math.hypot(best.x - from.x, best.z - from.z)) best = z;
    if (best) return { x: best.x, z: best.z, label: getMonster(best.monsterId)?.name ?? '' };
  }
  return null;
}

/** Thanh Y mách chỗ thảo theo trời đang ẩm hay khô, để biết mà đi dù không nhìn bảng nào. */
function herbTalk(st: UiState): string {
  if (st.level < 10) return '';
  return st.field?.wet
    ? ' Trời đang ẩm đấy! Vũ Lộ Thảo nở ven đường tây và trong rừng trúc, thấy đốm sáng xanh thì tới.'
    : ' Trời khô thì Vũ Lộ Thảo khép lá. Cần gấp thì ra sau thác Hồ An, ở đó hơi nước quanh năm.';
}

// ======================= Hội thoại NPC =======================

type Page = { kind: 'main' } | { kind: 'offer'; q: string } | { kind: 'turnin'; q: string } | { kind: 'topic'; t: string } | { kind: 'gift' } | { kind: 'sketch'; b: string };

export class NpcDialog extends GameWindow {
  npc: NpcDef | null = null;
  private page: Page = { kind: 'main' };
  /** Lời đáp sau món quà vừa tặng, thay câu chào tới khi rời đi. */
  private said: string | null = null;

  /** Câu NPC đang nói và lúc nói xong; chờ khung hình đầu tiên mới bấm giờ. */
  private line = '';
  private until: number | null = null;

  /** Đang nói câu vừa hiện hay đã nói xong, đợi người chơi. `now` là giờ của game (giây). */
  speech(now: number): Speech {
    if (!this.isOpen) return 'listen';
    this.until ??= now + speechTime(this.line);
    return now < this.until ? 'speak' : 'listen';
  }
  /** Vẽ lại mà lời không đổi thì không nói lại từ đầu. Trang tặng quà chỉ có lời dẫn, NPC đứng đợi. */
  private hear(): void {
    const text = this.page.kind === 'gift' ? '' : (this.body.querySelector('.npc-text')?.textContent ?? '');
    if (text === this.line) return;
    this.line = text;
    this.until = null;
  }

  constructor(
    root: HTMLElement,
    private st: UiState,
    private act: UiActions,
    private openService: (npcId: string, kind: 'shop' | 'forge' | 'craft' | 'guild') => void,
  ) {
    super(root, 'NPC', 'npc-dialog');
  }

  openFor(npcId: string): void {
    this.npc = getNpc(npcId) ?? null;
    if (!this.npc) return;
    this.page = { kind: 'main' };
    this.said = null;
    this.line = '';
    this.until = null;
    this.setTitle(`${this.npc.name} · ${this.npc.title}`);
    // Báo server đã gặp NPC (hoàn thành mục tiêu "gặp ...").
    this.act.send({ t: 'talk', npc: npcId });
    this.open();
    this.render();
  }

  render(): void {
    if (!this.isOpen || !this.npc) return;
    const npc = this.npc;
    const st = this.st;
    let html = '';
    const buttons: { label: string; cls?: string; fn: () => void }[] = [];

    if (this.page.kind === 'main') {
      const art = PORTRAITS[npc.id];
      // Chưa có tranh: thẻ tên theo màu áo NPC.
      html += art
        ? `<img class="npc-portrait" src="${assetUrl(art)}" alt="${esc(npc.name)}">`
        : `<div class="npc-portrait blank" aria-hidden="true" style="--npc:#${npc.trim.toString(16).padStart(6, '0')}"><b>${esc(npc.name.split(' ').at(-1)!)}</b></div>`;
      const lv = bondLevelOf(st)(npc.id);
      const taste = TASTES[npc.id];
      html += bondHtml(st, npc.id) + `<p class="npc-text">${esc(this.said ?? (lv && taste ? taste.greet[lv - 1] : npc.greeting))}${npc.id === 'thanh_y' && !this.said ? esc(herbTalk(st)) : ''}</p>`;
      const rows: string[] = [];
      const actions: (() => void)[] = [];
      for (const id of Object.keys(st.quests.active)) {
        const q = getQuest(id)!;
        if (q.turnIn !== npc.id && q.giver !== npc.id) continue;
        const ready = q.turnIn === npc.id && isComplete(st, q);
        rows.push(`<span class="qm ${ready ? 'ready' : 'pending'}">?</span> ${esc(q.name)}${ready ? ' <i>(hoàn thành)</i>' : ''}`);
        actions.push(() => this.go({ kind: 'turnin', q: q.id }));
      }
      for (const q of QUESTS) {
        if (q.giver !== npc.id) continue;
        const why = questAvailability(q, st.quests, st.level, bondLevelOf(st));
        if (!why) {
          rows.push(`<span class="qm available">!</span> ${esc(q.name)}`);
          actions.push(() => this.go({ kind: 'offer', q: q.id }));
        } else if (why.startsWith('Cần đạt') || why.startsWith('Cần thân')) {
          rows.push(`<span class="qm locked">!</span> <span class="tip-meta">${esc(q.name)} (${esc(why)})</span>`);
          actions.push(() => this.act.flash(why));
        }
      }
      const kin = st.kin;
      if (kin) {
        for (const t of TOPICS) {
          if (t.npc !== npc.id || kin.talks[t.id]) continue;
          const lock = topicLock(t, kin, st.quests.done);
          if (lock === undefined) continue;
          rows.push(`<span class="qm ${lock ? 'locked' : 'talk'}">…</span> ${lock ? `<span class="tip-meta">${esc(t.title)} (${esc(lock)})</span>` : esc(t.title)}`);
          actions.push(() => (lock ? this.act.flash(lock + '.') : this.go({ kind: 'topic', t: t.id })));
        }
        const gifted = giftedToday(kin, npc.id);
        rows.push(`<span class="qm ${gifted ? 'locked' : 'talk'}">❖</span> ${gifted ? '<span class="tip-meta">Tặng quà (hôm nay đã tặng)</span>' : 'Tặng quà'}`);
        actions.push(() => (gifted ? this.act.flash('Mỗi ngày chỉ tặng một món. Mai hãy quay lại.') : this.go({ kind: 'gift' })));
        if (lv >= 3 && perkOf(st) !== npc.id) {
          rows.push(`<span class="qm available">✦</span> Mang ơn ${esc(npc.name)} · ${PERKS[npc.id].name}<br><span class="tip-meta npc-perk">${PERKS[npc.id].text}${perkOf(st) ? ` Thay ơn ${esc(getNpc(perkOf(st)!)!.name)}, mỗi ngày đổi một lần.` : ''}</span>`);
          actions.push(() => this.act.send({ t: 'kin_pick', npc: npc.id }));
        }
      }
      if (npc.id === SKETCH_NPC && st.sketch) {
        for (const id of toSketch(st.sketch)) {
          rows.push(`<span class="qm talk">✎</span> Kể về ${esc(beastName(id))} vừa gặp`);
          actions.push(() => {
            this.act.send({ t: 'sketch', beast: id });
            this.go({ kind: 'sketch', b: id });
          });
        }
        const n = st.sketch.drawn.length;
        if (n) {
          rows.push(`<span class="qm talk">✎</span> Xem tập phác họa yêu thú (${n}/${SKETCH_IDS.length})`);
          actions.push(() => this.go({ kind: 'sketch', b: st.sketch!.drawn.at(-1)! }));
        } else if (!st.sketch.met.length) {
          rows.push('<span class="qm locked">✎</span> <span class="tip-meta">Phác họa yêu thú (gặp một loài rồi về kể)</span>');
          actions.push(() => this.act.flash('Tới gần một con Dã Trư ở Rừng Trúc, nhìn cho kỹ rồi quay lại kể.'));
        }
      }
      if (rows.length) html += `<div class="npc-options">${rows.map((r, i) => `<div class="npc-opt" data-i="${i}">${r}</div>`).join('')}</div>`;
      if (npc.shop) buttons.push({ label: 'Xem hàng', cls: 'primary', fn: () => this.openService(npc.id, 'shop') });
      if (npc.forge) buttons.push({ label: 'Cường hóa', cls: 'primary', fn: () => this.openService(npc.id, 'forge') });
      if (npc.id === GUILD_NPC && !st.guild) buttons.push({ label: 'Lập bang hội', fn: () => this.openService(npc.id, 'guild') });
      if (recipesOf(npc.id).length) buttons.push({ label: 'Chế tạo', cls: 'primary', fn: () => this.openService(npc.id, 'craft') });
      buttons.push({ label: 'Tạm biệt', fn: () => this.close() });
      this.body.innerHTML = html + this.buttonRow(buttons);
      this.body.querySelectorAll<HTMLElement>('.npc-opt').forEach((el) => el.addEventListener('click', () => actions[Number(el.dataset.i)]()));
    } else if (this.page.kind === 'topic') {
      const t = getTopic(this.page.t)!;
      const picked = t.choices.find((c) => c.id === st.kin?.talks[t.id]);
      html += `<div class="q-title">${esc(t.title)}</div><p class="npc-text">${esc(picked ? picked.reply : t.text)}</p>`;
      if (!picked) html += `<div class="npc-options talk">${t.choices.map((c) => `<div class="npc-opt" data-c="${c.id}">${esc(c.label)}</div>`).join('')}</div><p class="tip-meta">Mỗi chuyện chỉ nói một lần. Có người vui thì có thể có người buồn.</p>`;
      buttons.push({ label: picked ? 'Tiếp tục' : 'Để ta nghĩ thêm', cls: picked ? 'primary' : '', fn: () => this.go({ kind: 'main' }) });
      this.body.innerHTML = html + this.buttonRow(buttons);
      this.body.querySelectorAll<HTMLElement>('[data-c]').forEach((el) => el.addEventListener('click', () => this.act.send({ t: 'kin_talk', topic: t.id, choice: el.dataset.c! })));
    } else if (this.page.kind === 'sketch') {
      const id = this.page.b, drawn = st.sketch?.drawn ?? [];
      html += `<div class="q-title">${esc(beastName(id))}</div><p class="npc-text">${esc(SKETCHES[id].say)}</p>${sketchHtml(id)}`;
      const next = drawn[(drawn.indexOf(id) + 1) % drawn.length];
      if (drawn.length > 1 && drawn.includes(id)) buttons.push({ label: `Lật sang ${beastName(next)}`, fn: () => this.go({ kind: 'sketch', b: next }) });
      buttons.push({ label: 'Tiếp tục', cls: 'primary', fn: () => this.go({ kind: 'main' }) });
      this.body.innerHTML = html + this.buttonRow(buttons);
    } else if (this.page.kind === 'gift') {
      this.renderGift(npc, buttons);
    } else {
      const q = getQuest(this.page.q)!;
      const active = !!st.quests.active[q.id];
      html += `<div class="q-title">${esc(q.name)}</div>`;
      if (this.page.kind === 'offer') {
        html += `<p class="npc-text">${esc(q.offer)}</p>${objectivesHtml(st, q, false)}${rewardsHtml(st, q)}`;
        if (!active) buttons.push({ label: 'Nhận nhiệm vụ', cls: 'primary', fn: () => this.act.send({ t: 'qaccept', q: q.id }) });
      } else {
        const ready = q.turnIn === npc.id && isComplete(st, q);
        html += `<p class="npc-text">${esc(ready ? q.complete : q.progress)}</p>${objectivesHtml(st, q, true)}${rewardsHtml(st, q)}`;
        if (ready) buttons.push({ label: 'Hoàn thành nhiệm vụ', cls: 'primary', fn: () => this.act.send({ t: 'qturnin', q: q.id }) });
        else if (q.turnIn !== npc.id) html += `<p class="tip-meta">Trả nhiệm vụ cho ${esc(getNpc(q.turnIn)!.name)}.</p>`;
      }
      buttons.push({ label: 'Quay lại', fn: () => this.go({ kind: 'main' }) });
      this.body.innerHTML = html + this.buttonRow(buttons);
    }
    this.body.querySelectorAll<HTMLButtonElement>('.npc-buttons button').forEach((b, i) => b.addEventListener('click', () => buttons[i].fn()));
    this.hear();
  }

  private renderGift(npc: NpcDef, buttons: { label: string; cls?: string; fn: () => void }[]): void {
    const st = this.st;
    const known = bondLevelOf(st)(npc.id) >= BOND.tasteKnownFrom;
    const seen = new Set<string>();
    const rows: string[] = [];
    st.bag.forEach((s, slot) => {
      const def = s && getItem(s.id);
      const g = def && giftTaste(npc.id, def, activePerk(st.kin ?? undefined, st.quests.done));
      if (!def || !g || seen.has(def.id)) return;
      seen.add(def.id);
      const have = countItem(st.bag, def.id);
      const note = !known ? 'Chưa rõ có thích không' : { liked: 'Rất thích', plain: 'Nhận cho vui', disliked: 'Không ưa' }[g.taste] + ` (${g.points > 0 ? '+' : '−'}${Math.abs(g.points)})`;
      rows[known && g.taste === 'liked' ? 'unshift' : 'push'](`<div class="shop-row">${itemIconHtml(def, have)}<div class="shop-info"><span>${esc(def.name)}</span>
        <span class="tip-meta ${known && g.taste === 'liked' ? 'tip-good' : known && g.taste === 'disliked' ? 'tip-bad' : ''}">${note}</span></div>
        <button data-slot="${slot}" ${have < g.n ? 'disabled' : ''}>Tặng${g.n > 1 ? ` ×${g.n}` : ''}</button></div>`);
    });
    const taste = TASTES[npc.id];
    const hint = known ? `${npc.name} thích: ${taste.likes.map((l) => `${getItem(l.id)!.name} ×${l.n}`).join(', ')}.` : taste.hint;
    buttons.push({ label: 'Quay lại', fn: () => this.go({ kind: 'main' }) });
    this.body.innerHTML = `<div class="q-title">Tặng quà cho ${esc(npc.name)}</div><p class="npc-text">${esc(hint)}</p>
      <div class="shop-list gift-list">${rows.join('') || '<p class="tip-meta">Trong túi không có gì tặng được. Nguyên liệu và đan dược thường đều được.</p>'}</div>${this.buttonRow(buttons)}`;
    this.body.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((b) =>
      b.addEventListener('click', () => this.act.send({ t: 'kin_gift', npc: npc.id, slot: Number(b.dataset.slot) })));
  }

  /** NPC đáp lại món quà. */
  onSay(npcId: string, text: string): void {
    if (this.npc?.id !== npcId) return;
    this.said = text;
    this.go({ kind: 'main' });
  }

  /** Server xác nhận nhận / trả nhiệm vụ thì quay về trang chính. */
  onQuestsChanged(): void {
    if (!this.isOpen) return;
    const p = this.page;
    if (p.kind === 'offer' && this.st.quests.active[p.q]) this.page = { kind: 'main' };
    if (p.kind === 'turnin' && !this.st.quests.active[p.q]) this.page = { kind: 'main' };
    this.render();
  }

  private go(p: Page): void {
    this.page = p;
    this.render();
  }

  private buttonRow(b: { label: string; cls?: string }[]): string {
    return `<div class="npc-buttons">${b.map((x) => `<button class="${x.cls ?? ''}">${esc(x.label)}</button>`).join('')}</div>`;
  }
}

// ======================= Nhật ký nhiệm vụ =======================

export class QuestLogWindow extends GameWindow {
  constructor(root: HTMLElement, private st: UiState, private act: UiActions) {
    super(root, 'Nhiệm vụ (L)', 'quest-window');
  }

  render(): void {
    if (!this.isOpen) return;
    const ids = Object.keys(this.st.quests.active);
    const list = ids
      .map((id) => {
        const q = getQuest(id)!;
        const done = isComplete(this.st, q);
        return `<div class="q-entry">
          <div class="q-title">${esc(q.name)} <span class="tip-meta">Cấp ${q.level}</span>${done ? ' <span class="tip-good">— Hoàn thành</span>' : ''}</div>
          <div class="tip-meta">${esc(done ? `Về gặp ${getNpc(q.turnIn)!.name}.` : q.hint)}</div>
          ${objectivesHtml(this.st, q, true)}${rewardsHtml(this.st, q)}
          <button class="q-abandon" data-q="${q.id}">Hủy nhiệm vụ</button></div>`;
      })
      .join('');
    const j = this.st.me?.journey;
    const point = j && destination(j);
    const journey = j && point ? '<section class="q-entry"><b>'+esc(episodes[j.stage][0])+
      (j.paused ? ' · Đã tạm dừng' : '')+'</b><p>'+esc(chapterText(j,this.st.sect.id))+
      '</p>Đích ('+point.x+', '+point.z+')'+(j.fox ? '<br>Tàn quyển '+(j.stage === 'done' ? 2 : 1)+'/2' : '')+'</section>' : '';
    this.body.innerHTML = journey +
      (list || '<p class="tip-meta">Chưa nhận nhiệm vụ nào. Tìm NPC có dấu <b style="color:#ffd23f">!</b> trên đầu ở quảng trường.</p>') +
      `<div class="tip-meta">Đã hoàn thành ${this.st.quests.done.length} / ${QUESTS.length} nhiệm vụ.</div>`;
    this.body.querySelectorAll<HTMLButtonElement>('.q-abandon').forEach((b) =>
      b.addEventListener('click', () => this.act.send({ t: 'qabandon', q: b.dataset.q! })),
    );
  }
}

// ======================= Theo dõi nhiệm vụ trên màn hình =======================

export class QuestTracker {
  private el: HTMLElement;
  private lastHtml = '';

  constructor(root: HTMLElement, private st: UiState) {
    this.el = document.createElement('div');
    this.el.className = 'quest-tracker';
    root.appendChild(this.el);
  }

  /** Gọi mỗi khung hình (rẻ: chỉ ghi DOM khi nội dung đổi). camYaw để vẽ mũi tên theo hướng camera. */
  update(pos: { x: number; z: number }, camYaw: number): void {
    const ids = Object.keys(this.st.quests.active);
    let html = '';
    if (ids.length === 0) {
      const next = NPCS.find((n) => npcMarker(this.st, n.id) === 'available');
      if (next) html = `<div class="qt-quest"><div class="qt-name">Có nhiệm vụ mới</div><div class="qt-obj">Gặp ${esc(next.name)} ${this.arrow(pos, next, camYaw)}</div></div>`;
    }
    for (const id of ids.slice(0, 5)) {
      const q = getQuest(id)!;
      const done = isComplete(this.st, q);
      const prog = progressOf(this.st, q);
      const dest = questDestination(this.st, q, pos);
      const where = dest && placeAt(dest.x, dest.z)?.name;
      const objs = done
        ? `<div class="qt-obj done">Về gặp ${esc(getNpc(q.turnIn)!.name)}</div>`
        : q.objectives
            .map((o, i) => `<div class="qt-obj ${prog[i] >= objectiveTarget(o) ? 'done' : ''}">${objectiveText(o)}${o.type === 'talk' ? '' : ` ${prog[i]}/${objectiveTarget(o)}`}</div>`)
            .join('');
      html += `<div class="qt-quest"><div class="qt-name ${done ? 'ready' : ''}">${esc(q.name)} ${dest ? this.arrow(pos, dest, camYaw) : ''}</div>${objs}${where ? `<div class="qt-place">${esc(where)}</div>` : ''}</div>`;
    }
    if (html !== this.lastHtml) {
      this.el.innerHTML = html;
      this.lastHtml = html;
    }
  }

  /** Mũi tên chỉ hướng (so với hướng camera) và khoảng cách, làm tròn để DOM không đổi liên tục. */
  private arrow(from: { x: number; z: number }, to: { x: number; z: number }, camYaw: number): string {
    if (!comfort.guide) return '';
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 8) return '<span class="qt-dist">· ở đây</span>';
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    const ang = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
    const deg = Math.round((ang * 180) / Math.PI / 15) * 15;
    const m = dist < 100 ? Math.round(dist / 5) * 5 : Math.round(dist / 10) * 10;
    return `<span class="qt-dist"><span class="qt-arrow" style="transform:rotate(${deg}deg)">↑</span> ${m} m</span>`;
  }
}
