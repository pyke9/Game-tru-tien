import { DAO_SKILLS } from '../../../../../shared/data/daoSkills';
import { skillFxDef } from './factory';
import type { SkillFxDef } from '../types';
import { BICH_THUY_FX } from './bich_thuy';
import { HUYEN_NHAM_FX } from './huyen_nham';
import { HUYET_ANH_FX } from './huyet_anh';
import { LANG_TIEU_FX } from './lang_tieu';
import { MONSTER_FX, MON_SPECIAL_FALLBACK } from './monsters';
import { THIEN_CO_FX } from './thien_co';
import { U_MINH_FX } from './u_minh';

export const SKILL_FX: ReadonlyMap<string, SkillFxDef> = new Map(
  [...LANG_TIEU_FX, ...HUYEN_NHAM_FX, ...THIEN_CO_FX, ...BICH_THUY_FX, ...U_MINH_FX, ...HUYET_ANH_FX, ...DAO_SKILLS.map(s => skillFxDef(s.id)), ...MONSTER_FX, MON_SPECIAL_FALLBACK].map((d) => [d.id, d]),
);

export function getSkillFx(id: string): SkillFxDef | undefined {
  return SKILL_FX.get(id);
}
