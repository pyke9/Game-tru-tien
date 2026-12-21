import type { GfxQuality } from '../world/environment';

export type FxRelation = 'self' | 'targetsSelf' | 'party' | 'other';
export type OthersFx = 'full' | 'reduced' | 'minimal';
export type LevelTier = 0 | 1 | 2 | 3;

export interface FxScale {
  particles: number;
  size: number;
  alpha: number;
  light: boolean;
  distort: boolean;
}

export const FX_BUDGET = {
  high: { total: 6000, perUse: 400, lights: 4 },
  low: { total: 2500, perUse: 150, lights: 0 },
  reservedSelf: 0.4,
  lowParticleScale: 0.45,
} as const;

export interface FxRequest {
  id: number;
  rel: FxRelation;
  dist: number;
  particles: number;
  wantsLight: boolean;
}

export interface FxAllocation {
  particles: number;
  light: boolean;
}

const RELATION_PRIORITY: Record<FxRelation, number> = { self: 0, targetsSelf: 0, party: 1, other: 2 };

export function fxAlpha(rel: FxRelation, setting: OthersFx, hostileDecalCoversSelf: boolean): number {
  if (hostileDecalCoversSelf || rel === 'self' || rel === 'targetsSelf' || setting === 'full') return 1;
  if (rel === 'party') return 0.6;
  return setting === 'minimal' ? 0.15 : 0.35;
}

/** Allocates nearer requests first within each relationship priority. */
export function allocateFx(reqs: readonly FxRequest[], q: GfxQuality): Map<number, FxAllocation> {
  const budget = FX_BUDGET[q];
  const ordered = reqs.map((request, index) => ({ request, index })).sort((a, b) => {
    const priority = RELATION_PRIORITY[a.request.rel] - RELATION_PRIORITY[b.request.rel];
    if (priority !== 0) return priority;
    const distance = safeDistance(a.request.dist) - safeDistance(b.request.dist);
    return distance || a.index - b.index;
  });
  const result = new Map<number, FxAllocation>();
  let particlesLeft = budget.total;
  let lightsLeft = budget.lights;

  for (const { request } of ordered) {
    const wanted = Number.isFinite(request.particles) ? Math.max(0, Math.floor(request.particles)) : 0;
    const particles = Math.min(wanted, budget.perUse, particlesLeft);
    const light = request.wantsLight && lightsLeft > 0;
    result.set(request.id, { particles, light });
    particlesLeft -= particles;
    if (light) lightsLeft--;
  }
  return result;
}

function safeDistance(distance: number): number {
  return Number.isFinite(distance) ? Math.max(0, distance) : Infinity;
}

const TIER_PARTICLES = [1, 1.15, 1.3, 1.5] as const;
const TIER_SIZE = [1, 1.07, 1.14, 1.2] as const;

export function fxScale(tier: LevelTier, q: GfxQuality, alpha: number): FxScale {
  const safeTier = Number.isInteger(tier) ? Math.max(0, Math.min(3, tier)) : 0;
  const safeAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  return {
    particles: TIER_PARTICLES[safeTier] * (q === 'low' ? FX_BUDGET.lowParticleScale : 1),
    size: TIER_SIZE[safeTier],
    alpha: safeAlpha,
    light: q === 'high',
    distort: q === 'high',
  };
}
