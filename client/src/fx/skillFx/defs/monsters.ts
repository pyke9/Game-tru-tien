import type { SkillFxDef } from '../types';

export const MONSTER_FX: readonly SkillFxDef[] = [
  {
    id: 'mon_melee',
    phases: {
      windup: { dur: 0.15, body: 'monster:windup', sound: 'monster:windup', layers: [] },
      release: { dur: 0.08, body: 'monster:strike', sound: 'monster:release', layers: [{ builder: 'legacyMonster', particles: 18, params: { style: 'melee' } }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 18, color: 0xff5040 }] },
    },
  },
  {
    id: 'mon_ranged',
    phases: {
      windup: { dur: 0.15, body: 'monster:windup', sound: 'monster:windup', layers: [{ builder: 'chargeGather', particles: 10, color: 0x9be36a }] },
      release: { dur: 0.08, sound: 'monster:release', layers: [{ builder: 'legacyMonster', particles: 22, params: { style: 'ranged' }, color: 0x9be36a }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 20, color: 0x9be36a }] },
    },
    travel: { speed: 30, arc: 0.2, homing: true },
  },
  {
    id: 'mon:hac_phong_vuong:special',
    phases: {
      windup: { dur: 0.15, body: 'monster:roar', sound: 'monster:roar', layers: [{ builder: 'chargeGather', particles: 34, color: 0xff3030 }] },
      release: { dur: 0.12, layers: [{ builder: 'legacyMonster', particles: 70, params: { style: 'special', radius: 9 }, color: 0xff3030 }] },
      impact: { layers: [{ builder: 'shockwave', particles: 60, color: 0xff3030 }] },
      linger: { dur: 0.7, layers: [{ builder: 'lingerSparks', particles: 28, color: 0xff6030 }] },
    },
    decal: { shape: 'circle', radiusFrom: 'skill' },
  },
];

/** Alias cho event runtime cũ; resolver đổi sang special theo MonsterDef khi có thể. */
export const MON_SPECIAL_FALLBACK: SkillFxDef = { ...MONSTER_FX[2], id: 'mon_special' };
