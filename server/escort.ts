import { SIM_HZ } from '../shared/constants';
import { ESCORT, type CartView, type NodeView } from '../shared/field';
import type { Point } from '../shared/expeditions';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import { secToTicks } from './units';
import type { World } from './world';

type Duty = 'scout' | 'guard' | 'rescue';
interface Member { name: string; scout: number; guard: number; rescue: number }
interface Run {
  crew: Map<number, Member>;
  x: number; z: number; yaw: number;
  /** Mốc vừa qua. */
  leg: number;
  /** Mốc xa nhất đã thắp đèn. */
  lit: number;
  hp: number;
  broken: boolean;
  moving: boolean;
  wolves: Set<Monster>;
  members: Set<number>;
  end: number;
  emptyAt: number;
}

const { route } = ESCORT;
const gap = (p: PlayerSession, [x, z]: Point) => Math.hypot(p.state.x - x, p.state.z - z);
const NAMES: Record<Duty, string> = { scout: 'dẫn đường', guard: 'phòng thủ', rescue: 'cứu viện' };

/**
 * Chuyến hộ tống dược xa của bang: người đi trước thắp mốc thì xe mới lăn, có người chặn sói, có người sửa xe và cứu thương.
 * Lượt gắn với id nhân vật nên rớt mạng vào lại vẫn ở trong đoàn. Thưởng đi qua `Expeditions.award`: mỗi nhân vật một lần.
 */
export class EscortSystem {
  private active = new Map<number, Run>();
  private ready = new WeakMap<PlayerSession, number>();

  constructor(private w: World) {}

  busy(p: PlayerSession): boolean {
    return this.active.has(p.record.id);
  }

  start(p: PlayerSession): void {
    const no = (text: string) => this.w.notice(p, text);
    if (this.w.inTrial(p) || !p.alive || p.state.flying) return no('Cần đứng trên đất ngoài thử thách.');
    if (gap(p, route[0]) > 8) return no('Hãy đến cạnh xe thuốc ngoài cổng tây.');
    if (p.guild === null) return no('Cần gia nhập bang.');
    const { tick } = this.w;
    const near = [...this.w.sessions.values()].filter((q) => q.guild === p.guild && q.alive && !q.state.flying && gap(q, route[0]) <= 8 && !this.w.inTrial(q));
    const again = (this.ready.get(p) ?? 0) > tick;
    const crew = [p, ...near.filter((q) => q !== p && (this.ready.get(q) ?? 0) > tick)].slice(0, ESCORT.max);
    if (crew.length < ESCORT.min || (crew.length < Math.min(ESCORT.max, near.length) && !again)) {
      this.ready.set(p, tick + secToTicks(60));
      return no(crew.length < ESCORT.min ? `Chờ 60 giây · Cần ${ESCORT.min} người cùng bang cùng chọn.` : `Chờ thêm người hoặc chọn lại để đi với ${crew.length} người.`);
    }
    const [x, z] = route[0];
    const r: Run = {
      crew: new Map(crew.map((q) => [q.record.id, { name: q.name, scout: 0, guard: 0, rescue: 0 }])),
      x, z, yaw: 0, leg: 0, lit: 0, hp: ESCORT.hp, broken: false, moving: false, wolves: new Set(),
      members: new Set(crew.map((q) => q.id)), end: tick + secToTicks(ESCORT.seconds), emptyAt: 0,
    };
    for (const q of crew) {
      this.ready.delete(q);
      this.active.set(q.record.id, r);
      this.w.notify(q, 'Xe thuốc lên đường. Một người chạy trước thắp mốc, một người giữ xe, một người lo sửa xe và cứu thương.', 'quest');
    }
  }

  leave(p: PlayerSession): void {
    const r = this.active.get(p.record.id);
    if (r) this.finish(r, 'Đoàn xe quay về');
  }

  /** Ghi công một vai và báo cho cả đoàn. */
  private credit(r: Run, id: number, duty: Duty): void {
    const m = r.crew.get(id);
    if (m) m[duty]++;
  }

  act(p: PlayerSession, id: string): void {
    const r = this.active.get(p.record.id);
    if (!r) {
      if (id === 'escort_start') this.start(p);
      return;
    }
    const next = route[r.leg + 1];
    if (id === 'escort_scout' && r.lit === r.leg && next && gap(p, next) <= ESCORT.lamp + 0.5) {
      r.lit = r.leg + 1;
      this.credit(r, p.record.id, 'scout');
      this.tell(r, `${p.name} đã thắp mốc ${r.lit}. Xe đi được.`);
    }
    if (id === 'escort_rescue' && r.broken && gap(p, [r.x, r.z]) <= ESCORT.touch + 0.5) {
      r.broken = false;
      r.hp = Math.min(ESCORT.hp, r.hp + ESCORT.repair);
      this.credit(r, p.record.id, 'rescue');
      for (const q of this.here(r)) if (q.alive && gap(q, [r.x, r.z]) <= 15) this.w.combat.heal(p, q, Math.ceil(q.maxHp * ESCORT.heal), false, false);
      this.tell(r, `${p.name} đã thay trục xe và băng bó cho cả đoàn.`);
    }
  }

  private here(r: Run): PlayerSession[] {
    return [...this.w.sessions.values()].filter((q) => r.crew.has(q.record.id));
  }
  private tell(r: Run, text: string): void {
    for (const q of this.here(r)) this.w.notify(q, text, 'quest');
  }

  nodes(p: PlayerSession): NodeView[] {
    const r = this.active.get(p.record.id);
    if (!r) {
      if (p.guild === null || gap(p, route[0]) > 60) return [];
      return [{ id: 'escort_start', kind: 'cart', at: route[0], state: 'idle', reach: 6, prompt: 'Nhận chuyến hộ tống dược xa' }];
    }
    const out: NodeView[] = [];
    const next = route[r.leg + 1];
    if (next) out.push({ id: 'escort_scout', kind: 'beacon', at: next, state: r.lit > r.leg ? 'done' : 'idle', reach: ESCORT.lamp, prompt: r.lit > r.leg ? '' : 'Thắp mốc dẫn đường' });
    if (r.broken) out.push({ id: 'escort_rescue', kind: 'cart', at: [r.x, r.z], state: 'idle', reach: ESCORT.touch, prompt: 'Thay trục xe và cứu thương' });
    return out;
  }

  view(p: PlayerSession): CartView | undefined {
    const r = this.active.get(p.record.id);
    if (!r) return;
    const online = new Set(this.here(r).map((q) => q.record.id));
    return {
      at: [Math.round(r.x * 100) / 100, Math.round(r.z * 100) / 100], yaw: r.yaw, hp: Math.ceil(r.hp), moving: r.moving, broken: r.broken,
      lamps: route.map((_, i) => i <= r.lit), next: r.leg + 1, seconds: Math.max(0, Math.ceil((r.end - this.w.tick) / SIM_HZ)),
      wolves: [...r.wolves].filter((m) => m.alive).length,
      crew: [...r.crew].map(([id, m]) => ({ ...m, here: online.has(id) })),
    };
  }

  private ambush(r: Run): void {
    const crew = this.here(r).filter((q) => q.alive);
    if (!crew.length) return;
    const level = Math.max(1, Math.min(...crew.map((q) => q.level)));
    for (let i = 0; i < ESCORT.wolves; i++) {
      const m = this.w.monsters.spawnAt('thanh_lang', level, r.x + (i ? 7 : -7), r.z + 6)!;
      m.expedition = {
        members: r.members, locked: false,
        credit: (sid) => {
          const q = this.w.sessions.get(sid);
          if (q) this.credit(r, q.record.id, 'guard');
        },
      };
      m.state = 'chase';
      m.addThreat(crew[i % crew.length].id, 1);
      r.wolves.add(m);
    }
    this.tell(r, 'Sói phục kích! Chặn chúng trước khi chúng xé xe.');
  }

  killed(m: Monster): boolean {
    for (const r of new Set(this.active.values())) {
      if (!r.wolves.delete(m)) continue;
      this.w.monsters.removeTemporary(m);
      return true;
    }
    return false;
  }

  /** Mỗi tick: xe lăn khi mốc kế đã thắp, không gãy trục và không còn sói bên cạnh. */
  update(): void {
    const { tick } = this.w;
    for (const r of new Set(this.active.values())) {
      const here = this.here(r);
      r.members.clear();
      for (const q of here) r.members.add(q.id);
      const second = tick % SIM_HZ === 0;
      const close = [...r.wolves].filter((m) => m.alive && Math.hypot(m.x - r.x, m.z - r.z) <= ESCORT.near);
      if (second && close.length) r.hp -= ESCORT.bite * close.length;
      if (here.length) r.emptyAt = 0;
      else r.emptyAt ||= tick;
      if (r.hp <= 0) { this.finish(r, 'Xe thuốc đã vỡ'); continue; }
      if (tick >= r.end) { this.finish(r, 'Trễ giờ'); continue; }
      if (r.emptyAt && tick - r.emptyAt > secToTicks(ESCORT.absent)) { this.finish(r, 'Không còn ai theo xe'); continue; }
      if (here.length === r.crew.size && here.every((q) => !q.alive)) { this.finish(r, 'Cả đoàn trọng thương'); continue; }
      r.moving = r.lit > r.leg && !r.broken && ![...r.wolves].some((m) => m.alive) && here.some((q) => q.alive && gap(q, [r.x, r.z]) <= ESCORT.near);
      if (!r.moving) continue;
      const [tx, tz] = route[r.leg + 1];
      const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
      const step = ESCORT.speed / SIM_HZ;
      if (d > step) {
        r.x += (dx / d) * step;
        r.z += (dz / d) * step;
        r.yaw = Math.round(Math.atan2(dx, dz) * 100) / 100;
        continue;
      }
      [r.x, r.z] = [tx, tz];
      r.leg++;
      if (r.leg === route.length - 1) { this.finish(r, 'Thắng'); continue; }
      if (ESCORT.ambush.includes(r.leg)) this.ambush(r);
      if (r.leg === ESCORT.broken) {
        r.broken = true;
        this.tell(r, 'Trục xe gãy, người đánh xe bị thương. Cần cứu viện!');
      }
    }
  }

  private finish(r: Run, result: string): void {
    const workers = [...r.crew.values()].filter((m) => m.scout + m.guard + m.rescue > 0).length;
    if (result === 'Thắng' && workers < ESCORT.min) result = 'Cần hai người góp sức';
    const won = result === 'Thắng';
    for (const m of r.wolves) this.w.monsters.removeTemporary(m);
    // Gỡ lượt trước khi trao thưởng: gọi lại bao nhiêu lần cũng chỉ có một lần kết thúc.
    for (const id of r.crew.keys()) this.active.delete(id);
    for (const q of this.here(r)) {
      const m = r.crew.get(q.record.id)!;
      const duties = (Object.keys(NAMES) as Duty[]).map((k) => `${NAMES[k]} ${m[k]}`).join(', ');
      const worked = m.scout + m.guard + m.rescue > 0;
      this.w.notify(q, `Hộ tống dược xa · ${won ? 'Tới nơi' : result} · Công của bạn: ${duties}.`, 'quest');
      if (won && worked && gap(q, [r.x, r.z]) <= 40) this.w.expeditions.award(q, 'escort');
    }
  }
}
