import { getPet, PET_MIN_LEVEL, PET_CARRY_MAX, PET_EXP_SHARE, petExpToNext } from '../shared/data/spiritPets';
import { MAX_LEVEL } from '../shared/progression';
import type { PlayerSession } from './player';
import type { World } from './world';

export class SpiritPetSystem {
  constructor(private world: Pick<World,'persist'|'notify'>) {}

  unlock(p: PlayerSession,id:string) {
    if (getPet(id)?.id !== id) return 'Linh thú không tồn tại.';
    const pets = p.record.pets ??= [];
    if (pets.length >= PET_CARRY_MAX) return 'Kho linh thú đầy. Trứng vẫn ở trong túi.';
    let key = id;
    for (let i=2;pets.some(pet => pet.id === key);i++) key = id+'#'+i;
    pets.push({id:key,level:1,exp:0});
  }

  select(p:PlayerSession,id:string|null) {
    if (id !== null) {
      if (!p.alive) return 'Đang trọng thương.';
      if (p.level < PET_MIN_LEVEL) return 'Cần cấp 15 để gọi linh thú.';
      if (!p.record.pets?.some(pet => pet.id===id) || !getPet(id)) return 'Chưa sở hữu linh thú này.';
    }
    p.record.activePet = id;
    p.refreshStats(false);
    this.world.persist(p);
  }

  grantExp(p:PlayerSession,amount:number) {
    const pet = p.pet;
    const cap = Math.min(p.level,MAX_LEVEL);
    if (!pet || pet.level >= cap || amount <= 0 || !Number.isFinite(amount)) return;
    // Integer fifths avoid accumulating floating point error across many small gains.
    let fifths = Math.round(pet.exp/PET_EXP_SHARE)+amount;
    const old = pet.level;
    while (pet.level < cap && fifths >= petExpToNext(pet.level)*5) {
      fifths -= petExpToNext(pet.level)*5;
      pet.level++;
    }
    pet.exp = pet.level >= cap ? 0 : fifths/5;
    if (pet.level !== old) p.refreshStats(false);
    this.world.persist(p);
  }

  update(p:PlayerSession,now:number) {
    const pet = p.pet;
    if (!pet || now < (p.record.petReadyAt ?? 0)) return;
    const def = getPet(pet.id);
    if (!def || p.hp*100 >= p.maxHp*def.support.value) return;
    // Shared across swaps and reconnects. Direct recovery produces no combat threat.
    p.record.petReadyAt = now+Math.max(30,def.support.cooldownSec)*1000;
    const heal = Math.min(p.maxHp-p.hp,Math.round(p.maxHp*def.support.healPct/100));
    p.hp += heal;
    this.world.persist(p);
    this.world.notify(p,def.name+' hồi '+heal+' sinh lực.','quest');
  }
}
