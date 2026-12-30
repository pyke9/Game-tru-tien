import * as THREE from 'three';
import type { FormDef } from '../../../shared/path';
import type { AnimInput, CharacterView, GearVis } from './modelApi';
import { Spectre } from './spectre';

/** Pháp tướng cao gấp chừng này người thật, đứng ngay sau lưng. */
const SCALE = 3;
const BACK = 2.2;
const FADE_SEC = 0.6;

/** Bóng sáng khổng lồ của chính nhân vật: cùng ngoại hình, trang bị và động tác, chỉ thay vật liệu. */
export class DharmaView {
  private spectre: Spectre;
  private at = new THREE.Vector3();
  private leaving = false;

  constructor(readonly form: FormDef, private model: CharacterView, gear: GearVis | null) {
    // Chỉ viền sáng rõ, giữa thân gần như trong suốt và phần chân tan dần: không che người chơi, mục tiêu hay vệt cảnh báo.
    this.spectre = new Spectre({ body: form.color, edge: form.color, alpha: [0.08, 0.95], fade: [0.7, 3] });
    this.spectre.show.value = 0;
    if (gear) model.setGear(gear);
    model.root.scale.multiplyScalar(SCALE);
    model.root.position.z = -BACK;
  }

  get root(): THREE.Object3D {
    return this.model.root;
  }

  setGear(v: GearVis): void {
    this.model.setGear(v);
  }

  playAttack(): void {
    this.model.playAttack();
  }

  leave(): void {
    this.leaving = true;
  }

  /** false khi đã tan hết, nơi gọi dọn đi. */
  update(dt: number, a: AnimInput, time: number): boolean {
    const { show, ground } = this.spectre;
    show.value = Math.max(0, Math.min(1, show.value + (this.leaving ? -dt : dt) / FADE_SEC));
    if (this.leaving && !show.value) return false;
    ground.value = this.model.root.parent?.getWorldPosition(this.at).y ?? 0;
    this.model.update(dt, { ...a, seated: 0, dead: false }, time);
    this.spectre.paint(this.model.root, dt, time);
    return true;
  }

  dispose(): void {
    this.model.root.removeFromParent();
    this.model.dispose();
    this.spectre.dispose();
  }
}
