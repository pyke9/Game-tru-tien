import type { Appearance } from '../../../shared/appearance';
import type { MonsterDef } from '../../../shared/data/monsters';
import type { SectDef } from '../../../shared/data/sects';
import { MonsterView } from './avatar';
import { proceduralFactory, type GearVis } from './modelApi';
import { personSpectre, type SpectreLook } from './spectre';

export const DEMON_LOOK: SpectreLook = { body: 0x0c0716, edge: 0x5a24a8, keep: 0.06, eyes: 0xff3b6e };

/** Tâm ma: bóng tối của chính người độ kiếp, cùng dáng, cùng vũ khí. */
export function createDemonView(id: number, base: MonsterDef, level: number, name: string, sect: SectDef, appearance: Appearance, gear: GearVis | null): MonsterView {
  return new MonsterView(id, { ...base, noElement: true, name: 'Tâm ma · ' + name, scale: 1.1 }, level,
    { ...proceduralFactory, monster: () => personSpectre({ sect, appearance, gear }, DEMON_LOOK, 1.12) });
}
