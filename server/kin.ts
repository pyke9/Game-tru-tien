import { SIM_HZ } from '../shared/constants';
import { inSafeZone } from '../shared/combat';
import { getFate, type FateChoice, type FateDef, type FateOutcome } from '../shared/data/fates';
import { getItem } from '../shared/data/items';
import { NPCS, getNpc } from '../shared/data/npcs';
import { TASTES, getTopic } from '../shared/data/npcStory';
import type { QuestDef } from '../shared/data/quests';
import { countItem, removeItem } from '../shared/inventory';
import {
  BOND_LEVELS, FATE, LOST, PERKS, activePerk, addBond, bondLevel, bondOf, fatePool, giftTaste, outcomeGains, questBond, readKin, topicLock,
  type Kin, type KinView,
} from '../shared/kin';
import { walkablePoint } from '../shared/pathfinding';
import { expToNext } from '../shared/progression';
import type { Heightfield } from '../shared/terrain';
import { computeVegetationSpots } from '../shared/world/vegetationLayout';
import type { Logger } from './logger';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import { secToTicks } from './units';
import type { World } from './world';

interface Live {
  def: FateDef;
  x: number;
  z: number;
  until: number;
  fight?: { choice: FateChoice; mobs: Set<Monster> };
}

/** Hảo cảm với NPC và kỳ ngộ dọc đường. Kỳ ngộ đang diễn ra chỉ thuộc về phiên hiện tại, kết cục mới được lưu. */
export class KinSystem {
  private live = new Map<number, Live>();
  /** Số giây đi đường còn lại trước lần gặp kế tiếp. */
  private wait = new Map<number, number>();

  constructor(private world: World, private hf: Heightfield, private log: Logger, private rng: () => number) {}

  data(p: PlayerSession): Kin {
    return (p.record.kin ??= readKin());
  }

  view(p: PlayerSession): KinView {
    const l = this.live.get(p.id);
    return {
      ...this.data(p),
      today: this.world.daily.resetAt,
      ...(l ? { fate: { id: l.def.id, x: l.x, z: l.z, until: l.until, ...(l.fight ? { enemies: [...l.fight.mobs].map((m) => m.id) } : {}) } } : {}),
    };
  }

  send(p: PlayerSession): void {
    this.world.send(p, { t: 'kin', view: this.view(p) });
  }

  private changed(p: PlayerSession): void {
    this.world.persist(p);
    this.send(p);
  }

  // ======================= Hảo cảm =======================

  points(p: PlayerSession, npc: string): number {
    return bondOf(p.record.kin, p.record.quests.done, npc);
  }
  level(p: PlayerSession, npc: string): number {
    return bondLevel(this.points(p, npc));
  }
  /** Đang mang ơn tri kỷ của `npc`. */
  perk(p: PlayerSession, npc: string): boolean {
    return activePerk(p.record.kin, p.record.quests.done) === npc;
  }

  /** Cộng hảo cảm cho nhiều người, báo khi lên bậc. Trả về lời kể các thay đổi. */
  private addBonds(p: PlayerSession, bonds: Record<string, number> = {}): string[] {
    const k = this.data(p);
    const out: string[] = [];
    for (const [npc, n] of Object.entries(bonds)) {
      const before = this.points(p, npc);
      const d = addBond(k, p.record.quests.done, npc, n);
      if (d) out.push(`Hảo cảm ${getNpc(npc)!.name} ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
      this.announce(p, npc, before);
    }
    return out;
  }

  private announce(p: PlayerSession, npc: string, before: number): void {
    const lv = this.level(p, npc);
    if (lv <= bondLevel(before)) return;
    const what = lv === 3 ? 'có thể nhận ơn tri kỷ' : lv === 2 ? 'có nhiệm vụ riêng' : 'có chuyện mới để nói';
    this.world.notify(p, `${getNpc(npc)!.name} nay là ${BOND_LEVELS[lv].name.toLowerCase()}: ${what}.`, 'quest');
  }

  /** Hảo cảm từ nơi khác (chí nguyện). */
  bless(p: PlayerSession, bonds: Record<string, number>): void {
    this.addBonds(p, bonds);
    this.changed(p);
  }

  onQuestDone(p: PlayerSession, q: QuestDef): void {
    this.world.path.onGoodDeed(p);
    const done = p.record.quests.done;
    const gain = questBond(done, q.turnIn) - questBond(done.filter((id) => id !== q.id), q.turnIn);
    if (gain) this.announce(p, q.turnIn, this.points(p, q.turnIn) - gain);
    this.send(p);
  }

  talk(p: PlayerSession, topicId: unknown, choiceId: unknown): void {
    const t = typeof topicId === 'string' ? getTopic(topicId) : undefined;
    const c = t?.choices.find((x) => x.id === choiceId);
    if (!t || !c || !this.world.items.npcInRange(p, t.npc)) return;
    const k = this.data(p);
    if (k.talks[t.id]) return;
    const why = topicLock(t, k, p.record.quests.done);
    if (why === undefined) return;
    if (why) return this.world.notice(p, why + '.');
    k.talks[t.id] = c.id;
    const gains = this.addBonds(p, c.bond);
    this.mind(p, c.mind, gains);
    if (gains.length) this.world.notify(p, gains.join(' · '), 'quest');
    this.log.info(`${p.name} chọn ${t.id}.${c.id}`);
    this.changed(p);
  }

  gift(p: PlayerSession, npcId: unknown, slot: unknown): void {
    const npc = this.world.items.npcInRange(p, npcId);
    if (!npc) return;
    const stack = typeof slot === 'number' && Number.isInteger(slot) ? p.record.bag[slot] : null;
    const def = stack ? getItem(stack.id) : undefined;
    const g = giftTaste(npc.id, def, activePerk(p.record.kin, p.record.quests.done));
    if (!def || !g) return this.world.notice(p, `${npc.name} không nhận món này.`);
    const k = this.data(p);
    const today = this.world.daily.resetAt;
    if (k.gifts.day !== today) k.gifts = { day: today, to: [] };
    if (k.gifts.to.includes(npc.id)) return this.world.notice(p, `Hôm nay ${npc.name} đã nhận quà rồi.`);
    if (countItem(p.record.bag, def.id) < g.n) return this.world.notice(p, `Cần ${g.n} ${def.name}.`);
    removeItem(p.record.bag, def.id, g.n);
    k.gifts.to.push(npc.id);
    this.world.path.onGoodDeed(p);
    const gains = this.addBonds(p, { [npc.id]: g.points });
    if (gains.length) this.world.notify(p, gains.join(' · '), 'quest');
    this.world.send(p, { t: 'kin_say', npc: npc.id, text: TASTES[npc.id].thanks[g.taste] });
    this.log.info(`${p.name} tặng ${npc.id} ${def.id} ×${g.n} (${g.taste})`);
    this.world.items.changed(p);
    this.changed(p);
  }

  pick(p: PlayerSession, npcId: unknown): void {
    const npc = this.world.items.npcInRange(p, npcId);
    if (!npc) return;
    const k = this.data(p);
    if (this.level(p, npc.id) < 3) return this.world.notice(p, `Cần là ${BOND_LEVELS[3].name.toLowerCase()} của ${npc.name}.`);
    if (k.pick === npc.id) return;
    const today = this.world.daily.resetAt;
    if (k.pick && k.pickDay === today) return this.world.notice(p, 'Mỗi ngày chỉ đổi người mang ơn một lần.');
    k.pick = npc.id;
    k.pickDay = today;
    this.world.notify(p, `Mang ơn ${npc.name} · ${PERKS[npc.id].name}: ${PERKS[npc.id].text}`, 'quest');
    this.changed(p);
  }

  private mind(p: PlayerSession, n: number | undefined, gains: string[]): void {
    if (!n) return;
    const c = this.world.cultivation;
    const before = c.data(p).mind;
    c.addMind(p, n);
    const d = c.data(p).mind - before;
    if (d) gains.push(`Tâm cảnh ${d > 0 ? '+' : '−'}${Math.abs(d)}`);
  }

  // ======================= Kỳ ngộ =======================

  fighting(p: PlayerSession): boolean {
    return !!this.live.get(p.id)?.fight;
  }

  /** Gọi mỗi giây cho từng người chơi. */
  update(p: PlayerSession): void {
    const l = this.live.get(p.id);
    if (l?.fight) {
      if (Math.hypot(p.state.x - l.x, p.state.z - l.z) > FATE.fightLeash || this.world.tick >= l.until) this.finish(p, l, l.fight.choice, false);
      return;
    }
    if (l) {
      if (this.world.tick < l.until) return;
      this.live.delete(p.id);
      this.wait.set(p.id, this.gap());
      return this.send(p);
    }
    const left = this.wait.get(p.id) ?? FATE.firstSec;
    if (!this.onTheRoad(p)) return void this.wait.set(p.id, left);
    this.wait.set(p.id, left - 1);
    // Đang đánh dở thì chờ xong trận rồi mới gặp.
    if (left > 1 || this.world.tick - p.lastCombatTick < secToTicks(4)) return;
    const k = this.data(p);
    const today = this.world.daily.resetAt;
    if (k.fateDay.day === today && k.fateDay.n >= FATE.perDay) return;
    const pool = fatePool(k, p.level, Date.now());
    let roll = this.rng() * pool.reduce((s, x) => s + x.weight, 0);
    const def = (pool.find((x) => (roll -= x.weight) < 0) ?? pool[pool.length - 1])?.def;
    if (def) this.appear(p, def);
  }

  private onTheRoad(p: PlayerSession): boolean {
    return p.alive && !p.state.flying && !inSafeZone(p.state) && p.tradeWith === null && !this.world.inTrial(p) &&
      Date.now() - p.lastInputAt < FATE.idleSec * 1000;
  }

  /** Đặt chuyện ở một chỗ đi bộ tới được quanh người chơi. */
  appear(p: PlayerSession, def: FateDef): boolean {
    const [lo, hi] = FATE.distance;
    for (let i = 0; i < 40; i++) {
      const a = p.state.yaw + (this.rng() - 0.5) * (i < 12 ? 2 : 6.3);
      const d = lo + this.rng() * (hi - lo);
      const at = { x: p.state.x + Math.sin(a) * d, z: p.state.z + Math.cos(a) * d };
      if (inSafeZone(at) || !walkablePoint(this.hf, at.x, at.z)) continue;
      if (Math.abs(this.hf.heightAt(at.x, at.z) - this.hf.heightAt(p.state.x, p.state.z)) > d * 0.4) continue;
      if (i < 34 && this.blocked(at)) continue;
      this.clear(p);
      this.live.set(p.id, { def, ...at, until: this.world.tick + secToTicks(FATE.waitSec) });
      this.world.notify(p, `Kỳ ngộ: ${def.title}, cách ${Math.round(d)} m.`, 'quest');
      this.send(p);
      return true;
    }
    return false;
  }

  private plants: { x: number; z: number; s: number }[] | null = null;
  /** Có cây hay đá mọc ngay chỗ này (cảnh sẽ bị che). */
  private blocked(at: { x: number; z: number }): boolean {
    this.plants ??= Object.values(computeVegetationSpots(this.hf)).flat();
    return this.plants.some((t) => Math.hypot(t.x - at.x, t.z - at.z) < 1.8 + t.s);
  }

  choose(p: PlayerSession, choiceId: unknown): void {
    const l = this.live.get(p.id);
    const c = l?.def.choices.find((x) => x.id === choiceId);
    if (!l || !c || l.fight) return;
    if (!p.alive || p.state.flying || Math.hypot(p.state.x - l.x, p.state.z - l.z) > FATE.range + 1) return this.world.notice(p, 'Hãy lại gần hơn.');
    if (this.world.inTrial(p)) return this.world.notice(p, 'Đang trong thử thách.');
    const gold = (c.cost?.gold ?? 0) * FATE.gold(p.level);
    const item = c.cost?.item;
    if (p.record.gold < gold) return this.world.notice(p, `Cần ${gold} vàng.`);
    if (item && countItem(p.record.bag, item.id) < item.n) return this.world.notice(p, `Cần ${item.n} ${getItem(item.id)!.name}.`);
    p.record.gold -= gold;
    if (item) removeItem(p.record.bag, item.id, item.n);
    if (gold || item) this.world.items.changed(p);
    if (!c.fight) return this.finish(p, l, c, c.odds === undefined || this.rng() < c.odds);

    const f = c.fight;
    const mobs = new Set<Monster>();
    const away = Math.atan2(l.x - p.state.x, l.z - p.state.z);
    for (let i = 0; i < f.n; i++) {
      const a = away + (i - (f.n - 1) / 2) * 0.9;
      const m = this.world.monsters.spawnAt(f.monster, p.level, l.x + Math.sin(a) * 4, l.z + Math.cos(a) * 4)!;
      m.trialOwner = p.id;
      m.hp = m.maxHp = Math.round(m.maxHp * (f.hp ?? 1) * FATE.foeHp);
      const atk = (f.atk ?? 1) * FATE.foeAtk;
      m.stats = { ...m.stats, physAtk: Math.round(m.stats.physAtk * atk), magicAtk: Math.round(m.stats.magicAtk * atk) };
      m.state = 'chase';
      m.addThreat(p.id, 1);
      m.attackReadyTick = this.world.tick + secToTicks(1);
      mobs.add(m);
    }
    l.fight = { choice: c, mobs };
    l.until = this.world.tick + secToTicks(FATE.fightSec);
    this.send(p);
  }

  /** Quái của kỳ ngộ vừa gục. Trả về false nếu không phải của kỳ ngộ. */
  killed(p: PlayerSession, m: Monster): boolean {
    const l = this.live.get(p.id);
    if (!l?.fight?.mobs.delete(m)) return false;
    this.world.monsters.removeTemporary(m);
    if (!p.alive) return true;
    if (l.fight.mobs.size) this.send(p);
    else this.finish(p, l, l.fight.choice, true);
    return true;
  }

  death(p: PlayerSession): void {
    const l = this.live.get(p.id);
    if (l?.fight) this.finish(p, l, l.fight.choice, false);
  }

  disconnect(p: PlayerSession): void {
    this.clear(p);
    this.wait.delete(p.id);
  }

  private clear(p: PlayerSession): void {
    for (const m of this.live.get(p.id)?.fight?.mobs ?? []) this.world.monsters.removeTemporary(m);
    this.live.delete(p.id);
  }

  private gap(): number {
    const [lo, hi] = FATE.gapSec;
    return Math.round(lo + this.rng() * (hi - lo));
  }

  private finish(p: PlayerSession, l: Live, c: FateChoice, won: boolean): void {
    this.clear(p);
    this.wait.set(p.id, this.gap());
    const k = this.data(p);
    const today = this.world.daily.resetAt;
    k.fateDay = { day: today, n: k.fateDay.day === today ? k.fateDay.n + 1 : 1 };
    if (!l.def.again) k.fates[l.def.id] = { c: won ? c.id : LOST, at: Date.now() };
    this.world.path.onGoodDeed(p);
    const out = won ? c.out : c.lose!;
    const gains = this.apply(p, out);
    this.world.send(p, { t: 'fate_end', id: l.def.id, text: out.text, gains });
    this.log.info(`${p.name} kỳ ngộ ${l.def.id}.${c.id}${won ? '' : ' (thua)'}`);
    this.changed(p);
  }

  private apply(p: PlayerSession, o: FateOutcome): string[] {
    const gains = outcomeGains(o, p.level, (id) => getItem(id)!.name);
    if (o.gold) this.world.items.addGold(p, o.gold * FATE.gold(p.level));
    for (const i of o.items ?? []) this.world.grantItem(p, i.id, i.n);
    if (o.gold || o.items) this.world.items.changed(p);
    this.mind(p, o.mind, gains);
    gains.push(...this.addBonds(p, o.bond));
    if (o.hp && p.alive) {
      p.hp = Math.max(1, Math.min(p.maxHp, p.hp + p.maxHp * o.hp));
      gains.push(o.hp > 0 ? 'Hồi đầy sinh lực' : `Mất ${Math.round(-o.hp * 100)}% sinh lực`);
    }
    const exp = Math.round((o.exp ?? 0) * expToNext(p.level));
    if (exp) {
      gains.push(`Tu vi +${exp.toLocaleString('vi-VN')}`);
      this.world.grantExp(p, exp);
    }
    return gains;
  }

  // ======================= Lệnh dev =======================

  dev(p: PlayerSession, args: string[]): string {
    const usage = `Cú pháp: kin bond <${NPCS.map((n) => n.id).join('|')}> <0..100> | kin fate [mã] | kin later | kin gift | kin reset`;
    const k = this.data(p);
    if (args[0] === 'bond' && getNpc(args[1] ?? '') && Number.isFinite(Number(args[2]))) {
      addBond(k, p.record.quests.done, args[1], Math.round(Number(args[2])) - this.points(p, args[1]));
    } else if (args[0] === 'fate') {
      const def = args[1] ? getFate(args[1]) : fatePool(k, p.level, Date.now())[0]?.def;
      if (!def) return 'Không có kỳ ngộ này. ' + usage;
      if (!this.appear(p, def)) return 'Không có chỗ trống quanh đây, hãy ra ngoài vùng an toàn.';
    } else if (args[0] === 'later') {
      for (const f of Object.values(k.fates)) f.at = 0;
      this.wait.set(p.id, 1);
    } else if (args[0] === 'gift') k.gifts.to = [];
    else if (args[0] === 'reset') {
      this.clear(p);
      p.record.kin = readKin();
    } else return usage;
    this.changed(p);
    return 'Đã đặt nhân duyên: ' + NPCS.map((n) => `${n.name} ${this.points(p, n.id)}`).join(', ') + '.';
  }

  /** Giữ nhịp gọi `update` mỗi giây, lệch nhau theo id cho đều tải. */
  due(p: PlayerSession): boolean {
    return (this.world.tick + p.id) % SIM_HZ === 0;
  }
}
