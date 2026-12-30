import * as THREE from 'three';
import type { AttackState, Lod, MonsterView } from './modelApi';
import { onMonsterLoaded } from './modelLibrary';

/** Quái xuất hiện khi file còn đang tải: giữ chỗ trống, tải xong thì hiện model thật thay vì kẹt ở bản tạm. */
export class LazyMonster implements MonsterView {
  readonly root = new THREE.Group();
  private view: MonsterView | null = null;
  private lod: Lod = 'full';
  private readonly cancel: () => void;

  constructor(id: string, readonly height: number, make: () => MonsterView) {
    this.cancel = onMonsterLoaded(id, () => {
      this.view = make();
      this.view.setLod?.(this.lod);
      this.root.add(this.view.root);
    });
  }
  update(dt: number, speed: number, dead: boolean, time: number): void { this.view?.update(dt, speed, dead, time); }
  playAttack(): void { this.view?.playAttack(); }
  charge(duration: number): void { this.view?.charge(duration); }
  setLod(l: Lod): void {
    this.lod = l;
    this.view?.setLod?.(l);
  }
  attackTiming(): AttackState { return this.view?.attackTiming() ?? null; }
  setTimeScale(s: number): void { this.view?.setTimeScale(s); }
  flashHit(): void { this.view?.flashHit(); }
  knock(x: number, z: number): void { this.view?.knock(x, z); }
  dispose(): void {
    this.cancel();
    this.view?.dispose();
    this.root.removeFromParent();
  }
}
