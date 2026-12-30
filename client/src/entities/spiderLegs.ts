import * as THREE from 'three';
import { getHeightfield } from '../../../shared/terrain';

type Ground = (x: number, z: number) => number;
interface Leg {
  femur: THREE.Object3D;
  tibia: THREE.Object3D;
  tip: THREE.Object3D;
  /** Tư thế do clip đặt, trả lại trước khi mixer chạy vì mixer không ghi lại khớp đứng yên. */
  rest: [THREE.Quaternion, THREE.Quaternion];
  /** Chỗ mũi chân đang bám trên đất; null là chân đang nhấc. */
  hold: { x: number; z: number } | null;
  /** Độ lệch so với chân của clip, tắt dần khi chân nhấc lên. */
  off: THREE.Vector2;
  /** Bước nhỏ để đặt lại chân khi xoay tại chỗ: phần đã đi (0 đến 1), 1 là không bước. */
  step: number;
  from: THREE.Vector2;
  /** Hai nhóm bốn chân so le, chỉ một nhóm được nhấc cùng lúc. */
  group: 0 | 1;
}

/** Các mức dưới đây tính theo cỡ file gốc (cao gần 1 m): mũi chân thấp hơn chừng này là đang chạm đất, lệch xa hơn thì bước lại, xa nữa thì coi là dịch chuyển. */
const TOUCH = 0.022, STRAY = 0.24, JUMP = 1.4;
/** Giây của một bước đặt lại chân và độ nhấc. */
const STEP = 0.17, LIFT = 0.1;
const ease = THREE.MathUtils.smoothstep;

/**
 * Tám chân bám địa hình: clip lo nhịp bước so le, lớp này nghiêng thân theo dốc, giữ mũi chân đứng yên lúc chạm đất
 * và gập gối để mũi chân nằm đúng mặt đất. Chỉ đổi hình; vị trí và vùng trúng vẫn do server quyết định.
 */
export class SpiderLegs {
  readonly legs: Leg[] = [];
  private readonly frame: THREE.Object3D;
  private readonly frameRest: { p: THREE.Vector3; q: THREE.Quaternion };
  /** Độ dốc dọc, ngang và độ cao trung bình của đất dưới chân so với gốc, đã làm mượt. */
  private tilt: { x: number; z: number; y: number } | null = null;
  private last = new THREE.Vector3();

  constructor(private readonly root: THREE.Object3D, private readonly ground: Ground = (x, z) => getHeightfield().heightAt(x, z)) {
    const at = (n: string) => {
      const o = root.getObjectByName(n);
      if (!o) throw new Error(`Model nhện thiếu khớp ${n}`);
      return o;
    };
    this.frame = at('Hips').parent!;
    this.frameRest = { p: this.frame.position.clone(), q: this.frame.quaternion.clone() };
    for (let i = 1; i <= 4; i++) for (const s of ['Left', 'Right']) {
      const [femur, tibia, tip] = ['Femur', 'Tibia', '_End'].map((j) => at(`${s}L${i}${j}`));
      this.legs.push({ femur, tibia, tip, rest: [femur.quaternion.clone(), tibia.quaternion.clone()], hold: null, off: new THREE.Vector2(), step: 1, from: new THREE.Vector2(), group: ((i + (s === 'Left' ? 0 : 1)) % 2) as 0 | 1 });
    }
  }

  /** Gọi trước `mixer.update`. */
  restore(): void {
    for (const l of this.legs) {
      l.femur.quaternion.copy(l.rest[0]);
      l.tibia.quaternion.copy(l.rest[1]);
    }
    this.frame.position.copy(this.frameRest.p);
    this.frame.quaternion.copy(this.frameRest.q);
  }

  /** Gọi sau `mixer.update`. `dead`: chân co lại theo clip gục, chỉ còn nghiêng thân theo dốc. */
  update(dt: number, dead = false): void {
    const { root, legs, frame, ground } = this;
    root.updateWorldMatrix(true, true);
    const at = root.getWorldPosition(new THREE.Vector3());
    const k = frame.getWorldScale(new THREE.Vector3()).x;
    if (this.last.distanceTo(at) > JUMP * k) {
      this.tilt = null;
      for (const l of legs) Object.assign(l, { hold: null, step: 1 }), l.off.set(0, 0);
    }
    this.last.copy(at);

    // Mũi chân theo clip khi đứng trên mặt phẳng, và mặt đất dưới từng chân.
    const flat = legs.map((l) => l.tip.getWorldPosition(new THREE.Vector3()));
    const turn = root.getWorldQuaternion(new THREE.Quaternion());
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(turn), front = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
    let xx = 0, zz = 0, xh = 0, zh = 0, mean = 0;
    const local = flat.map((p) => {
      const d = p.clone().sub(at), [u, v, h] = [d.dot(right), d.dot(front), ground(p.x, p.z) - at.y];
      mean += h / flat.length;
      return [u, v, h];
    });
    for (const [u, v, h] of local) {
      xx += u * u;
      zz += v * v;
      xh += u * (h - mean);
      zh += v * (h - mean);
    }
    const want = { x: Math.atan(zh / Math.max(1e-3, zz)), z: Math.atan(xh / Math.max(1e-3, xx)), y: mean };
    if (!this.tilt) this.tilt = want;
    else for (const a of ['x', 'z', 'y'] as const) this.tilt[a] = THREE.MathUtils.damp(this.tilt[a], want[a], 9, dt);

    // Nghiêng cả thân quanh gốc, trong hệ của cha bộ xương.
    const parent = frame.parent!, toParent = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const lean = new THREE.Quaternion().setFromAxisAngle(right, -this.tilt.x * 0.9).premultiply(new THREE.Quaternion().setFromAxisAngle(front, this.tilt.z * 0.9));
    const world = frame.getWorldQuaternion(new THREE.Quaternion());
    const pivot = frame.getWorldPosition(new THREE.Vector3()).sub(at).applyQuaternion(lean).add(at);
    pivot.y += this.tilt.y;
    frame.position.copy(parent.worldToLocal(pivot));
    frame.quaternion.copy(toParent.multiply(lean.multiply(world)));
    frame.updateWorldMatrix(false, true);
    for (const l of legs) {
      l.rest[0].copy(l.femur.quaternion);
      l.rest[1].copy(l.tibia.quaternion);
    }
    if (dead) return;

    const busy = [0, 1].map((g) => legs.some((l) => l.group === g && l.step < 1));
    legs.forEach((l, i) => {
      const p = flat[i], h = Math.max(0, p.y - at.y);
      let up = h;
      if (l.step < 1) {
        l.step = Math.min(1, l.step + dt / STEP);
        l.off.copy(l.from).multiplyScalar(1 - ease(l.step, 0, 1));
        up += Math.sin(l.step * Math.PI) * LIFT * k;
        l.hold = null;
      } else if (h < TOUCH * k) {
        l.hold ??= { x: p.x + l.off.x, z: p.z + l.off.y };
        l.off.set(l.hold.x - p.x, l.hold.z - p.z);
        if (l.off.length() > STRAY * k && !busy[1 - l.group]) {
          l.from.copy(l.off);
          l.step = 0;
          busy[l.group] = true;
        }
      } else {
        l.hold = null;
        l.off.multiplyScalar(Math.exp(-dt * 13));
      }
      const x = p.x + l.off.x, z = p.z + l.off.y;
      this.reach(l, new THREE.Vector3(x, ground(x, z) + up, z));
    });
  }

  /** Gập gối và xoay đùi để mũi chân tới `goal`, giữ nguyên mặt phẳng gập của clip. */
  private reach(l: Leg, goal: THREE.Vector3): void {
    const a = l.femur.getWorldPosition(new THREE.Vector3()), b = l.tibia.getWorldPosition(new THREE.Vector3()), c = l.tip.getWorldPosition(new THREE.Vector3());
    const ab = a.distanceTo(b), bc = b.distanceTo(c), ac = THREE.MathUtils.clamp(a.distanceTo(goal), Math.abs(ab - bc) + 1e-3, (ab + bc) * 0.998);
    const axis = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(b)).normalize();
    if (axis.lengthSq() < 0.5) return;
    const now = b.clone().sub(a).angleTo(c.clone().sub(b));
    const need = Math.PI - Math.acos(THREE.MathUtils.clamp((ab * ab + bc * bc - ac * ac) / (2 * ab * bc), -1, 1));
    spin(l.tibia, new THREE.Quaternion().setFromAxisAngle(axis, need - now));
    l.tip.getWorldPosition(c);
    spin(l.femur, new THREE.Quaternion().setFromUnitVectors(c.sub(a).normalize(), goal.clone().sub(a).normalize()));
  }
}

/** Xoay một khớp trong hệ thế giới rồi cập nhật các khớp con. */
function spin(o: THREE.Object3D, by: THREE.Quaternion): void {
  const parent = o.parent!.getWorldQuaternion(new THREE.Quaternion());
  o.quaternion.premultiply(parent.clone().invert().multiply(by).multiply(parent));
  o.updateWorldMatrix(false, true);
}
