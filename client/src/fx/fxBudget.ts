import type { GfxQuality } from '../world/environment';
import type { FxPhase } from './skillFx/types';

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

/** Bậc đông người theo số lần ra chiêu của người khác còn đang hiện. */
export type Crowd = 0 | 1 | 2;
export const CROWD_BUSY = 6;
export const CROWD_PACKED = 12;
export const crowdLevel = (uses: number): Crowd => (uses > CROWD_PACKED ? 2 : uses > CROWD_BUSY ? 1 : 0);

/** Số vật thể hiệu ứng tối đa cùng lúc, và phần mà mỗi nhóm được dùng. Mình và đòn nhắm vào mình không bị chặn. */
export const FX_OBJECTS: Readonly<Record<GfxQuality, number>> = { high: 160, low: 70 };
const SHARE: Readonly<Record<FxRelation, number>> = { self: Infinity, targetsSelf: Infinity, party: 0.8, other: 0.55 };
export const objectRoom = (rel: FxRelation, live: number, q: GfxQuality): boolean => live < FX_OBJECTS[q] * SHARE[rel];

/** Hạt còn dùng được: người khác không được lấn phần dành cho mình. */
export function particleRoom(rel: FxRelation, live: number, q: GfxQuality): number {
  const total = FX_BUDGET[q].total;
  const mine = rel === 'self' || rel === 'targetsSelf';
  return Math.max(0, total * (mine ? 1 : 1 - FX_BUDGET.reservedSelf) - live);
}

/** Đông thì bỏ phần phụ trước, người lạ trước đồng đội; lớp đầu của pha tung chiêu và bay luôn giữ để còn thấy ai đang làm gì. */
export function crowdLayers<T>(layers: readonly T[], phase: FxPhase, rel: FxRelation, crowd: Crowd): readonly T[] {
  if (rel === 'self' || rel === 'targetsSelf' || crowd === 0) return layers;
  const step = rel === 'other' ? crowd : crowd - 1;
  const main = phase === 'release' || phase === 'travel';
  if (step === 0) return phase === 'linger' ? [] : layers;
  if (step === 1) return phase === 'linger' || phase === 'windup' ? [] : layers.slice(0, 1);
  return main ? layers.slice(0, 1) : [];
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
