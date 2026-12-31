import { getMonster } from '../../../../../shared/data/monsters';
import type { FxLayer, ImpactKind, SkillFxDef } from '../types';

/** Đòn trượt, bị khiên đỡ hay miễn thương không được nổ hiệu ứng trúng. */
const NO_HIT: Readonly<Partial<Record<ImpactKind, readonly FxLayer[]>>> = {
  miss: [{ builder: 'missStreak', particles: 8 }],
  absorb: [{ builder: 'shieldShatter', particles: 28, color: 0x8ec5ff }],
  immune: [{ builder: 'immuneRing', particles: 12 }],
};

/** Tơ vẽ dài và rộng đúng bằng vùng trúng. */
const WEB = getMonster('ngan_ti_chu')!.special!;

/** Loài mới: vùng nguy hiểm đã vẽ trên đất, lúc ra đòn chỉ tung bụi và lóe màu của nó. */
const NEW_FX: readonly SkillFxDef[] = Object.entries({
  cu_chuong_hung: [0x7a6248, 0xe0a04a], tuyet_ung: [0xcfe6f2, 0xbfe8ff], tuyet_ho: [0xdff2ff, 0x8fd8ff],
  bang_long: [0xbfeaff, 0x4fc8ff], bach_ho: [0xb8ab92, 0xfff0c0], kinh_yeu: [0xd9c8ff, 0xb884ff],
}).map(([id, [dust, light]]): SkillFxDef => ({
  id: `mon:${id}:special`,
  phases: {
    windup: { dur: 0.08, body: 'monster:roar', sound: 'monster:roar', layers: [] },
    release: { dur: 0.12, body: 'monster:strike', sound: 'monster:release', layers: [
      { builder: 'motes', particles: 30, color: dust, params: { radius: 1, dir: 'out', size: 0.3, life: 0.75 } },
      { builder: 'releaseFlash', particles: 20, color: light },
    ] },
    impact: { layers: [{ builder: 'impactBurst', particles: 40, color: light }] },
  },
  impactVariants: NO_HIT,
}));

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
    // Xà Vương: vùng nguy hiểm đã vẽ trên đất, lúc trúng chỉ bắn tia sét vàng quanh thân.
    id: 'mon:xa_vuong:special',
    phases: {
      windup: { dur: 0.08, body: 'monster:roar', sound: 'monster:roar', layers: [] },
      release: { dur: 0.12, body: 'monster:strike', layers: [
        { builder: 'motes', particles: 30, color: 0xb98a4a, params: { radius: 1, dir: 'out', size: 0.3, life: 0.7, dark: true } },
        { builder: 'releaseFlash', particles: 22, color: 0xffd36a },
      ] },
      impact: { layers: [{ builder: 'impactBurst', particles: 44, color: 0xffd36a }] },
    },
    impactVariants: NO_HIT,
  },
  {
    // Ngân Ti Chu: bụng dựng lên nhắm, tơ phóng theo vệt đỏ rồi nằm lại trên đất một lúc.
    id: 'mon:ngan_ti_chu:special',
    phases: {
      windup: { dur: 0.08, body: 'monster:windup', sound: 'monster:windup', layers: [] },
      release: { dur: 0.12, body: 'monster:strike', sound: 'monster:release', layers: [
        { builder: 'silk', particles: 0, color: 0xe4f4ff, params: { length: WEB.radius, width: WEB.width!, life: 1.6, high: 1.7 } },
      ] },
      impact: { layers: [{ builder: 'impactBurst', particles: 24, color: 0xd8f0ff }] },
    },
    impactVariants: NO_HIT,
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
  ...NEW_FX,
];

/** Alias cho event runtime cũ; resolver đổi sang special theo MonsterDef khi có thể. */
export const MON_SPECIAL_FALLBACK: SkillFxDef = { ...MONSTER_FX[2], id: 'mon_special' };
