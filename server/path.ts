import { SIM_HZ } from '../shared/constants';
import { NPCS } from '../shared/data/npcs';
import { DHARMA, VOW, VOW_BOND, addSpirit, addVow, formSeconds, formText, gaugeMul, getForm, getVow, readPath, signed, vowItems, vowMod, vowReward, type Path, type PathView, type VowDef, type VowId } from '../shared/path';
import type { Logger } from './logger';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import { secToTicks } from './units';
import type { World } from './world';

/** Khí thế và pháp tướng đang hiện chỉ sống trong phiên, không lưu. */
interface Live {
  gauge: number;
  nextHit: number;
  until: number;
  /** Có thay đổi nhỏ (đếm quái, thần niệm) chờ gửi gộp mỗi giây. */
  dirty: boolean;
}

/** Pháp tướng của Hóa Thần và chí nguyện nhiều ngày. */
export class PathSystem {
  private live = new Map<number, Live>();

  constructor(private world: World, private log: Logger) {}

  data(p: PlayerSession): Path {
    return (p.record.path ??= readPath());
  }
  private state(p: PlayerSession): Live {
    let l = this.live.get(p.id);
    if (!l) this.live.set(p.id, (l = { gauge: 0, nextHit: 0, until: 0, dirty: false }));
    return l;
  }
  private get today(): number {
    return this.world.daily.resetAt;
  }

  view(p: PlayerSession): PathView {
    return { ...this.data(p), now: this.today };
  }
  /** Kèm mỗi snapshot: [khí thế, tick tan pháp tướng]. Dưới Hóa Thần không gửi. */
  gauge(p: PlayerSession): [number, number] | undefined {
    if (p.level < DHARMA.level) return undefined;
    const l = this.state(p);
    return [Math.floor(l.gauge), l.until];
  }
  /** 0 = không hiện pháp tướng, 1..3 = thứ tự trong FORMS; dùng cho cờ snapshot. */
  shown(p: PlayerSession): number {
    const l = this.live.get(p.id);
    if (!l || l.until <= this.world.tick || !p.alive) return 0;
    return ['tram', 'tran', 'sinh'].indexOf(p.record.path?.form ?? '') + 1;
  }

  send(p: PlayerSession): void {
    const l = this.live.get(p.id);
    if (l) l.dirty = false;
    this.world.send(p, { t: 'path', view: this.view(p) });
  }
  private changed(p: PlayerSession, now = true): void {
    this.world.persist(p);
    if (now) this.send(p);
    else this.state(p).dirty = true;
  }

  // ======================= Pháp tướng =======================

  choose(p: PlayerSession, id: unknown): void {
    const f = getForm(id);
    const d = this.data(p);
    if (!f || d.form === f.id) return;
    if (p.level < DHARMA.level) return this.world.notice(p, 'Vào Hóa Thần mới ngưng tụ được pháp tướng.');
    if (!p.alive || this.shown(p) || this.world.inTrial(p) || this.world.tick - p.lastCombatTick < secToTicks(DHARMA.calmSec)) return this.world.notice(p, `Cần rời giao tranh ${DHARMA.calmSec} giây.`);
    // Khí thế mất khi đổi, để không đổi liền tay theo từng trận.
    if (d.form) this.state(p).gauge = 0;
    d.form = f.id;
    this.world.notify(p, `Ngưng tụ ${f.name}: ${formText(f).good}; đổi lại ${formText(f).bad}.`, 'quest');
    this.changed(p);
  }

  manifest(p: PlayerSession): void {
    const fail = (text: string) => this.world.notice(p, text);
    if (p.level < DHARMA.level) return fail('Vào Hóa Thần mới hiện được pháp tướng.');
    const d = this.data(p);
    const f = getForm(d.form);
    if (!f) return fail('Hãy chọn pháp tướng trong Đạo đồ (R).');
    if (!p.alive) return fail('Bạn đã trọng thương.');
    const l = this.state(p);
    if (l.until > this.world.tick) return;
    if (l.gauge < DHARMA.gaugeMax) return fail(`Khí thế ${Math.floor(l.gauge)}/${DHARMA.gaugeMax}. Đánh và chịu đòn để tụ khí.`);
    this.world.mounts.forceDismount(p, 'skill');
    const sec = formSeconds(d.tier);
    l.gauge = 0;
    l.until = this.world.tick + secToTicks(sec);
    const c = this.world.combat;
    // Mỗi trạng thái ghi rõ nó làm gì, vì cả ba cùng nằm cạnh nhau trên màn hình.
    const put = (key: string, stat: 'damageDealt' | 'damageTaken' | 'moveSpeed', label: string, pct?: number) => {
      if (pct) c.addStatus(p, p, { id: 'dharma_' + key, damageType: 'magic' }, 'buff', sec, { stat, pct, name: `${label} ${signed(pct)}` });
    };
    put('dealt', 'damageDealt', 'Gây sát thương', f.dealt);
    put('taken', 'damageTaken', 'Nhận sát thương', f.taken);
    put('speed', 'moveSpeed', 'Tốc chạy', f.speed);
    if (f.heal) c.addStatus(p, p, { id: 'dharma_heal', damageType: 'magic' }, 'hot', sec, { amount: Math.ceil((p.maxHp * f.heal) / 100), interval: 1, name: 'Hồi sinh lực' });
    c.emit({ k: 'dharma', s: p.id, f: f.id }, p.pos());
  }

  /** Đòn trực tiếp chạm địch. */
  onHit(p: PlayerSession): void {
    if (p.level < DHARMA.level) return;
    const l = this.state(p);
    if (this.world.tick < l.nextHit) return;
    l.nextHit = this.world.tick + secToTicks(DHARMA.hitEverySec);
    this.fill(p, l, DHARMA.hit);
  }
  onHurt(p: PlayerSession, dealt: number): void {
    if (p.level >= DHARMA.level && p.maxHp > 0) this.fill(p, this.state(p), (DHARMA.hurt * dealt) / p.maxHp);
  }
  private fill(p: PlayerSession, l: Live, n: number): void {
    if (l.until > this.world.tick || !p.record.path?.form) return;
    const before = l.gauge;
    l.gauge = Math.min(DHARMA.gaugeMax, l.gauge + n * gaugeMul(p.record.path.tier));
    if (before < DHARMA.gaugeMax && l.gauge >= DHARMA.gaugeMax) this.world.notify(p, 'Khí thế đã đầy. Nhấn T hiện pháp tướng.', 'quest');
  }

  private spirit(p: PlayerSession, n: number, free = false): number {
    if (p.level < DHARMA.level) return 0;
    const d = this.data(p);
    const tier = d.tier;
    const got = addSpirit(d, this.today, n, free);
    if (d.tier > tier) this.world.notify(p, `Pháp tướng lên tầng ${d.tier}: hiện ${String(formSeconds(d.tier)).replace('.', ',')} giây.`, 'quest');
    if (got) this.changed(p, d.tier > tier);
    return got;
  }

  // ======================= Chí nguyện =======================

  take(p: PlayerSession, id: unknown): void {
    const v = getVow(id);
    const d = this.data(p);
    if (!v || d.vow) return;
    if (p.level < VOW.level) return this.world.notice(p, `Cấp ${VOW.level} mới lập được chí nguyện.`);
    if (d.dropDay === this.today) return this.world.notice(p, 'Mỗi ngày chỉ một chí. Mai hãy lập chí mới.');
    d.vow = { id: v.id, kept: 0, day: this.today, n: 0 };
    this.world.notify(p, `Lập ${v.name}. ${v.motto}`, 'quest');
    this.log.info(`${p.name} lập ${v.id}`);
    this.changed(p);
  }

  drop(p: PlayerSession): void {
    const d = this.data(p);
    if (!d.vow) return;
    delete d.vow;
    d.dropDay = this.today;
    this.world.notify(p, 'Đã bỏ chí nguyện. Mai có thể lập chí khác.', 'quest');
    this.changed(p);
  }

  /** Hệ số trong lúc giữ chí. */
  mod(p: PlayerSession, key: keyof VowDef['mods']): number {
    return vowMod(p.record.path, key);
  }

  private advance(p: PlayerSession, id: VowId, n = 1): void {
    const d = p.record.path;
    if (d?.vow?.id !== id) return;
    const r = addVow(d, this.today, n);
    if (r === 'day') this.world.notify(p, `${getVow(id)!.name}: giữ trọn ngày ${d.vow!.kept}/${VOW.days}.`, 'quest');
    if (r === 'done') this.fulfil(p, id);
    this.changed(p, r !== null);
  }

  private fulfil(p: PlayerSession, id: VowId): void {
    const v = getVow(id)!;
    for (const i of vowItems(id, p.level)) this.world.grantItem(p, i.id, i.n);
    if (id === 'thien') this.world.kin.bless(p, Object.fromEntries(NPCS.map((n) => [n.id, VOW_BOND])));
    const got = this.spirit(p, VOW.spirit, true);
    this.world.achievements.check(p, 'vow');
    this.world.items.changed(p);
    this.world.notify(p, `${v.name} viên mãn! Nhận ${vowReward(id, p.level)}${got ? `, ${got} thần niệm` : ''}.`, 'quest');
    this.log.info(`${p.name} viên mãn ${id}`);
  }

  // ======================= Sự kiện từ thế giới =======================

  onAscend(p: PlayerSession): void {
    if (p.level >= DHARMA.level && !this.data(p).form) this.world.notify(p, 'Đã đủ sức ngưng tụ pháp tướng. Nhấn R để chọn một trong ba.', 'quest');
  }
  onKill(p: PlayerSession, m: Monster): void {
    if (m.level >= p.level - VOW.killGap) this.advance(p, 'sat');
    if (m.def.boss) this.spirit(p, DHARMA.boss);
    else if (m.level >= p.level - DHARMA.killGap) this.spirit(p, DHARMA.kill);
  }
  onMeditate(p: PlayerSession): void {
    this.advance(p, 'tinh');
  }
  /** Trả nhiệm vụ, tặng quà, xong một kỳ ngộ. */
  onGoodDeed(p: PlayerSession): void {
    this.advance(p, 'thien');
  }
  onDaily(p: PlayerSession): void {
    this.spirit(p, DHARMA.daily);
    this.onGoodDeed(p);
  }
  death(p: PlayerSession): void {
    const l = this.live.get(p.id);
    if (l) l.until = 0;
  }
  disconnect(p: PlayerSession): void {
    this.live.delete(p.id);
  }

  /** Gửi gộp các thay đổi nhỏ, mỗi giây một lần. */
  update(p: PlayerSession): void {
    if (this.live.get(p.id)?.dirty && (this.world.tick + p.id) % SIM_HZ === 0) this.send(p);
  }

  dev(p: PlayerSession, args: string[]): string {
    const d = this.data(p);
    if (args[0] === 'gauge') this.state(p).gauge = DHARMA.gaugeMax;
    else if (args[0] === 'spirit' && Number(args[1]) > 0) addSpirit(d, this.today, Math.floor(Number(args[1])), true);
    else if (args[0] === 'vow' && d.vow) {
      // Giữ trọn việc hôm nay rồi coi như sang ngày mới.
      const id = d.vow.id;
      this.advance(p, id, getVow(id)!.count);
      if (d.vow) d.vow.day = 0;
    } else if (args[0] === 'day') d.dropDay = 0;
    else if (args[0] === 'reset') {
      p.record.path = readPath();
      this.live.delete(p.id);
    } else return 'Cú pháp: path <gauge|spirit <n>|vow|day|reset> (vow: giữ trọn một ngày của chí đang lập)';
    this.changed(p);
    const v = this.data(p);
    return `Đạo đồ: tầng ${v.tier}, thần niệm ${v.spirit}, chí ${v.vow ? `${v.vow.id} ${v.vow.kept}/${VOW.days}` : 'chưa lập'}, viên mãn ${v.vows}.`;
  }
}
