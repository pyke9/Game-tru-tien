import * as THREE from 'three';
import { getSect } from '../../../shared/data/sects';
import { npcLod, type Lod } from '../entities/lod';
import { proceduralFactory, type CharacterView, type ModelFactory, type NpcStyle } from '../entities/modelApi';
import { seedFromId } from '../entities/motion/expression';
import { GuestWatch, type Guest } from '../entities/motion/lookAt';

/**
 * Cư dân phụ ở quảng trường: chỉ để thôn có người qua lại, không bảng tên, không bấm được, không có trên bản đồ.
 * Đứng cách mọi NPC có việc và ngoài lối từ giữa quảng trường tới họ (`tests/residents.test.ts`).
 */
export interface Resident { id: string; x: number; z: number; /** Nhìn về đâu. */ face: readonly [number, number]; look?: NpcStyle; /** Đang nói chuyện với ai. */ mate?: string }
export const RESIDENTS: readonly Resident[] = [
  { id: 'khach_buon', x: 8.2, z: 22.6, face: [9.8, 23.2], look: 'merchant', mate: 'nong_dan' },
  { id: 'nong_dan', x: 9.8, z: 23.2, face: [8.2, 22.6], look: 'wounded', mate: 'khach_buon' },
  { id: 'de_tu', x: -8, z: -24, face: [-3, -8] },
];
/** Chỉ đổi có mặt hay vắng mặt khi người chơi ở xa chừng này mét, để không ai hiện ra hay biến mất ngay trước mắt. */
export const SWAP = 30;
/** Hai người nói chuyện: mỗi lượt nói bao lâu, và nghỉ im bao lâu sau mỗi hai lượt (giây). */
const TURN = 5;
const QUIET = 9;

/** Ai đang nói trong cặp lúc `time`: 0, 1, hoặc null là cả hai im. */
export function chatTurn(time: number): 0 | 1 | null {
  const t = time % (TURN * 2 + QUIET);
  return t < TURN ? 0 : t < TURN * 2 ? 1 : null;
}

/** Người ở `p` có chắn tầm nhìn từ camera tới `npc` không (nhìn từ trên xuống, chừa `r` mét mỗi bên). */
export function blocksView(p: { x: number; z: number }, cam: { x: number; z: number }, npc: { x: number; z: number }, r = 0.9): boolean {
  const [dx, dz] = [npc.x - cam.x, npc.z - cam.z], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - cam.x) * dx + (p.z - cam.z) * dz) / l2)) : 0;
  return Math.hypot(cam.x + dx * t - p.x, cam.z + dz * t - p.z) < r;
}

interface Item { def: Resident; root: THREE.Group; model: CharacterView; watch: GuestWatch; lod: Lod; here: boolean }

export class Residents {
  readonly items: Item[];
  /** Tắt để đo cảnh khi không có cư dân. */
  enabled = true;

  constructor(scene: THREE.Scene, heightAt: (x: number, z: number) => number, factory: ModelFactory = proceduralFactory) {
    this.items = RESIDENTS.map((def) => {
      const root = new THREE.Group(), model = factory.character(getSect('lang_tieu')!, undefined, def.look);
      model.near?.(Infinity);
      model.setBlinkSeed(seedFromId(def.id));
      root.add(model.root);
      root.position.set(def.x, heightAt(def.x, def.z), def.z);
      root.rotation.y = Math.atan2(def.face[0] - def.x, def.face[1] - def.z);
      root.visible = false;
      scene.add(root);
      return { def, root, model, watch: new GuestWatch(), lod: 'full', here: true };
    });
  }

  /**
   * `reach`: tầm hiện NPC của mức đồ họa. `indoors`: đêm hoặc mưa thì họ về nhà. `talk`: NPC người chơi đang nói chuyện,
   * ai đứng chắn giữa camera và người đó thì tạm ẩn.
   */
  update(dt: number, time: number, player: { x: number; z: number }, camera: { x: number; z: number }, reach: number, indoors: boolean, guests: readonly Guest[], talk: { x: number; z: number } | null): void {
    const turn = chatTurn(time);
    for (const it of this.items) {
      const { def, root, model } = it, p = root.position;
      const dist = Math.hypot(player.x - def.x, player.z - def.z);
      if (dist > SWAP) it.here = !indoors;
      model.near?.(it.here && dist < 120 ? Math.round(dist / 5) * 5 + 20 : Infinity);
      root.visible = this.enabled && it.here && dist < reach && !(talk && blocksView(def, camera, talk));
      if (!root.visible) continue;
      const lod = npcLod(Math.hypot(camera.x - p.x, camera.z - p.z), it.lod);
      if (lod !== it.lod) {
        it.lod = lod;
        model.root.visible = lod !== 'hidden';
        if (lod !== 'hidden') model.setLod(lod);
      }
      if (it.lod === 'hidden') continue;
      const self = { x: p.x, y: p.y + 1.6, z: p.z }, mate = this.items.find((o) => o.def.id === def.mate);
      const talking = !!mate && turn !== null;
      const first = !!mate && def.id < mate.def.id;
      const guest = it.watch.pick(self, root.rotation.y, guests, time);
      const other = talking ? { x: mate.root.position.x, y: mate.root.position.y + 1.6, z: mate.root.position.z } : guest;
      model.setLookCandidates({ self, forwardYaw: root.rotation.y, target: null, npcDialog: other, nearestAvatar: null });
      model.update(dt, { speed: 0, flying: false, grounded: true, vy: 0, talking, speech: talking ? ((turn === 0) === first ? 'speak' : 'listen') : undefined }, time);
    }
  }

  dispose(): void {
    for (const it of this.items) {
      it.root.removeFromParent();
      it.model.dispose();
    }
  }
}
