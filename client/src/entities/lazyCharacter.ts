import * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { Wind } from '../../../shared/wind';
import type { AnimInput, AttackState, CharacterView, GearVis, Lod } from './modelApi';
import { onHumansLoaded } from './modelLibrary';
import type { Expression } from './motion/expression';
import type { LookCandidates } from './motion/lookAt';

/** Nhân vật được tạo khi file còn đang tải: giữ chỗ trống, nhớ trạng thái rồi thay bằng model thật khi tải xong. */
export class LazyCharacter implements CharacterView {
  readonly root = new THREE.Group();
  private view: CharacterView | null = null;
  private readonly pending = new Map<string, (v: CharacterView) => void>();
  private readonly cancel: () => void;

  constructor(make: () => CharacterView) {
    this.cancel = onHumansLoaded(() => {
      this.view = make();
      this.root.add(this.view.root);
      for (const f of this.pending.values()) f(this.view);
      this.pending.clear();
    });
  }
  get work() { return this.view?.work ?? null; }
  /** Lệnh đặt trạng thái: chạy ngay, hoặc nhớ lần gọi cuối cùng của từng loại. */
  private set(key: string, f: (v: CharacterView) => void): void {
    if (this.view) f(this.view);
    else this.pending.set(key, f);
  }
  update(dt: number, a: AnimInput, time: number): void { this.view?.update(dt, a, time); }
  playAttack(variant?: 1 | 2): void { this.view?.playAttack(variant); }
  attackTiming(): AttackState { return this.view?.attackTiming() ?? null; }
  snapPose(): void { this.view?.snapPose(); }
  triggerFidget(): void { this.view?.triggerFidget(); }
  flashHit(): void { this.view?.flashHit(); }
  knock(x: number, z: number): void { this.view?.knock(x, z); }
  setTimeScale(s: number): void { this.view?.setTimeScale(s); }
  flashGlow(): void { this.view?.flashGlow(); }
  glowUp(): void { this.view?.glowUp(); }
  setLookCandidates(c: LookCandidates | null): void { this.set('look', (v) => v.setLookCandidates(c)); }
  setGroundHeight(fn: ((x: number, z: number) => number) | null): void { this.set('ground', (v) => v.setGroundHeight(fn)); }
  setAppearance(ap: Appearance): void { this.set('ap', (v) => v.setAppearance(ap)); }
  setGear(g: GearVis): void { this.set('gear', (v) => v.setGear(g)); }
  setGlow(e: number): void { this.set('glow', (v) => v.setGlow(e)); }
  setLod(l: Lod): void { this.set('lod', (v) => v.setLod(l)); }
  setWind(w: Wind | null, sheltered?: boolean): void { this.set('wind', (v) => v.setWind(w, sheltered)); }
  setBlinkSeed(n: number): void { this.set('seed', (v) => v.setBlinkSeed(n)); }
  pushExpression(e: Expression, dur: number): void { this.set(`e:${e}`, (v) => v.pushExpression(e, dur)); }
  clearExpression(e: Expression): void { if (this.view) this.view.clearExpression(e); else this.pending.delete(`e:${e}`); }
  dispose(): void {
    this.cancel();
    this.view?.dispose();
    this.root.removeFromParent();
  }
}
