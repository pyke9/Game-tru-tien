import type * as THREE from 'three';
import { SIM_HZ } from '../../../shared/constants';
import { getFate } from '../../../shared/data/fates';
import { getItem } from '../../../shared/data/items';
import { NPCS } from '../../../shared/data/npcs';
import { TASTES, TOPICS, getTopic } from '../../../shared/data/npcStory';
import { QUESTS, questAvailability } from '../../../shared/data/quests';
import { BOND, BOND_LEVELS, FATE, LOST, PERKS, activePerk, bondLevel, bondOf, choiceNotes, topicLock, type KinView } from '../../../shared/kin';
import type { Heightfield } from '../../../shared/terrain';
import { FateScene } from '../entities/fateScene';
import type { UiState } from './inventoryUi';
import { GameWindow, esc } from './window';

/** Bậc hảo cảm hiện tại, dùng cho điều kiện nhận nhiệm vụ riêng. */
export const bondLevelOf = (st: UiState) => (npc: string): number => bondLevel(bondOf(st.kin ?? undefined, st.quests.done, npc));
export const perkOf = (st: UiState): string | null => activePerk(st.kin ?? undefined, st.quests.done);
export const giftedToday = (kin: KinView | null, npc: string): boolean => !!kin && kin.gifts.day === kin.today && kin.gifts.to.includes(npc);

export function bondHtml(st: UiState, npc: string): string {
  const points = bondOf(st.kin ?? undefined, st.quests.done, npc);
  const lv = bondLevel(points);
  const next = BOND_LEVELS[lv + 1];
  return `<div class="bond"><b>${BOND_LEVELS[lv].name}</b><span>${points}/${next?.from ?? BOND.max}</span>
    <div class="bond-bar">${BOND_LEVELS.slice(1).map((l) => `<i style="left:${l.from}%"></i>`).join('')}<div style="width:${points}%"></div></div></div>`;
}

/** Việc nên làm kế tiếp với một người, để lúc nào cũng thấy đích gần. */
export function nextStep(st: UiState, npc: string): string {
  const kin = st.kin;
  if (!kin) return '';
  const lv = bondLevelOf(st)(npc);
  const topic = TOPICS.find((t) => t.npc === npc && !kin.talks[t.id] && topicLock(t, kin, st.quests.done) === null);
  if (topic) return `Có chuyện muốn nói: «${topic.title}»`;
  const quest = QUESTS.find((q) => q.bond && q.giver === npc);
  if (quest && !questAvailability(quest, st.quests, st.level, bondLevelOf(st))) return `Có nhiệm vụ riêng: «${quest.name}»`;
  if (quest && st.quests.active[quest.id]) return `Đang làm nhiệm vụ riêng: «${quest.name}»`;
  if (lv >= 3) return kin.pick === npc ? 'Đang mang ơn người này' : 'Có thể nhận ơn tri kỷ';
  const need = BOND_LEVELS[lv + 1].from - bondOf(kin, st.quests.done, npc);
  const what = ['mở chuyện cũ', 'mở nhiệm vụ riêng', 'nhận ơn tri kỷ'][lv];
  return `Còn ${need} điểm để ${what}${giftedToday(kin, npc) ? '' : ' · hôm nay chưa tặng quà'}`;
}

/** Bảng Nhân duyên (X): hảo cảm từng người, việc nên làm kế tiếp, và những kỳ ngộ đã chọn. */
export class KinWindow extends GameWindow {
  private tab: 'npc' | 'fate' = 'npc';

  constructor(root: HTMLElement, private st: UiState, private guide: (npc: string) => void) {
    super(root, 'Nhân duyên (X)', 'kin-window');
    this.body.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const tab = el.closest<HTMLElement>('[data-tab]')?.dataset.tab;
      const npc = el.closest<HTMLElement>('[data-guide]')?.dataset.guide;
      if (npc) this.guide(npc);
      if (!tab) return;
      this.tab = tab as 'npc' | 'fate';
      this.render();
    });
  }

  render(): void {
    if (!this.isOpen || !this.st.kin) return;
    const top = this.body.scrollTop;
    const tabs = ([['npc', 'Người quen'], ['fate', 'Kỳ ngộ']] as const)
      .map(([id, name]) => `<button data-tab="${id}" class="${this.tab === id ? 'on' : ''}">${name}</button>`).join('');
    this.body.innerHTML = `<div class="kin-tabs">${tabs}</div>` + (this.tab === 'npc' ? this.people(this.st.kin) : this.fates(this.st.kin));
    this.body.scrollTop = top;
  }

  private people(kin: KinView): string {
    const perk = perkOf(this.st);
    const note = perk
      ? `Đang mang ơn ${esc(NPCS.find((n) => n.id === perk)!.name)} · <b>${PERKS[perk].name}</b>: ${PERKS[perk].text}`
      : 'Thành tri kỷ của một người thì được mang ơn người đó. Mỗi lúc chỉ mang ơn một người.';
    return `<p class="kin-note">${note}</p>` + NPCS.map((n) => {
      const t = TASTES[n.id];
      const said = TOPICS.filter((x) => x.npc === n.id && kin.talks[x.id]);
      return `<section class="kin-row"><header><h4>${esc(n.name)}</h4><span>${esc(n.title)}</span><button data-guide="${n.id}">Đi tới</button></header>
        ${bondHtml(this.st, n.id)}
        <p>${esc(t.nature)} ${esc(t.goal)}</p>
        <p class="kin-next">${esc(nextStep(this.st, n.id))}</p>
        <p class="tip-meta">Ơn tri kỷ · ${PERKS[n.id].name}: ${PERKS[n.id].text}</p>
        ${said.length ? `<details><summary>Đã nói ${said.length} chuyện</summary>${said.map((x) => `<p>${esc(x.title)}<br><i>${esc(getTopic(x.id)!.choices.find((c) => c.id === kin.talks[x.id])!.label)}</i></p>`).join('')}</details>` : ''}</section>`;
    }).join('');
  }

  private fates(kin: KinView): string {
    const used = kin.fateDay.day === kin.today ? kin.fateDay.n : 0;
    const list = Object.entries(kin.fates).sort((a, b) => b[1].at - a[1].at);
    return `<p class="kin-note">Đi ngoài vùng an toàn thì thỉnh thoảng gặp chuyện lạ. Hôm nay: ${used}/${FATE.perDay}. Lựa chọn cũ có thể quay lại tìm bạn.</p>` +
      (list.length ? '' : '<p class="tip-meta">Chưa gặp chuyện nào đáng nhớ.</p>') +
      list.map(([id, f]) => {
        const def = getFate(id)!;
        const c = def.choices.find((x) => x.id === f.c);
        const text = f.c === LOST ? def.choices.find((x) => x.lose)?.lose?.text : c?.out.text;
        return `<section class="kin-row"><h4>${esc(def.title)}</h4><p><i>${esc(c?.label ?? 'Thất bại')}</i></p><p>${esc(text ?? '')}</p></section>`;
      }).join('');
  }
}

/** Kỳ ngộ đang diễn ra: thẻ dẫn đường, bảng lựa chọn khi lại gần, bảng kết cục. */
export class FateUi {
  private scene: FateScene;
  private chip = document.createElement('section');
  private panel = document.createElement('section');
  private arrow = document.createElement('span');
  private label = document.createElement('span');
  private hiddenFor = '';
  private key = '';
  private result: { id: string; text: string; gains: string[] } | null = null;

  constructor(
    scene: THREE.Scene,
    hf: Heightfield,
    root: HTMLElement,
    stack: HTMLElement,
    private st: UiState,
    private act: { choose(id: string): void; go(at: { x: number; z: number }, label: string): void; target(id: number): void },
  ) {
    this.scene = new FateScene(scene, hf);
    this.chip.className = 'panel fate-chip';
    this.chip.hidden = true;
    this.arrow.className = 'qt-arrow';
    this.arrow.textContent = '↑';
    const line = document.createElement('div');
    line.append(this.arrow, ' ', this.label);
    const go = document.createElement('button');
    this.chip.append(line, go);
    go.onclick = () => {
      const f = this.st.kin?.fate;
      if (!f) return;
      this.hiddenFor = '';
      if (f.enemies?.length) this.act.target(f.enemies[0]);
      else this.act.go({ x: f.x, z: f.z }, getFate(f.id)!.title);
    };
    this.panel.className = 'panel fate-panel';
    this.panel.hidden = true;
    this.panel.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.choice) this.act.choose(b.dataset.choice);
      else this.dismiss();
    });
    stack.prepend(this.chip);
    root.append(this.panel);
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  /** Đóng bảng; chuyện vẫn chờ tới khi hết giờ. */
  dismiss(): void {
    if (this.result) this.result = null;
    else this.hiddenFor = this.st.kin?.fate?.id ?? '';
    this.key = '';
    this.panel.hidden = true;
  }

  ended(r: { id: string; text: string; gains: string[] }): void {
    this.result = r;
    this.key = '';
  }

  update(dt: number, time: number, tick: number, pos: { x: number; z: number }, yaw: number, busy: boolean): void {
    const f = this.st.kin?.fate;
    const def = f && getFate(f.id);
    if (f && def) this.scene.show(`${f.id}:${f.x}`, def.look, f);
    else this.scene.hide();
    this.scene.update(dt, time, pos);
    this.chip.hidden = !f || busy;
    let near = false;
    if (f && def) {
      const dx = f.x - pos.x;
      const dz = f.z - pos.z;
      const d = Math.hypot(dx, dz);
      near = d <= FATE.range;
      if (d > FATE.range + 3) this.hiddenFor = '';
      this.arrow.style.transform = `rotate(${Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw))}rad)`;
      const sec = Math.max(0, Math.ceil((f.until - tick) / SIM_HZ));
      const text = f.enemies ? `${def.title} · còn ${f.enemies.length} đối thủ · ${sec}s` : `Kỳ ngộ: ${def.title} · ${Math.round(d)} m · ${sec}s`;
      if (this.label.textContent !== text) this.label.textContent = text;
      const go = this.chip.lastElementChild!;
      const name = f.enemies ? 'Chọn đối thủ' : near ? 'Xem lại' : 'Đi tới';
      if (go.textContent !== name) go.textContent = name;
    }
    const ask = !!f && !f.enemies && near && this.hiddenFor !== f.id;
    const show = !busy && (!!this.result || ask);
    this.panel.hidden = !show;
    if (show) this.draw();
  }

  private draw(): void {
    const f = this.st.kin?.fate;
    const def = getFate(this.result?.id ?? f!.id)!;
    const key = JSON.stringify([this.result, f?.id, this.st.gold, this.st.level, this.result ? 0 : this.st.bag.filter(Boolean).length]);
    if (key === this.key) return;
    this.key = key;
    const head = `<h3>${esc(def.title)}</h3>`;
    if (this.result) {
      this.panel.innerHTML = `${head}<p>${esc(this.result.text)}</p>${this.result.gains.length ? `<p class="fate-gains">${this.result.gains.map(esc).join(' · ')}</p>` : ''}<footer><button>Đi tiếp</button></footer>`;
      return;
    }
    this.panel.innerHTML = `${head}<p>${esc(def.text)}</p><div class="fate-choices">${def.choices
      .map((c) => {
        const { notes, missing } = choiceNotes(c, this.st.level, this.st.gold, this.st.bag, (id) => getItem(id)!.name);
        return `<button data-choice="${c.id}" ${missing ? 'disabled' : ''}><b>${esc(c.label)}</b>${notes.length ? `<span class="${missing ? 'tip-bad' : ''}">${esc(notes.join(' · '))}</span>` : ''}</button>`;
      })
      .join('')}</div><footer><small>${def.again ? '' : 'Chuyện này chỉ gặp một lần.'}</small><button>Để sau</button></footer>`;
  }

  dispose(): void {
    this.scene.dispose();
    this.chip.remove();
    this.panel.remove();
  }
}
