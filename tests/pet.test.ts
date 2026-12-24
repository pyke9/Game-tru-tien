import { expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { skillPlayer } from './skillFixture';
import { startTestServer } from './helpers';
import { SpiritPetSystem } from '../server/spiritPet';
import { petExpToNext, SPIRIT_PETS, petBonus } from '../shared/data/spiritPets';
import { computeStats } from '../shared/progression';
import { getItem, type BonusStat } from '../shared/data/items';
import { QUESTS } from '../shared/data/quests';
import { RECIPES } from '../shared/data/recipes';
import { BOSS_SCHEDULE } from '../shared/data/worldBosses';
import { countItem } from '../shared/inventory';

const pets = new SpiritPetSystem({persist(){},notify(){}});
const species = 'tuyet_tho';

it('each acquisition source contains both saddles and eggs',()=>{
  for (const ids of [
    QUESTS.flatMap(q=>q.rewards.items?.map(i=>i.id) ?? []),
    RECIPES.map(r=>r.out),
    BOSS_SCHEDULE.flatMap(b=>b.rewardTiers.flatMap(t=>t.drops.map(i=>i.item ?? ''))),
  ]) {
    expect(ids.some(id=>getItem(id)?.use?.mount)).toBe(true);
    expect(ids.some(id=>getItem(id)?.use?.pet)).toBe(true);
  }
});

it('Property 86: ten individual pets, one active selection and ownership validation',()=>{
  const {p} = skillPlayer(15,'lang_tieu');
  fc.assert(fc.property(fc.array(fc.constantFrom(...SPIRIT_PETS),{minLength:1,maxLength:20}),list=>{
    p.record.pets = [];
    p.record.activePet = null;
    for (const [i,def] of list.entries()) {
      expect(!!pets.unlock(p,def.id)).toBe(i>=10);
      const id = p.record.pets[i%10].id;
      expect(pets.select(p,id)).toBeUndefined();
      expect(p.pet?.id).toBe(id);
      expect(p.record.pets.filter(x=>x.id===p.record.activePet)).toHaveLength(1);
    }
    expect(p.record.pets.length).toBe(Math.min(10,list.length));
    expect(pets.select(p,'unknown')).toBeTruthy();
    pets.select(p,null);
    expect(p.pet).toBeUndefined();
  }),PBT_PARAMS);
});

it('Property 87: each declared bonus scales with companion level and disappears on recall',()=>{
  const {p} = skillPlayer(60,'lang_tieu');
  const base = computeStats(p.sect,60);
  fc.assert(fc.property(fc.constantFrom(...SPIRIT_PETS),fc.integer({min:1,max:60}),(def,level)=>{
    p.record.pets = [{id:def.id,level,exp:0}];
    pets.select(p,def.id);
    for (const stat of Object.keys(def.statPerLevel) as BonusStat[]) {
      expect(p.stats).toMatchObject({[stat]:base[stat]+def.statPerLevel[stat]!*level});
    }
    pets.select(p,null);
    expect(petBonus(p.pet)).toEqual({});
    expect(p.stats).toMatchObject(base);
  }),PBT_PARAMS);
});

it('Property 88: one fifth XP, carry through multiple levels and stop at owner cap',()=>{
  const {p} = skillPlayer(60,'lang_tieu');
  fc.assert(fc.property(fc.integer({min:15,max:60}),fc.integer({min:0,max:1000000}),(level,xp)=>{
    p.level = level;
    p.record.pets = [{id:species,level:1,exp:0}];
    pets.select(p,species);
    pets.grantExp(p,xp);
    let rest = xp, lv = 1;
    while (lv<level && rest>=5*petExpToNext(lv)) rest -= 5*petExpToNext(lv++);
    expect(p.pet?.level).toBe(lv);
    expect(p.pet?.exp).toBeCloseTo(lv===level?0:rest/5);
    pets.grantExp(p,1e9);
    pets.grantExp(p,123);
    expect(p.pet).toMatchObject({level,exp:0});
  }),PBT_PARAMS);
});

it('Property 89: support never creates combat units, damage or threat, including on swap',async()=>{
  const env = await startTestServer({spawnMonsters:false});
  try {
    const world = env.server.world;
    const p = world.sessions.get((await env.join('PetAid')).w.selfId)!;
    p.level = 20;
    const m = world.monsters.spawnAt('da_tru',5,p.state.x+2,p.state.z)!;
    const hp = m.hp;
    const original = [...world.unitsNear(p.state,50)].map(u=>u.id);
    for (const d of SPIRIT_PETS) world.pets.unlock(p,d.id);
    fc.assert(fc.property(fc.constantFrom(...SPIRIT_PETS),fc.integer({min:1,max:29}),(def,pct)=>{
      const now = Date.now();
      p.record.petReadyAt = 0;
      world.pets.select(p,def.id);
      p.hp = Math.floor(p.maxHp*pct/100);
      const before = p.hp;
      world.pets.update(p,now);
      expect(p.hp).toBeGreaterThan(before);
      expect(p.record.petReadyAt).toBeGreaterThanOrEqual(now+30000);
      world.pets.select(p,species);
      p.hp = 1;
      world.pets.update(p,now+29999);
      expect(p.hp).toBe(1);
      expect([...world.unitsNear(p.state,50)].map(u=>u.id)).toEqual(original);
      expect(m.threat.size).toBe(0);
      expect(m.hp).toBe(hp);
    }),PBT_PARAMS);
  } finally { await env.close(); }
});

it('full storage preserves the egg, server XP and respawn restore the active pet',async()=>{
  const env = await startTestServer({spawnMonsters:false});
  try {
    const {c,w} = await env.join('PetOwner');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    await c.dev('level 15');
    await c.dev('item pet_tuyet_tho 1');
    const slot = p.record.bag.findIndex(i=>i?.id==='pet_tuyet_tho');
    c.send({t:'use',slot});
    c.send({t:'pet',id:species});
    await c.snap(s=>s.companions?.[p.id]?.pet===species);
    for (let i=1;i<10;i++) world.pets.unlock(p,species);
    await c.dev('item pet_tuyet_tho 1');
    c.send({t:'use',slot:p.record.bag.findIndex(i=>i?.id==='pet_tuyet_tho')});
    await c.waitFor('notice',n=>n.text.includes('Kho linh thú đầy'));
    expect(countItem(p.record.bag,'pet_tuyet_tho')).toBe(1);
    const exp = p.record.exp;
    world.grantExp(p,100);
    expect(p.record.exp).toBe(exp+100);
    expect(p.pet?.exp).toBe(20);
    const hp = p.maxHp;
    world.combat.kill(null,p);
    expect(p.pet).toBeUndefined();
    expect(p.maxHp).toBe(hp-8);
    await c.snap(s=>s.me.dead && !s.companions?.[p.id]);
    p.diedTick = -10000;
    c.send({t:'respawn'});
    await c.snap(s=>!s.me.dead && s.companions?.[p.id]?.pet===species);
    expect(p.maxHp).toBe(hp);
  } finally { await env.close(); }
});
