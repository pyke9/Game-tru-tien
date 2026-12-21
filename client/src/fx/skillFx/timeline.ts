import type { SkillFxDef } from './types';
import { PHASE_LIMITS } from './types';

export interface TimelineInput {
  def: SkillFxDef;
  castTime: number;
  cast: boolean;
  castAt: number | null;
  predictedAt: number | null;
  useAt: number;
  hitAt: number | null;
  distance: number;
}

export interface Timeline {
  windup: [number, number] | null;
  release: [number, number];
  travel: [number, number] | null;
  impact: number;
  lingerEnd: number;
}

const finite = (value: number, fallback = 0): number => (Number.isFinite(value) ? value : fallback);
const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, finite(value, lo)));

export function planTimeline(input: TimelineInput): Timeline {
  const useAt = finite(input.useAt);
  const castTime = Math.max(0, finite(input.castTime));
  let windup: [number, number] | null;
  let releaseStart: number;

  if (input.cast && castTime > 0) {
    const castEnd = useAt;
    const castStart = input.castAt === null ? castEnd - castTime : finite(input.castAt, castEnd - castTime);
    windup = [castStart, castStart + castTime];
    releaseStart = Math.max(useAt, windup[1]);
  } else {
    const start = input.predictedAt === null ? useAt : finite(input.predictedAt, useAt);
    const duration = clamp(
      input.def.phases.windup?.dur ?? PHASE_LIMITS.windupInstant[0],
      PHASE_LIMITS.windupInstant[0],
      PHASE_LIMITS.windupInstant[1],
    );
    windup = [start, start + duration];
    releaseStart = Math.max(useAt, windup[1]);
  }

  const releaseNatural = clamp(
    input.def.phases.release?.dur ?? PHASE_LIMITS.release[0],
    PHASE_LIMITS.release[0],
    PHASE_LIMITS.release[1],
  );
  const speed = Math.max(0, finite(input.def.travel?.speed ?? 0));
  const distance = Math.max(0, finite(input.distance));
  const travelNatural = input.def.travel && speed > 0 ? distance / speed : 0;
  const naturalTotal = releaseNatural + travelNatural;
  const hitAt = input.hitAt === null ? null : finite(input.hitAt, releaseStart);
  const latestImpact = hitAt === null ? Number.POSITIVE_INFINITY : Math.max(releaseStart, hitAt + PHASE_LIMITS.travelMaxLate);
  const available = Math.max(0, latestImpact - releaseStart);
  const compressedTotal = Math.min(naturalTotal, available);
  const ratio = naturalTotal > 0 ? compressedTotal / naturalTotal : 0;
  const releaseDuration = releaseNatural * ratio;
  const travelDuration = travelNatural * ratio;
  const releaseEnd = releaseStart + releaseDuration;
  const impact = releaseEnd + travelDuration;
  const travel: [number, number] | null = input.def.travel ? [releaseEnd, impact] : null;
  const lingerDuration = clamp(
    input.def.phases.linger?.dur ?? PHASE_LIMITS.linger[0],
    PHASE_LIMITS.linger[0],
    PHASE_LIMITS.linger[1],
  );

  return {
    windup,
    release: [releaseStart, releaseEnd],
    travel,
    impact,
    lingerEnd: impact + lingerDuration,
  };
}
