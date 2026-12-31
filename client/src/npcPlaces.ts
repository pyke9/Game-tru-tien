import { getNpc } from '../../shared/data/npcs';
import { NO_LIFE, npcSpot, type NpcLifeView, type NpcSpot } from '../../shared/npcLife';

/** Chỗ đứng thật của NPC ở client: bản đồ, chỉ đường, tự đi, tương tác và hình vẽ đều hỏi ở đây. */
export const npcPlaces = {
  view: NO_LIFE as NpcLifeView,
  now: (): number => Date.now(),
  reset(now: () => number, view: NpcLifeView = NO_LIFE): void {
    this.now = now;
    this.view = view;
  },
  at(id: string): NpcSpot {
    return npcSpot(this.view, getNpc(id)!, this.now());
  },
};
