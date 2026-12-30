import * as THREE from 'three';

/**
 * Hình vùng đánh dùng chung cho vệt báo đòn trên đất và thảm cỏ. `zoneEdge` trả khoảng cách có dấu (mét) tới mép:
 * âm là bên trong. Công thức phải giống `inTelegraph` (shared/telegraph.ts), kể cả phần nới `pad` theo bán kính thân.
 * kind: 0 tròn, 1 quạt, 2 thẳng. dim: bán kính hoặc chiều dài; nửa góc hoặc nửa bề ngang; phần nới.
 */
export const GLSL_ZONE = /* glsl */ `
  vec2 zoneLocal(vec2 p, vec2 center, float yaw) {
    vec2 d = p - center;
    float s = sin(yaw), c = cos(yaw);
    return vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  }
  float zoneEdge(vec2 l, float kind, vec3 dim) {
    float dist = length(l);
    if (kind > 1.5) return max(max(-l.y, l.y - dim.x), abs(l.x) - dim.y) - dim.z;
    float round_ = dist - dim.x - dim.z;
    if (kind < 0.5) return round_;
    float over = abs(atan(l.x, l.y)) - dim.y;
    float side = (over > 1.5707963 ? dist : dist * sin(over)) - dim.z;
    return max(round_, side);
  }`;

export const ZONE_SLOTS = 4;

/** Cỏ rạp xuống trong các vùng này để không che vệt báo đòn. `a` = tâm x, tâm z, hướng, loại; `b` = kích thước và độ rạp. */
export const grassZones = {
  uZoneA: { value: Array.from({ length: ZONE_SLOTS }, () => new THREE.Vector4()) },
  uZoneB: { value: Array.from({ length: ZONE_SLOTS }, () => new THREE.Vector4()) },
};
const owners: (object | null)[] = Array.from({ length: ZONE_SLOTS }, () => null);

/** Giữ một chỗ cho vùng mới; hết chỗ thì trả null, vệt vẫn hiện nhưng cỏ không rạp. */
export function claimZone(a: THREE.Vector4, dim: THREE.Vector3): { press(k: number): void; free(): void } | null {
  const i = owners.indexOf(null);
  if (i < 0) return null;
  const me = {};
  owners[i] = me;
  grassZones.uZoneA.value[i].copy(a);
  const b = grassZones.uZoneB.value[i].set(dim.x, dim.y, dim.z, 0);
  return {
    press(k) {
      if (owners[i] === me) b.w = Math.max(0, Math.min(1, k));
    },
    free() {
      if (owners[i] !== me) return;
      b.w = 0;
      owners[i] = null;
    },
  };
}
