import * as THREE from 'three';

/**
 * Chào ôm quyền: tay phải nắm, lòng bàn tay trái áp ngoài nắm đấm, hơi cúi người. Động tác tự dựng cho dự án.
 * Chỉ có góc xoay khớp nên dùng chung được cho mọi người theo quy ước xương trong ASSETS.md; chân và hông
 * lấy từ clip đứng thở. Hướng tay giải theo người nam, người nữ tay ngắn hơn nên hai bàn tay lệch vài milimét.
 */
export const SALUTE = 'Salute';
export const SALUTE_TIME = 1.7;

type V = readonly [number, number, number];
/** Hướng trong hệ ngực, viết cho tay trái (+X); tay phải lấy đối xứng. `thumb`: hướng ngón cái. */
interface ArmPose {
  upper: V;
  fore: V;
  hand: V;
  thumb: V;
}
const PALM: ArmPose = { upper: [0.304, -0.733, 0.608], fore: [-0.683, 0.139, 0.717], hand: [-0.72, 0.42, 0.55], thumb: [0.1, 0.9, -0.3] };
const FIST: ArmPose = { upper: [0.343, -0.809, 0.477], fore: [-0.763, 0.145, 0.629], hand: [-0.7, 0.1, 0.7], thumb: [0, 1, -0.1] };
const BOW: Readonly<Record<string, number>> = { Spine: 0.1, Spine1: 0.1, Spine2: 0.06, Neck: 0.1, Head: 0.08 };

/** Hướng của khớp có trục dọc (`side` × X) theo `out` và trục ngón cái (Z) theo `thumb`. */
function facing(out: THREE.Vector3, thumb: THREE.Vector3, side: 1 | -1): THREE.Quaternion {
  const x = out.clone().multiplyScalar(side).normalize();
  const z = thumb.clone().addScaledVector(x, -thumb.dot(x)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
}

function arm(p: ArmPose, side: 1 | -1): Record<string, THREE.Quaternion> {
  const v = ([x, y, z]: V) => new THREE.Vector3(x * side, y, z);
  const [upper, fore, hand, thumb] = [v(p.upper), v(p.fore), v(p.hand), v(p.thumb)];
  // Khuỷu gập quanh Y như ở tư thế chữ T; cẳng tay xoay nửa đường tới bàn tay để cổ tay không vặn gắt.
  const hinge = upper.clone().cross(fore).multiplyScalar(-side);
  const z = (out: THREE.Vector3) => out.clone().multiplyScalar(side).cross(hinge);
  const u = facing(upper, z(upper), side);
  const h = facing(hand, thumb, side);
  const f = facing(fore, z(fore), side).slerp(facing(fore, thumb, side), 0.5);
  const name = side > 0 ? 'Left' : 'Right';
  return { [`${name}Shoulder`]: new THREE.Quaternion(), [`${name}Arm`]: u, [`${name}ForeArm`]: u.clone().invert().multiply(f), [`${name}Hand`]: f.clone().invert().multiply(h) };
}

const ease = (a: number, b: number, t: number) => THREE.MathUtils.smoothstep(t, a, b);

/** Dựng clip từ clip đứng thở (`base`) và clip nắm tay (`fist`); thiếu một trong hai thì trả null. */
export function saluteClip(clips: readonly THREE.AnimationClip[]): THREE.AnimationClip | null {
  const base = clips.find((c) => c.name === 'Breathing Idle');
  const fist = clips.find((c) => c.name === 'Fight Idle');
  if (!base || !fist) return null;
  const bend = Object.fromEntries(Object.entries(BOW).map(([n, a]) => [n, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a)]));
  const arms = { ...arm(PALM, 1), ...arm(FIST, -1) };
  const first = (c: THREE.AnimationClip, name: string) => {
    const t = c.tracks.find((k) => k.name === name);
    return t ? new THREE.Quaternion().fromArray(t.values, 0) : null;
  };
  const times = Array.from({ length: 35 }, (_, i) => (i * SALUTE_TIME) / 34);
  const tracks = base.tracks.map((t) => {
    if (!t.name.endsWith('.quaternion')) return new THREE.VectorKeyframeTrack(t.name, [0], Array.from(t.values.slice(0, 3)));
    const bone = t.name.slice(0, -'.quaternion'.length);
    const from = first(base, t.name)!;
    // Ngón tay phải nắm lại, ngón tay trái duỗi gần thẳng.
    const finger = /^RightHand./.test(bone) ? first(fist, t.name) : /^LeftHand(Index|Middle|Ring|Pinky)/.test(bone) ? new THREE.Quaternion().slerp(from, 0.25) : null;
    const to = arms[bone] ?? finger ?? (bend[bone] ? new THREE.Quaternion() : null);
    if (!to) return new THREE.QuaternionKeyframeTrack(t.name, [0], from.toArray());
    const values = times.flatMap((s) => {
      const up = ease(0, 0.42, s) * (1 - ease(1.25, SALUTE_TIME, s));
      const q = from.clone().slerp(to, up);
      if (bend[bone]) q.multiply(new THREE.Quaternion().slerp(bend[bone], ease(0.4, 0.75, s) * (1 - ease(1.05, 1.4, s))));
      return q.toArray();
    });
    return new THREE.QuaternionKeyframeTrack(t.name, times, values);
  });
  return new THREE.AnimationClip(SALUTE, SALUTE_TIME, tracks);
}
