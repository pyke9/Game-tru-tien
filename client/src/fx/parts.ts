import * as THREE from 'three';
import { additive, beamTex, crescentTex, glowTex, type FxManager } from './effects';

/**
 * Bộ mảnh hiệu ứng dùng chung: vệt chém, tia, vòng đất, hạt, điểm sáng. Mỗi mảnh nhận hình dáng, hướng chuyển động
 * và nhịp (`delay`, `gap`, `step`) qua tham số, nên chiêu mới chỉ cần khai báo trong `skillFx/defs`.
 * Mảnh nhiều phần dùng một InstancedMesh để không tăng lệnh vẽ. Mọi thứ thêm qua `fx.add` nên thuộc lớp đang dựng
 * và tắt cùng lớp đó.
 */
type PosFn = () => THREE.Vector3;
const TAU = Math.PI * 2;

/** Nhịp giãn: `snap` bật nhanh rồi chậm, `flow` đều, `pull` chậm rồi hút nhanh. */
export type Ease = 'snap' | 'flow' | 'pull';
export const ease = (k: Ease, t: number): number => (k === 'snap' ? 1 - (1 - t) ** 3 : k === 'pull' ? t * t : t);

export interface ArcOpts {
  color: number;
  size: number;
  /** Nghiêng mặt chém (rad): 0 ngang, ±0,8 chéo. */
  tilt: number;
  /** 1 quét từ phải sang trái, -1 ngược lại. */
  turn: number;
  delay: number;
  life: number;
  /** Tiến về trước bao nhiêu mét trong lúc quét. */
  forward: number;
}

/** Vệt chém trăng khuyết, có lõi trắng mảnh bên trong. */
export function arc(fx: FxManager, at: PosFn, yaw: number, o: ArcOpts): void {
  const edge = additive(o.color, 1, crescentTex());
  // Lưỡi màu đặc: cộng sáng sẽ chìm mất trên nền đá sáng.
  edge.blending = THREE.NormalBlending;
  const core = additive(0xffffff, 0.7, crescentTex());
  const g = new THREE.Group();
  const plane = new THREE.Group();
  plane.rotation.z = o.tilt;
  for (const [m, k] of [[edge, 3.2], [core, 2.8]] as const) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(k * o.size, k * o.size), m);
    mesh.rotation.x = -Math.PI / 2;
    plane.add(mesh);
  }
  plane.scale.x = o.turn;
  g.add(plane);
  const [fx0, fz0] = [Math.sin(yaw), Math.cos(yaw)];
  fx.add(g, o.life, (t) => {
    const p = at();
    const d = o.forward * ease('snap', t);
    g.position.set(p.x + fx0 * d, p.y + 1.1, p.z + fz0 * d);
    g.rotation.y = yaw + o.turn * (2.2 - ease('snap', t) * 2.6);
    edge.opacity = Math.sin(Math.min(1, t * 1.5) * Math.PI);
    core.opacity = edge.opacity * 0.7;
  }, undefined, o.delay);
}

export interface BeamOpts {
  color: number;
  /** `light`: cột sáng mảnh; `blade`: lưỡi kiếm sáng. */
  kind: 'light' | 'blade';
  n: number;
  radius: number;
  height: number;
  width: number;
  dir: 'down' | 'up';
  /** Rải đều trên vòng tròn theo thứ tự, hay rải ngẫu nhiên trong vòng. */
  order: 'ring' | 'scatter';
  delay: number;
  /** Khoảng cách giữa hai tia liên tiếp (giây). */
  step: number;
  life: number;
}

/** Tia thẳng đứng: rơi xuống hoặc mọc lên lần lượt. */
export function beam(fx: FxManager, at: PosFn, o: BeamOpts): void {
  const blade = o.kind === 'blade';
  const geo = (w: number, h: number) =>
    blade ? new THREE.ConeGeometry(w, h, 4).rotateX(Math.PI).scale(1, 1, 0.35).translate(0, h / 2, 0) : new THREE.CylinderGeometry(w, w, h, 6, 1, true).translate(0, h / 2, 0);
  const len = blade ? 1.9 * o.width * 6 : o.height;
  const glow = additive(o.color, blade ? 0.6 : 0.75, blade ? undefined : beamTex());
  const core = additive(0xffffff, 0.95, blade ? undefined : beamTex());
  const parts = [new THREE.InstancedMesh(geo(o.width * (blade ? 1.5 : 1), len), glow, o.n), new THREE.InstancedMesh(geo(o.width * 0.5, len * 0.9), core, o.n)];
  const spots = Array.from({ length: o.n }, (_, i) => {
    const a = o.order === 'ring' ? (i / o.n) * TAU : Math.random() * TAU;
    const r = o.n === 1 ? 0 : o.order === 'ring' ? o.radius : Math.sqrt(Math.random()) * o.radius;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
  });
  const g = new THREE.Group();
  for (const m of parts) m.frustumCulled = false;
  g.add(...parts);
  const total = o.life + o.step * (o.n - 1);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const [pos, scale] = [new THREE.Vector3(), new THREE.Vector3()];
  const landed = new Set<number>();
  fx.add(g, total, (t) => {
    const p = at();
    g.position.copy(p);
    spots.forEach((s, i) => {
      const k = THREE.MathUtils.clamp((t * total - i * o.step) / o.life, 0, 1);
      const move = Math.min(1, k / 0.35);
      const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      const on = k > 0 && k < 1 ? 1 : 0;
      if (o.dir === 'down') {
        pos.set(s.x, (1 - move * move) * o.height, s.z);
        scale.set(on * fade, on, on * fade);
      } else {
        pos.set(s.x, 0, s.z);
        scale.set(on * fade, Math.max(0.001, on * ease('snap', move)), on * fade);
      }
      m4.compose(pos, q.setFromAxisAngle(up, s.a), scale);
      for (const m of parts) m.setMatrixAt(i, m4);
      if (o.dir === 'down' && on && move >= 1 && !landed.has(i)) {
        landed.add(i);
        fx.sparks({ at: new THREE.Vector3(p.x + s.x, p.y + 0.15, p.z + s.z), count: o.n === 1 ? 24 : 6, color: o.color, speed: 4, dir: up, spread: 0.8, gravity: 6, drag: 2, life: [0.25, 0.5], size: [0.07, 0.15] });
      }
    });
    for (const m of parts) m.instanceMatrix.needsUpdate = true;
  }, undefined, o.delay);
}

export interface RingOpts {
  color: number;
  /** Bán kính bắt đầu và kết thúc (mét); `to` nhỏ hơn `from` là vòng co vào. */
  from: number;
  to: number;
  /** Số cạnh: 0 là tròn, 4 vuông, 8 bát giác. */
  sides: number;
  /** Bề dày theo tỉ lệ bán kính. */
  width: number;
  spin: number;
  ease: Ease;
  n: number;
  gap: number;
  delay: number;
  life: number;
}

/** Vòng trên mặt đất: chỉ có viền, không tô kín, để không lẫn với vùng báo đòn của quái. */
export function ring(fx: FxManager, at: PosFn, o: RingOpts): void {
  for (let i = 0; i < o.n; i++) {
    const mat = additive(o.color, 0.9);
    const m = new THREE.Mesh(new THREE.RingGeometry(1 - o.width, 1, o.sides || 64), mat);
    m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    fx.add(g, o.life, (t) => {
      const p = at();
      g.position.set(p.x, p.y + 0.15 + i * 0.01, p.z);
      g.rotation.y = (o.sides ? Math.PI / o.sides : 0) + o.spin * t;
      g.scale.setScalar(Math.max(0.01, o.from + (o.to - o.from) * ease(o.ease, t)));
      mat.opacity = 0.9 * Math.min(1, t * 8) * (1 - ease('pull', t));
    }, undefined, o.delay + i * o.gap);
  }
}

export interface MotesOpts {
  color: number;
  count: number;
  radius: number;
  dir: 'out' | 'in' | 'up' | 'down' | 'forward';
  delay: number;
  life: number;
  size: number;
  /** Khói tối thay cho hạt sáng. */
  dark: boolean;
}

/** Hạt chuyển động theo đúng một hướng, đọc được cả khi nhìn từ xa. */
export function motes(fx: FxManager, at: PosFn, yaw: number, o: MotesOpts): void {
  fx.add(new THREE.Object3D(), 0.01, once(() => {
    const p = at();
    const n = Math.max(1, Math.round(o.count * fx.density));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const r = o.dir === 'in' ? o.radius * (0.7 + Math.random() * 0.3) : o.dir === 'out' ? 0.4 : o.dir === 'forward' ? 0.3 : Math.sqrt(Math.random()) * o.radius;
      const [dir, speed] = {
        out: [new THREE.Vector3(c, 0.1, s), o.radius / o.life],
        in: [new THREE.Vector3(-c, 0.12, -s), o.radius / o.life],
        up: [new THREE.Vector3(0, 1, 0), 2.6],
        down: [new THREE.Vector3(0, -1, 0), 5],
        forward: [new THREE.Vector3(Math.sin(yaw), 0.05, Math.cos(yaw)), o.radius / o.life],
      }[o.dir] as [THREE.Vector3, number];
      const from = new THREE.Vector3(p.x + c * r, p.y + (o.dir === 'down' ? 3 : o.dir === 'up' ? 0.2 : 0.7), p.z + s * r);
      fx[o.dark ? 'puff' : 'sparks']({
        at: from, count: 1, color: o.color, speed, dir, spread: 0.12, drag: 0.2, life: [o.life * 0.7, o.life], size: [o.size * 0.7, o.size],
      });
    }
  }), undefined, o.delay);
}

/** Điểm sáng bật lên một nhịp: đánh dấu đúng lúc đòn chạm. */
export function glint(fx: FxManager, at: PosFn, o: { color: number; size: number; y: number; delay: number; life: number }): void {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: o.color, blending: THREE.AdditiveBlending, depthWrite: false }));
  fx.add(s, o.life, (t) => {
    const p = at();
    s.position.set(p.x, p.y + o.y, p.z);
    s.scale.setScalar(o.size * (0.5 + 0.5 * ease('snap', t)));
    s.material.opacity = (1 - t) * fx.flare;
  }, undefined, o.delay);
}

function once(run: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    run();
  };
}
