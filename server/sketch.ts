import { SIM_HZ } from '../shared/constants';
import { SKETCHES } from '../shared/data/npcStory';
import { getNpc } from '../shared/data/npcs';
import type { ServerMessage } from '../shared/protocol';
import { beastName, readSketch, SKETCH_NEAR, SKETCH_NPC, type SketchSave } from '../shared/sketch';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import type { Vec3 } from './units';

export interface SketchWorld {
  readonly tick: number;
  readonly monsters: { near(p: Vec3, radius: number): Iterable<Monster> };
  readonly items: { npcInRange(p: PlayerSession, npcId: unknown): unknown };
  send(p: PlayerSession, m: ServerMessage): void;
  notify(p: PlayerSession, text: string, kind: 'quest'): void;
  persist(p: PlayerSession): void;
}

/** Gặp yêu thú ngoài bãi, về kể cho Tố Lam thì nàng vẽ lại. Mỗi loài một lần cho mỗi nhân vật. */
export class SketchSystem {
  constructor(private world: SketchWorld) {}

  private data(p: PlayerSession): SketchSave {
    return (p.record.sketch ??= readSketch());
  }
  send(p: PlayerSession): void {
    this.world.send(p, { t: 'sketch', view: this.data(p) });
  }
  private changed(p: PlayerSession): void {
    this.world.persist(p);
    this.send(p);
  }

  /** Mỗi giây nhìn quanh một lần, rải theo id để không dồn vào một tick. */
  update(p: PlayerSession): void {
    if (!p.alive || (this.world.tick + p.id) % SIM_HZ !== 0) return;
    const s = this.data(p);
    if (s.met.length === Object.keys(SKETCHES).length) return;
    for (const m of this.world.monsters.near(p.pos(), SKETCH_NEAR)) {
      const id = m.def.id;
      if (!m.alive || !(id in SKETCHES) || s.met.includes(id)) continue;
      s.met.push(id);
      this.world.notify(p, `Đã nhìn rõ ${m.name}. Về kể cho ${getNpc(SKETCH_NPC)!.name} nghe, nàng sẽ vẽ lại.`, 'quest');
      this.changed(p);
    }
  }

  tell(p: PlayerSession, beast: unknown): void {
    if (typeof beast !== 'string' || !Object.hasOwn(SKETCHES, beast)) return;
    const s = this.data(p);
    // Chưa gặp thì không có gì để kể; đã vẽ rồi thì thôi, không báo lại.
    if (!s.met.includes(beast) || s.drawn.includes(beast) || !this.world.items.npcInRange(p, SKETCH_NPC)) return;
    s.drawn.push(beast);
    this.world.notify(p, `Sổ quái có thêm bản phác họa ${beastName(beast)}.`, 'quest');
    this.changed(p);
  }
}
