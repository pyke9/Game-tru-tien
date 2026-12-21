import * as THREE from 'three';
import type { SkillFx } from '../../../shared/data/skills';
import { FxManager, type EffectHandle } from './effects';
import type { FxCtx, FxHandle, FxLayer, FxScale } from './skillFx/types';

export type FxBuilder = (fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale) => FxHandle;

const NOOP: FxHandle = { stop: () => undefined };

function pos(fn: FxCtx['source']): () => THREE.Vector3 {
  return () => {
    const p = fn();
    return new THREE.Vector3(p.x, p.y, p.z);
  };
}

function color(layer: FxLayer, ctx: FxCtx): number {
  return typeof layer.color === 'number' ? layer.color : ctx.color;
}

function size(layer: FxLayer, scale: FxScale, fallback = 1): number {
  const raw = typeof layer.params?.size === 'number' ? layer.params.size : fallback;
  return raw * scale.size;
}

function withParticleScale<T>(fx: FxManager, scale: FxScale, fn: () => T): T {
  const prev = fx.particleScale;
  // Skill FX đã nhận scale chất lượng từ `fxScale`; không nhân lại `Game.applyQuality` (0.45² ở Low).
  fx.particleScale = Math.max(0, scale.particles) * Math.max(0, scale.alpha);
  try {
    return fn();
  } finally {
    fx.particleScale = prev;
  }
}

function legacySkill(fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale): FxHandle {
  const style = String(layer.params?.style ?? 'bolt') as SkillFx;
  withParticleScale(fx, scale, () =>
    fx.playSkill(ctx.skillId, ctx.sectId ?? '', style, color(layer, ctx), pos(ctx.source), pos(ctx.target), ctx.yaw, ctx.radius),
  );
  return NOOP;
}

function legacyMonster(fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale): FxHandle {
  const style = String(layer.params?.style ?? 'melee');
  const c = color(layer, ctx);
  withParticleScale(fx, scale, () => {
    if (style === 'melee') fx.slash(pos(ctx.source), ctx.yaw, c, size(layer, scale, 0.9));
    else if (style === 'ranged') fx.bolt(pos(ctx.source), pos(ctx.target), c);
    else fx.ring(pos(ctx.target), Number(layer.params?.radius ?? ctx.radius), c, 0.7);
  });
  return NOOP;
}

/** Registry dữ liệu → renderer. Builder không biết Game và không giữ state timeline. */
export const FX_BUILDERS: Readonly<Record<string, FxBuilder>> = {
  chargeGather: (fx, ctx, layer, scale) =>
    withParticleScale(fx, scale, () => fx.chargeGather(pos(ctx.source), color(layer, ctx), Math.max(0.12, ctx.duration))),
  legacySkill,
  legacyMonster,
  releaseFlash: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.burst(pos(ctx.source), color(layer, ctx)));
    return NOOP;
  },
  impactBurst: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.burst(pos(ctx.target), color(layer, ctx)));
    return NOOP;
  },
  shockwave: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.ring(pos(ctx.target), Math.max(1, ctx.radius), color(layer, ctx), 0.55));
    return NOOP;
  },
  lingerSparks: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.ring(pos(ctx.target), Math.max(0.8, ctx.radius * 0.45), color(layer, ctx), Math.max(0.3, ctx.duration)));
    return NOOP;
  },
  healBloom: (fx, ctx, _layer, scale) => {
    withParticleScale(fx, scale, () => fx.heal(pos(ctx.target)));
    return NOOP;
  },
  shieldPulse: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.shield(pos(ctx.target), color(layer, ctx)));
    return NOOP;
  },
  stunStars: (fx, ctx) => {
    fx.stars(pos(ctx.target));
    return NOOP;
  },
  critFlare: (fx, ctx, layer, scale) =>
    withParticleScale(fx, scale, () => fx.critFlare(pos(ctx.target), color(layer, ctx))),
  shieldShatter: (fx, ctx, layer, scale) =>
    withParticleScale(fx, scale, () => fx.shieldShatter(pos(ctx.target), color(layer, ctx))),
  missStreak: (fx, ctx) => fx.missStreak(pos(ctx.target), ctx.yaw),
  immuneRing: (fx, ctx) => fx.immuneRing(pos(ctx.target)),
  tierCrown: (fx, ctx, layer, scale) => {
    withParticleScale(fx, scale, () => fx.ring(pos(ctx.target), 1.2 * scale.size, color(layer, ctx), 0.45));
    return NOOP;
  },
  fizzle: (fx, ctx, layer, scale) =>
    withParticleScale(fx, scale, () => fx.fizzle(pos(ctx.source), color(layer, ctx))),
};

/** Chạy một layer, fallback no-op để dữ liệu mới không làm crash client cũ. */
export function buildFx(fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale): FxHandle {
  return FX_BUILDERS[layer.builder]?.(fx, ctx, layer, scale) ?? NOOP;
}

export function stopHandles(handles: readonly (FxHandle | EffectHandle)[], fade: number): void {
  for (const h of handles) h.stop(fade);
}
