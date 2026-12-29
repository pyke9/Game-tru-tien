import { EQUIP_SLOTS, getItem, type EquipSlot } from '../shared/data/items';
import { getNpc } from '../shared/data/npcs';
import { getRecipe } from '../shared/data/recipes';
import { ENHANCE_CHARM, ENHANCE_STONE, enhanceCost, itemName } from '../shared/forge';
import { PERK } from '../shared/kin';
import { BAG_SIZE, addItem, countItem, removeItem } from '../shared/inventory';
import type { GameServices, ItemSystem } from './items';
import { intIn } from './items';
import type { Logger } from './logger';
import type { PlayerSession } from './player';

/**
 * Cường hóa và chế tạo. Mọi tung xúc xắc ở server; `forcedRoll` cho lệnh dev / kiểm thử ép kết quả.
 */
export class ForgeSystem {
  /** Nếu khác null: dùng giá trị này thay cho xúc xắc (0 = luôn thành công, 1 = luôn thất bại). */
  forcedRoll: number | null = null;

  constructor(
    private svc: GameServices,
    private items: ItemSystem,
    private log: Logger,
    private rng: () => number,
  ) {}

  enhance(p: PlayerSession, npcId: unknown, srcRaw: unknown, charmRaw: unknown): void {
    if (typeof npcId !== 'string' || !getNpc(npcId)?.forge) return;
    if (!this.items.npcInRange(p, npcId)) return;
    const r = p.record;
    // Món cần cường hóa: trong túi hoặc đang mặc.
    let id: string | undefined;
    let e = 0;
    let bagSlot: number | null = null;
    let eqSlot: EquipSlot | null = null;
    if (typeof srcRaw === 'number') {
      bagSlot = intIn(srcRaw, 0, BAG_SIZE - 1);
      const s = bagSlot === null ? null : r.bag[bagSlot];
      if (!s) return;
      id = s.id;
      e = s.e ?? 0;
    } else if (typeof srcRaw === 'string' && EQUIP_SLOTS.includes(srcRaw as EquipSlot)) {
      eqSlot = srcRaw as EquipSlot;
      id = r.eq[eqSlot];
      e = r.enh[eqSlot] ?? 0;
      if (!id) return;
    } else return;

    const def = getItem(id);
    const cost = enhanceCost(def, e, this.svc.kin?.perk(p, 'han_thiet') ? PERK.enhanceGold : 1);
    if (!def || !cost) return this.svc.notify(p, def?.kind === 'equip' ? 'Đã cường hóa tối đa.' : 'Chỉ cường hóa được trang bị.', 'fail');
    const useCharm = charmRaw === true && cost.risky;
    if (countItem(r.bag, ENHANCE_STONE) < cost.stones) return this.svc.notify(p, `Cần ${cost.stones} Luyện Khí Thạch.`, 'fail');
    if (useCharm && countItem(r.bag, ENHANCE_CHARM) < 1) return this.svc.notify(p, 'Không có Hộ Mạch Phù.', 'fail');
    if (r.gold < cost.gold) return this.svc.notify(p, `Cần ${cost.gold} vàng.`, 'fail');

    // Trả phí trước (đá và vàng luôn mất), sau đó mới tung xúc xắc.
    removeItem(r.bag, ENHANCE_STONE, cost.stones);
    r.gold -= cost.gold;
    const roll = this.forcedRoll ?? this.rng();
    const ok = roll < cost.rate;
    let to = e;
    if (ok) to = e + 1;
    else if (cost.risky) {
      if (useCharm) removeItem(r.bag, ENHANCE_CHARM, 1);
      else to = e - 1;
    }
    if (bagSlot !== null) {
      const s = r.bag[bagSlot]!;
      if (to > 0) s.e = to;
      else delete s.e;
    } else if (eqSlot) {
      if (to > 0) r.enh[eqSlot] = to;
      else delete r.enh[eqSlot];
      p.refreshStats(false);
    }
    const name = def.name;
    const text = ok
      ? `Cường hóa thành công: ${name} +${to}!`
      : to < e
        ? `Cường hóa thất bại, ${name} tụt xuống +${to}.`
        : useCharm
          ? `Cường hóa thất bại. Hộ Mạch Phù đã giữ ${name} ở +${e}.`
          : `Cường hóa thất bại, ${name} vẫn ở +${e}.`;
    this.svc.notify(p, text, ok ? 'loot' : 'fail');
    this.svc.send(p, { t: 'forge', ok, item: id, from: e, to, text });
    this.log.info(`${p.name} cường hóa ${id} +${e} → +${to}`, { roll: Number(roll.toFixed(3)), rate: cost.rate, charm: useCharm });
    if (ok) this.svc.achievements?.check(p,'enhance',to);
    this.items.changed(p);
    if (eqSlot === 'weapon' && to !== e) this.svc.broadcastVis(p);
  }

  craft(p: PlayerSession, npcId: unknown, recipeRaw: unknown, nRaw: unknown): void {
    const recipe = typeof recipeRaw === 'string' ? getRecipe(recipeRaw) : undefined;
    if (!recipe || recipe.npc !== npcId) return;
    if (!this.items.npcInRange(p, npcId)) return;
    const n = intIn(nRaw, 1, 50);
    if (!n) return;
    if (p.level < recipe.level) return this.svc.notify(p, `Cần đạt cấp ${recipe.level}.`, 'fail');
    const r = p.record;
    for (const inp of recipe.inputs) {
      if (countItem(r.bag, inp.id, true) < inp.n * n) {
        return this.svc.notify(p, `Thiếu ${getItem(inp.id)?.name} (cần ${inp.n * n}).`, 'fail');
      }
    }
    if (r.gold < recipe.gold * n) return this.svc.notify(p, `Cần ${recipe.gold * n} vàng.`, 'fail');
    // Thử trên bản sao trước để chắc chắn túi đủ chỗ cho thành phẩm.
    const trial = r.bag.map((s) => (s ? { ...s } : null));
    for (const inp of recipe.inputs) removeItem(trial, inp.id, inp.n * n);
    if (addItem(trial, recipe.out, recipe.outN * n) > 0) return this.svc.notify(p, 'Túi không đủ chỗ.', 'fail');
    r.bag = trial;
    r.gold -= recipe.gold * n;
    this.svc.notify(p, `Chế tạo xong: ${itemName(recipe.out)} ×${recipe.outN * n}.`, 'loot');
    this.log.info(`${p.name} chế tạo ${recipe.id} ×${n}`);
    if (npcId === 'thanh_y' && this.svc.kin?.perk(p, 'thanh_y')) {
      let extra = 0;
      for (let i = 0; i < n; i++) if (this.rng() < PERK.brew) extra += recipe.outN;
      const got = extra ? this.items.give(p, recipe.out, extra) : 0;
      if (got) this.svc.notify(p, `Tay thuốc của Thanh Y: dư thêm ${itemName(recipe.out)} ×${got}.`, 'loot');
    }
    this.items.changed(p);
  }
}
