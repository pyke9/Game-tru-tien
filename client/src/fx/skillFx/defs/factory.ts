import { getSkill, type SkillDef } from '../../../../../shared/data/skills';
import type { FxLayer, FxPhase, SkillFxDef } from '../types';

const layer = (builder: string, particles: number, params?: FxLayer['params']): FxLayer => ({
  builder,
  particles,
  color: 'sect',
  params,
});

const byKind: Record<SkillDef['fx'], Partial<Record<FxPhase, readonly FxLayer[]>>> = {
  slash: {
    windup: [layer('chargeGather', 10, { size: 0.55 })],
    release: [layer('legacySkill', 34, { style: 'slash' })],
    impact: [layer('impactBurst', 22)],
  },
  heavy_slash: {
    windup: [layer('chargeGather', 22, { size: 0.8 })],
    release: [layer('legacySkill', 54, { style: 'heavy_slash' })],
    impact: [layer('impactBurst', 42), layer('shockwave', 28)],
    linger: [layer('lingerSparks', 16)],
  },
  bolt: {
    windup: [layer('chargeGather', 14, { size: 0.65 })],
    release: [layer('releaseFlash', 16)],
    travel: [layer('legacySkill', 34, { style: 'bolt' })],
    impact: [layer('impactBurst', 28)],
  },
  ring: {
    windup: [layer('chargeGather', 18, { size: 0.75 })],
    release: [layer('legacySkill', 44, { style: 'ring' })],
    impact: [layer('impactBurst', 28)],
    linger: [layer('lingerSparks', 24)],
  },
  heal: {
    windup: [layer('chargeGather', 18, { size: 0.7 })],
    release: [layer('legacySkill', 36, { style: 'heal' })],
    impact: [layer('healBloom', 30)],
    linger: [layer('lingerSparks', 18)],
  },
  shield: {
    windup: [layer('chargeGather', 16, { size: 0.75 })],
    release: [layer('legacySkill', 34, { style: 'shield' })],
    impact: [layer('shieldPulse', 18)],
    linger: [layer('lingerSparks', 12)],
  },
  dash: {
    windup: [layer('chargeGather', 8, { size: 0.45 })],
    release: [layer('legacySkill', 32, { style: 'dash' })],
    impact: [layer('impactBurst', 12)],
  },
  buff: {
    windup: [layer('chargeGather', 12, { size: 0.6 })],
    release: [layer('legacySkill', 30, { style: 'buff' })],
    impact: [layer('shieldPulse', 16)],
    linger: [layer('lingerSparks', 16)],
  },
  stun: {
    windup: [layer('chargeGather', 12, { size: 0.65 })],
    release: [layer('legacySkill', 30, { style: 'stun' })],
    impact: [layer('impactBurst', 24), layer('stunStars', 12)],
  },
};

function cloneLayers(src: readonly FxLayer[]): FxLayer[] {
  return src.map((x) => ({ ...x, params: x.params ? { ...x.params } : undefined }));
}

/** Definition mặc định từ dữ liệu skill; override chỉ dùng cho cá tính riêng từng chiêu. */
export function skillFxDef(id: string, override: Partial<SkillFxDef> = {}): SkillFxDef {
  const sk = getSkill(id);
  if (!sk) throw new Error(`Unknown skill FX id: ${id}`);
  const template = byKind[sk.fx];
  const phases: SkillFxDef['phases'] = {};
  for (const [phase, layers] of Object.entries(template) as [FxPhase, readonly FxLayer[]][]) {
    phases[phase] = {
      dur: phase === 'windup' ? (sk.castTime > 0 ? sk.castTime : 0.1) : phase === 'release' ? 0.1 : phase === 'linger' ? 0.65 : undefined,
      layers: cloneLayers(layers).map((layer) => ({
        ...layer,
        params: { ...layer.params, variant: id },
      })),
      sound: `${sk.sectId}:${phase}`,
      body: `${id}:${phase}`,
    };
  }
  const travel = sk.fx === 'bolt' ? { speed: 35, arc: sk.sectId === 'u_minh' ? 0.7 : 0.3, homing: true as const } : undefined;
  const decal = sk.radius
    ? { shape: 'circle' as const, radiusFrom: 'skill' as const }
    : undefined;
  return {
    id,
    phases,
    travel,
    impactVariants: {
      crit: [layer('critFlare', 42)],
      absorb: [layer('shieldShatter', 28)],
      miss: [layer('missStreak', 8)],
      immune: [layer('immuneRing', 12)],
      heal: [layer('healBloom', 28)],
    },
    tier10: [layer('tierCrown', 12, { size: 1 })],
    decal,
    ...override,
  };
}
