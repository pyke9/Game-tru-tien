import {
  BREAKTHROUGHS, INJURY, MEDITATE, MIND, TRIB, breakthroughAt, breakthroughRate, demonHpMul, isReady, makeStrikes, readCultivation,
  type BreakthroughDef, type Cultivation, type CultivationView, type Pattern, type Strike,
} from '../shared/breakthrough';
import { SIM_HZ } from '../shared/constants';
import { getItem } from '../shared/data/items';
import { ELEMENTS, ROOT_LEVEL, readRoot, rootChangeCost } from '../shared/elements';
import { removeItem } from '../shared/inventory';
import { PERK } from '../shared/kin';
import { ALTAR } from '../shared/journey';
import { spawnState } from '../shared/movement';
import { REALMS } from '../shared/progression';
import { inTelegraph } from '../shared/telegraph';
import type { Heightfield } from '../shared/terrain';
import type { Logger } from './logger';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import { dist2, secToTicks } from './units';
import type { World } from './world';

interface Trib {
  def: BreakthroughDef;
  phase: 'gather' | 'lightning' | 'demon';
  /** Đã nộp đan (đã trừ khỏi túi). */
  pill: boolean;
  wave: number;
  until: number;
  /** Tick của việc kế tiếp: dẫn khí xong, hoặc ra đợt mới. */
  next: number;
  strikes: Strike[];
  mob?: Monster;
}

const INJURY_KEY = { id: 'kinh_mach', damageType: 'physical' } as const;

/** Tâm cảnh, thiền, thương thế và thiên kiếp. Máy chủ quyết định tất cả; trận kiếp chỉ thuộc về một phiên đang chơi. */
export class CultivationSystem {
  private tribs = new Map<number, Trib>();
  private seats = new Map<number, { x: number; z: number; since: number }>();
  private retry = new Set<number>();

  constructor(private world: World, private hf: Heightfield, private log: Logger, private rng: () => number) {}

  data(p: PlayerSession): Cultivation {
    return (p.record.cult ??= readCultivation(undefined));
  }

  view(p: PlayerSession): CultivationView {
    const t = this.tribs.get(p.id);
    return {
      ...this.data(p),
      ...(this.seats.has(p.id) ? { meditating: true } : {}),
      ...(t ? { trib: {
        phase: t.phase, realm: t.def.realmId, wave: t.wave, waves: t.def.waves.length, until: t.until, strikes: t.strikes, enemy: t.mob?.id,
      } } : {}),
    };
  }

  active(p: PlayerSession): boolean {
    return this.tribs.has(p.id);
  }
  meditating(p: PlayerSession): boolean {
    return this.seats.has(p.id);
  }

  addMind(p: PlayerSession, amount: number): void {
    // Ơn Vân Hạc không tính cho thiền (mỗi lần 1 điểm).
    if (amount > 1 && this.world.kin.perk(p, 'van_hac')) amount = Math.round(amount * PERK.mindMul);
    // Chí nguyện đổi phần nhận được, không đổi phần mất.
    if (amount > 1) amount = Math.max(1, Math.round(amount * this.world.path.mod(p, 'mind')));
    const c = this.data(p);
    const mind = Math.max(0, Math.min(MIND.max, c.mind + amount));
    if (mind === c.mind) return;
    c.mind = mind;
    this.world.persist(p);
  }

  // ======================= Thiền =======================

  meditate(p: PlayerSession, on: boolean): void {
    if (!on) return void this.seats.delete(p.id);
    const why = this.cannotSit(p);
    if (why) return this.world.notice(p, why);
    this.world.mounts.forceDismount(p, 'skill');
    p.auto = null;
    this.seats.set(p.id, { x: p.state.x, z: p.state.z, since: this.world.tick });
  }

  private cannotSit(p: PlayerSession): string | null {
    if (!p.alive) return 'Bạn đã trọng thương.';
    if (p.state.flying || !p.state.grounded) return 'Hãy đứng trên mặt đất để thiền.';
    if (p.cast || this.world.tick - p.lastCombatTick < secToTicks(6)) return 'Đang giao chiến, chưa thể tĩnh tâm.';
    if (this.world.inTrial(p)) return 'Đang trong thử thách.';
    return null;
  }

  private updateSeat(p: PlayerSession): void {
    const seat = this.seats.get(p.id);
    if (!seat) return;
    if (this.cannotSit(p) || dist2(seat, p.state) > 0.3) return void this.seats.delete(p.id);
    const held = this.world.tick - seat.since;
    if (held === 0 || held % SIM_HZ) return;
    this.world.path.onMeditate(p);
    p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * MEDITATE.hpPerSec));
    p.mp = Math.min(p.maxMp, p.mp + Math.ceil(p.maxMp * MEDITATE.mpPerSec));
    const c = this.data(p);
    if (c.hurtUntil > Date.now()) {
      c.hurtUntil -= MEDITATE.healExtraSec * 1000;
      this.world.persist(p);
    }
    if (held % (MIND.meditateSec * SIM_HZ) === 0 && c.mind < MIND.meditateCap) this.addMind(p, 1);
  }

  // ======================= Linh căn =======================

  /** Lần đầu miễn phí (kể cả nhân vật cũ), đổi lại tốn vàng. */
  awaken(p: PlayerSession, raw: unknown): void {
    const fail = (text: string) => this.world.notice(p, text);
    const root = readRoot(raw);
    const old = p.record.root;
    if (!root) return fail('Linh căn không hợp lệ.');
    if (p.level < ROOT_LEVEL) return fail(`Cấp ${ROOT_LEVEL} mới thức tỉnh linh căn.`);
    if (root === old) return fail('Bạn đã mang linh căn này.');
    if (!p.alive) return fail('Bạn đã trọng thương.');
    if (this.active(p) || this.world.inTrial(p) || p.cast || this.world.tick - p.lastCombatTick < secToTicks(6)) return fail('Cần rời giao tranh 6 giây.');
    if (p.tradeWith !== null) return fail('Hãy kết thúc giao dịch trước.');
    const gold = old ? rootChangeCost(p.level) : 0;
    if (p.record.gold < gold) return fail(`Cần ${gold} vàng để tẩy linh căn.`);
    p.record.gold -= gold;
    p.record.root = root;
    p.refreshStats(false);
    this.world.persist(p);
    if (gold) this.world.items.changed(p);
    this.world.broadcastInfo(p);
    this.world.sys(p, `${old ? 'Tẩy luyện xong' : 'Linh căn thức tỉnh'}: ${ELEMENTS[root].name} linh căn.`);
    this.log.info(`${p.name} chọn linh căn ${root}${old ? ` thay ${old}` : ''}`);
  }

  // ======================= Thương thế =======================

  /** Giữ trạng thái thương thế khớp với thời điểm lành đã lưu (chết, vào lại, thanh tẩy đều không xóa được). */
  private updateInjury(p: PlayerSession): void {
    if (this.world.tick % SIM_HZ || !p.alive) return;
    const c = this.data(p);
    if (!c.hurtUntil) return;
    const left = (c.hurtUntil - Date.now()) / 1000;
    if (left > 0) {
      this.world.combat.addStatus(p, p, INJURY_KEY, 'buff', left, { stat: 'damageDealt', pct: INJURY.damagePct, name: 'Kinh mạch tổn thương' });
      return;
    }
    c.hurtUntil = 0;
    this.world.combat.removeStatuses(p, (s) => s.key === INJURY_KEY.id + ':buff');
    this.world.persist(p);
    this.world.notify(p, 'Kinh mạch đã lành. Có thể đột phá lại.', 'quest');
  }

  // ======================= Đột phá =======================

  start(p: PlayerSession, usePill: boolean): void {
    const fail = (text: string) => this.world.notice(p, text);
    const def = breakthroughAt(p.level);
    const c = this.data(p);
    if (!p.alive) return fail('Bạn đã trọng thương.');
    if (!def) return fail('Chưa tới bình cảnh, tiếp tục tu luyện.');
    if (!isReady(p.level, p.record.exp)) return fail('Tu vi chưa viên mãn.');
    if (this.world.inTrial(p)) return fail('Đang trong thử thách.');
    if (c.hurtUntil > Date.now()) return fail('Kinh mạch còn tổn thương. Thiền (V) để mau lành.');
    if (p.tradeWith !== null) return fail('Hãy kết thúc giao dịch trước.');
    if (p.state.flying || !p.state.grounded || dist2(p.state, ALTAR) > TRIB.startRange) return fail('Hãy đứng giữa lôi đài để dẫn kiếp.');
    if (usePill && !removeItem(p.record.bag, def.pill, 1)) return fail(`Trong túi không có ${getItem(def.pill)!.name}.`);
    if (usePill) this.world.items.changed(p);
    this.world.mounts.forceDismount(p, 'skill');
    this.seats.delete(p.id);
    p.auto = null;
    const now = this.world.tick;
    this.tribs.set(p.id, { def, phase: 'gather', pill: usePill, wave: 0, until: now + secToTicks(TRIB.limitSec), next: now + secToTicks(TRIB.gatherSec), strikes: [] });
    this.log.info(`${p.name} bắt đầu đột phá ${def.realmId}`);
  }

  /** Rút lui: lúc còn dẫn khí thì không mất gì, sét đã giáng thì tính là thất bại. */
  cancel(p: PlayerSession): void {
    const t = this.tribs.get(p.id);
    if (!t) return;
    if (t.phase !== 'gather') return this.fail(p, 'Bạn đã lui khỏi thiên kiếp.');
    this.refund(p, t);
    this.clear(p);
  }

  private refund(p: PlayerSession, t: Trib): void {
    if (t.pill) this.world.grantItem(p, t.def.pill, 1);
    this.world.items.changed(p);
  }

  private clear(p: PlayerSession): void {
    const t = this.tribs.get(p.id);
    if (t?.mob) this.world.monsters.removeTemporary(t.mob);
    this.tribs.delete(p.id);
  }

  private fail(p: PlayerSession, reason: string): void {
    const t = this.tribs.get(p.id);
    if (!t) return;
    this.clear(p);
    const c = this.data(p);
    c.fails++;
    c.hurtUntil = Date.now() + INJURY.seconds * 1000;
    this.addMind(p, MIND.fail);
    this.world.persist(p);
    this.world.combat.emit({ k: 'ascend', s: p.id, realm: BREAKTHROUGHS.indexOf(t.def) + 1, ok: false }, p.pos());
    const lost = t.pill ? `mất ${getItem(t.def.pill)!.name}, ` : '';
    this.world.notify(p, `${reason} Đột phá thất bại: ${lost}kinh mạch tổn thương ${INJURY.seconds / 60} phút. Cấp và tu vi giữ nguyên, lần sau thêm cảm ngộ.`, 'fail');
    this.log.info(`${p.name} đột phá ${t.def.realmId} thất bại: ${reason}`);
  }

  private succeed(p: PlayerSession, t: Trib): void {
    this.clear(p);
    const c = this.data(p);
    c.fails = 0;
    c.mind = Math.round(c.mind * MIND.keepAfterSuccess);
    const index = BREAKTHROUGHS.indexOf(t.def) + 1;
    this.world.ascend(p);
    this.world.combat.emit({ k: 'ascend', s: p.id, realm: index, ok: true }, p.pos());
    this.world.broadcast({ t: 'sys', text: `Thiên địa cộng hưởng! ${p.name} vượt ${t.def.title}, bước vào cảnh giới ${REALMS[index].name}.` });
    this.log.info(`${p.name} đột phá ${t.def.realmId} thành công`);
  }

  // ======================= Sự kiện từ thế giới =======================

  /** Trả true nếu con quái này là tâm ma của trận kiếp. */
  killed(p: PlayerSession, mob: Monster): boolean {
    const t = this.tribs.get(p.id);
    if (!t || t.mob !== mob) return false;
    if (p.alive) this.succeed(p, t);
    return true;
  }

  death(p: PlayerSession): void {
    this.seats.delete(p.id);
    if (this.tribs.has(p.id)) {
      this.retry.add(p.id);
      this.fail(p, 'Bạn gục ngã dưới thiên kiếp.');
    } else this.addMind(p, MIND.death);
  }

  /** Gục trong thiên kiếp thì tỉnh lại ngay cạnh lôi đài. */
  revive(p: PlayerSession): boolean {
    if (!this.retry.delete(p.id)) return false;
    p.state = spawnState(this.hf, ALTAR.x, ALTAR.z);
    return true;
  }

  disconnect(p: PlayerSession): void {
    this.seats.delete(p.id);
    this.retry.delete(p.id);
    const t = this.tribs.get(p.id);
    if (!t) return;
    if (t.phase === 'gather') this.cancel(p);
    else this.fail(p, 'Mất kết nối giữa thiên kiếp.');
  }

  /** Máy chủ tắt: không phải lỗi người chơi nên trả lại đan và không phạt. */
  shutdown(): void {
    for (const p of this.world.sessions.values()) {
      const t = this.tribs.get(p.id);
      if (!t) continue;
      this.refund(p, t);
      this.clear(p);
    }
  }

  // ======================= Mỗi tick =======================

  update(p: PlayerSession): void {
    this.updateInjury(p);
    this.updateSeat(p);
    const t = this.tribs.get(p.id);
    if (!t || !p.alive) return;
    const now = this.world.tick;
    // Trận kiếp luôn tính là đang giao chiến: không tự hồi máu, không thoát game.
    p.lastCombatTick = now;
    if (p.state.flying || dist2(p.state, ALTAR) > TRIB.radius + 1) {
      return t.phase === 'gather' ? this.cancel(p) : this.fail(p, 'Bạn đã rời lôi đài.');
    }
    if (now >= t.until) return this.fail(p, 'Thiên kiếp đã khép lại.');

    if (t.phase === 'gather') {
      if (now < t.next) return;
      const { total } = breakthroughRate(p.level, p.record.exp, this.data(p), t.pill);
      const roll = this.world.forge.forcedRoll ?? this.rng();
      if (total < 1 && roll >= total) return this.fail(p, 'Linh khí tán loạn, không dẫn được thiên kiếp.');
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      t.phase = 'lightning';
      t.next = now + secToTicks(1);
      return;
    }

    this.resolve(p, t, now);
    if (!p.alive || !this.tribs.has(p.id)) return;
    if (t.mob && t.mob.alive && t.mob.state !== 'chase') {
      // Tàng hình hay lên cao không làm tâm ma bỏ đi: nó ở trong lòng người độ kiếp.
      t.mob.state = 'chase';
      t.mob.addThreat(p.id, 1);
    }
    if (now < t.next || t.strikes.length) return;

    if (t.phase === 'lightning') {
      if (t.wave < t.def.waves.length) return this.launch(p, t, t.def.waves[t.wave++]);
      t.phase = 'demon';
      t.wave = 0;
      t.next = now + secToTicks(3);
      return this.spawnDemon(p, t);
    }
    this.launch(p, t, t.def.demonPatterns[t.wave++ % t.def.demonPatterns.length]);
    t.next = now + secToTicks(t.def.demonEverySec);
  }

  private launch(p: PlayerSession, t: Trib, patterns: readonly Pattern[]): void {
    t.strikes = makeStrikes(patterns, ALTAR, p.state, t.mob ?? null, this.world.tick, secToTicks(t.def.windupSec), this.rng);
  }

  /** Giáng những thế đã tới giờ. Nhiều thế trùng nhau trong một tick chỉ trừ máu một lần. */
  private resolve(p: PlayerSession, t: Trib, now: number): void {
    const due = t.strikes.filter((s) => now >= s.at);
    if (!due.length) return;
    t.strikes = t.strikes.filter((s) => now < s.at);
    if (!t.strikes.length) t.next = Math.max(t.next, now + secToTicks(t.def.gapSec));
    let hit = false;
    for (const s of due) {
      const { from: _from, at: _at, ...shape } = s;
      this.world.combat.emit({ k: 'bolt', s: p.id, ...shape }, { x: s.x, y: p.state.y, z: s.z });
      hit ||= inTelegraph({ shape: s.sh, r: s.r, angle: s.a, width: s.w }, s.x, s.z, s.yaw, p.state.x, p.state.z, 0);
    }
    if (hit) this.world.combat.applyDamage(null, p, { amount: Math.ceil(p.maxHp * t.def.hitPct), crit: false, miss: false }, false);
  }

  private spawnDemon(p: PlayerSession, t: Trib): void {
    const away = Math.atan2(ALTAR.x - p.state.x, ALTAR.z - p.state.z);
    const m = this.world.monsters.spawnAt('hac_lang', p.level, ALTAR.x + Math.sin(away) * 5, ALTAR.z + Math.cos(away) * 5)!;
    m.trialOwner = p.id;
    m.element = null; // tâm ma soi chính mình, không hệ nào khắc được
    m.trialChief = true; // có thanh phá thế như thủ lĩnh
    m.hp = m.maxHp = Math.round(m.maxHp * demonHpMul(t.def, this.data(p).mind, p.sect.role));
    m.stats = { ...m.stats, physAtk: Math.round(m.stats.physAtk * t.def.demonAtk) };
    m.state = 'chase';
    m.addThreat(p.id, 1);
    // Cho người chơi kịp nhìn thấy tâm ma trước đòn đầu.
    m.attackReadyTick = this.world.tick + secToTicks(1.5);
    t.mob = m;
  }
}
