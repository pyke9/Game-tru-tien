import * as THREE from 'three';
import type { CombatEvent } from '../../../shared/protocol';
import { DASH_SPEED, inTelegraph, isDash, isHealZone, PLAYER_BODY, type TelegraphDef } from '../../../shared/telegraph';
import type { Heightfield } from '../../../shared/terrain';
import { MonsterView, type UnitView } from '../entities/avatar';
import { createGroundDecal, type GroundDecalHandle } from './groundDecalView';
import type { DecalShape } from './groundDecal';
import { audio, type VoiceHandle } from '../audio/audio';

type TelegraphEvent = Extract<CombatEvent, { k: 'tg' }>;

interface ActiveTelegraph {
  decal: GroundDecalHandle;
  from: number;
  at: number;
  voice: VoiceHandle | null;
  /** Lúc gỡ vệt nếu không có gì khác xảy ra; tan dần trong `AFTER` ms cuối. */
  until: number;
  released: boolean;
  fading: boolean;
  kind: 'zone' | 'dash' | 'heal';
  zone: TelegraphDef & { x: number; z: number; yaw: number };
  /** Mình đã từng đứng trong vùng này từ lúc nó hiện. */
  threatened: boolean;
}

/** Vệt còn lại sau khi vùng nổ (ms), đủ để thấy đòn rơi ở đâu. */
const AFTER = 250;

/** Telegraph client-side bám server clock; một monster chỉ có tối đa một vùng cảnh báo. */
export class TelegraphRenderer {
  private active = new Map<number, ActiveTelegraph>();

  constructor(
    private scene: THREE.Scene,
    private hf: Heightfield,
    private serverNow: () => number,
    private viewOf: (id: number) => UnitView | undefined,
  ) {}

  show(ev: TelegraphEvent): void {
    this.remove(ev.s);
    const shape: DecalShape =
      ev.sh === 'cone'
        ? { kind: 'cone', r: ev.r, angle: ev.a ?? Math.PI / 3 }
        : ev.sh === 'line'
          ? { kind: 'line', len: ev.r, width: ev.w ?? Math.max(1, ev.r * 0.35) }
          : { kind: 'circle', r: ev.r };
    const received = this.serverNow();
    const view = this.viewOf(ev.s);
    const id = view instanceof MonsterView ? view.def.id : '';
    const kind = isHealZone(id) ? 'heal' : isDash(id, ev.sh) ? 'dash' : 'zone';
    const decal = createGroundDecal(this.scene, this.hf, shape, { x: ev.x, z: ev.z }, ev.yaw, kind === 'heal' ? 0x4fe08a : 0xff5a2a, received, ev.at, {
      style: kind === 'heal' ? 'heal' : 'danger',
      pad: kind === 'heal' ? 0 : PLAYER_BODY,
    });
    const left = Math.max(0, (ev.at - received) / 1000);
    const voice = kind === 'heal' ? null : audio.threat(kind, view?.root.position ?? ev, left);
    this.active.set(ev.s, {
      decal, voice, from: received, at: ev.at, until: ev.at + AFTER, released: false, fading: false, kind, threatened: false,
      zone: { shape: ev.sh, r: ev.r, angle: ev.a, width: ev.w, x: ev.x, z: ev.z, yaw: ev.yaw },
    });
    if (view instanceof MonsterView) view.charge(left, ev.p);
  }

  /**
   * Đòn đã ra. Vệt của cú lao giữ tới khi thân quái chạy hết đường vì chỗ đó vẫn còn nguy hiểm; vùng khác nháy rồi tan.
   * `delay` là độ trễ hình của quái (ms).
   */
  release(sourceId: number, delay: number): ActiveTelegraph['kind'] | null {
    const active = this.active.get(sourceId);
    if (!active) return null;
    const now = this.serverNow();
    active.until = now + AFTER + (active.kind === 'dash' ? (active.zone.r / DASH_SPEED) * 1000 + delay : 0);
    active.released = true;
    return active.kind;
  }

  /** Mình đã rời khỏi vùng từng nhắm trúng mình; chỉ dùng khi server không báo đòn trúng. */
  escaped(sourceId: number, me: { x: number; z: number }): boolean {
    const active = this.active.get(sourceId);
    return !!active && active.kind !== 'heal' && active.threatened && !inside(active, me);
  }

  /** Hủy khi chiêu bị ngắt, quái chết hoặc rời tầm nhìn. */
  cancel(sourceId: number): void {
    if (!this.active.has(sourceId)) return;
    this.remove(sourceId);
    const view = this.viewOf(sourceId);
    if (view instanceof MonsterView) view.charge(0);
  }

  /** Cú lao dừng giữa đường (đâm tường): gỡ vệt, không đụng tới tư thế đang phát. */
  end(sourceId: number): void {
    this.remove(sourceId);
  }

  update(me?: { x: number; z: number }): void {
    const now = this.serverNow();
    for (const [id, active] of this.active) {
      if (active.released && !active.fading && now >= active.until - AFTER) {
        active.fading = true;
        active.decal.stop(AFTER / 1000);
      }
      active.decal.update(now);
      if (me && now < active.until && !active.threatened) active.threatened = inside(active, me);
      if (now >= active.until) this.remove(id);
    }
  }

  /** Vùng nguy hiểm sắp nổ sớm nhất mà mình đang đứng trong; `left` 1 → 0. */
  threat(me: { x: number; z: number }): { x: number; z: number; left: number } | null {
    const now = this.serverNow();
    let first: ActiveTelegraph | null = null;
    for (const a of this.active.values()) if (a.kind !== 'heal' && now < a.at && (!first || a.at < first.at) && inside(a, me)) first = a;
    return first && { x: first.zone.x, z: first.zone.z, left: Math.min(1, (first.at - now) / Math.max(1, first.at - first.from)) };
  }

  private remove(id: number): void {
    const a = this.active.get(id);
    a?.decal.dispose();
    // Đòn đã ra thì tiếng tự hết; bị ngắt trước đó thì tắt ngay.
    if (a && this.serverNow() < a.at) a.voice?.stop(0.08);
    this.active.delete(id);
  }

  dispose(): void {
    for (const id of [...this.active.keys()]) this.remove(id);
  }
}

function inside(a: ActiveTelegraph, p: { x: number; z: number }): boolean {
  return inTelegraph(a.zone, a.zone.x, a.zone.z, a.zone.yaw, p.x, p.z, PLAYER_BODY);
}
