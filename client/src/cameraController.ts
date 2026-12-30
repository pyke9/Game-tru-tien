import * as THREE from 'three';
import { clamp } from '../../shared/rng';
import type { Heightfield } from '../../shared/terrain';
import { WATER_LEVEL } from '../../shared/constants';
import { sightDistance } from '../../shared/structures';

/** Thân quái lớn đứng gần, camera không chui vào trong. */
export interface Body {
  x: number;
  z: number;
  r: number;
  top: number;
}

const WALL_GAP = 0.3;
const CLOSEST = 0.12;
/** Gần hơn mức này thì thử ngẩng camera lên cao trước, vì sát lưng quá sẽ không thấy gì quanh mình. */
const COMFORT = 3;
const MAX_PITCH = 1.42;
/** Với thân quái thì không lại gần hơn mức này, để còn thấy lưng mình. */
const BODY_CLOSEST = 3;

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
  /** Cảnh quay ngắn: camera tự về góc này, người chơi xoay chuột thì trả quyền ngay. */
  private shot: { pitch: number; distance: number; spin: number; left: number; back: { pitch: number; distance: number } } | null = null;
  /** Quái lớn quanh nhân vật, game cập nhật mỗi khung. */
  bodies: readonly Body[] = [];
  /** Khoảng cách camera thật sau khi tránh tường. */
  reach = 10;
  /** Phần ngẩng thêm để nhìn qua tường; `yaw` không đổi nên hướng điều khiển giữ nguyên. */
  private lift = 0;
  private focus = new THREE.Vector3();
  private initialized = false;
  /** Rung camera: game set mỗi khung từ `HitFeedback.sample()` (4.7, 4.8). */
  private shake = new THREE.Vector3();

  constructor(readonly camera: THREE.PerspectiveCamera, private hf: Heightfield) {}

  /** Quay cảnh trong `seconds` giây rồi trở lại góc cũ. */
  cinematic(pitch: number, distance: number, seconds: number, spin = 0): void {
    const back = this.shot?.back ?? { pitch: this.pitch, distance: this.targetDistance };
    this.shot = { pitch, distance, spin, left: seconds, back };
  }

  /** Kết thúc cảnh quay đang chạy, camera trở về góc cũ. */
  endCinematic(): void {
    if (this.shot) this.shot.left = Math.min(this.shot.left, 0);
  }

  private updateShot(dt: number): void {
    const s = this.shot;
    if (!s) return;
    s.left -= dt;
    const to = s.left > 0 ? s : s.back;
    this.pitch += (to.pitch - this.pitch) * (1 - Math.exp(-2.5 * dt));
    this.targetDistance = to.distance;
    if (s.left > 0) this.yaw += s.spin * dt;
    else if (s.left < -1.5) this.shot = null;
  }

  rotate(dx: number, dy: number): void {
    this.shot = null;
    this.yaw -= dx * 0.005;
    this.pitch = clamp(this.pitch + dy * 0.005, -0.45, 1.35);
  }

  zoom(steps: number): void {
    this.shot = null;
    this.targetDistance = clamp(this.targetDistance * Math.pow(1.12, steps), 3, 40);
  }

  /** Độ lệch rung camera áp cho khung tới (được tắt khi tùy chọn `vtl.shake` tắt). */
  setShake(offset: { x: number; y: number; z: number }): void {
    this.shake.set(offset.x, offset.y, offset.z);
  }

  update(target: THREE.Vector3, dt: number, flying: boolean): void {
    this.updateShot(dt);
    const desired = target.clone().add(new THREE.Vector3(0, 1.6, 0));
    if (!this.initialized) {
      this.focus.copy(desired);
      this.initialized = true;
    }
    // Bám mục tiêu mượt nhưng nhanh, khi bay thì lỏng hơn chút cho cảm giác tốc độ.
    const k = 1 - Math.exp(-(flying ? 10 : 18) * dt);
    this.focus.lerp(desired, k);
    this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-10 * dt));

    this.lift += (this.wantedLift() - this.lift) * (1 - Math.exp(-7 * dt));
    const dir = this.direction(this.pitch + this.lift);
    const free = this.freeDistance(dir);
    // Có vật chắn thì vào ngay để không nhìn từ trong tường; hết chắn thì lùi ra từ từ để không giật.
    this.reach = free < this.reach ? free : this.reach + (free - this.reach) * (1 - Math.exp(-5 * dt));
    const offset = dir.multiplyScalar(this.reach);
    const pos = this.focus.clone().add(offset);
    const floor = Math.max(this.hf.heightAt(pos.x, pos.z), WATER_LEVEL) + 0.6;
    if (pos.y < floor) {
      pos.y = floor;
      // Sườn dốc nâng camera lên thì đường nhìn đổi, phải xét tường lại theo đường mới.
      const d = pos.clone().sub(this.focus);
      const len = d.length();
      d.divideScalar(len);
      const clear = sightDistance(this.hf, this.focus.x, this.focus.y, this.focus.z, d.x, d.y, d.z, len + WALL_GAP) - WALL_GAP;
      if (clear < len) {
        this.reach = Math.max(CLOSEST, clear);
        pos.copy(this.focus).addScaledVector(d, this.reach);
      }
    }
    // Rung sau khi né Collider: giữ sàn tối thiểu để không chui đất.
    pos.x += this.shake.x;
    pos.y = Math.max(pos.y + this.shake.y, Math.min(pos.y, floor));
    pos.z += this.shake.z;
    this.camera.position.copy(pos);
    this.camera.lookAt(this.focus);
  }

  private direction(pitch: number): THREE.Vector3 {
    const cp = Math.cos(pitch);
    return new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
  }

  /** Góc ngẩng ít nhất đủ chỗ cho camera; không góc nào đủ thì lấy góc thoáng nhất. */
  private wantedLift(): number {
    const need = Math.min(COMFORT, this.distance);
    let best = 0;
    let room = -1;
    for (let up = 0; up === 0 || this.pitch + up <= MAX_PITCH; up += 0.15) {
      const free = this.freeDistance(this.direction(this.pitch + up));
      if (free >= need) return up;
      if (free > room + 0.2) [best, room] = [up, free];
    }
    return best;
  }

  private freeDistance(d: THREE.Vector3): number {
    const f = this.focus;
    const max = this.distance;
    const wall = sightDistance(this.hf, f.x, f.y, f.z, d.x, d.y, d.z, max + WALL_GAP) - WALL_GAP;
    let free = Math.min(max, Math.max(CLOSEST, wall));
    const flat = Math.hypot(d.x, d.z);
    for (const b of this.bodies) {
      const [ox, oz] = [f.x - b.x, f.z - b.z];
      const along = (ox * d.x + oz * d.z) / flat;
      const cut = along * along - (ox * ox + oz * oz - b.r * b.r);
      if (cut <= 0) continue;
      const t = (-along - Math.sqrt(cut)) / flat;
      if (t > 0 && t < free && f.y + d.y * t < b.top) free = Math.min(free, Math.max(BODY_CLOSEST, t - WALL_GAP));
    }
    return free;
  }
}
