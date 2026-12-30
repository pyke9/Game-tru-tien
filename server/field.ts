import { SIM_HZ } from '../shared/constants';
import {
  AID, ALWAYS_HERB, FIELD_NODES, HERB, ILLUSION, LEAD, SENSE, TELLS, VEIN_NAMES, VEINS, fieldNode, readField,
  type FieldNode, type FieldRunView, type FieldSave, type FieldView, type FlowerView, type NodeView,
} from '../shared/field';
import type { Point } from '../shared/expeditions';
import { getQuest } from '../shared/data/quests';
import { spawnState } from '../shared/movement';
import { PARTY_SHARE_RADIUS } from '../shared/social';
import type { Heightfield } from '../shared/terrain';
import type { PlayerSession } from './player';
import { secToTicks } from './units';
import type { World } from './world';

/** Bán kính gửi vật thể cho máy khách vẽ. */
const VIEW = 120;
const TRAVEL_KEY = 'field:vein';

interface Run {
  node: FieldNode;
  until: number;
  step: number;
  /** Tick kế tiếp có việc: sét nhắm lại, hoặc hết choáng ảo ảnh. */
  next: number;
  bolt?: { at: Point; hit: number; target: number };
  flowers?: FlowerView[];
  real?: number;
  pulse?: number;
}

const gap = (p: PlayerSession, [x, z]: Point) => Math.hypot(p.state.x - x, p.state.z - z);
const save = (p: PlayerSession): FieldSave => (p.record.field ??= readField());

/**
 * Dẫn sét, giải ảo, dò linh mạch, hái thảo theo thời tiết và người cũ gặp lại.
 * Lượt đang làm chỉ nằm trong bộ nhớ, tính theo tổ đội (hoặc theo nhân vật nếu đi một mình) nên rớt mạng vào lại vẫn tiếp tục;
 * thứ đã xong ghi ngay vào nhật ký nhiệm vụ hoặc `record.field`.
 */
export class FieldSystem {
  private runs = new Map<string, Run>();
  private sent = new WeakMap<PlayerSession, string>();
  private pause = new Map<string, number>();

  constructor(private w: World, private hf: Heightfield, private rng: () => number) {}

  /** Tổ đội cùng làm chung một lượt; linh mạch là việc của riêng từng người. */
  private owner(p: PlayerSession, node: FieldNode): string {
    return (p.party !== null && node.kind !== 'vein' ? 'g' + p.party : 'p' + p.record.id) + ':' + node.id;
  }
  private crew(key: string, node: FieldNode): PlayerSession[] {
    return [...this.w.sessions.values()].filter((q) => this.owner(q, node) === key);
  }

  /** Việc của nhiệm vụ tại nơi này: null là chưa nhận. */
  private task(p: PlayerSession, n: FieldNode): 'idle' | 'done' | null {
    const id = n.site + '_relic';
    if (p.record.quests.done.includes(id)) return 'done';
    const prog = p.record.quests.active[id];
    const i = getQuest(id)?.objectives.findIndex((o) => o.type === 'field') ?? -1;
    if (!prog || i < 0) return null;
    return (prog[i] ?? 0) & (1 << n.index!) ? 'done' : 'idle';
  }

  private get climate() {
    return this.w.environment.climate;
  }
  private get wet(): boolean {
    return ['rain', 'fog', 'snow'].includes(this.climate?.kind ?? '');
  }
  /** Dấu của lần mọc hiện tại; hái rồi thì chờ đợt ẩm sau (hoặc ngày sau với khóm sau thác). */
  private crop(id: string): number {
    return id === ALWAYS_HERB ? this.w.daily.resetAt : (this.climate?.startMs ?? 0);
  }

  private node(p: PlayerSession, n: FieldNode): NodeView | null {
    const base = { id: n.id, kind: n.kind, at: n.at };
    const s = save(p);
    switch (n.kind) {
      case 'rod':
      case 'lamp': {
        const state = this.task(p, n);
        const running = this.runs.has(this.owner(p, n));
        if (!state && !running) return { ...base, state: 'locked', prompt: '', reach: 0 };
        if (state === 'done' || running) return { ...base, state: state === 'done' ? 'done' : 'idle', prompt: '', reach: 0 };
        return { ...base, state: 'idle', prompt: n.kind === 'rod' ? 'Cắm bùa dẫn sét' : 'Châm hương giải mộng', reach: 3 };
      }
      case 'vein': {
        if (p.level < SENSE.level) return { ...base, state: 'locked', prompt: 'Đất rung nhẹ dưới chân · Trúc Cơ mới dò được', reach: SENSE.reach };
        if (!s.veins.includes(n.id)) return { ...base, state: 'idle', prompt: this.runs.has(this.owner(p, n)) ? 'Bấm khi vòng sáng khép lại' : 'Thả linh thức dò mạch', reach: SENSE.reach };
        const other = VEINS.find((v) => v !== n && s.veins.includes(v.id));
        return { ...base, state: 'done', prompt: other ? `Độn mạch tới ${VEIN_NAMES[other.id]}` : 'Linh mạch đang dưỡng thương cho bạn', reach: SENSE.reach };
      }
      case 'herb': {
        const always = n.id === ALWAYS_HERB;
        if (!always && !this.wet) return { ...base, state: 'locked', prompt: 'Thảo khép lá, chỉ nở khi trời ẩm', reach: 3 };
        if (s.herbs[n.id] === this.crop(n.id)) return { ...base, state: 'done', prompt: always ? 'Đã hái hôm nay' : 'Đã hái đợt này', reach: 3 };
        return { ...base, state: 'idle', prompt: 'Hái Vũ Lộ Thảo', reach: 3 };
      }
      case 'friend': {
        const j = p.record.journey;
        const who = s.aid?.from ?? j?.branch;
        if (!who || (!s.aid && (!j || ['alarm', 'boar', 'choice', 'rescue', 'gate', 'chief'].includes(j.stage)))) return null;
        const name = who === 'rescue' ? 'người dân bạn đã cứu' : 'đội giữ cổng';
        return { ...base, who, state: s.aid ? 'done' : 'idle', reach: 4, prompt: !s.aid ? `Gặp lại ${name}` : s.aid.left ? (who === 'rescue' ? 'Thuốc đã sẵn, cứ yên tâm vào cốc' : 'Cung đã giương, chờ hiệu của bạn') : 'Chúc bạn thượng lộ bình an' };
      }
    }
    return null;
  }

  view(p: PlayerSession): FieldView {
    const nodes: NodeView[] = [];
    let run: FieldRunView | undefined;
    let best = 40;
    for (const n of FIELD_NODES) {
      const d = gap(p, n.at);
      if (d > VIEW) continue;
      const v = this.node(p, n);
      if (v) nodes.push(v);
      const r = this.runs.get(this.owner(p, n));
      if (!r || d >= best) continue;
      best = d;
      run = {
        id: n.id, kind: n.kind as FieldRunView['kind'], until: r.until, step: r.step,
        of: n.kind === 'rod' ? LEAD.strikes : n.kind === 'lamp' ? ILLUSION.rounds : SENSE.hits,
        hint: n.kind === 'rod' ? 'Đứng cạnh cột cho sét nhắm, rồi rời vòng sáng trước khi nó giáng.'
          : n.kind === 'lamp' ? TELLS[n.index!] : 'Bấm E đúng lúc vòng sáng khép vào tâm.',
        ...(r.bolt ? { bolt: { at: r.bolt.at, hit: r.bolt.hit } } : {}),
        ...(r.flowers ? { flowers: r.flowers } : {}),
        ...(r.pulse !== undefined ? { pulse: r.pulse } : {}),
      };
    }
    const cart = this.w.escort.view(p);
    nodes.push(...this.w.escort.nodes(p));
    const { aid } = save(p);
    return { nodes, run, ...(cart ? { cart } : {}), ...(aid ? { aid } : {}), wet: this.wet };
  }

  /** Chỉ gửi khi có gì đổi. */
  private send(p: PlayerSession): void {
    const view = this.view(p);
    const text = JSON.stringify(view);
    if (this.sent.get(p) === text) return;
    this.sent.set(p, text);
    this.w.send(p, { t: 'field', view });
  }

  action(p: PlayerSession, id: unknown, pick: unknown): void {
    if (typeof id !== 'string') return;
    const no = (text: string) => this.w.notice(p, text);
    if (!p.alive || p.state.flying || p.tradeWith !== null) return no('Cần đứng trên đất.');
    if (id.startsWith('escort_')) return this.w.escort.act(p, id);
    const n = fieldNode(id);
    const v = n && this.node(p, n);
    if (!n || !v || this.w.inTrial(p)) return;
    const key = this.owner(p, n);
    const run = this.runs.get(key);
    if (run && n.kind === 'vein') return this.tap(p, key, run);
    if (run && n.kind === 'lamp') return this.choose(p, key, run, pick);
    if (run || v.state === 'locked' || gap(p, n.at) > v.reach + 0.5) return;
    if ((this.pause.get(key) ?? 0) > this.w.tick) return no('Linh khí còn loạn, đợi một chút.');
    switch (n.kind) {
      case 'rod':
        if (v.state === 'idle') this.runs.set(key, { node: n, step: 0, until: this.w.tick + secToTicks(LEAD.seconds), next: this.w.tick + secToTicks(LEAD.gap) });
        break;
      case 'lamp':
        if (v.state === 'idle') this.runs.set(key, this.bloom({ node: n, step: 0, until: this.w.tick + secToTicks(ILLUSION.seconds), next: 0 }));
        break;
      case 'vein':
        if (v.state === 'idle') this.runs.set(key, { node: n, step: 0, until: this.w.tick + secToTicks(SENSE.period * (SENSE.hits + 1)), next: 0, pulse: this.w.tick });
        else this.ride(p, n);
        break;
      case 'herb':
        if (v.state === 'idle') this.gather(p, n);
        break;
      case 'friend':
        if (v.state === 'idle') this.meet(p, v.who!);
        break;
    }
    this.send(p);
  }

  // ---------- Dẫn sét ----------

  private lead(key: string, r: Run, near: PlayerSession[]): void {
    const { tick } = this.w;
    const { node } = r;
    if (r.bolt && tick >= r.bolt.hit) {
      const { at, target } = r.bolt;
      r.bolt = undefined;
      r.next = tick + secToTicks(LEAD.gap);
      this.w.combat.emit({ k: 'bolt', s: target, sh: 'circle', x: at[0], z: at[1], yaw: 0, r: LEAD.radius }, { x: at[0], y: 0, z: at[1] });
      const burnt = near.filter((q) => gap(q, at) <= LEAD.radius);
      for (const q of burnt) this.hurt(q, LEAD.burn);
      if (Math.hypot(at[0] - node.at[0], at[1] - node.at[1]) > LEAD.reach) {
        for (const q of near) this.w.notice(q, 'Sét rơi xa cột. Hãy dụ nó khi đứng cạnh cột.');
      } else if (burnt.length) {
        for (const q of near) this.w.notice(q, 'Sét đánh trúng người, cột không nhận được. Rời vòng sớm hơn.');
      } else if (++r.step >= LEAD.strikes) {
        this.finish(key, r, near);
      }
      return;
    }
    if (r.bolt || tick < r.next) return;
    // Sét nhắm người đứng gần cột nhất, nên cả đội có thể thay nhau dụ.
    const q = near.reduce((a, b) => (gap(b, node.at) < gap(a, node.at) ? b : a));
    r.bolt = { at: [q.state.x, q.state.z], hit: tick + secToTicks(LEAD.windup), target: q.id };
  }

  /** Mất một phần sinh lực nhưng không kết liễu. */
  private hurt(p: PlayerSession, part: number): void {
    const amount = Math.min(p.hp - 1, Math.ceil(p.maxHp * part));
    if (amount > 0) this.w.combat.applyDamage(null, p, { amount, miss: false, crit: false }, true);
  }

  // ---------- Giải ảo ----------

  private bloom(r: Run): Run {
    const { flowers: n, ring } = ILLUSION;
    const turn = this.rng() * Math.PI * 2;
    r.real = Math.floor(this.rng() * n) % n;
    r.flowers = Array.from({ length: n }, (_, i): FlowerView => {
      const a = turn + (i / n) * Math.PI * 2;
      const real = i === r.real;
      const rule = r.node.index!;
      const flip = () => this.rng() < 0.5;
      // Dấu hiệu đúng theo lời hương; hai dấu còn lại lẫn lộn để không đoán mò được.
      return {
        at: [r.node.at[0] + Math.cos(a) * ring, r.node.at[1] + Math.sin(a) * ring],
        petals: rule === 0 ? (real ? 5 : flip() ? 4 : 7) : flip() ? 5 : 4,
        still: rule === 1 ? real : flip(),
        shade: rule === 2 ? real : flip(),
      };
    });
    return r;
  }

  private choose(p: PlayerSession, key: string, r: Run, pick: unknown): void {
    const f = typeof pick === 'number' ? r.flowers?.[pick] : undefined;
    if (!f || this.w.tick < r.next || gap(p, f.at) > ILLUSION.touch + 0.6) return;
    const near = this.crew(key, r.node);
    if (pick === r.real) {
      if (++r.step >= ILLUSION.rounds) return this.finish(key, r, near);
      for (const q of near) this.w.notify(q, 'Một lớp mộng đã tan.', 'quest');
    } else {
      this.hurt(p, ILLUSION.burn);
      r.next = this.w.tick + secToTicks(ILLUSION.pause);
      this.w.notice(p, 'Ảo ảnh vỡ ra và đổi chỗ. ' + TELLS[r.node.index!]);
    }
    this.bloom(r);
    for (const q of near) this.send(q);
  }

  /** Xong một điểm: người khởi xướng và đồng đội ở gần đang làm nhiệm vụ này đều được tính. */
  private finish(key: string, r: Run, near: PlayerSession[]): void {
    this.runs.delete(key);
    for (const q of near) {
      if (gap(q, r.node.at) <= PARTY_SHARE_RADIUS) this.w.quests.onField(q, r.node.site!, r.node.index!);
      this.send(q);
    }
  }

  // ---------- Linh mạch ----------

  private tap(p: PlayerSession, key: string, r: Run): void {
    if (gap(p, r.node.at) > SENSE.reach + 0.5) return;
    const t = (this.w.tick - r.pulse!) / SIM_HZ;
    // Nhịp thứ step khép lại ở giây (step + 1) × period; bù một chút cho độ trễ mạng.
    const off = t - (r.step + 1) * SENSE.period;
    if (off < -SENSE.window || off > SENSE.late) return this.slip(p, key, 'Lỡ nhịp, linh khí dội ngược.');
    if (++r.step < SENSE.hits) return this.send(p);
    this.runs.delete(key);
    const s = save(p);
    if (!s.veins.includes(r.node.id)) s.veins.push(r.node.id);
    this.w.persist(p);
    this.w.notify(p, `Đã khai ${VEIN_NAMES[r.node.id]}. Đứng ở đây để dưỡng thương${s.veins.length > 1 ? ', bấm E để độn sang mạch kia' : '; khai thêm một mạch để đi lại giữa hai nơi'}.`, 'quest');
    this.send(p);
  }

  private slip(p: PlayerSession, key: string, text: string): void {
    this.runs.delete(key);
    this.pause.set(key, this.w.tick + secToTicks(SENSE.pause));
    p.mp = Math.max(0, p.mp - Math.ceil(p.maxMp * SENSE.burnMp));
    this.w.notice(p, text + ' Đợi vài giây rồi thử lại.');
    this.send(p);
  }

  private ride(p: PlayerSession, from: FieldNode): void {
    const to = VEINS.find((v) => v !== from && save(p).veins.includes(v.id));
    if (!to) return;
    const wait = (p.cooldowns.get(TRAVEL_KEY) ?? 0) - this.w.tick;
    if (this.w.tick - p.lastCombatTick < secToTicks(6)) return this.w.notice(p, 'Đang giao chiến, không thể độn mạch.');
    if (wait > 0) return this.w.notice(p, `Mạch đang tụ lại, còn ${Math.ceil(wait / SIM_HZ)} giây.`);
    p.cooldowns.set(TRAVEL_KEY, this.w.tick + secToTicks(SENSE.travelCooldown));
    this.w.mounts.forceDismount(p, 'skill');
    p.inputs.length = 0;
    p.state = spawnState(this.hf, to.at[0], to.at[1]);
    this.w.notify(p, `Đã tới ${VEIN_NAMES[to.id]}.`, 'quest');
  }

  // ---------- Thảo và người cũ ----------

  private gather(p: PlayerSession, n: FieldNode): void {
    save(p).herbs[n.id] = this.crop(n.id);
    const count = n.id === ALWAYS_HERB ? HERB.always : HERB.wet;
    this.w.grantItem(p, HERB.item, count);
    this.w.items.changed(p);
    this.w.notify(p, `Hái được Vũ Lộ Thảo ×${count}. Thanh Y luyện được đan từ thảo này.`, 'loot');
  }

  private meet(p: PlayerSession, from: 'rescue' | 'gate'): void {
    save(p).aid = { from, left: true };
    const gift = AID.gifts[from];
    this.w.grantItem(p, gift.id, gift.n);
    this.w.items.changed(p);
    this.w.notify(p, from === 'rescue'
      ? 'Người dân: Hôm đó không có bạn thì tôi đã nằm lại dốc. Tôi sắc sẵn thuốc, khi nào nguy tôi ném vào cho.'
      : 'Đội giữ cổng: Cổng còn là nhờ bạn. Chúng tôi phục trên triền núi, nó nổi điên là bắn ngay.', 'quest');
  }

  private aid(p: PlayerSession): void {
    const a = p.record.field?.aid;
    if (!a?.left || !p.alive || p.lastCombatTick < this.w.tick - secToTicks(6)) return;
    let boss;
    for (const m of this.w.monsters.near(p.state, AID.range)) if (m.alive && m.def.id === AID.boss && m.state === 'chase' && m.threat.has(p.id)) boss = m;
    if (!boss) return;
    if (a.from === 'rescue') {
      if (p.hp > p.maxHp * AID.healBelow) return;
      this.w.combat.heal(p, p, Math.ceil(p.maxHp * AID.heal), false, false);
      this.w.notify(p, 'Người dân bạn cứu ném túi thuốc vào trận!', 'quest');
    } else {
      if (boss.hp > boss.maxHp * AID.volleyBelow || boss.breakReady > this.w.tick) return;
      this.w.combat.breakGuard(p, boss);
      this.w.notify(p, 'Tên hiệu của đội giữ cổng găm vào chân Lang Vương. Đánh đi!', 'quest');
    }
    a.left = false;
    this.w.persist(p);
    this.send(p);
  }

  // ---------- Mỗi tick ----------

  update(): void {
    const { tick } = this.w;
    for (const [key, r] of this.runs) {
      const crew = this.crew(key, r.node);
      const at = r.node.at;
      if (r.node.kind === 'vein') {
        const p = crew[0];
        // Rớt mạng giữa chừng: bỏ lượt, không phạt; vào lại dò từ đầu.
        if (!p) this.runs.delete(key);
        else if (!p.alive || gap(p, at) > SENSE.reach + 1.5) this.slip(p, key, 'Bạn rời khỏi mạch.');
        else if (tick - r.pulse! > ((r.step + 1) * SENSE.period + SENSE.late) * SIM_HZ) this.slip(p, key, 'Lỡ nhịp, linh khí dội ngược.');
        continue;
      }
      const leave = r.node.kind === 'rod' ? LEAD.leave : ILLUSION.leave;
      const near = crew.filter((q) => q.alive && !q.state.flying && gap(q, at) <= leave);
      if (tick >= r.until || (crew.length && !near.length)) {
        this.runs.delete(key);
        for (const q of crew) {
          this.w.notice(q, tick >= r.until ? 'Bùa đã tàn. Có thể thử lại ngay.' : 'Cả đội đã rời chỗ. Có thể thử lại ngay.');
          this.send(q);
        }
        continue;
      }
      if (r.node.kind !== 'rod' || !near.length) continue;
      const before = r.bolt;
      this.lead(key, r, near);
      if (before !== r.bolt) for (const q of crew) this.send(q);
    }
    if (tick % 10 === 0) for (const p of this.w.sessions.values()) this.aid(p);
    if (tick % SIM_HZ) return;
    for (const p of this.w.sessions.values()) {
      if (p.alive && p.record.field?.veins.length && tick - p.lastCombatTick >= secToTicks(6)
        && VEINS.some((v) => gap(p, v.at) <= SENSE.mend && p.record.field!.veins.includes(v.id))) {
        p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * SENSE.heal));
        p.mp = Math.min(p.maxMp, p.mp + Math.ceil(p.maxMp * SENSE.heal));
      }
      this.send(p);
    }
    for (const [key, t] of this.pause) if (t <= tick) this.pause.delete(key);
  }
}
