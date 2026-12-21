import * as THREE from 'three';
import { getSect } from '../../../shared/data/sects';
import { getSkill, type SkillDef } from '../../../shared/data/skills';
import type { CombatEvent } from '../../../shared/protocol';
import type { Heightfield } from '../../../shared/terrain';
import { VOICE_PRIORITY, skillVolume } from '../audio/voices';
import { audio, type VoiceHandle } from '../audio/audio';
import { Avatar, MonsterView, type UnitView } from '../entities/avatar';
import type { GfxQuality } from '../world/environment';
import { buildFx, stopHandles } from './builders';
import { FxManager } from './effects';
import { allocateFx, FX_BUDGET, fxAlpha, fxScale, type FxRelation, type OthersFx } from './fxBudget';
import { createGroundDecal, type GroundDecalHandle } from './groundDecalView';
import type { DecalShape } from './groundDecal';
import { getSkillFx } from './skillFx/defs';
import { PREDICTION_CANCEL_BLEND, PREDICTION_TIMEOUT, predictionOutcome } from './skillFx/prediction';
import { planTimeline, type Timeline } from './skillFx/timeline';
import type { FxCtx, FxHandle, FxLayer, FxPhase, ImpactKind, SkillFxDef } from './skillFx/types';
import { CRIT_SCALE, impactKind, levelTier, resolvePhase } from './skillFx/variants';

type CastEvent = Extract<CombatEvent, { k: 'cast' }>;
type UseEvent = Extract<CombatEvent, { k: 'use' }>;
type HitEvent = Extract<CombatEvent, { k: 'hit' }>;

interface Scheduled {
  at: number;
  phase: FxPhase;
  run(): void;
}

interface ActiveCast {
  skillId: string;
  startedAt: number;
  handles: FxHandle[];
  voice: VoiceHandle | null;
  decal: ActiveDecal | null;
}

interface PendingPrediction {
  skill: SkillDef;
  targetId: number | null;
  pressedAt: number;
  useAt: number | null;
  rejectedAt: number | null;
  handles: FxHandle[];
}

interface ActiveUse {
  skillId: string;
  targetId: number | null;
  def: SkillFxDef;
  skill: SkillDef | undefined;
  expiresAt: number;
}

interface ActiveDecal {
  handle: GroundDecalHandle;
  stopAt: number;
  removeAt: number | null;
}

export interface SkillFxPlayerOptions {
  scene: THREE.Scene;
  hf: Heightfield;
  fx: FxManager;
  selfId: number;
  viewOf(id: number): UnitView | undefined;
  quality(): GfxQuality;
  othersFx(): OthersFx;
  partyHas(id: number): boolean;
}

const nowSec = (): number => performance.now() / 1000;

/** Điều phối timeline kỹ năng, prediction, interrupt, layer budget, audio và decal. */
export class SkillFxPlayer {
  private jobs: Scheduled[] = [];
  private casts = new Map<number, ActiveCast>();
  private uses = new Map<number, ActiveUse[]>();
  private prediction: PendingPrediction | null = null;
  private decals: ActiveDecal[] = [];

  constructor(private opts: SkillFxPlayerOptions) {}

  predict(skill: SkillDef, targetId: number | null, at = nowSec()): void {
    this.cancelPrediction(at);
    const def = getSkillFx(skill.id);
    if (!def) return;
    const ctx = this.context(skill.id, skill.sectId, this.opts.selfId, targetId, 'windup', at, 0.1);
    const handles = this.layers(def, 'windup', ctx);
    const self = this.opts.viewOf(this.opts.selfId);
    if (self instanceof Avatar) self.model.pushExpression('focus', PREDICTION_TIMEOUT);
    this.prediction = { skill, targetId, pressedAt: at, useAt: null, rejectedAt: null, handles };
  }

  rejectPrediction(at = nowSec()): void {
    if (!this.prediction) return;
    this.prediction.rejectedAt = at;
  }

  onCast(ev: CastEvent, at = nowSec()): void {
    const sk = getSkill(ev.sk);
    const def = getSkillFx(ev.sk);
    if (!sk || !def) return;
    this.stopCast(ev.s, 0.1);
    const ctx = this.context(ev.sk, sk.sectId, ev.s, null, 'windup', at, sk.castTime, { x: ev.x, z: ev.z });
    const handles = this.layers(def, 'windup', ctx);
    const rel = this.relation(ev.s, null);
    const voice = this.voice(def.phases.windup?.sound, rel, ev.s, at);
    const view = this.opts.viewOf(ev.s);
    if (view instanceof Avatar) view.model.pushExpression('focus', sk.castTime + 0.2);
    const decal = this.createDecal(def, sk, ev.s, { x: ev.x, z: ev.z }, at, at + sk.castTime);
    this.casts.set(ev.s, { skillId: ev.sk, startedAt: at, handles, voice, decal });
  }

  onUse(ev: UseEvent, at = nowSec()): Timeline | null {
    const sk = getSkill(ev.sk);
    const def = this.resolveDef(ev);
    if (!def) return null;
    const cast = this.casts.get(ev.s);
    const predicted = ev.s === this.opts.selfId && this.prediction?.skill.id === ev.sk ? this.prediction : null;
    if (predicted) predicted.useAt = at;
    if (cast) this.stopCast(ev.s, 0.08, true);

    const from = this.opts.viewOf(ev.s)?.root.position;
    const to = ev.d === null ? from : this.opts.viewOf(ev.d)?.root.position;
    const distance = from && to ? from.distanceTo(to) : 0;
    const timeline = planTimeline({
      def,
      castTime: sk?.castTime ?? 0,
      cast: !!cast,
      castAt: cast?.startedAt ?? null,
      predictedAt: predicted?.pressedAt ?? null,
      useAt: at,
      hitAt: null,
      distance,
    });
    // Remote/non-predicted instant skills still need their 80–150 ms windup layer.
    if (!cast && !predicted && timeline.windup) {
      const windupDur = timeline.windup[1] - timeline.windup[0];
      const ctx = this.context(def.id, sk?.sectId ?? null, ev.s, ev.d, 'windup', at, windupDur);
      this.layers(def, 'windup', ctx);
      this.voice(def.phases.windup?.sound, this.relation(ev.s, ev.d), ev.s, at);
    }
    // Cast decal đã tồn tại từ lúc bắt đầu vận công; skill tức thời mới tạo decal tại use.
    if (sk && !cast) this.createDecal(def, sk, ev.s, to ? { x: to.x, z: to.z } : { x: 0, z: 0 }, timeline.release[0], timeline.impact);
    this.schedulePhase(def, 'release', ev.s, ev.d, timeline.release[0], timeline.release[1] - timeline.release[0], sk);
    if (timeline.travel) this.schedulePhase(def, 'travel', ev.s, ev.d, timeline.travel[0], timeline.travel[1] - timeline.travel[0], sk);
    // Impact được neo vào event `hit` thật; không schedule trước để tránh trùng variant.
    if (def.phases.linger) this.schedulePhase(def, 'linger', ev.s, ev.d, timeline.impact, timeline.lingerEnd - timeline.impact, sk);

    const queue = this.uses.get(ev.s) ?? [];
    queue.push({ skillId: ev.sk, targetId: ev.d, def, skill: sk, expiresAt: timeline.lingerEnd + 0.5 });
    this.uses.set(ev.s, queue);
    const view = this.opts.viewOf(ev.s);
    view?.playAttack();
    if (view instanceof Avatar) {
      view.model.clearExpression('focus');
      if (sk?.slot === 5) view.model.pushExpression('shout', 0.45);
      view.model.flashGlow();
    }
    return timeline;
  }

  onInterrupt(sourceId: number, at = nowSec()): void {
    const active = this.casts.get(sourceId);
    if (active) {
      const view = this.opts.viewOf(sourceId);
      const sk = getSkill(active.skillId);
      const def = getSkillFx(active.skillId);
      stopHandles(active.handles, 0.2);
      active.voice?.stop(0.15);
      if (view instanceof Avatar) view.model.clearExpression('focus');
      if (def && sk) {
        const ctx = this.context(sk.id, sk.sectId, sourceId, null, 'impact', at, 0.2);
        buildFx(this.opts.fx, ctx, { builder: 'fizzle', particles: 12, color: 'sect' }, this.scale(this.relation(sourceId, null)));
      }
      this.casts.delete(sourceId);
    }
  }

  /** Phát impact variant cùng thời điểm Game hiện damage text/HitFeedback. */
  onHit(ev: HitEvent, at = nowSec()): void {
    if (ev.p) return;
    const queue = this.uses.get(ev.s) ?? [];
    const use = queue.find((x) => x.targetId === null || x.targetId === ev.d) ?? queue[0];
    const id = use?.skillId ?? (ev.s >= 1_000_000 ? 'mon_melee' : '');
    const def = use?.def ?? (id ? getSkillFx(id) : undefined);
    if (!def) return;
    const kind = impactKind(ev.h, !!ev.c);
    const base = resolvePhase(def, 'impact', 1, null);
    const rawLayers = def.impactVariants?.[kind] ?? base;
    const layers = kind === 'crit'
      ? rawLayers.map((layer) => ({
          ...layer,
          particles: layer.particles * CRIT_SCALE,
          params: {
            ...layer.params,
            size: (typeof layer.params?.size === 'number' ? layer.params.size : 1) * CRIT_SCALE,
          },
        }))
      : rawLayers;
    const sk = use?.skill ?? getSkill(id);
    const ctx = this.context(id, sk?.sectId ?? null, ev.s, ev.d, 'impact', at, 0.25, undefined, kind);
    this.buildLayers(layers, ctx, this.relation(ev.s, ev.d));
    // Game.showHit sở hữu âm hit/crit để floating text, HitFeedback và âm dùng cùng một mốc.
    // Mỗi direct hit tạo một impact. Chỉ rút use khỏi FIFO khi đã qua cửa sổ hit ngắn;
    // multi-hit cùng tick vẫn dùng definition hiện tại.
    if (queue.length > 1 && use === queue[0]) queue.shift();
  }

  update(at = nowSec()): void {
    const order: Record<FxPhase, number> = { windup: 0, release: 1, travel: 2, impact: 3, linger: 4 };
    const due = this.jobs.filter((job) => job.at <= at).sort((a, b) => a.at - b.at || order[a.phase] - order[b.phase]);
    this.jobs = this.jobs.filter((job) => job.at > at);
    for (const job of due) job.run();
    if (this.prediction) {
      const state = predictionOutcome(this.prediction.pressedAt, this.prediction.useAt, this.prediction.rejectedAt, at);
      if (state === 'confirmed') this.prediction = null;
      else if (state === 'cancel') this.cancelPrediction(at);
    }
    for (const [source, uses] of this.uses) {
      const alive = uses.filter((use) => use.expiresAt > at);
      if (alive.length) this.uses.set(source, alive);
      else this.uses.delete(source);
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.handle.update(at * 1000);
      if (d.removeAt !== null && at >= d.removeAt) {
        d.handle.dispose();
        this.decals.splice(i, 1);
      } else if (d.removeAt === null && at >= d.stopAt) {
        d.handle.stop(0.2);
        d.removeAt = at + 0.25;
      }
    }
  }

  dispose(): void {
    this.cancelPrediction(nowSec());
    for (const source of [...this.casts.keys()]) this.stopCast(source, 0);
    for (const d of this.decals) d.handle.dispose();
    this.decals = [];
    this.jobs = [];
    this.uses.clear();
  }

  private resolveDef(ev: UseEvent): SkillFxDef | undefined {
    if (ev.sk === 'mon_special') {
      const view = this.opts.viewOf(ev.s);
      if (view instanceof MonsterView) return getSkillFx(`mon:${view.def.id}:special`) ?? getSkillFx('mon_special');
    }
    return getSkillFx(ev.sk);
  }

  private schedulePhase(def: SkillFxDef, phase: FxPhase, sourceId: number, targetId: number | null, at: number, duration: number, sk?: SkillDef): void {
    if (!def.phases[phase]) return;
    this.jobs.push({
      at,
      phase,
      run: () => {
        const ctx = this.context(def.id, sk?.sectId ?? null, sourceId, targetId, phase, at, duration);
        this.layers(def, phase, ctx);
        this.voice(def.phases[phase]?.sound, this.relation(sourceId, targetId), sourceId, at);
      },
    });
  }

  private layers(def: SkillFxDef, phase: FxPhase, ctx: FxCtx): FxHandle[] {
    return this.buildLayers(resolvePhase(def, phase, 1, null), ctx, this.relation(ctx.sourceId, ctx.targetId));
  }

  private buildLayers(layers: readonly FxLayer[], ctx: FxCtx, rel: FxRelation): FxHandle[] {
    const setting = this.opts.othersFx();
    if (setting === 'minimal' && rel === 'other') layers = layers.filter((_, i) => i === 0);
    const scale = this.scale(rel);
    const allocations = allocateFx(
      layers.map((layer, id) => ({
        id,
        rel,
        dist: this.distanceFromSelf(ctx.sourceId),
        particles: layer.particles * scale.particles,
        wantsLight: !!layer.light,
      })),
      this.opts.quality(),
    );
    let particlesLeft = Math.max(0, FX_BUDGET[this.opts.quality()].total - this.opts.fx.particles);
    return layers.flatMap((layer, id) => {
      const allocation = allocations.get(id);
      if (!allocation || (allocation.particles <= 0 && layer.particles > 0)) return [];
      const granted = Math.min(allocation.particles, particlesLeft);
      particlesLeft -= granted;
      if (granted <= 0 && layer.particles > 0) return [];
      const particleMul = layer.particles > 0 ? granted / layer.particles : 1;
      return [buildFx(this.opts.fx, ctx, layer, { ...scale, particles: particleMul, light: allocation.light })];
    });
  }

  private scale(rel: FxRelation) {
    const alpha = fxAlpha(rel, this.opts.othersFx(), false);
    return fxScale(levelTier(1), this.opts.quality(), alpha);
  }

  private context(
    skillId: string,
    sectId: string | null,
    sourceId: number,
    targetId: number | null,
    phase: FxPhase,
    startedAt: number,
    duration: number,
    fallback?: { x: number; z: number },
    impact?: ImpactKind,
  ): FxCtx {
    const source = () => {
      const p = this.opts.viewOf(sourceId)?.root.position;
      return p ? { x: p.x, y: p.y, z: p.z } : { x: fallback?.x ?? 0, y: 0, z: fallback?.z ?? 0 };
    };
    const target = () => {
      const p = targetId === null ? undefined : this.opts.viewOf(targetId)?.root.position;
      return p ? { x: p.x, y: p.y, z: p.z } : { x: fallback?.x ?? source().x, y: 0, z: fallback?.z ?? source().z };
    };
    const view = this.opts.viewOf(sourceId);
    const sk = getSkill(skillId);
    return {
      sourceId,
      targetId,
      skillId,
      sectId,
      source,
      target,
      phase,
      startedAt,
      duration,
      color: sectId ? getSect(sectId)?.color ?? 0xffffff : 0xffffff,
      yaw: view?.root.rotation.y ?? 0,
      radius: sk?.radius ?? (view instanceof MonsterView ? view.def.special?.radius ?? 3 : 3),
      impact,
    };
  }

  private relation(sourceId: number, targetId: number | null): FxRelation {
    if (sourceId === this.opts.selfId) return 'self';
    if (targetId === this.opts.selfId) return 'targetsSelf';
    if (this.opts.partyHas(sourceId)) return 'party';
    return 'other';
  }

  private voice(id: string | undefined, rel: FxRelation, sourceId: number, at: number): VoiceHandle | null {
    if (!id) return null;
    const source = this.opts.viewOf(sourceId)?.root.position;
    const self = this.opts.viewOf(this.opts.selfId)?.root.position;
    const dist = source && self ? source.distanceTo(self) : 0;
    const vol = skillVolume(dist, rel);
    const pan = source && self ? Math.max(-1, Math.min(1, (source.x - self.x) / 25)) : 0;
    return audio.cue(id, {
      vol,
      pan,
      priority: VOICE_PRIORITY[rel],
      when: { relative: Math.max(0, at - nowSec()) },
    });
  }

  private createDecal(
    def: SkillFxDef,
    sk: SkillDef,
    sourceId: number,
    center: { x: number; z: number },
    start: number,
    impact: number,
  ): ActiveDecal | null {
    if (!def.decal || !sk.radius) return null;
    let shape: DecalShape;
    if (def.decal.shape === 'cone') shape = { kind: 'cone', r: sk.radius, angle: def.decal.angle ?? Math.PI / 3 };
    else if (def.decal.shape === 'line') shape = { kind: 'line', len: sk.radius * 2, width: def.decal.width ?? 2 };
    else shape = { kind: 'circle', r: sk.radius };
    const rel = this.relation(sourceId, null);
    const hostile = rel === 'targetsSelf' || rel === 'other';
    const handle = createGroundDecal(
      this.opts.scene,
      this.opts.hf,
      shape,
      center,
      this.opts.viewOf(sourceId)?.root.rotation.y ?? 0,
      hostile ? 0xff5a2a : getSect(sk.sectId)?.color ?? 0xffffff,
      start * 1000,
      impact * 1000,
    );
    const active = { handle, stopAt: impact + 0.7, removeAt: null };
    this.decals.push(active);
    return active;
  }

  private stopCast(sourceId: number, fade: number, completed = false): void {
    const active = this.casts.get(sourceId);
    if (!active) return;
    stopHandles(active.handles, fade);
    active.voice?.stop(fade);
    if (!completed && active.decal) {
      active.decal.handle.stop(Math.max(0.1, fade));
      active.decal.removeAt = nowSec() + Math.max(0.15, fade + 0.05);
    }
    const view = this.opts.viewOf(sourceId);
    if (view instanceof Avatar) view.model.clearExpression('focus');
    this.casts.delete(sourceId);
  }

  private distanceFromSelf(sourceId: number): number {
    const source = this.opts.viewOf(sourceId)?.root.position;
    const self = this.opts.viewOf(this.opts.selfId)?.root.position;
    return source && self ? source.distanceTo(self) : 0;
  }

  private cancelPrediction(_at: number): void {
    if (!this.prediction) return;
    stopHandles(this.prediction.handles, PREDICTION_CANCEL_BLEND);
    const self = this.opts.viewOf(this.opts.selfId);
    if (self instanceof Avatar) self.model.clearExpression('focus');
    this.prediction = null;
  }
}
