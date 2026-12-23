import type { HitKind } from '../../../../shared/protocol';
import type { FxLayer, FxPhase, ImpactKind, SkillFxDef } from './types';

export const CRIT_SCALE = 1.5;

export type LevelTier = 0 | 1 | 2 | 3;

export const TIER_PARTICLES = [1, 1.15, 1.3, 1.5] as const;
export const TIER_SIZE = [1, 1.07, 1.14, 1.2] as const;

export function impactKind(hit: HitKind, crit: boolean): ImpactKind {
  if (hit === 'dmg') return crit ? 'crit' : 'normal';
  return hit;
}

export function levelTier(level: number): LevelTier {
  const value = Number.isFinite(level) ? level : 1;
  if (value >= 10) return 3;
  if (value >= 7) return 2;
  if (value >= 4) return 1;
  return 0;
}

function scaledLayer(layer: FxLayer, tier: LevelTier): FxLayer {
  const params = layer.params;
  const decal = layer.builder === 'decal' || params?.decal === true || params?.unscaledSize === true;
  const baseSize = typeof params?.size === 'number' && Number.isFinite(params.size) ? params.size : 1;
  return {
    ...layer,
    particles: Math.max(0, layer.particles) * TIER_PARTICLES[tier],
    params: { ...params, size: decal ? baseSize : baseSize * TIER_SIZE[tier] },
  };
}

export function phaseLayers(
  def: SkillFxDef,
  phase: FxPhase,
  level: number,
  dao: string | null,
  impact?: ImpactKind,
): readonly FxLayer[] {
  const tier = levelTier(level);
  const daoDef = dao === null ? undefined : def.dao?.[dao];
  const layers = (impact && def.impactVariants?.[impact]) ?? daoDef?.swap?.[phase] ?? def.phases[phase]?.layers ?? [];
  const withTier10 = tier === 3 && phase === 'release' && def.tier10 ? [...layers, ...def.tier10] : layers;

  return withTier10.map((layer) => {
    const resolved = layer.color === 'dao' && daoDef ? { ...layer, color: daoDef.color } : layer;
    return resolved;
  });
}

/** Preview with tier scaling baked in. Runtime applies it once through fxScale. */
export function resolvePhase(def: SkillFxDef, phase: FxPhase, level: number, dao: string | null): readonly FxLayer[] {
  return phaseLayers(def, phase, level, dao).map(layer => scaledLayer(layer, levelTier(level)));
}
