import * as THREE from 'three';
import type { BossPose } from '../../../shared/data/monsters';
import type { AttackState, Lod, MonsterView } from './modelApi';
import { holdModel } from './modelLibrary';
import type { Hold } from './modelQueue';

/** Quái xuất hiện khi file còn đang tải: giữ chỗ trống, tải xong thì hiện model thật thay vì kẹt ở bản tạm. Tải lỗi thì hiện bản tạm và vẫn chờ file về. */
export class LazyMonster implements MonsterView {
  readonly root = new THREE.Group();
  private view: MonsterView | null = null;
  private lod: Lod = 'full';
  private stance = false;
  private readonly hold: Hold;

  constructor(key: string, readonly height: number, private readonly make: () => MonsterView, now = false) {
    this.hold = holdModel(key, 0, () => this.show());
    if (now) this.show();
  }
  private show(): void {
    const old = this.view;
    const view = this.make();
    view.setLod?.(this.lod);
    view.setStance?.(this.stance);
    this.view = view;
    this.root.add(view.root);
    if (!old) return;
    this.root.remove(old.root);
    old.dispose();
  }
  update(dt: number, speed: number, dead: boolean, time: number): void { this.view?.update(dt, speed, dead, time); }
  playAttack(): void { this.view?.playAttack(); }
  charge(duration: number, pose?: BossPose): void { this.view?.charge(duration, pose); }
  setStance(on: boolean): void {
    this.stance = on;
    this.view?.setStance?.(on);
  }
  dash(): void { (this.view?.dash ?? this.view?.playAttack)?.call(this.view); }
  setLod(l: Lod): void {
    this.lod = l;
    this.view?.setLod?.(l);
  }
  attackTiming(): AttackState { return this.view?.attackTiming() ?? null; }
  setTimeScale(s: number): void { this.view?.setTimeScale(s); }
  flashHit(): void { this.view?.flashHit(); }
  knock(x: number, z: number): void { this.view?.knock(x, z); }
  near(dist: number): void { this.hold.near(dist); }
  dispose(): void {
    this.hold.drop();
    this.view?.dispose();
    this.root.removeFromParent();
  }
}
