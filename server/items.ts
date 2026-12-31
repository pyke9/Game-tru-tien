import { getItem, weaponFor, type EquipSlot, EQUIP_SLOTS } from '../shared/data/items';
import { LOOT, dropChance, goldRange } from '../shared/data/loot';
import { NPC_INTERACT_RANGE, getNpc, type NpcDef } from '../shared/data/npcs';
import { getQuest, objectiveProgress } from '../shared/data/quests';
import { BAG_SIZE, addItem, countItem, equipError, spaceFor, type Bag } from '../shared/inventory';
import { PERK, shopPrice } from '../shared/kin';
import type { ServerMessage } from '../shared/protocol';
import type { Logger } from './logger';
import type { PlayerSession } from './player';
import { secToTicks } from './units';

/** Những gì hệ thống vật phẩm / nhiệm vụ cần từ World. */
export interface GameServices {
  mounts?: Pick<import('./mount').MountSystem,'unlock'>;
  pets?: Pick<import('./spiritPet').SpiritPetSystem,'unlock'>;
  daily?: Pick<import('./daily').DailySystem,'onCollect'>;
  cultivation?: Pick<import('./cultivation').CultivationSystem,'addMind'>;
  kin?: Pick<import('./kin').KinSystem,'perk'>;
  npcLife?: Pick<import('./npcLife').NpcLife, 'spot'>;
  path?: Pick<import('./path').PathSystem,'mod'>;
  achievements?: Pick<import('./achievement').AchievementSystem,'check'>;
  readonly tick: number;
  send(p: PlayerSession, msg: ServerMessage): void;
  notify(p: PlayerSession, text: string, kind: 'fail' | 'loot' | 'quest'): void;
  grantExp(p: PlayerSession, amount: number): void;
  /** Đánh dấu cần lưu nhân vật. */
  persist(p: PlayerSession): void;
  /** Gửi hình trang bị (`pvis`) của `p` cho mọi phiên trong AOI. */
  broadcastVis(p: PlayerSession): void;
}

export const MAX_GOLD = 999_999_999;

/** Túi đồ, trang bị, mua bán, dùng thuốc, rơi đồ. Mọi kiểm tra đều ở server. */
export class ItemSystem {
  constructor(
    private svc: GameServices,
    private log: Logger,
    private rng: () => number,
  ) {}

  sendInv(p: PlayerSession): void {
    const r = p.record;
    this.svc.send(p, { t: 'inv', gold: r.gold, bag: r.bag, eq: r.eq, enh: r.enh });
  }

  changed(p: PlayerSession): void {
    this.svc.persist(p);
    this.sendInv(p);
  }

  /** NPC hợp lệ và ở đủ gần; trả về null kèm thông báo nếu không. */
  npcInRange(p: PlayerSession, npcId: unknown): NpcDef | null {
    const npc = typeof npcId === 'string' ? getNpc(npcId) : undefined;
    if (!npc) return null;
    if (!p.alive) {
      this.svc.notify(p, 'Bạn đã trọng thương.', 'fail');
      return null;
    }
    const at = this.svc.npcLife?.spot(npc) ?? npc;
    if (Math.hypot(p.state.x - at.x, p.state.z - at.z) > NPC_INTERACT_RANGE + 1) {
      this.svc.notify(p, `Hãy lại gần ${npc.name}.`, 'fail');
      return null;
    }
    return npc;
  }

  /** Thêm vật phẩm, báo túi đầy nếu không đủ chỗ. Trả về số đã thêm. */
  give(p: PlayerSession, id: string, n: number): number {
    const left = addItem(p.record.bag, id, n);
    if (left > 0) this.svc.notify(p, `Túi đầy, không nhặt được ${getItem(id)?.name} ×${left}.`, 'fail');
    return n - left;
  }

  addGold(p: PlayerSession, n: number): void {
    p.record.gold = Math.min(MAX_GOLD, p.record.gold + n);
  }

  buy(p: PlayerSession, npcId: unknown, itemId: unknown, nRaw: unknown): void {
    const npc = this.npcInRange(p, npcId);
    if (!npc) return;
    const n = intIn(nRaw, 1, 99);
    if (typeof itemId !== 'string' || !n || !npc.shop?.includes(itemId)) return this.svc.notify(p, 'Tiệm không bán món này.', 'fail');
    const def = getItem(itemId)!;
    const cost = shopPrice(npc.id, def, this.svc.kin?.perk(p, npc.id) ? npc.id : null) * n;
    if (p.record.gold < cost) return this.svc.notify(p, 'Không đủ vàng.', 'fail');
    if (spaceFor(p.record.bag, itemId) < n) return this.svc.notify(p, 'Túi không đủ chỗ.', 'fail');
    p.record.gold -= cost;
    addItem(p.record.bag, itemId, n);
    this.svc.notify(p, `Đã mua ${def.name} ×${n} (−${cost} vàng).`, 'loot');
    this.log.debug(`${p.name} mua ${itemId} ×${n}`);
    this.changed(p);
  }

  sell(p: PlayerSession, npcId: unknown, slotRaw: unknown, nRaw: unknown): void {
    const npc = this.npcInRange(p, npcId);
    if (!npc) return;
    if (!npc.shop) return this.svc.notify(p, `${npc.name} không thu mua đồ.`, 'fail');
    const slot = intIn(slotRaw, 0, BAG_SIZE - 1);
    const stack = slot === null ? null : p.record.bag[slot];
    if (!stack) return;
    const def = getItem(stack.id)!;
    if (def.sell <= 0) return this.svc.notify(p, 'Món này không bán được.', 'fail');
    const n = Math.min(stack.n, intIn(nRaw, 1, 999) ?? stack.n);
    stack.n -= n;
    if (stack.n === 0) p.record.bag[slot!] = null;
    this.addGold(p, def.sell * n);
    this.svc.notify(p, `Đã bán ${def.name} ×${n} (+${def.sell * n} vàng).`, 'loot');
    this.changed(p);
  }

  equip(p: PlayerSession, slotRaw: unknown): void {
    const slot = intIn(slotRaw, 0, BAG_SIZE - 1);
    const stack = slot === null ? null : p.record.bag[slot];
    if (!stack) return;
    if (!p.alive) return this.svc.notify(p, 'Bạn đã trọng thương.', 'fail');
    const def = getItem(stack.id);
    const err = equipError(def, p.sect, p.level);
    if (err) return this.svc.notify(p, err, 'fail');
    const es = def!.slot!;
    const old = p.record.eq[es];
    const oldE = p.record.enh[es] ?? 0;
    p.record.eq[es] = def!.id;
    if (stack.e) p.record.enh[es] = stack.e;
    else delete p.record.enh[es];
    // Món đang mặc trả về đúng ô vừa lấy ra, giữ cấp cường hóa.
    p.record.bag[slot!] = old ? (oldE ? { id: old, n: 1, e: oldE } : { id: old, n: 1 }) : null;
    p.refreshStats(false);
    this.changed(p);
    this.svc.broadcastVis(p);
  }

  unequip(p: PlayerSession, esRaw: unknown): void {
    if (typeof esRaw !== 'string' || !EQUIP_SLOTS.includes(esRaw as EquipSlot)) return;
    const es = esRaw as EquipSlot;
    const id = p.record.eq[es];
    if (!id) return;
    if (addItem(p.record.bag, id, 1, p.record.enh[es] ?? 0) > 0) return this.svc.notify(p, 'Túi đầy.', 'fail');
    delete p.record.eq[es];
    delete p.record.enh[es];
    p.refreshStats(false);
    this.changed(p);
    this.svc.broadcastVis(p);
  }

  use(p: PlayerSession, slotRaw: unknown): void {
    const slot = intIn(slotRaw, 0, BAG_SIZE - 1);
    const stack = slot === null ? null : p.record.bag[slot];
    if (!stack) return;
    const def = getItem(stack.id)!;
    if (def.kind === 'equip') return this.equip(p, slot);
    if (!def.use) return this.svc.notify(p, 'Không dùng được vật phẩm này.', 'fail');
    if (!p.alive) return this.svc.notify(p, 'Bạn đã trọng thương.', 'fail');
    if (def.use.mount || def.use.pet) {
      const system = def.use.mount ? this.svc.mounts : this.svc.pets;
      if (!system) return;
      const error = system.unlock(p,def.use.mount ?? def.use.pet!);
      if (error) return this.svc.notify(p,error,'fail');
      if (--stack.n === 0) p.record.bag[slot!] = null;
      this.changed(p);
      this.svc.notify(p,'Đã mở khóa. Nhấn M để quản lý thú cưỡi và linh thú.','loot');
      return;
    }
    if (def.use.stones) {
      const n = def.use.stones;
      if (stack.n > 1 && spaceFor(p.record.bag,'mat_luyen_thach') < n)
        return this.svc.notify(p,'Túi đầy.','fail');
      if (--stack.n === 0) p.record.bag[slot!] = null;
      this.give(p,'mat_luyen_thach',n);
      this.changed(p);
      this.svc.daily?.onCollect(p,'mat_luyen_thach',n);
      return;
    }
    const key = `item:${def.use.cooldownGroup}`;
    if ((p.cooldowns.get(key) ?? 0) > this.svc.tick) return this.svc.notify(p, 'Đan dược chưa hồi.', 'fail');
    if (def.use.hp && !def.use.mp && p.hp >= p.maxHp) return this.svc.notify(p, 'Sinh lực đang đầy.', 'fail');
    if (def.use.mp && !def.use.hp && p.mp >= p.maxMp) return this.svc.notify(p, 'Linh lực đang đầy.', 'fail');
    if (def.use.hp) p.hp = Math.min(p.maxHp, p.hp + def.use.hp);
    if (def.use.mp) p.mp = Math.min(p.maxMp, p.mp + def.use.mp);
    p.cooldowns.set(key, this.svc.tick + secToTicks(def.use.cooldown));
    stack.n--;
    if (stack.n === 0) p.record.bag[slot!] = null;
    this.changed(p);
  }

  move(p: PlayerSession, fromRaw: unknown, toRaw: unknown): void {
    const from = intIn(fromRaw, 0, BAG_SIZE - 1);
    const to = intIn(toRaw, 0, BAG_SIZE - 1);
    if (from === null || to === null || from === to) return;
    const bag = p.record.bag;
    const a = bag[from];
    const b = bag[to];
    if (!a) return;
    const def = getItem(a.id)!;
    if (b && b.id === a.id && def.stack > 1 && !a.e && !b.e) {
      const k = Math.min(a.n, def.stack - b.n);
      b.n += k;
      a.n -= k;
      if (a.n === 0) bag[from] = null;
    } else {
      bag[from] = b;
      bag[to] = a;
    }
    this.changed(p);
  }

  destroy(p: PlayerSession, slotRaw: unknown): void {
    const slot = intIn(slotRaw, 0, BAG_SIZE - 1);
    if (slot === null || !p.record.bag[slot]) return;
    const s = p.record.bag[slot]!;
    p.record.bag[slot] = null;
    this.svc.notify(p, `Đã hủy ${getItem(s.id)?.name} ×${s.n}.`, 'loot');
    this.changed(p);
  }

  /**
   * Chia chiến lợi phẩm khi quái chết: vàng và đồ cho `owner` (người hạ / gây thù nhiều nhất),
   * vật phẩm nhiệm vụ tung riêng cho từng người tham gia đang cần.
   */
  dropLoot(monsterId: string, owner: PlayerSession | null, participants: PlayerSession[]): void {
    const table = LOOT[monsterId];
    if (!table) return;
    const got = new Map<PlayerSession, string[]>();
    const note = (p: PlayerSession, s: string) => got.set(p, [...(got.get(p) ?? []), s]);

    for (const e of table.drops) {
      if (e.quest) {
        for (const p of participants) {
          const q = getQuest(e.quest);
          const prog = p.record.quests.active[e.quest];
          if (!q || !prog || !e.item) continue;
          const need = q.objectives.find((o) => o.type === 'collect' && o.item === e.item);
          if (!need || need.type !== 'collect' || countItem(p.record.bag, e.item) >= need.count) continue;
          if (this.rng() >= dropChance(e)) continue;
          if (this.give(p, e.item, 1) > 0) {
            const have = objectiveProgress(q, prog, (id) => countItem(p.record.bag, id));
            const i = q.objectives.indexOf(need);
            note(p, `${getItem(e.item)!.name} (${have[i]}/${need.count})`);
          }
        }
        continue;
      }
      if (!owner || this.rng() >= dropChance(e)) continue;
      const id = e.item ?? weaponFor(owner.sect.id, e.weaponTier ?? 1);
      const n = e.min !== undefined ? e.min + Math.floor(this.rng() * ((e.max ?? e.min) - e.min + 1)) : 1;
      const added = this.give(owner, id, n);
      if (added > 0) this.svc.daily?.onCollect(owner,id,added);
      if (added > 0) note(owner, `${getItem(id)!.name}${added > 1 ? ` ×${added}` : ''}`);
    }
    if (owner) {
      const [lo, hi] = goldRange(table);
      const base = lo + Math.floor(this.rng() * (hi - lo + 1));
      const gold = Math.round(base * (this.svc.kin?.perk(owner, 'ly_tuan_son') ? PERK.gold : 1) * (this.svc.path?.mod(owner, 'gold') ?? 1));
      this.addGold(owner, gold);
      note(owner, `${gold} vàng`);
    }
    for (const [p, list] of got) {
      this.svc.notify(p, `Nhận được: ${list.join(', ')}.`, 'loot');
      this.changed(p);
    }
  }
}

/** Số nguyên trong khoảng [lo, hi], hoặc null. */
export function intIn(v: unknown, lo: number, hi: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null;
}

export function bagFull(bag: Bag): boolean {
  return bag.every((s) => s !== null);
}
