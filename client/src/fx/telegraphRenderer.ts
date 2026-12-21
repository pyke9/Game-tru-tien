import * as THREE from 'three';
import type { CombatEvent } from '../../../shared/protocol';
import type { Heightfield } from '../../../shared/terrain';
import { MonsterView, type UnitView } from '../entities/avatar';
import { createGroundDecal, type GroundDecalHandle } from './groundDecalView';
import type { DecalShape } from './groundDecal';

type TelegraphEvent = Extract<CombatEvent, { k: 'tg' }>;

interface ActiveTelegraph {
  decal: GroundDecalHandle;
  at: number;
}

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
    this.cancel(ev.s, 0);
    const shape: DecalShape =
      ev.sh === 'cone'
        ? { kind: 'cone', r: ev.r, angle: ev.a ?? Math.PI / 3 }
        : ev.sh === 'line'
          ? { kind: 'line', len: ev.r, width: ev.w ?? Math.max(1, ev.r * 0.35) }
          : { kind: 'circle', r: ev.r };
    const received = this.serverNow();
    const decal = createGroundDecal(this.scene, this.hf, shape, { x: ev.x, z: ev.z }, ev.yaw, 0xff5a2a, received, ev.at);
    this.active.set(ev.s, { decal, at: ev.at });
    const left = Math.max(0, (ev.at - received) / 1000);
    const view = this.viewOf(ev.s);
    if (view instanceof MonsterView) view.charge(left);
  }

  cancel(sourceId: number, _fade = 0.12): void {
    const active = this.active.get(sourceId);
    if (!active) return;
    // `tgx` yêu cầu xóa ngay; handle không còn trong active map nên không có vòng update để fade tiếp.
    active.decal.dispose();
    this.active.delete(sourceId);
    const view = this.viewOf(sourceId);
    if (view instanceof MonsterView) view.charge(0);
  }

  update(): void {
    const now = this.serverNow();
    for (const [id, active] of this.active) {
      active.decal.update(now);
      // Giữ tới sau nổ ngắn để client nhận `use`, rồi fade nếu packet hủy không tới.
      if (now >= active.at + 250) this.cancel(id, 0.12);
    }
  }

  dispose(): void {
    for (const active of this.active.values()) active.decal.dispose();
    this.active.clear();
  }
}
