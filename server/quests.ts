import { getItem, weaponFor } from '../shared/data/items';
import { JourneySystem } from './journey';
import { MIND } from '../shared/breakthrough';
import type { World } from './world';
import type { Heightfield } from '../shared/terrain';
import { getNpc } from '../shared/data/npcs';
import { getQuest, objectiveProgress, objectiveTarget, questAvailability, questComplete, type QuestDef } from '../shared/data/quests';
import { addItem, countItem, removeItem } from '../shared/inventory';
import type { ItemSystem } from './items';
import type { Logger } from './logger';
import type { PlayerSession } from './player';

const MAX_ACTIVE_QUESTS = 10;

/** Nhận, theo dõi tiến độ, trả nhiệm vụ. */
export class QuestSystem {
  readonly journey: JourneySystem;
  constructor(
    private svc: World,
    private items: ItemSystem,
    private log: Logger,
    hf: Heightfield,
  ) {
    this.journey = new JourneySystem(svc,hf);
  }

  sendLog(p: PlayerSession): void {
    this.svc.send(p, { t: 'quests', log: p.record.quests });
  }

  private changed(p: PlayerSession): void {
    this.svc.persist(p);
    this.sendLog(p);
  }

  private bagCount(p: PlayerSession) {
    return (id: string) => countItem(p.record.bag, id);
  }

  /** Nói chuyện với NPC: hoàn thành mục tiêu "gặp NPC" của các nhiệm vụ đang làm. */
  talk(p: PlayerSession, npcId: unknown): void {
    const npc = this.items.npcInRange(p, npcId);
    if (!npc) return;
    let changed = false;
    for (const [id, prog] of Object.entries(p.record.quests.active)) {
      const q = getQuest(id)!;
      q.objectives.forEach((o, i) => {
        if (o.type === 'talk' && o.npc === npc.id && !prog[i]) {
          prog[i] = 1;
          changed = true;
        }
      });
    }
    if (changed) this.changed(p);
  }

  accept(p: PlayerSession, qid: unknown): void {
    const q = typeof qid === 'string' ? getQuest(qid) : undefined;
    if (!q) return;
    if (!this.items.npcInRange(p, q.giver)) return;
    const why = questAvailability(q, p.record.quests, p.level, (npc) => this.svc.kin.level(p, npc));
    if (why) return this.svc.notify(p, why, 'fail');
    if (Object.keys(p.record.quests.active).length >= MAX_ACTIVE_QUESTS) {
      return this.svc.notify(p, `Chỉ nhận tối đa ${MAX_ACTIVE_QUESTS} nhiệm vụ cùng lúc.`, 'fail');
    }
    p.record.quests.active[q.id] = q.objectives.map(() => 0);
    this.svc.notify(p, `Nhận nhiệm vụ: ${q.name}.`, 'quest');
    this.log.info(`${p.name} nhận nhiệm vụ ${q.id}`);
    // Mục tiêu gặp NPC trùng ngay người giao (hiếm) thì xong luôn.
    this.talkSilently(p, q);
    this.changed(p);
  }

  private talkSilently(p: PlayerSession, q: QuestDef): void {
    const prog = p.record.quests.active[q.id];
    q.objectives.forEach((o, i) => {
      if (o.type === 'talk' && o.npc === q.giver) prog[i] = 1;
    });
  }

  abandon(p: PlayerSession, qid: unknown): void {
    if (typeof qid !== 'string' || !p.record.quests.active[qid]) return;
    delete p.record.quests.active[qid];
    this.svc.notify(p, `Đã hủy nhiệm vụ: ${getQuest(qid)?.name}.`, 'quest');
    this.changed(p);
  }

  turnIn(p: PlayerSession, qid: unknown): void {
    const q = typeof qid === 'string' ? getQuest(qid) : undefined;
    const prog = q ? p.record.quests.active[q.id] : undefined;
    if (!q || !prog) return;
    if (!this.items.npcInRange(p, q.turnIn)) return;
    if (!questComplete(q, prog, this.bagCount(p))) return this.svc.notify(p, 'Nhiệm vụ chưa hoàn thành.', 'fail');

    // Thử trên bản sao túi: bỏ vật phẩm nộp, thêm phần thưởng. Không đủ chỗ thì từ chối, không mất gì.
    const items = this.rewardItems(p, q);
    const trial = p.record.bag.map((s) => (s ? { ...s } : null));
    for (const o of q.objectives) if (o.type === 'collect') removeItem(trial, o.item, o.count);
      else if (o.type === 'field') removeItem(trial, o.item, countItem(trial, o.item));
    for (const it of items) {
      if (addItem(trial, it.id, it.n) > 0) return this.svc.notify(p, 'Túi không đủ chỗ nhận thưởng.', 'fail');
    }
    p.record.bag = trial;
    delete p.record.quests.active[q.id];
    p.record.quests.done.push(q.id);
    if (q.id === 'lang_vuong') this.svc.achievements?.check(p,'wolf',1);
    this.svc.achievements?.check(p,'quest',p.record.quests.done.length);
    this.items.addGold(p, q.rewards.gold);
    const parts = items.map((it) => `${getItem(it.id)!.name}${it.n > 1 ? ` ×${it.n}` : ''}`);
    if (q.rewards.gold) parts.push(`${q.rewards.gold} vàng`);
    this.svc.notify(p, `Hoàn thành: ${q.name}.${parts.length ? ` Nhận ${parts.join(', ')}.` : ''}`, 'quest');
    this.log.info(`${p.name} hoàn thành nhiệm vụ ${q.id}`);
    this.items.sendInv(p);
    this.changed(p);
    this.svc.cultivation?.addMind(p, MIND.quest);
    if (q.rewards.exp) this.svc.grantExp(p, q.rewards.exp);
    this.svc.kin?.onQuestDone(p, q);
  }

  private rewardItems(p: PlayerSession, q: QuestDef): { id: string; n: number }[] {
    const list = [...(q.rewards.items ?? [])];
    if (q.rewards.weaponTier) list.push({ id: weaponFor(p.sect.id, q.rewards.weaponTier), n: 1 });
    return list;
  }

  /** Quái chết: cộng tiến độ "giết quái" cho người tham gia. */
  onKill(p: PlayerSession, monsterId: string): void {
    let changed = false;
    for (const [id, prog] of Object.entries(p.record.quests.active)) {
      const q = getQuest(id)!;
      const before = questComplete(q, prog, this.bagCount(p));
      q.objectives.forEach((o, i) => {
        if (o.type === 'kill' && o.monster === monsterId && (prog[i] ?? 0) < o.count) {
          prog[i] = (prog[i] ?? 0) + 1;
          changed = true;
          this.svc.notify(p, `${q.name}: ${o.count > 1 ? `${prog[i]}/${o.count}` : 'đã hạ mục tiêu'}.`, 'quest');
        }
      });
      if (!before && questComplete(q, prog, this.bagCount(p))) this.announceReady(p, q);
    }
    if (changed) this.changed(p);
  }

  /** Xong một điểm thực địa. Mỗi điểm chỉ tính một lần cho mỗi người, lưu theo bit trong tiến độ. */
  onField(p: PlayerSession, site: string, index: number): void {
    for (const [id, prog] of Object.entries(p.record.quests.active)) {
      const q = getQuest(id)!;
      const i = q.objectives.findIndex((o) => o.type === 'field' && o.site === site);
      if (i < 0 || (prog[i] ?? 0) & (1 << index)) continue;
      const before = questComplete(q, prog, this.bagCount(p));
      prog[i] = (prog[i] ?? 0) | (1 << index);
      this.svc.notify(p, `${q.name}: ${objectiveProgress(q, prog, this.bagCount(p))[i]}/${objectiveTarget(q.objectives[i])}.`, 'quest');
      if (!before && questComplete(q, prog, this.bagCount(p))) this.announceReady(p, q);
      this.changed(p);
    }
  }

  /** Sau khi nhặt vật phẩm: báo nếu nhiệm vụ thu thập vừa đủ. */
  checkCollect(p: PlayerSession, wasComplete: Set<string>): void {
    for (const [id, prog] of Object.entries(p.record.quests.active)) {
      const q = getQuest(id)!;
      if (!wasComplete.has(id) && questComplete(q, prog, this.bagCount(p))) this.announceReady(p, q);
    }
    this.sendLog(p);
  }

  completedSet(p: PlayerSession): Set<string> {
    const s = new Set<string>();
    for (const [id, prog] of Object.entries(p.record.quests.active)) {
      if (questComplete(getQuest(id)!, prog, this.bagCount(p))) s.add(id);
    }
    return s;
  }

  private announceReady(p: PlayerSession, q: QuestDef): void {
    this.svc.notify(p, `${q.name}: đã xong, hãy về gặp ${getNpc(q.turnIn)?.name}.`, 'quest');
  }

  /** Lệnh dev: đánh dấu xong hoặc làm lại từ đầu. */
  devSet(p: PlayerSession, qid: string, mode: 'done' | 'reset'): string {
    if (qid === 'all' && mode === 'reset') {
      p.record.quests = { active: {}, done: [] };
      this.changed(p);
      return 'Đã xóa toàn bộ nhật ký nhiệm vụ.';
    }
    const q = getQuest(qid);
    if (!q) return `Không có nhiệm vụ "${qid}".`;
    delete p.record.quests.active[q.id];
    p.record.quests.done = p.record.quests.done.filter((d) => d !== q.id);
    if (mode === 'done') p.record.quests.done.push(q.id);
    this.changed(p);
    return mode === 'done' ? `Đã đánh dấu xong: ${q.name}.` : `Đã đặt lại: ${q.name}.`;
  }

  progressOf(p: PlayerSession, qid: string): number[] | null {
    const q = getQuest(qid);
    const prog = p.record.quests.active[qid];
    return q && prog ? objectiveProgress(q, prog, this.bagCount(p)) : null;
  }
}
