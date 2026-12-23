import { expect, it } from 'vitest';
import { REALMS, MAX_LEVEL } from '../shared/progression';
import { HUNTING_GROUNDS, MONSTERS, SPAWN_ZONES } from '../shared/data/monsters';
import { LOOT } from '../shared/data/loot';
import { QUESTS, questAvailability, emptyQuestLog } from '../shared/data/quests';
import { EQUIP_SLOTS, getItem, weaponFor } from '../shared/data/items';
import { SECTS } from '../shared/data/sects';
import { RECIPES } from '../shared/data/recipes';

it('covers each realm, including leaders and distinct monster variants', () => {
  expect(SPAWN_ZONES.length).toBeGreaterThanOrEqual(15);
  expect(new Set(SPAWN_ZONES.map(z => z.id)).size).toBe(SPAWN_ZONES.length);
  expect(new Set(MONSTERS.map(m => m.id)).size).toBe(MONSTERS.length);
  expect(new Set(HUNTING_GROUNDS.map(z => z.monsterId)).size).toBeGreaterThanOrEqual(14);
  expect(HUNTING_GROUNDS.filter(z => z.monster.boss).length).toBeGreaterThanOrEqual(4);
  for (const realm of REALMS) {
    const zones = SPAWN_ZONES.filter(z => z.minLevel >= realm.minLevel && z.maxLevel <= realm.maxLevel);
    expect(zones.length, realm.id).toBeGreaterThanOrEqual(2);
    if (realm.minLevel > 1) expect(zones.some(z => MONSTERS.some(m => m.id === z.monsterId && m.boss))).toBe(true);
  }
  for (let level = 13; level <= MAX_LEVEL; level++) {
    expect(HUNTING_GROUNDS.some(z => z.minLevel <= level && z.maxLevel >= level)).toBe(true);
  }
  for (const { monster } of HUNTING_GROUNDS) {
    expect(MONSTERS.filter(m => m.shape === monster.shape && m.color === monster.color)).toHaveLength(1);
    expect(LOOT[monster.id].drops.length).toBeGreaterThan(0);
  }
});

it('unlocks the next zone after the previous final quest', () => {
  expect(QUESTS.filter(q => q.level >= 13 && q.level <= MAX_LEVEL).length).toBeGreaterThanOrEqual(40);
  expect(new Set(QUESTS.map(q => q.id)).size).toBe(QUESTS.length);
  let previous = 'lang_vuong';
  for (const g of HUNTING_GROUNDS) {
    const quests = QUESTS.filter(q => q.zoneId === g.id);
    const first = quests[0];
    expect(first.requires).toBe(previous);
    const log = emptyQuestLog();
    expect(questAvailability(first, log, first.level)).not.toBeNull();
    log.done.push(previous);
    expect(questAvailability(first, log, first.level)).toBeNull();
    for (const q of quests) {
      expect(q.level).toBeGreaterThanOrEqual(g.minLevel);
      expect(q.level).toBeLessThanOrEqual(g.maxLevel);
      expect(q.objectives.length).toBeGreaterThan(0);
      expect(q.rewards.gold).toBeGreaterThan(0);
      if (q !== first) expect(q.requires).toBe(first.id);
    }
    previous = quests[quests.length - 1].id;
    expect(LOOT[g.monsterId].drops.some(d => d.quest === previous)).toBe(true);
  }
});

it('offers craftable tiers 4–6 for every sect and slot, plus new pills', () => {
  const outputs = new Set(RECIPES.map(r => r.out));
  for (const tier of [4, 5, 6]) {
    for (const sect of SECTS) for (const slot of EQUIP_SLOTS) {
      const id = slot === 'weapon' ? weaponFor(sect.id, tier) : slot + '_' + tier;
      const item = getItem(id)!;
      expect(item.slot).toBe(slot);
      expect(item.tier).toBe(tier);
      expect(item.sectId ?? sect.id).toBe(sect.id);
      expect(item.level).toBe([20, 35, 50][tier - 4]);
      expect(outputs.has(id), id).toBe(true);
    }
    expect(Object.values(LOOT).some(t => t.drops.some(d => d.item === 'mat_tier_' + tier))).toBe(true);
  }
  for (const id of ['pot_hp_3', 'pot_mp_3', 'tay_tuy_dan']) expect(outputs.has(id), id).toBe(true);
});
