import type { FxLayer, ImpactKind, SkillFxDef } from '../types';

/** Đòn trượt, bị khiên đỡ hay miễn thương không được nổ hiệu ứng trúng. */
const NO_HIT: Readonly<Partial<Record<ImpactKind, readonly FxLayer[]>>> = {
  miss: [{ builder: 'missStreak', particles: 8 }],
  absorb: [{ builder: 'shieldShatter', particles: 28, color: 0x8ec5ff }],
  immune: [{ builder: 'immuneRing', particles: 12 }],
};

export const MONSTER_FX: readonly SkillFxDef[] = [
  {
    id: 'mon_melee',
    phases: {
      windup: { dur: 0.15, body: 'monster:windup', sound: 'monster:windup', layers: [] },
      release: { dur: 0.08, body: 'monster:strike', sound: 'monster:release', layers: [{ builder: 'legacyMonster', particles: 18, params: { style: 'melee' } }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 18, color: 0xff5040 }] },
    },
    impactVariants: NO_HIT,
  },
  {
    id: 'mon_ranged',
    phases: {
      windup: { dur: 0.15, body: 'monster:windup', sound: 'monster:windup', layers: [{ builder: 'chargeGather', particles: 10, color: 0x9be36a }] },
      release: { dur: 0.08, sound: 'monster:release', layers: [{ builder: 'legacyMonster', particles: 22, params: { style: 'ranged' }, color: 0x9be36a }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 20, color: 0x9be36a }] },
    },
    impactVariants: NO_HIT,
    travel: { speed: 30, arc: 0.2, homing: true },
  },
  {
    id: 'mon:hac_phong_vuong:special',
    phases: {
      windup: { dur: 0.15, body: 'monster:roar', sound: 'monster:roar', layers: [{ builder: 'chargeGather', particles: 34, color: 0xff3030 }] },
      release: { dur: 0.12, layers: [{ builder: 'legacyMonster', particles: 70, params: { style: 'special' }, color: 0xff3030 }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 60, color: 0xff3030 }] },
    },
    impactVariants: NO_HIT,
    decal: { shape: 'circle', radiusFrom: 'skill' },
  },
  {
    // Nham Giác Vương: vùng nguy hiểm đã vẽ sẵn trên đất, khi nện chỉ tung bụi đá quanh thân.
    id: 'mon:nham_giac_vuong:special',
    phases: {
      windup: { dur: 0.08, body: 'monster:roar', sound: 'monster:roar', layers: [] },
      release: { dur: 0.12, body: 'monster:strike', layers: [
        { builder: 'motes', particles: 34, color: 0x8a7350, params: { radius: 1, dir: 'out', size: 0.34, life: 0.8, dark: true } },
        { builder: 'releaseFlash', particles: 18, color: 0xe0a04a },
      ] },
      impact: { layers: [{ builder: 'impactBurst', particles: 40, color: 0xe0a04a }] },
    },
    impactVariants: NO_HIT,
  },
  {
    // Cú lao: vùng nguy hiểm là đường thẳng đã vẽ trên đất, không vẽ thêm vòng tròn.
    id: 'mon_dash',
    phases: {
      windup: { dur: 0.15, body: 'monster:roar', sound: 'monster:roar', layers: [] },
      release: { dur: 0.12, body: 'monster:strike', layers: [{ builder: 'releaseFlash', particles: 18, color: 0xc9a27a }] },
      impact: { layers: [{ builder: 'impactBurst', particles: 40, color: 0xff5040 }] },
    },
    impactVariants: NO_HIT,
  },
  {
    // Tự hồi máu: kết quả thật đến từ gói `hit` loại heal.
    id: 'mon_heal',
    phases: {
      windup: { dur: 0.15, body: 'monster:windup', sound: 'monster:windup', layers: [] },
      release: { dur: 0.12, body: 'monster:strike', layers: [{ builder: 'releaseFlash', particles: 18, color: 0x6dff8e }] },
    },
    impactVariants: { ...NO_HIT, heal: [{ builder: 'healBloom', particles: 28 }] },
  },
];

/** Alias cho event runtime cũ; resolver đổi sang special theo MonsterDef khi có thể. */
export const MON_SPECIAL_FALLBACK: SkillFxDef = { ...MONSTER_FX[2], id: 'mon_special' };
