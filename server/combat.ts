import { OPENING } from '../shared/field';
import { mountControl, type MountSystem } from './mount';
import type { BossSystem } from './boss';
import { DEBUFF_TYPES } from '../shared/combat';
import type { SkillSystem } from './skillSystem';
import { getSummon } from '../shared/data/summons';
import { Summon, type SummonManager } from './summons';
import { SectResourceSystem } from './sectResource';
import { DeployableManager } from './deployables';
import { SIM_HZ } from '../shared/constants';
import { PERFECT_TICKS } from '../shared/movement';
import { sightDistance } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { wolfCover } from '../shared/world/rockLayout';
import {
  GLOBAL_COOLDOWN,
  rollDamage,
  rollHeal,
  type DamageRoll,
  type EffectDef,
  type StatusType,
} from '../shared/combat';
import { edge, hitElement, matchup, type ElementId } from '../shared/elements';
import { basicAttack, getSkill, type SkillDef } from '../shared/data/skills';
import { pvpPower } from '../shared/pvp';
import type { CombatEvent } from '../shared/protocol';
import { inTelegraph, isDash, isHealZone, telegraphWindup, type TelegraphDef } from '../shared/telegraph';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import {
  dist3,
  effectiveSide,
  hasStatus,
  inSafeZone,
  isBehind,
  isFriendly,
  isHostile,
  secToTicks,
  statPct,
  type Status,
  type Unit,
  type Vec3,
} from './units';

/** Phần thế giới mà hệ thống chiến đấu cần biết. */
export interface CombatWorld {
  readonly mounts?: Pick<MountSystem,'forceDismount'>;
  readonly skills?: SkillSystem;
  readonly summons: SummonManager;
  readonly tick: number;
  readonly bosses?: Pick<BossSystem, 'damage' | 'heal'>;
  readonly path?: Pick<import('./path').PathSystem, 'onHit' | 'onHurt'>;
  getUnit(id: number): Unit | undefined;
  unitsNear(p: Vec3, radius: number): Iterable<Unit>;
  onKill(killer: Unit | null, victim: Unit): void;
  notice(p: PlayerSession, text: string): void;
}

export interface QueuedEvent {
  audience?:Set<number>;
  trialOwner?: number;
  ev: CombatEvent;
  x: number;
  z: number;
}

const MAX_AOE_TARGETS = 10;
const REGEN_INTERVAL = SIM_HZ; // 1 giây
const OUT_OF_COMBAT_TICKS = 6 * SIM_HZ;

const isMonster = (u: Unit): u is Monster => u.kind === 'monster' && u.ownerId === undefined;
const isPlayer = (u: Unit): u is PlayerSession => u.kind === 'player';

/**
 * Toàn bộ logic chiến đấu phía server: dùng kỹ năng, vận công, đánh thường tự lặp,
 * sát thương, hồi máu, trạng thái (dot, hot, khiên, choáng, trói, chậm, buff, tàng hình),
 * chết và hồi máu ngoài giao tranh. Mọi kết quả phát ra dưới dạng sự kiện cho client vẽ.
 */
export class CombatSystem {
  readonly resources = new SectResourceSystem();
  readonly deployables = new DeployableManager();

  private cost(sk: SkillDef): number {
    return sk.effects.reduce((sum, e) => e.type === 'resource_cost' ? sum + e.amount : sum, 0);
  }

  updateZones(): void {
    this.deployables.update(this.tick, (pos, radius) => this.world.unitsNear(pos, radius), (owner, dst, effect, skill) => {
      this.applyEffect(owner, dst, effect, skill, false);
    });
  }
  events: QueuedEvent[] = [];

  constructor(
    private world: CombatWorld,
    private rng: () => number = Math.random,
  ) {}

  private get tick(): number {
    return this.world.tick;
  }

  emit(ev: CombatEvent, at: Vec3): void {
    const src='s' in ev && ev.s !== null ? this.world.getUnit(ev.s) : undefined;
    const dst='d' in ev && ev.d !== null ? this.world.getUnit(ev.d) : undefined;
    const trialOwner=src?.trialOwner ?? dst?.trialOwner;
    const audience=(src?.expedition ?? dst?.expedition)?.members;
    this.events.push({ ev, x: at.x, z: at.z, ...(trialOwner ? {trialOwner} : {}), ...(audience ? {audience} : {}) });
  }

  drainEvents(): QueuedEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ======================= Lệnh của người chơi =======================

  /** Trả về lý do thất bại để báo cho người chơi, hoặc null nếu hợp lệ. */
  useSkill(p: PlayerSession, skillId: string, targetId: number | null): string | null {
    const sk = getSkill(skillId);
    if (!sk || sk.sectId !== p.sect.id) return 'Kỹ năng không hợp lệ.';
    if (sk.daoId && sk.daoId !== p.record.dao) return 'Kỹ năng không thuộc Đạo đang chọn.';
    if (sk.slot === 0) return this.setAuto(p, targetId);
    if (!p.alive) return 'Bạn đã trọng thương, không thể ra chiêu.';
    if (p.level < sk.unlockLevel) return `${sk.name} cần đạt cấp ${sk.unlockLevel}.`;
    if (hasStatus(p, 'stun')) return 'Đang bị choáng.';
    if (hasStatus(p, 'silence') || hasStatus(p, 'confuse')) return 'Đang bị khóa kỹ năng.';
    if (hasStatus(p, 'bind') && sk.effects.some(e => e.type === 'dash')) return 'Không thể dùng kỹ năng di chuyển.';
    const cost = sk.effects.find(e => e.type === 'sacrifice');
    if (cost?.type === 'sacrifice' && p.hp <= Math.ceil(p.maxHp * cost.pct / 100)) return 'Không đủ sinh lực.';
    if (p.cast) return 'Đang vận công.';
    if (this.tick < p.gcdUntil) return 'Chưa hồi chiêu.';
    if ((p.cooldowns.get(sk.id) ?? 0) > this.tick) return `${sk.name} chưa hồi chiêu.`;
    if (p.mp < sk.mpCost) return 'Không đủ linh lực.';

    const target = this.resolveTarget(p, sk, targetId);
    if (typeof target === 'string') return target;
    if (target === p && sk.effects.some(e => e.type === 'guard')) return 'Cần chọn đồng minh để bảo vệ.';

    if ((p.record.sectRes ?? 0) < this.cost(sk)) return `Không đủ ${p.sect.resource.name}.`;
    if (sk.castTime > 0) {
      this.world.mounts?.forceDismount(p,'skill');
      const end = this.tick + secToTicks(sk.castTime);
      p.cast = { skillId: sk.id, targetId: target.id, start: this.tick, end, x: p.state.x, z: p.state.z };
      p.gcdUntil = this.tick + secToTicks(GLOBAL_COOLDOWN);
      const center = sk.target === 'enemy' || sk.target === 'enemy_area' || sk.target === 'ally' ? target.pos() : p.pos();
      this.emit({ k: 'cast', s: p.id, sk: sk.id, rank: p.record.skillLevels?.[sk.id] ?? 1, end, x: center.x, z: center.z }, p.pos());
      return null;
    }
    this.execute(p, sk, target);
    return null;
  }

  setAuto(p: PlayerSession, targetId: number | null): string | null {
    if (targetId === null) {
      p.auto = null;
      return null;
    }
    if (!p.alive) return 'Bạn đã trọng thương.';
    const t = this.world.getUnit(targetId);
    if (!t || !t.alive) return 'Mục tiêu không hợp lệ.';
    if (!isHostile(p, t)) return 'Không thể tấn công mục tiêu này.';
    p.auto = t.id;
    return null;
  }

  /** Mục tiêu chính của kỹ năng, hoặc lý do không dùng được. */
  private resolveTarget(p: PlayerSession, sk: SkillDef, targetId: number | null): Unit | string {
    switch (sk.target) {
      case 'enemy':
      case 'enemy_area': {
        const t = targetId === null ? undefined : this.world.getUnit(targetId);
        if (!t || !t.alive) return 'Cần chọn mục tiêu.';
        if (!isHostile(p, t)) return 'Không thể tấn công mục tiêu này.';
        if (!this.inRange(p, t, sk.range)) return 'Mục tiêu ở quá xa.';
        return t;
      }
      case 'ally': {
        const t = targetId === null ? undefined : this.world.getUnit(targetId);
        if (t && t.alive && isFriendly(p, t)) {
          if (!this.inRange(p, t, sk.range)) return 'Mục tiêu ở quá xa.';
          return t;
        }
        return p; // không chọn đồng minh thì dùng lên chính mình
      }
      default:
        return p;
    }
  }

  inRange(a: Unit, b: Unit, range: number): boolean {
    return dist3(a.pos(), b.pos()) <= range + a.bodyRadius + b.bodyRadius + 0.3;
  }

  /** Ra chiêu thật: trừ linh lực, đặt hồi chiêu, áp hiệu ứng lên các mục tiêu. */
  private execute(p: PlayerSession, sk: SkillDef, primary: Unit): void {
    sk = this.world.skills?.effective(p, sk) ?? sk;
    // Spend once on successful completion, never per target or on cancelled casts.
    if (!this.resources.trySpend(p, this.cost(sk))) {
      this.world.notice(p, `Không đủ ${p.sect.resource.name}.`);
      return;
    }
    p.mp -= sk.mpCost;
    // Nghịch mạch hao sinh lực nhưng không tự giết mình.
    if (sk.hpCost) p.hp = Math.max(1, p.hp - Math.ceil(p.maxHp * sk.hpCost / 100));
    this.world.mounts?.forceDismount(p,'skill');
    p.cooldowns.set(sk.id, this.tick + secToTicks(sk.cooldown));
    if (sk.slot !== 0) p.gcdUntil = Math.max(p.gcdUntil, this.tick + secToTicks(GLOBAL_COOLDOWN));
    p.lastCombatTick = this.tick;

    const opener = this.breakStealth(p, sk);
    this.emit({ k: 'use', s: p.id, sk: sk.id, rank: p.record.skillLevels?.[sk.id] ?? 1, d: primary === p ? null : primary.id }, p.pos());

    // Lướt/dịch chuyển trước, rồi mới tính sát thương ở vị trí mới.
    for (const e of sk.effects) if (e.type === 'dash') this.applyDash(p, e, primary);

    const effects: EffectDef[] = [];
    for (const raw of sk.effects) {
      const e = raw.type === 'resource_cost' ? raw.thenBonus : raw;
      if (!e) continue;
      if (e.type === 'resource_gen') this.resources.add(p, e.amount);
      else if (e.type === 'summon') {
        const def = getSummon(e.summonId);
        if (!def) continue;
        for (let i = 0; i < Math.min(e.count ?? 1, e.maxAlive); i++) {
          this.world.summons.spawn(p, def, e.durationSec, e.maxAlive, this.tick, sk.id);
        }
      }
      else if (e.type === 'deploy') this.deployables.place(p, primary.pos(), e, sk, this.tick);
      else effects.push(e);
    }
    const targets = this.collectTargets(p, sk, primary);
    const lifesteal = sk.effects.find((e) => e.type === 'lifesteal');
    let dealt = 0;
    for (const t of targets) {
      for (const e of effects) {
        if (e.type === 'dash' || e.type === 'lifesteal') continue;
        if (e.type === 'stealth') {
          this.addStatus(p, p, sk, 'stealth', e.duration, { name: 'Tàng hình' });
          this.dropThreatOn(p);
          continue;
        }
        dealt += this.applyEffect(p, t, e, sk, opener);
        if (!t.alive) break;
      }
    }
    const relic = p.record.journey?.relic;
    if (relic && sk.slot === 1 && dealt > 0 && isMonster(primary) && !primary.def.worldBoss) {
      if (relic === 'jade') {
        this.addStatus(p,p,{id:'jade_relic',damageType:sk.damageType},'shield',4,
          { amount:Math.ceil(p.maxHp*0.1), name:'Ngọc Hộ Thân' });
      } else if (relic === 'ember' && primary.alive) {
        this.strike(p,primary,0.55,sk.damageType);
      } else if (relic === 'storm') {
        let remaining = 3;
        for (const foe of this.world.unitsNear(primary,6)) {
          if (foe === primary || !foe.alive || !isMonster(foe) || foe.def.worldBoss || !isHostile(p,foe)) continue;
          this.strike(p,foe,0.8,sk.damageType);
          if (--remaining === 0) break;
        }
      }
      this.emit({ k:'relic', s:p.id, relic },p.pos());
    }
    if (lifesteal && lifesteal.type === 'lifesteal' && dealt > 0) {
      this.heal(p, p, Math.round((dealt * lifesteal.pct) / 100), false, false);
    }

    // Dùng kỹ năng tấn công lên địch thì tự bật đánh thường lên mục tiêu đó.
    if ((sk.target === 'enemy' || sk.target === 'enemy_area') && primary.alive && sk.slot !== 0) p.auto = primary.id;
  }

  private collectTargets(p: PlayerSession, sk: SkillDef, primary: Unit): Unit[] {
    const r = sk.radius ?? 0;
    switch (sk.target) {
      case 'enemy':
      case 'ally':
      case 'self':
        return [primary];
      case 'enemy_area':
      case 'self_area': {
        const center = sk.target === 'enemy_area' ? primary.pos() : p.pos();
        const list: Unit[] = [];
        for (const u of this.world.unitsNear(center, r + 2)) {
          if (list.length >= MAX_AOE_TARGETS) break;
          if (u.alive && isHostile(p, u) && dist3(center, u.pos()) <= r + u.bodyRadius) list.push(u);
        }
        // Mục tiêu chính luôn trúng.
        if (sk.target === 'enemy_area' && !list.includes(primary)) list.unshift(primary);
        return list;
      }
      case 'ally_area': {
        const list: Unit[] = [p];
        for (const u of this.world.unitsNear(p.pos(), r + 2)) {
          if (list.length >= MAX_AOE_TARGETS) break;
          if (u === p || !isPlayer(u) || !isFriendly(p, u) || dist3(p.pos(), u.pos()) > r) continue;
          if (u.alive || (p.party !== null && p.party === u.party && sk.effects.some(e =>
            e.type === 'revive' && this.tick - u.diedTick <= secToTicks(e.windowSec)))) list.push(u);
        }
        return list;
      }
    }
  }

  /** Dùng chiêu khi đang tàng hình: thoát tàng hình, đòn này được cộng bạo kích. */
  private breakStealth(p: PlayerSession, sk: SkillDef): boolean {
    if (sk.effects.some((e) => e.type === 'stealth')) return false;
    if (!hasStatus(p, 'stealth')) return false;
    this.removeStatuses(p, (s) => s.type === 'stealth');
    return true;
  }

  private applyDash(p: PlayerSession, e: Extract<EffectDef, { type: 'dash' }>, target: Unit): void {
    const pp = p.pos();
    const tp = target.pos();
    switch (e.mode) {
      case 'forward':
        p.dash(Math.sin(p.yaw()), Math.cos(p.yaw()), e.distance ?? 8);
        break;
      case 'backward':
        p.dash(-Math.sin(p.yaw()), -Math.cos(p.yaw()), e.distance ?? 8);
        break;
      case 'to_target': {
        const dx = pp.x - tp.x;
        const dz = pp.z - tp.z;
        const len = Math.hypot(dx, dz) || 1;
        const stop = target.bodyRadius + 1.2;
        p.sweepTo(tp.x + (dx / len) * stop, tp.z + (dz / len) * stop);
        break;
      }
      case 'behind_target': {
        const back = target.bodyRadius + 1;
        p.sweepTo(tp.x - Math.sin(target.yaw()) * back, tp.z - Math.cos(target.yaw()) * back);
        // Quay mặt về phía mục tiêu.
        p.state = { ...p.state, yaw: Math.atan2(tp.x - p.state.x, tp.z - p.state.z) };
        break;
      }
    }
  }

  /** Áp một hiệu ứng; trả về lượng sát thương đã gây (để tính hút máu). */
  private applyEffect(src: Unit, dst: Unit, e: EffectDef, sk: SkillDef, opener: boolean): number {
    switch (e.type) {
      case 'mana':
        if (isPlayer(dst)) dst.mp = Math.min(dst.maxMp, dst.mp + Math.round(dst.maxMp * e.pct / 100));
        return 0;
      case 'sacrifice':
        dst.hp = Math.max(1, dst.hp - Math.ceil(dst.maxHp * e.pct / 100));
        return 0;
      case 'revive':
        if (isPlayer(dst) && !dst.alive) {
          dst.alive = true;
          if (dst.record.activePet) dst.refreshStats(false);
          dst.hp = Math.max(1, Math.round(dst.maxHp * e.pct / 100));
          dst.inputs.length = 0;
          dst.lastCombatTick = this.tick;
        }
        return 0;
      case 'guard':
      case 'mark':
        this.addStatus(src, dst, sk, e.type, e.duration, { pct: e.pct, name: sk.name });
        return 0;
      case 'damage': {
        let total = 0;
        const bonusCrit = (sk.backstabCrit && (opener || isBehind(src, dst)) ? sk.backstabCrit : 0) + (sk.crit ?? 0);
        for (let i = 0; i < (e.hits ?? 1) && dst.alive; i++) {
          total += this.strike(src, dst, e.coef, sk.damageType, bonusCrit, hitElement(sk, src.element, i));
        }
        if (total > 0 && dst.alive && isMonster(dst) && isPlayer(src) && src.level >= 10 && !dst.def.worldBoss) {
          const mark = dst.marks.get(src.id);
          if (sk.id === 'lt_phi_kiem') dst.marks.set(src.id, { stage: 1, end: this.tick + secToTicks(6) });
          else if (mark && mark.end > this.tick) {
            if (sk.id === 'lt_luu_van' && mark.stage === 1) mark.stage = 2;
            if (sk.id === 'lt_kiem_khi' && mark.stage === 2) {
              dst.marks.delete(src.id);
              total += this.strike(src, dst, 1.5, sk.damageType, 0, hitElement(sk, src.element));
              this.emit({ k: 'swordBurst', s: src.id, d: dst.id }, dst.pos());
            }
          }
        }
        return total;
      }
      case 'heal': {
        const r = rollHeal(src.stats.magicAtk, e.coef, src.stats.critChance, this.rng);
        this.heal(src, dst, r.amount, r.crit, false);
        return 0;
      }
      case 'dot': {
        const per = this.rollPeriodic(src, dst, e.coef, sk);
        this.addStatus(src, dst, sk, 'dot', e.duration, { amount: per, interval: e.interval ?? 1, name: sk.name, el: hitElement(sk, src.element) });
        this.provoke(src, dst, 1);
        return 0;
      }
      case 'hot': {
        const per = Math.max(1, Math.round(src.stats.magicAtk * e.coef));
        this.addStatus(src, dst, sk, 'hot', e.duration, { amount: per, interval: e.interval ?? 1, name: sk.name });
        return 0;
      }
      case 'shield':
        this.addStatus(src, dst, sk, 'shield', e.duration, { amount: Math.round((dst.maxHp * e.pctMaxHp) / 100), name: sk.name });
        return 0;
      case 'bind':
      case 'confuse':
      case 'silence':
      case 'stun':
      case 'root':
        this.expose(src, dst);
        if (isMonster(dst) && dst.def.boss) return 0; // boss miễn khống chế
        this.addStatus(src, dst, sk, e.type, e.duration, { name: sk.name });
        if (isPlayer(dst) && e.type !== 'bind') this.interrupt(dst, e.type === 'stun' ? 'Bị choáng, vận công thất bại.' : 'Vận công bị cắt ngang.');
        return 0;
      case 'slow':
        this.expose(src, dst);
        this.addStatus(src, dst, sk, 'slow', e.duration, { pct: e.pct, name: sk.name });
        return 0;
      case 'buff':
        this.addStatus(src, dst, sk, 'buff', e.duration, { pct: e.pct, stat: e.stat, name: e.name });
        return 0;
      case 'taunt':
        if (isMonster(dst)) dst.taunt(src.id);
        return 0;
      case 'cleanse':
        this.removeStatuses(dst, (s) => DEBUFF_TYPES.has(s.type));
        return 0;
      default:
        return 0;
    }
  }

  // ======================= Sát thương / hồi máu =======================

  private damageMultiplier(src: Unit, dst: Unit, el: ElementId | null, pvp: boolean): number {
    const a = effectiveSide(src);
    const b = effectiveSide(dst);
    const sects = pvp && isPlayer(a) && isPlayer(b) ? pvpPower(a.sect.id, a.level) / pvpPower(b.sect.id, b.level) : 1;
    return sects * matchup(el, dst.element, pvp) * Math.max(0.1, (1 + statPct(src, 'damageDealt') / 100) * (1 + statPct(dst, 'damageTaken') / 100));
  }

  /** Một đòn trực tiếp: tính trúng/trượt, bạo kích, rồi trừ máu. */
  strike(src: Unit, dst: Unit, coef: number, type: 'physical' | 'magic', bonusCrit = 0, el: ElementId | null = src.element ?? null): number {
    const pvp = effectiveSide(src).kind === 'player' && effectiveSide(dst).kind === 'player';
    if (isMonster(dst) && dst.def.id === 'thach_khoi' && !hasStatus(dst, 'stun') && !isBehind(src, dst)) coef *= 0.45;
    const roll = rollDamage(src.stats, dst.stats, { coef, type, pvp, bonusCrit, multiplier: this.damageMultiplier(src, dst, el, pvp) }, this.rng);
    return this.applyDamage(src, dst, { ...roll, el }, false);
  }

  private rollPeriodic(src: Unit, dst: Unit, coef: number, sk: SkillDef): number {
    const pvp = effectiveSide(src).kind === 'player' && effectiveSide(dst).kind === 'player';
    return rollDamage(src.stats, dst.stats, { coef, type: sk.damageType, pvp, periodic: true, multiplier: this.damageMultiplier(src, dst, hitElement(sk, src.element), pvp) }, this.rng)
      .amount;
  }

  /** Trừ máu sau khiên; xử lý thù hận và cái chết. Trả về lượng máu thật bị trừ. */
  applyDamage(src: Unit | null, dst: Unit, roll: DamageRoll & { el?: ElementId | null }, periodic: boolean, redirected = false): number {
    if (!dst.alive) return 0;
    if ((src?.owner || dst.owner || dst.trialOwner || src?.trialOwner || src?.expedition || dst.expedition) && (!src?.alive || !isHostile(src, dst))) return 0;
    if (dst.expedition?.locked) return 0;
    if (src?.owner) src.owner.lastCombatTick = this.tick;
    const sid = src?.id ?? 0;
    if (src) src.lastCombatTick = this.tick;
    dst.lastCombatTick = this.tick;
    if (isMonster(dst) && dst.evading) {
      this.emit({ k: 'hit', s: sid, d: dst.id, a: 0, h: 'immune' }, dst.pos());
      return 0;
    }
    if (roll.miss) {
      this.emit({ k: 'hit', s: sid, d: dst.id, a: 0, h: 'miss' }, dst.pos());
      if (src) this.provoke(src, dst, 1);
      return 0;
    }
    let amount = roll.amount;
    if (src && !periodic && !redirected && amount > 0) {
      const mark = dst.statuses.find(s => s.type === 'mark' && s.sourceId === src.id);
      if (mark) {
        amount = Math.round(amount * (1 + mark.pct / 100));
        this.removeStatuses(dst, s => s === mark);
      }
    }
    const guard = !redirected && dst.statuses.find(s => s.type === 'guard');
    if (guard) {
      const protector = this.world.getUnit(guard.sourceId);
      if (protector?.alive && protector !== dst && isFriendly(protector, dst) &&
          (!src || isHostile(src, protector)) && dist3(protector.pos(), dst.pos()) <= 18) {
        const share = Math.floor(amount * guard.pct / 100);
        amount -= share;
        if (share) this.applyDamage(src, protector, { ...roll, amount: share }, periodic, true);
      }
    }
    for (const sh of dst.statuses) {
      if (sh.type !== 'shield' || amount <= 0) continue;
      const absorbed = Math.min(sh.amount, amount);
      sh.amount -= absorbed;
      amount -= absorbed;
    }
    this.removeStatuses(dst, (s) => s.type === 'shield' && s.amount <= 0);
    if (hasStatus(dst, 'stealth') && !periodic) this.removeStatuses(dst, (s) => s.type === 'stealth');
    if (amount <= 0) {
      this.emit({ k: 'hit', s: sid, d: dst.id, a: roll.amount, h: 'absorb' }, dst.pos());
      if (src) this.provoke(src, dst, roll.amount);
      return 0;
    }
    const dealt = Math.min(amount, dst.hp);
    if (src && dealt > 0) dst.expedition?.credit(effectiveSide(src).id);
    if (dealt > 0 && isPlayer(dst)) this.world.mounts?.forceDismount(dst,'damage');
    dst.hp -= amount;
    if (src && dealt > 0 && !periodic && dst.hp > 0 && isMonster(dst) && dst.elite
        && effectiveSide(src).kind === 'player' && this.tick >= dst.breakReady) {
      dst.guard += (dst.pendingSpecial ? 50 : 25) + this.exploit(src, dst);
      if (dst.guard >= 100) this.breakGuard(src, dst);
    }
    this.world.bosses?.damage(src, dst, dealt);
    if (src && src !== dst && dealt > 0) {
      if (isPlayer(src) && !periodic) this.world.path?.onHit(src);
      if (isPlayer(dst)) this.world.path?.onHurt(dst, dealt);
    }
    const x = edge(roll.el, dst.element);
    this.emit(
      { k: 'hit', s: sid, d: dst.id, a: amount, h: 'dmg', ...(roll.el ? { el: roll.el } : {}), ...(x ? { x } : {}), ...(roll.crit ? { c: 1 as const } : {}), ...(periodic ? { p: 1 as const } : {}) },
      dst.pos(),
    );
    if (src) {
      this.provoke(src, dst, amount);
      dst.lastAttacker = { id: src.id, tick: this.tick };
    }
    if (dst.hp <= 0) this.kill(src, dst);
    return dealt;
  }

  /** Thanh phá thế đầy: hủy chiêu đang vận và choáng 2 giây. */
  breakGuard(src: Unit, m: Monster): void {
    m.guard = 0;
    m.opening = null;
    m.breakReady = this.tick + secToTicks(7);
    this.cancelMonsterSpecial(m);
    m.charge = null;
    this.addStatus(src, m, { id: 'guard_break', damageType: 'physical' }, 'stun', 2, { name: 'Phá thế' });
  }

  /** Chiêu khống chế lên tinh anh mở sơ hở, kể cả khi thủ lĩnh miễn khống chế. Mỗi lần mở phải cách nhau. */
  private expose(src: Unit, dst: Unit): void {
    const by = effectiveSide(src);
    if (!isMonster(dst) || !dst.elite || by.kind !== 'player' || !dst.alive || this.tick < Math.max(dst.openReady, dst.breakReady)) return;
    dst.opening = { by: by.id, until: this.tick + secToTicks(OPENING.seconds), allies: OPENING.allyHits, own: true };
    dst.openReady = this.tick + secToTicks(OPENING.cooldown);
    this.emit({ k: 'open', s: by.id, d: dst.id }, dst.pos());
  }

  /** Phần phá thế cộng thêm khi đánh vào sơ hở: đồng đội tối đa hai đòn, người mở một đòn nhỏ. */
  private exploit(src: Unit, m: Monster): number {
    const o = m.opening;
    if (!o || o.until <= this.tick) return 0;
    if (effectiveSide(src).id === o.by) {
      if (!o.own) return 0;
      o.own = false;
      return OPENING.self;
    }
    if (o.allies <= 0) return 0;
    o.allies--;
    return OPENING.ally;
  }

  heal(src: Unit, dst: Unit, amount: number, crit: boolean, periodic: boolean): void {
    if (!dst.alive) return;
    const real = Math.min(amount, dst.maxHp - dst.hp);
    dst.hp += real;
    this.world.bosses?.heal(src, dst, real);
    this.emit({ k: 'hit', s: src.id, d: dst.id, a: amount, h: 'heal', ...(crit ? { c: 1 as const } : {}), ...(periodic ? { p: 1 as const } : {}) }, dst.pos());
    // Hồi máu cho người đang đánh quái thì quái cũng ghét người hồi máu.
    if (dst.lastCombatTick > this.tick - OUT_OF_COMBAT_TICKS && src.kind === 'player') {
      src.lastCombatTick = this.tick;
      for (const u of this.world.unitsNear(dst.pos(), 30)) {
        if (isMonster(u) && u.threat.has(dst.id)) u.addThreat(src.id, real * 0.5);
      }
    }
  }

  /** Đánh quái thì quái ghét người đánh. */
  private provoke(src: Unit, dst: Unit, amount: number): void {
    if (isMonster(dst) && effectiveSide(src).kind === 'player') {
      dst.addThreat(src.id, amount);
      if (src instanceof Summon && src.def.id === 'phan_than') dst.taunt(src.id);
    }
  }

  private dropThreatOn(p: Unit): void {
    for (const u of this.world.unitsNear(p.pos(), 80)) if (isMonster(u)) u.threat.delete(p.id);
  }

  kill(killer: Unit | null, victim: Unit): void {
    victim.alive = false;
    victim.hp = 0;
    victim.statuses = [];
    if (isPlayer(victim)) {
      this.world.mounts?.forceDismount(victim,'death');
      if (victim.record.activePet) victim.refreshStats(false);
      victim.cast = null;
      victim.auto = null;
      victim.diedTick = this.tick;
      this.dropThreatOn(victim);
    }
    this.emit({ k: 'die', d: victim.id, s: killer?.id ?? null }, victim.pos());
    // Ai đang đánh thường mục tiêu này thì dừng.
    for (const u of this.world.unitsNear(victim.pos(), 60)) {
      if (isPlayer(u) && u.auto === victim.id) u.auto = null;
    }
    this.world.onKill(killer, victim);
  }

  // ======================= Trạng thái =======================

  addStatus(
    src: Unit,
    dst: Unit,
    sk: Pick<SkillDef, 'id' | 'damageType'>,
    type: StatusType,
    duration: number,
    o: { amount?: number; interval?: number; pct?: number; stat?: Status['stat']; name: string; el?: ElementId | null },
  ): void {
    if (isPlayer(dst) && mountControl(type)) this.world.mounts?.forceDismount(dst,'control');
    const key = `${sk.id}:${type}`;
    const interval = secToTicks(o.interval ?? 1);
    const st: Status = {
      key,
      type,
      name: o.name,
      sourceId: src.id,
      endTick: this.tick + secToTicks(duration),
      interval,
      nextTick: this.tick + interval,
      amount: o.amount ?? 0,
      pct: o.pct ?? 0,
      stat: o.stat,
      damageType: sk.damageType,
      el: o.el,
    };
    // Dùng lại cùng kỹ năng thì làm mới hiệu ứng thay vì chồng lên.
    const i = dst.statuses.findIndex((s) => s.key === key && s.sourceId === src.id);
    if (i >= 0) dst.statuses[i] = st;
    else dst.statuses.push(st);
  }

  removeStatuses(u: Unit, pred: (s: Status) => boolean): void {
    if (u.statuses.some(pred)) u.statuses = u.statuses.filter((s) => !pred(s));
  }

  // ======================= Mỗi tick =======================

  update(units: Iterable<Unit>, players: Iterable<PlayerSession>): void {
    const tick = this.tick;
    for (const u of units) {
      if (!u.alive) continue;
      this.updateStatuses(u, tick);
      if (u.alive && u.kind === 'player' && tick % REGEN_INTERVAL === 0) this.regen(u, tick);
    }
    for (const p of players) {
      if (!p.alive) continue;
      this.updateCast(p);
      this.updateAuto(p);
    }
  }

  private updateStatuses(u: Unit, tick: number): void {
    if (u.statuses.length === 0) return;
    for (const s of [...u.statuses]) {
      if ((s.type === 'dot' || s.type === 'hot') && tick >= s.nextTick) {
        s.nextTick += s.interval;
        const src = this.world.getUnit(s.sourceId) ?? null;
        if (s.type === 'dot') {
          this.applyDamage(src, u, { amount: s.amount, crit: false, miss: false, el: s.el }, true);
          if (!u.alive) return;
        } else if (src) {
          this.heal(src, u, s.amount, false, true);
        }
      }
    }
    this.removeStatuses(u, (s) => tick >= s.endTick);
  }

  private regen(p: Unit, tick: number): void {
    const inCombat = tick - p.lastCombatTick < OUT_OF_COMBAT_TICKS;
    p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * (inCombat ? 0 : 0.03)));
    p.mp = Math.min(p.maxMp, p.mp + Math.ceil(p.maxMp * (inCombat ? 0.01 : 0.04)));
  }

  /** Hủy chiêu đang vận và báo cho client dừng hình, âm của chiêu đó. */
  interrupt(p: PlayerSession, reason?: string): void {
    if (!p.cast) return;
    p.cast = null;
    this.emit({ k: 'int', s: p.id }, p.pos());
    if (reason) this.world.notice(p, reason);
  }

  private updateCast(p: PlayerSession): void {
    const c = p.cast;
    if (!c) return;
    const moved = Math.hypot(p.state.x - c.x, p.state.z - c.z) > 0.4;
    if (moved || hasStatus(p, 'stun')) {
      this.interrupt(p, moved ? 'Di chuyển làm gián đoạn vận công.' : 'Bị choáng, vận công thất bại.');
      return;
    }
    if (this.tick < c.end) return;
    p.cast = null;
    const sk = getSkill(c.skillId)!;
    const t = this.world.getUnit(c.targetId);
    let valid = !!t && t.alive;
    if (valid && t !== p) {
      valid = (sk.target === 'ally' ? isFriendly(p, t!) : isHostile(p, t!)) && this.inRange(p, t!, sk.range + 2);
    }
    if (!valid || !t) {
      this.emit({ k: 'int', s: p.id }, p.pos());
      this.world.notice(p, 'Mục tiêu không còn hợp lệ.');
      return;
    }
    if (p.mp < sk.mpCost) {
      this.emit({ k: 'int', s: p.id }, p.pos());
      this.world.notice(p, 'Không đủ linh lực.');
      return;
    }
    this.execute(p, sk, t);
  }

  private updateAuto(p: PlayerSession): void {
    if (p.auto === null) return;
    const t = this.world.getUnit(p.auto);
    if (!t || !t.alive || !isHostile(p, t)) {
      p.auto = null;
      return;
    }
    if (p.cast || hasStatus(p, 'stun') || hasStatus(p, 'confuse') || this.tick < p.attackReadyTick) return;
    const sk = basicAttack(p.sect.id);
    if (!this.inRange(p, t, sk.range)) return; // chờ người chơi lại gần
    p.attackReadyTick = this.tick + secToTicks(sk.cooldown);
    this.execute(p, sk, t);
  }

  // ======================= Quái ra đòn =======================

  monsterAttack(m: Monster, t: Unit): void {
    const ranged = m.def.attackRange > 5;
    this.emit({ k: 'use', s: m.id, sk: ranged ? 'mon_ranged' : 'mon_melee', d: t.id }, m.pos());
    m.lastMove = 'đòn thường';
    this.strike(m, t, 1, m.def.damageType);
  }

  /** `target` cần cho chiêu có tâm ở chỗ mục tiêu. */
  monsterSpecial(m: Monster, sp = m.def.special, target?: Unit): void {
    if (!sp || m.pendingSpecial) return;
    const windup = sp === m.def.special ? telegraphWindup(m.def) : sp.windup ?? 1;
    const shape = sp.shape ?? 'circle';
    const atTick = this.tick + secToTicks(windup);
    const on = sp.at === 'target' && target ? target.pos() : m;
    const cx = on.x;
    const cz = on.z;
    // Vòng quanh mục tiêu: lối hở lúc bên trái, lúc bên phải đường nối tới con quái.
    const yaw = m.yaw() + (sp.turn ?? (sp.at === 'target' ? (this.tick & 1 ? 1 : -1) * Math.PI / 2 : 0));
    m.pendingSpecial = { atTick, cx, cz, yaw, skill: sp };
    this.emit(
      {
        k: 'tg',
        s: m.id,
        sk: 'mon_special',
        x: cx,
        z: cz,
        yaw,
        sh: shape,
        r: sp.radius,
        ...(sp.angle !== undefined ? { a: sp.angle } : {}),
        ...(sp.width !== undefined ? { w: sp.width } : {}),
        at: Date.now() + windup * 1000,
        ...(sp.pose ? { p: sp.pose } : {}),
      },
      m.pos(),
    );
  }

  resolveMonsterSpecial(m: Monster): void {
    const pending = m.pendingSpecial;
    if (!pending) return;
    const sp = pending.skill;
    m.pendingSpecial = null;
    this.emit({ k: 'use', s: m.id, sk: 'mon_special', d: null }, m.pos());
    m.lastMove = sp.name;
    if (isHealZone(m.def.id)) {
      this.heal(m, m, Math.ceil(m.maxHp * 0.3), false, false);
      return;
    }
    if (isDash(m.def.id, sp.shape)) {
      m.charge = { yaw: pending.yaw, remaining: sp.radius, touched: new Set(), skill: sp };
      return;
    }
    const tg: TelegraphDef = {
      shape: sp.shape ?? 'circle',
      r: sp.radius,
      angle: sp.angle,
      width: sp.width,
    };
    for (const u of this.world.unitsNear({ x: pending.cx, y: m.y, z: pending.cz }, sp.radius + 3)) {
      if (u.alive && effectiveSide(u).kind === 'player' && inTelegraph(tg, pending.cx, pending.cz, pending.yaw, u.pos().x, u.pos().z, u.bodyRadius)) {
        if (m.phase === 3 && sp !== m.def.special && !u.flying() && wolfCover(m, u.pos())) continue;
        if (sp.blocked && this.behindCover(m, u.pos())) continue;
        this.strike(m, u, sp.coef, m.def.damageType);
      }
    }
  }

  /** Có đá hay tường đứng giữa con quái và chỗ này. */
  private behindCover(m: Monster, p: Vec3): boolean {
    const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
    return d > 0.1 && sightDistance(getHeightfield(), m.x, m.y + 1, m.z, dx / d, 0, dz / d, d) < d;
  }

  sweepCharge(m: Monster, length: number): void {
    const c = m.charge!;
    const sp = c.skill ?? m.def.special!;
    const segment: TelegraphDef = { shape: 'line', r: length, width: sp.width };
    for (const u of this.world.unitsNear(m, 5)) {
      if (!u.alive || effectiveSide(u).kind !== 'player' || c.touched.has(u.id) || !isHostile(m,u)
          || inSafeZone(u.pos()) || Math.abs(u.pos().y - m.y) > 2) continue;
      const overlaps = (p: { x: number; z: number }) =>
        inTelegraph(segment, m.x, m.z, c.yaw, p.x, p.z, u.bodyRadius);
      const dodge = isPlayer(u) && !u.state.flying ? u.state.dodge : undefined;
      const perfect = dodge && this.tick >= dodge.start && this.tick - dodge.start < PERFECT_TICKS && overlaps(dodge);
      if (!perfect && !overlaps(u.pos())) continue;
      c.touched.add(u.id);
      if (perfect) {
        if (m.trialOwner === u.id) m.avoidedCharge = true;
        dodge.stamina = Math.min(100, dodge.stamina + 15);
        this.emit({ k: 'charge', s: m.id, d: u.id, result: 'perfect' }, m.pos());
      } else {
        const dealt = this.strike(m, u, sp.coef, m.def.damageType);
        this.emit({ k: 'charge', s: m.id, d: u.id, result: dealt > 0 ? 'hit' : 'miss' }, m.pos());
      }
    }
  }

  cancelMonsterSpecial(m: Monster): void {
    if (!m.pendingSpecial) return;
    m.pendingSpecial = null;
    this.emit({ k: 'tgx', s: m.id }, m.pos());
  }
}
