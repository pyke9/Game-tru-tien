import * as THREE from 'three';
import { clamp } from '../../shared/rng';
import type { Heightfield } from '../../shared/terrain';
import { WATER_LEVEL } from '../../shared/constants';

/**
 * Camera góc nhìn thứ ba xoay quanh nhân vật: giữ chuột trái/phải để xoay, cuộn để zoom.
 * Không chui xuống dưới mặt đất hoặc mặt nước.
 * Rung camera do Hit_Feedback (4.7) được cộng sau bước né đất, không chui dưới `floor`.
 */
export class OrbitCamera {
  yaw = 0;
  pitch = 0.32;
  distance = 10;
  private targetDistance = 10;
  private focus = new THREE.Vector3();
  private initialized = false;
  /** Rung camera: game set mỗi khung từ `HitFeedback.sample()` (4.7, 4.8). */
  private shake = new THREE.Vector3();

  constructor(readonly camera: THREE.PerspectiveCamera, private hf: Heightfield) {}

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.005, -0.45, 1.35);
  }

  zoom(steps: number): void {
    this.targetDistance = clamp(this.targetDistance * Math.pow(1.12, steps), 3, 40);
  }

  /** Độ lệch rung camera áp cho khung tới (được tắt khi tùy chọn `vtl.shake` tắt). */
  setShake(offset: { x: number; y: number; z: number }): void {
    this.shake.set(offset.x, offset.y, offset.z);
  }

  update(target: THREE.Vector3, dt: number, flying: boolean): void {
    const desired = target.clone().add(new THREE.Vector3(0, 1.6, 0));
    if (!this.initialized) {
      this.focus.copy(desired);
      this.initialized = true;
    }
    // Bám mục tiêu mượt nhưng nhanh, khi bay thì lỏng hơn chút cho cảm giác tốc độ.
    const k = 1 - Math.exp(-(flying ? 10 : 18) * dt);
    this.focus.lerp(desired, k);
    this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-10 * dt));

    const cp = Math.cos(this.pitch);
    const offset = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(
      this.distance,
    );
    const pos = this.focus.clone().add(offset);
    const floor = Math.max(this.hf.heightAt(pos.x, pos.z), WATER_LEVEL) + 0.6;
    if (pos.y < floor) pos.y = floor;
    // Rung sau khi né Collider: giữ sàn tối thiểu để không chui đất.
    pos.x += this.shake.x;
    pos.y = Math.max(pos.y + this.shake.y, floor);
    pos.z += this.shake.z;
    this.camera.position.copy(pos);
    this.camera.lookAt(this.focus);
  }
}
