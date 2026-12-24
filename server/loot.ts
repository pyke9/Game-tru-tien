import { getItem, weaponFor } from '../shared/data/items';
import { dropChance, goldRange, type LootTable } from '../shared/data/loot';
import { addItem, spaceFor } from '../shared/inventory';
import { canPickup, canSee, DROP_AOI, DROP_LIFETIME_SEC, PICKUP_RANGE, type GroundDrop } from '../shared/loot';
import type { GroundDropTuple } from '../shared/protocol';
import { dist2, secToTicks } from './units';
import type { PlayerSession } from './player';
import type { ItemSystem } from './items';

export class LootSystem {
  readonly drops = new Map<number, GroundDrop>();
  private nextId = 1;
  constructor(private items: ItemSystem, private rng: () => number) {}

  privateDrop(p: PlayerSession, item: GroundDrop['item'], pos: {x:number;z:number}, tick: number) {
    const id = this.nextId++;
    this.drops.set(id,{id, x:pos.x, z:pos.z, item, createdAtTick:tick, ownerIds:[p.id], questOnly:[p.id]});
  }

  reward(p: PlayerSession, table: LootTable, pos: { x: number; z: number }, tick: number, goldOnly: boolean) {
    const roll = (min: number, max: number) => min + Math.floor(this.rng() * (max - min + 1));
    const gold = roll(...goldRange(table));
    this.items.addGold(p, gold);
    const items: GroundDrop['item'][] = [];
    if (!goldOnly) for (const entry of table.drops) {
      if (this.rng() >= dropChance(entry)) continue;
      const id = entry.item ?? weaponFor(p.sect.id, entry.weaponTier!);
      const item = { id, n: roll(entry.min ?? 1, entry.max ?? entry.min ?? 1) };
      this.privateDrop(p,item,pos,tick);
      items.push(item);
    }
    this.items.changed(p);
    return { gold, items };
  }

  update(tick: number): void {
    for (const d of this.drops.values()) {
      if (tick - d.createdAtTick >= secToTicks(DROP_LIFETIME_SEC)) this.drops.delete(d.id);
    }
  }

  near(p: PlayerSession): GroundDropTuple[] | undefined {
    const result: GroundDropTuple[] = [];
    for (const d of this.drops.values()) {
      if (!canSee(d, p.id) || dist2(p.state, d) > DROP_AOI) continue;
      if ('id' in d.item) result.push([d.id, d.x, d.z, d.item.id, d.item.n, getItem(d.item.id)!.rarity]);
    }
    return result.length ? result : undefined;
  }

  tryPickup(p: PlayerSession, id: number, tick: number): string | null {
    const d = this.drops.get(id);
    if (!d || !canPickup(d, p.id, tick) || !('id' in d.item) ||
        tick - d.createdAtTick >= secToTicks(DROP_LIFETIME_SEC)) return 'Vật phẩm không còn ở đây.';
    if (!p.alive || p.tradeWith !== null) return 'Không thể nhặt lúc này.';
    if (dist2(p.state, d) > PICKUP_RANGE) return 'Đến gần vật phẩm trong 4 m.';
    if (spaceFor(p.record.bag, d.item.id) < d.item.n) return 'Túi đầy.';
    this.drops.delete(id);
    addItem(p.record.bag, d.item.id, d.item.n);
    this.items.changed(p);
    return null;
  }
}
