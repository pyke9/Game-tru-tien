import * as THREE from 'three';
import type { SkillFx } from '../../../shared/data/skills';
import type { FxManager } from './effects';
import { arc, beam, glint, motes, ring, type BeamOpts, type Ease, type MotesOpts } from './parts';
import { silk } from './silk';
import type { FxCtx, FxHandle, FxLayer, FxScale } from './skillFx/types';

/** Vẽ một lớp; việc dừng và làm mờ do `buildFx` lo qua `FxManager.layer`. */
export type FxBuilder = (fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale) => void;

function pos(fn: FxCtx['source']): () => THREE.Vector3 {
  return () => {
    const p = fn();
    return new THREE.Vector3(p.x, p.y, p.z);
  };
}

function color(layer: FxLayer, ctx: FxCtx): number {
  return typeof layer.color === 'number' ? layer.color : ctx.color;
}

const num = (l: FxLayer, key: string, fallback: number): number => (typeof l.params?.[key] === 'number' ? (l.params[key] as number) : fallback);
const word = <T extends string>(l: FxLayer, key: string, fallback: T): T => (typeof l.params?.[key] === 'string' ? (l.params[key] as T) : fallback);
const size = (layer: FxLayer, scale: FxScale, fallback = 1): number => num(layer, 'size', fallback) * scale.size;

/** Tâm của mảnh: `on` chọn người ra chiêu hay mục tiêu, `ahead` đẩy về trước mặt. */
function anchor(ctx: FxCtx, l: FxLayer): () => THREE.Vector3 {
  const at = pos(l.params?.on === 'target' ? ctx.target : ctx.source);
  const ahead = num(l, 'ahead', 0);
  if (!ahead) return at;
  const f = new THREE.Vector3(Math.sin(ctx.yaw), 0, Math.cos(ctx.yaw)).multiplyScalar(ahead);
  return () => at().add(f);
}

function legacyMonster(fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale): void {
  const style = String(layer.params?.style ?? 'melee');
  const c = color(layer, ctx);
  if (style === 'melee') fx.slash(pos(ctx.source), ctx.yaw, c, size(layer, scale, 0.9));
  else if (style === 'ranged') fx.bolt(pos(ctx.source), pos(ctx.target), c);
  else fx.ring(pos(ctx.target), Number(layer.params?.radius ?? ctx.radius), c, 0.7);
}

/** Registry dữ liệu → renderer. Builder không biết Game và không giữ state timeline. */
export const FX_BUILDERS: Readonly<Record<string, FxBuilder>> = {
  // Bộ mảnh dùng chung, xem `parts.ts`. Bán kính tính theo bán kính chiêu.
  arc: (fx, ctx, l, scale) => arc(fx, anchor(ctx, l), ctx.yaw, {
    color: color(l, ctx), size: size(l, scale), tilt: num(l, 'tilt', 0), turn: num(l, 'turn', 1), delay: num(l, 'delay', 0), life: num(l, 'life', 0.28), forward: num(l, 'forward', 0),
  }),
  beam: (fx, ctx, l) => beam(fx, anchor(ctx, l), {
    color: color(l, ctx), kind: word<BeamOpts['kind']>(l, 'kind', 'light'), n: num(l, 'n', 1), radius: num(l, 'radius', 1) * ctx.radius, height: num(l, 'height', 4), width: num(l, 'width', 0.1),
    dir: word<BeamOpts['dir']>(l, 'dir', 'up'), order: word<BeamOpts['order']>(l, 'order', 'ring'), delay: num(l, 'delay', 0), step: num(l, 'step', 0.05), life: num(l, 'life', 0.7),
  }),
  groundRing: (fx, ctx, l) => ring(fx, anchor(ctx, l), {
    color: color(l, ctx), from: num(l, 'from', 0.2) * ctx.radius, to: num(l, 'to', 1) * ctx.radius, sides: num(l, 'sides', 0), width: num(l, 'width', 0.08), spin: num(l, 'spin', 0),
    ease: word<Ease>(l, 'ease', 'snap'), n: num(l, 'n', 1), gap: num(l, 'gap', 0.2), delay: num(l, 'delay', 0), life: num(l, 'life', 0.6),
  }),
  motes: (fx, ctx, l) => motes(fx, anchor(ctx, l), ctx.yaw, {
    color: color(l, ctx), count: l.particles, radius: num(l, 'radius', 1) * ctx.radius, dir: word<MotesOpts['dir']>(l, 'dir', 'out'), delay: num(l, 'delay', 0), life: num(l, 'life', 0.7),
    size: num(l, 'size', 0.2), dark: l.params?.dark === true,
  }),
  glint: (fx, ctx, l, scale) => glint(fx, anchor(ctx, l), { color: color(l, ctx), size: size(l, scale, 2), y: num(l, 'y', 1.1), delay: num(l, 'delay', 0), life: num(l, 'life', 0.22) }),
  silk: (fx, ctx, l) => silk(fx, anchor(ctx, l)(), ctx.yaw, { length: num(l, 'length', 7), width: num(l, 'width', 1.6), life: num(l, 'life', 1.5), high: num(l, 'high', 1.5), color: color(l, ctx) }),
  bell: (fx, ctx, l) => fx.bell(anchor(ctx, l), color(l, ctx), num(l, 'life', 0.9)),
  lotus: (fx, ctx, l) => fx.healLotus(anchor(ctx, l), num(l, 'radius', 0.35) * ctx.radius, color(l, ctx)),
  chargeGather: (fx, ctx, layer) => fx.chargeGather(pos(ctx.source), color(layer, ctx), Math.max(0.12, ctx.duration)),
  legacySkill: (fx, ctx, layer) =>
    fx.playSkill(ctx.skillId, ctx.sectId ?? '', word<SkillFx>(layer, 'style', 'bolt'), color(layer, ctx), pos(ctx.source), pos(ctx.target), ctx.yaw, ctx.radius),
  legacyMonster,
  releaseFlash: (fx, ctx, layer) => fx.burst(pos(ctx.source), color(layer, ctx)),
  impactBurst: (fx, ctx, layer) => fx.burst(pos(ctx.target), color(layer, ctx)),
  shockwave: (fx, ctx, layer) => fx.ring(pos(ctx.target), Math.max(1, ctx.radius), color(layer, ctx), 0.55),
  lingerSparks: (fx, ctx, layer) => fx.ring(pos(ctx.target), Math.max(0.8, ctx.radius * 0.45), color(layer, ctx), Math.max(0.3, ctx.duration)),
  healBloom: (fx, ctx) => fx.heal(pos(ctx.target)),
  shieldPulse: (fx, ctx, layer) => fx.shield(pos(ctx.target), color(layer, ctx)),
  stunStars: (fx, ctx) => fx.stars(pos(ctx.target)),
  critFlare: (fx, ctx, layer) => fx.critFlare(pos(ctx.target), color(layer, ctx)),
  shieldShatter: (fx, ctx, layer) => fx.shieldShatter(pos(ctx.target), color(layer, ctx)),
  missStreak: (fx, ctx) => fx.missStreak(pos(ctx.target), ctx.yaw),
  immuneRing: (fx, ctx) => fx.immuneRing(pos(ctx.target)),
  tierCrown: (fx, ctx, layer, scale) => fx.ring(pos(ctx.target), 1.2 * scale.size, color(layer, ctx), 0.45),
  fizzle: (fx, ctx, layer) => fx.fizzle(pos(ctx.source), color(layer, ctx)),
};

/** Chạy một layer và trả tay cầm dừng riêng lớp đó. Tên builder lạ thì bỏ qua để dữ liệu mới không làm crash client cũ. */
export function buildFx(fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale): FxHandle {
  const alpha = Math.max(0, scale.alpha);
  // `fxScale` đã tính chất lượng đồ họa, không nhân thêm `FxManager.particleScale`.
  return fx.layer({ alpha, particles: Math.max(0, scale.particles) * alpha }, () => FX_BUILDERS[layer.builder]?.(fx, ctx, layer, scale));
}

export function stopHandles(handles: readonly FxHandle[], fade: number): void {
  for (const h of handles) h.stop(fade);
}
