import * as THREE from 'three';
import { ELEMENTS, ELEMENT_IDS, type ElementId } from '../../../shared/elements';

/**
 * Mảnh ngũ hành văng ra tại điểm trúng. Mỗi hệ khác nhau cả hình khối lẫn cách bay, không chỉ khác màu:
 * Kim là mảnh thép bắn thẳng, Mộc là lá xoáy lên, Thủy là giọt rơi vòng cung, Hỏa là tàn lửa bốc cao, Thổ là đá vụn rơi nặng.
 */
interface Kind {
  geo: () => THREE.BufferGeometry;
  life: number;
  size: number;
  /** Tốc độ văng ngang, tốc độ nảy lên, trọng lực, sức cản không khí. */
  out: number; up: number; gravity: number; drag: number;
  /** Mảnh nằm dọc theo hướng bay; không thì lăn tự do. */
  along?: boolean;
  swirl?: number;
  additive?: boolean;
}

const KINDS: Record<ElementId, Kind> = {
  kim: { geo: () => new THREE.OctahedronGeometry(1).scale(0.09, 0.09, 1), life: 0.32, size: 0.34, out: 8, up: 1.5, gravity: 0, drag: 5, along: true, additive: true },
  moc: { geo: () => new THREE.CircleGeometry(1, 6).scale(0.42, 1, 1), life: 0.95, size: 0.17, out: 1.6, up: 2.4, gravity: 1.2, drag: 1.2, swirl: 5 },
  thuy: { geo: () => new THREE.IcosahedronGeometry(1, 1).scale(0.7, 0.7, 1.15), life: 0.6, size: 0.09, out: 3, up: 3.6, gravity: 13, drag: 0.4, along: true },
  hoa: { geo: () => new THREE.TetrahedronGeometry(1), life: 0.6, size: 0.12, out: 1.8, up: 2.6, gravity: -4, drag: 2, additive: true },
  tho: { geo: () => new THREE.DodecahedronGeometry(1), life: 0.7, size: 0.11, out: 2.4, up: 3, gravity: 15, drag: 0.2 },
};

const CAPACITY = 72;
const Z = new THREE.Vector3(0, 0, 1);

class Shards {
  readonly mesh: THREE.InstancedMesh;
  private pos = Array.from({ length: CAPACITY }, () => new THREE.Vector3());
  private vel = Array.from({ length: CAPACITY }, () => new THREE.Vector3());
  private rot = Array.from({ length: CAPACITY }, () => new THREE.Quaternion());
  private axis = Array.from({ length: CAPACITY }, () => new THREE.Vector3());
  private age = new Float32Array(CAPACITY).fill(99);
  private scale = new Float32Array(CAPACITY);
  private next = 0;
  private live = false;

  constructor(private kind: Kind, color: number) {
    this.mesh = new THREE.InstancedMesh(kind.geo(), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false,
      blending: kind.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }), CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst(at: THREE.Vector3, count: number, power: number): void {
    const k = this.kind;
    for (let n = 0; n < count; n++) {
      const i = this.next;
      this.next = (i + 1) % CAPACITY;
      const a = Math.random() * Math.PI * 2;
      const v = 0.5 + Math.random() * 0.7;
      this.pos[i].copy(at).add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.2));
      this.vel[i].set(Math.sin(a) * k.out * v, k.up * v + (k.along && !k.gravity ? (Math.random() - 0.5) * k.out : 0), Math.cos(a) * k.out * v).multiplyScalar(power);
      this.axis[i].set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      this.rot[i].setFromAxisAngle(this.axis[i], Math.random() * 6);
      this.age[i] = -Math.random() * 0.05;
      this.scale[i] = k.size * (0.7 + Math.random() * 0.6) * Math.sqrt(power);
    }
    this.live = true;
  }

  update(dt: number): void {
    if (!this.live) return;
    const k = this.kind;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let any = false;
    for (let i = 0; i < CAPACITY; i++) {
      this.age[i] += dt;
      const t = this.age[i] / k.life;
      if (t >= 1) {
        this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        continue;
      }
      any = true;
      const v = this.vel[i];
      v.multiplyScalar(Math.exp(-k.drag * dt));
      v.y -= k.gravity * dt;
      if (k.swirl) v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, k.swirl * dt);
      this.pos[i].addScaledVector(v, dt);
      if (k.along) q.setFromUnitVectors(Z, s.copy(v).normalize());
      else q.copy(this.rot[i].premultiply(q.setFromAxisAngle(this.axis[i], dt * 7)));
      this.mesh.setMatrixAt(i, m.compose(this.pos[i], q, s.setScalar(this.scale[i] * (1 - t * t))));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.live = any;
  }
}

export class ElementFx {
  private kinds: Record<ElementId, Shards>;

  constructor(private scene: THREE.Scene) {
    this.kinds = Object.fromEntries(ELEMENT_IDS.map((e) => [e, new Shards(KINDS[e], ELEMENTS[e].color)])) as Record<ElementId, Shards>;
    for (const e of ELEMENT_IDS) scene.add(this.kinds[e].mesh);
  }

  /** `strength`: 1 đòn thường, lớn hơn khi khắc chế, nhỏ hơn khi bị khắc. */
  hit(e: ElementId, at: THREE.Vector3, strength: number): void {
    this.kinds[e].burst(at, Math.round(7 * strength), 0.7 + strength * 0.3);
  }

  update(dt: number): void {
    for (const e of ELEMENT_IDS) this.kinds[e].update(dt);
  }

  dispose(): void {
    for (const e of ELEMENT_IDS) {
      const { mesh } = this.kinds[e];
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
