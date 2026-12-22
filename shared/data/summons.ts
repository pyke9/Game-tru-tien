import type { DamageType } from '../combat';

export interface SummonDef {
  id: string;
  name: string;
  model: string;
  color: number;
  statMul: { hp: number; atk: number; def: number };
  damageType: DamageType;
  attackRange: number;
  attackInterval: number;
  moveSpeed: number;
  followDistance: number;
}

export const SUMMONS: readonly SummonDef[] = [
  { id: 'hon_ma', name: 'Hồn Ma', model: 'moc_linh', color: 0x73ffcb,
    statMul: { hp: 0.45, atk: 0.55, def: 0.5 }, damageType: 'magic',
    attackRange: 12, attackInterval: 1.6, moveSpeed: 8, followDistance: 30 },
  { id: 'phan_than', name: 'Phân Thân', model: 'thach_khoi', color: 0xd14069,
    statMul: { hp: 0.65, atk: 0.4, def: 0.75 }, damageType: 'physical',
    attackRange: 2, attackInterval: 1.2, moveSpeed: 9, followDistance: 30 },
];

export function getSummon(id: string): SummonDef | undefined {
  return SUMMONS.find(s => s.id === id);
}
