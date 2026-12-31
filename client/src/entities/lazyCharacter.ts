import * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { Wind } from '../../../shared/wind';
import type { AnimInput, AttackState, CharacterView, GearVis, Lod } from './modelApi';
import { holdModel } from './modelLibrary';
import type { Hold } from './modelQueue';
import type { Expression } from './motion/expression';
import type { LookCandidates } from './motion/lookAt';

/** Nhân vật được tạo khi file còn đang tải: giữ chỗ trống, nhớ trạng thái rồi thay bằng model thật khi tải xong.
 * Tải lỗi thì hiện hình tạm và vẫn chờ: file về sau thì đổi sang model thật ngay tại chỗ. */
export class LazyCharacter implements CharacterView {
  readonly root = new THREE.Group();
  private view: CharacterView | null = null;
  /** Lần đặt cuối của từng loại trạng thái, để đặt lại khi đổi model. */
  private readonly state = new Map<string, (v: CharacterView) => void>();
  private readonly hold: Hold;

  /** `now`: đã có hình tạm hoặc model thiếu ảnh để hiện ngay. */
  constructor(key: string, private readonly make: () => CharacterView, now = false) {
    this.hold = holdModel(key, 0, () => this.show());
    if (now) this.show();
  }
  private show(): void {
    const old = this.view;
    const view = this.make();
    for (const [k, f] of [...this.state]) {
      f(view);
      // Nét mặt chỉ thoáng qua, không diễn lại khi đổi model lần sau.
      if (k.startsWith('e:')) this.state.delete(k);
    }
    this.view = view;
    this.root.add(view.root);
    if (!old) return;
    this.root.remove(old.root);
    old.dispose();
  }
  get work() { return this.view?.work ?? null; }
  /** Lệnh đặt trạng thái: chạy ngay, hoặc nhớ lần gọi cuối cùng của từng loại. */
  private set(key: string, f: (v: CharacterView) => void): void {
    this.state.set(key, f);
    if (this.view) f(this.view);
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
  pushExpression(e: Expression, dur: number): void { if (this.view) this.view.pushExpression(e, dur); else this.set(`e:${e}`, (v) => v.pushExpression(e, dur)); }
  clearExpression(e: Expression): void { if (this.view) this.view.clearExpression(e); else this.state.delete(`e:${e}`); }
  near(dist: number): void {
    this.hold.near(dist);
    this.set('near', (v) => v.near?.(dist));
  }
  dispose(): void {
    this.hold.drop();
    this.view?.dispose();
    this.root.removeFromParent();
  }
}
