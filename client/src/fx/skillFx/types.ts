export type FxPhase = 'windup' | 'release' | 'travel' | 'impact' | 'linger';

export const PHASE_ORDER: readonly FxPhase[] = ['windup', 'release', 'travel', 'impact', 'linger'];

export const PHASE_LIMITS = {
  windupInstant: [0.08, 0.15],
  release: [0.05, 0.15],
  linger: [0.3, 1.5],
  travelMaxLate: 0.15,
} as const;

export type BuilderId = string;
export type BodyClipId = string;
export type SoundCueId = string;

export interface FxLayer {
  builder: BuilderId;
  params?: Readonly<Record<string, number | string | boolean>>;
  /** Particle count at skill tier 1 on high quality. */
  particles: number;
  color?: 'sect' | 'dao' | number;
  light?: boolean;
  distort?: boolean;
}

export interface PhaseDef {
  dur?: number;
  layers: readonly FxLayer[];
  body?: BodyClipId;
  sound?: SoundCueId;
}

export type ImpactKind = 'normal' | 'crit' | 'absorb' | 'miss' | 'immune' | 'heal';

export interface SkillFxDef {
  id: string;
  phases: Partial<Record<FxPhase, PhaseDef>>;
  travel?: { speed: number; arc: number; homing: true };
  impactVariants?: Partial<Record<ImpactKind, readonly FxLayer[]>>;
  dao?: Record<string, { color: number; swap?: Partial<Record<FxPhase, readonly FxLayer[]>> }>;
  tier10?: readonly FxLayer[];
  decal?: {
    shape: 'circle' | 'cone' | 'line';
    radiusFrom: 'skill' | 'deployable';
    angle?: number;
    width?: number;
  };
}

export interface FxPoint {
  x: number;
  y: number;
  z: number;
}

/** Three-free context passed to registered effect builders. */
export interface FxCtx {
  sourceId: number;
  targetId: number | null;
  skillId: string;
  sectId: string | null;
  source: () => FxPoint;
  target: () => FxPoint;
  phase: FxPhase;
  startedAt: number;
  duration: number;
  color: number;
  yaw: number;
  radius: number;
  impact?: ImpactKind;
}

export interface FxHandle {
  stop(fade: number): void;
}

export interface FxScale {
  particles: number;
  size: number;
  alpha: number;
  light: boolean;
  distort: boolean;
}
