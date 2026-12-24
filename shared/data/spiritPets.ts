import type { StatBonus, BonusStat } from './items';
export const PET_MIN_LEVEL = 15;
export const PET_CARRY_MAX = 10;
export const PET_EXP_SHARE = 0.2;
export const petExpToNext = (level: number) => Math.round(50*Math.pow(level,1.8));
export interface PetRecord { id: string; level: number; exp: number }
export interface SpiritPetDef {
  id: string; name: string; model: string; color: number; statPerLevel: StatBonus;
  support: { trigger:'owner_hp_below'; value:number; healPct:number; cooldownSec:number };
}
export const SPIRIT_PETS: SpiritPetDef[] = [
  {id:'tuyet_tho', name:'Tuyết Thố', model:'rabbit', color:0xffdfec, statPerLevel:{maxHp:8},
    support:{trigger:'owner_hp_below',value:30,healPct:10,cooldownSec:30}},
  {id:'linh_ho', name:'Linh Hồ', model:'fox', color:0xff9950, statPerLevel:{physAtk:1,magicAtk:1},
    support:{trigger:'owner_hp_below',value:35,healPct:12,cooldownSec:40}},
  {id:'thanh_dieu', name:'Thanh Điểu', model:'bird', color:0x4de0da, statPerLevel:{physDef:1,magicDef:1},
    support:{trigger:'owner_hp_below',value:40,healPct:15,cooldownSec:45}},
];
// Duplicate companions have separate progression. The first uses the species id.
export const getPet = (id?: string | null) => SPIRIT_PETS.find(p => p.id === id?.split('#')[0]);
export function petBonus(p?: PetRecord): StatBonus {
  const b: StatBonus = {};
  const def = getPet(p?.id);
  if (p && def) for (const key of Object.keys(def.statPerLevel) as BonusStat[])
    b[key] = def.statPerLevel[key]! * p.level;
  return b;
}
