import { ALERT_BY, ALERT_MS } from '../shared/data/npcAlert';
import { BANTERS, BANTER_PAIR, BANTER_REST, banterMs } from '../shared/data/npcBanter';
import { NPC_INTERACT_RANGE, getNpc, type NpcDef } from '../shared/data/npcs';
import { NPC_HURRY, PATROLS, SHELTERS, isNpc, legTime, npcSpot, type NpcLeg, type NpcLifeView, type NpcSpot } from '../shared/npcLife';
import type { ServerMessage } from '../shared/protocol';
import type { PlayerSession } from './player';

export interface LifeWorld {
  sessions: ReadonlyMap<number, PlayerSession>;
  broadcast(msg: ServerMessage): void;
  /** Trời đang mưa; boss thế giới đang có mặt và lúc từng con xuất hiện. */
  sense?(): { rain: boolean; bosses: readonly { id: string; at: number }[] };
}

/** Đi quá tầm nói chuyện chừng này mét thì NPC thôi đợi (client tự đóng hội thoại ở +2 m). */
const LET_GO = NPC_INTERACT_RANGE + 3;
/** Nói chuyện xong còn đứng lại ít nhất chừng này (ms). */
const PAUSE = 5000;
/** Tạnh mưa bao lâu thì ra khỏi chỗ trú (ms). */
const DRY = 8000;
/** Boss đã có mặt lâu hơn chừng này (server vừa khởi động lại) thì không báo động nữa. */
const FRESH = 20_000;

interface Round { post: 0 | 1; until: number | null }

/** Lịch sinh hoạt của NPC. Không lưu xuống đĩa: khởi động lại thì mọi người bắt đầu từ chỗ quen. */
export class NpcLife {
  private readonly legs = new Map<string, NpcLeg>();
  /** Người chơi đang trò chuyện với ai; mỗi người giữ được một NPC. */
  private readonly holds = new Map<number, string>();
  /** Chốt đang đứng hoặc đang đi tới; `until` là lúc được rời đi, null là chưa tới nơi. */
  private readonly rounds = new Map<string, Round>();
  private dirty = false;
  private talk: { id: number; at: number } | null = null;
  private nextTalk = 0;
  private script = 0;
  private alert: { boss: string; at: number } | null = null;
  /** Lần xuất hiện mới nhất đã báo. */
  private warned = 0;
  private wetUntil = 0;

  constructor(private readonly world: LifeWorld, now = Date.now()) {
    for (const [id, posts] of Object.entries(PATROLS)) this.rounds.set(id, { post: 0, until: now + posts[0].stay * 1000 });
  }

  view(): NpcLifeView {
    return { legs: Object.fromEntries(this.legs), talk: this.talk, alert: this.alert };
  }
  spot(def: NpcDef, now = Date.now()): NpcSpot {
    return npcSpot(this.view(), def, now);
  }

  /** Client mở hoặc đóng hội thoại: NPC đang đi thì đứng lại đợi. */
  hold(p: PlayerSession, npc: unknown): void {
    const def = isNpc(npc) ? getNpc(npc)! : null;
    if (def && p.alive && this.near(p, def)) this.holds.set(p.id, def.id);
    else this.holds.delete(p.id);
    this.update(Date.now());
  }
  /** Lệnh thử: hết giờ đứng, đi sang chốt kia ngay. */
  skip(): void {
    for (const r of this.rounds.values()) if (r.until !== null) r.until = 0;
  }
  /** Lệnh thử: coi như đang mưa tới lúc `until`. */
  pretendRain(until: number): void {
    this.wetUntil = until;
  }
  leave(id: number): void {
    this.holds.delete(id);
  }
  private near(p: PlayerSession, def: NpcDef, now = Date.now()): boolean {
    const s = this.spot(def, now);
    return Math.hypot(p.state.x - s.x, p.state.z - s.z) <= LET_GO;
  }
  private held(id: string): boolean {
    for (const npc of this.holds.values()) if (npc === id) return true;
    return false;
  }

  update(now: number): void {
    for (const [pid, npc] of this.holds) {
      const p = this.world.sessions.get(pid);
      if (!p?.alive || p.ws.readyState !== p.ws.OPEN || !this.near(p, getNpc(npc)!, now)) this.holds.delete(pid);
    }
    const { rain, bosses } = this.world.sense?.() ?? { rain: false, bosses: [] };
    this.watchBosses(bosses, now);
    if (rain) this.wetUntil = now + DRY;
    for (const [id, round] of this.rounds) this.patrol(getNpc(id)!, round, now);
    for (const [id, dry] of Object.entries(SHELTERS)) {
      const def = getNpc(id)!, wet = now < this.wetUntil, to = wet ? dry : def;
      if (this.held(id)) this.stop(def, now);
      else if (wet || this.legs.has(id)) this.go(def, to.x, to.z, now, wet ? NPC_HURRY : undefined);
    }
    this.banter(now);
    if (!this.dirty) return;
    this.dirty = false;
    this.world.broadcast({ t: 'npcs', v: this.view() });
  }

  private patrol(def: NpcDef, round: Round, now: number): void {
    if (this.held(def.id)) {
      this.stop(def, now);
      // Nói xong không quay đi ngay.
      if (round.until !== null) round.until = Math.max(round.until, now + PAUSE);
      return;
    }
    const posts = PATROLS[def.id];
    if (this.alert && def.id === ALERT_BY) {
      // Bỏ dở vòng tuần tra, chạy về chốt; hết báo động thì đứng chốt trọn một lượt rồi mới đi tiếp.
      [round.post, round.until] = [0, null];
      this.go(def, posts[0].x, posts[0].z, now, NPC_HURRY);
      return;
    }
    if (round.until !== null && now >= round.until) [round.post, round.until] = [round.post ? 0 : 1, null];
    const post = posts[round.post];
    if (now >= this.go(def, post.x, post.z, now)) round.until ??= now + post.stay * 1000;
  }

  /** Lý Tuần Sơn vừa ghé chỗ Tố Lam thì hai người trò chuyện. Có người chơi bắt chuyện là thôi ngay, không nói tiếp đoạn dở. */
  private banter(now: number): void {
    const round = this.rounds.get(BANTER_PAIR[0])!;
    const mate = this.legs.get(BANTER_PAIR[1]), home = getNpc(BANTER_PAIR[1])!;
    const there = !mate || (mate.x1 === home.x && mate.z1 === home.z && now >= mate.at + legTime(mate));
    const together = !this.alert && there && round.post === 1 && round.until !== null && !BANTER_PAIR.some((id) => this.held(id));
    if (this.talk && (!together || now >= this.talk.at + banterMs(this.talk.id))) {
      this.talk = null;
      this.nextTalk = now + BANTER_REST;
      this.dirty = true;
      return;
    }
    if (this.talk || !together || now < this.nextTalk) return;
    this.talk = { id: this.script, at: now + 1000 };
    this.script = (this.script + 1) % BANTERS.length;
    // Nói xong mới đi.
    round.until = Math.max(round.until!, this.talk.at + banterMs(this.talk.id) + 3000);
    this.dirty = true;
  }

  /** Boss mới xuất hiện thì báo động; nó rời đi hay bị hạ, hoặc đã hô đủ lâu thì thôi. Hai con sát giờ nhau thì báo con sau. */
  private watchBosses(bosses: readonly { id: string; at: number }[], now: number): void {
    if (this.alert && (now >= this.alert.at + ALERT_MS || !bosses.some((b) => b.id === this.alert!.boss))) {
      this.alert = null;
      this.dirty = true;
    }
    const last = bosses.reduce<{ id: string; at: number } | null>((m, b) => (!m || b.at > m.at ? b : m), null);
    if (!last || last.at <= this.warned) return;
    this.warned = last.at;
    if (now - last.at > FRESH) return;
    this.alert = { boss: last.id, at: now };
    this.dirty = true;
  }

  /** Đi thẳng tới một chỗ, trả giờ tới nơi. Đang trên đường tới đó thì giữ nguyên chặng. */
  private go(def: NpcDef, x: number, z: number, now: number, v?: number): number {
    const l = this.legs.get(def.id) ?? { x0: def.x, z0: def.z, x1: def.x, z1: def.z, at: now };
    if (l.x1 === x && l.z1 === z && (l.v === v || now >= l.at + legTime(l))) return l.at + legTime(l);
    const at = this.spot(def, now);
    const next: NpcLeg = { x0: at.x, z0: at.z, x1: x, z1: z, at: now, ...(v ? { v } : {}) };
    this.legs.set(def.id, next);
    this.dirty = true;
    return now + legTime(next);
  }
  private stop(def: NpcDef, now: number): void {
    const s = this.spot(def, now);
    if (!s.moving) return;
    this.legs.set(def.id, { x0: s.x, z0: s.z, x1: s.x, z1: s.z, at: now });
    this.dirty = true;
  }
}
