import * as THREE from 'three';
import { MONSTER_MODELS } from '../../client/src/assets';
import { GltfMonster } from '../../client/src/entities/gltfMonster';
import { getMonster } from '../../shared/data/monsters';
import { loadGlb } from './glb';

/** Đo bộ xương và bước chân trên file GLB thật, dùng cho bảng họ chuyển động (K2) và test của các loài mới. */
export interface Rig {
  parent: Map<string, string>;
  rest: Map<string, THREE.Quaternion>;
  at: Map<string, THREE.Vector3>;
}
const v3 = () => new THREE.Vector3();

export function readRig(scene: THREE.Object3D): Rig {
  scene.updateWorldMatrix(true, true);
  const r: Rig = { parent: new Map(), rest: new Map(), at: new Map() };
  scene.traverse((o) => {
    if (!(o instanceof THREE.Bone)) return;
    r.parent.set(o.name, o.parent instanceof THREE.Bone ? o.parent.name : '');
    r.rest.set(o.name, o.quaternion.clone());
    r.at.set(o.name, o.getWorldPosition(v3()));
  });
  return r;
}

const length = (r: Rig, n: string) => (r.parent.get(n) ? r.at.get(n)!.distanceTo(r.at.get(r.parent.get(n)!)!) : 0);
export const hipHeight = (r: Rig) => (r.at.get('Hips') ?? v3()).y;

/** So hai bộ xương: tên thiếu, cha khác, tư thế nghỉ lệch nhiều nhất (độ), tỉ lệ dài đốt so với cỡ hông. */
export function compareRigs(a: Rig, b: Rig) {
  const names = [...a.parent.keys()];
  const shared = names.filter((n) => b.parent.has(n));
  const k = hipHeight(b) / hipHeight(a);
  let rest = { bone: '', deg: 0 };
  let bone = { bone: '', off: 0 };
  for (const n of shared) {
    const deg = (a.rest.get(n)!.angleTo(b.rest.get(n)!) * 180) / Math.PI;
    if (deg > rest.deg) rest = { bone: n, deg };
    const l = length(a, n);
    if (l > hipHeight(a) * 0.08) {
      const off = Math.abs(length(b, n) / (l * k) - 1);
      if (off > bone.off) bone = { bone: n, off };
    }
  }
  return {
    shared: shared.length / Math.max(names.length, b.parent.size),
    same: shared.length === names.length && names.length === b.parent.size && shared.every((n) => a.parent.get(n) === b.parent.get(n)),
    rest,
    bone,
    scale: k,
  };
}

/** Bàn chân chạm đất: vuốt, móng hoặc bàn chân cuối mỗi chân. */
export function feetOf(scene: THREE.Object3D): THREE.Bone[] {
  const all: THREE.Bone[] = [];
  scene.traverse((o) => void (o instanceof THREE.Bone && all.push(o)));
  for (const re of [/_(Paw|Hoof)_[LR]$/, /^(Fore|Hind)_Foot_[LR]$/, /^(Left|Right)(Foot|Hand)$/, /^Foot_[LR]$/]) {
    const f = all.filter((b) => re.test(b.name));
    // Loài đi hai chân không chống tay: chỉ lấy tay khi tay cũng thấp như chân.
    if (f.length >= 2) {
      const low = Math.min(...f.map((b) => b.getWorldPosition(v3()).y));
      const hip = scene.getObjectByName('Hips')?.getWorldPosition(v3()).y ?? 1;
      return f.filter((b) => !/Hand/.test(b.name) || b.getWorldPosition(v3()).y < low + hip * 0.15);
    }
  }
  return [];
}

/**
 * Bước chân của một clip chạy tại chỗ: tốc độ đất, phần trượt trong lúc chống (so với tốc độ đất), góc lệch khỏi trục +Z,
 * và độ lệch cao thấp của bàn chân chống so với tư thế nghỉ.
 */
export function gaitOf(scene: THREE.Object3D, clip: THREE.AnimationClip, steps = 90) {
  const feet = feetOf(scene);
  const rest = feet.map((f) => f.getWorldPosition(v3()).y);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const track = feet.map(() => [] as THREE.Vector3[]);
  for (let i = 0; i < steps; i++) {
    mixer.setTime((clip.duration * i) / steps);
    scene.updateWorldMatrix(true, true);
    feet.forEach((f, k) => track[k].push(f.getWorldPosition(v3())));
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  const dt = clip.duration / steps;
  const hold: THREE.Vector3[] = [];
  let sink = Infinity;
  let lift = -Infinity;
  track.forEach((p, k) => {
    const low = Math.min(...p.map((q) => q.y));
    const high = Math.max(...p.map((q) => q.y));
    sink = Math.min(sink, low - rest[k]);
    lift = Math.max(lift, low - rest[k]);
    for (let i = 0; i < steps; i++) {
      const n = p[(i + 1) % steps];
      if (p[i].y < low + (high - low) * 0.12 && n.y < low + (high - low) * 0.12) hold.push(n.clone().sub(p[i]).divideScalar(dt));
    }
  });
  const speeds = hold.map((v) => -v.z).sort((a, b) => a - b);
  const speed = speeds[Math.floor(speeds.length / 2)] ?? 0;
  const mean = hold.reduce((s, v) => s.add(v), v3()).divideScalar(hold.length || 1);
  return {
    speed,
    slip: hold.reduce((s, v) => s + Math.hypot(v.x, v.z + speed), 0) / (hold.length || 1) / Math.max(1e-3, Math.abs(speed)),
    side: (Math.atan2(mean.x, -mean.z) * 180) / Math.PI,
    sink,
    lift,
  };
}

/** Bản sao clip của loài khác: giữ góc xoay, đặt lại hông theo cỡ của loài nhận. */
export function borrowClip(clip: THREE.AnimationClip, from: Rig, to: Rig): THREE.AnimationClip {
  const c = clip.clone();
  const k = hipHeight(to) / hipHeight(from);
  for (const t of c.tracks) if (t.name.endsWith('.position')) t.values = t.values.map((v) => v * k);
  return c;
}

/** Cho một loài đi đều qua `GltfMonster` như trong game rồi đo bàn chân chống trên mặt đất đứng yên. */
export async function walkInGame(id: string, speed: number, fps = 60) {
  const src = await loadGlb(id);
  const m = new GltfMonster(getMonster(id) ?? { id, scale: 1 }, MONSTER_MODELS[id], src);
  const feet = feetOf(m.root);
  const dt = 1 / fps;
  for (let i = 0; i < fps; i++) m.update(dt, speed, false);
  const track = feet.map(() => [] as THREE.Vector3[]);
  for (let i = 0; i < fps * 3; i++) {
    m.update(dt, speed, false);
    m.root.updateWorldMatrix(true, true);
    feet.forEach((f, k) => track[k].push(f.getWorldPosition(v3()).add(new THREE.Vector3(0, 0, speed * dt * i))));
  }
  const slide: THREE.Vector3[] = [];
  for (const p of track) {
    const low = Math.min(...p.map((q) => q.y));
    const high = Math.max(...p.map((q) => q.y));
    for (let i = 1; i < p.length; i++) if (Math.max(p[i].y, p[i - 1].y) < low + (high - low) * 0.12) slide.push(p[i].clone().sub(p[i - 1]).divideScalar(dt));
  }
  const mean = slide.reduce((s, v) => s.add(v), v3()).divideScalar(slide.length || 1);
  const a = (m as unknown as { current: THREE.AnimationAction }).current;
  const rate = a.getEffectiveTimeScale();
  return {
    clip: a.getClip().name,
    capped: rate >= 2.6 - 1e-6 || rate <= 0.45 + 1e-6,
    slip: slide.reduce((s, v) => s + Math.hypot(v.x, v.z), 0) / (slide.length || 1) / speed,
    side: (Math.atan2(mean.x, speed - mean.z) * 180) / Math.PI,
  };
}
