import * as THREE from 'three';
import { ALTAR_FLOOR, nearAltar } from '../../../shared/world/altar';
import { PLAZA_RADIUS, SPAWN_PLATEAU_RADIUS, WATER_LEVEL } from '../../../shared/constants';
import type { Heightfield } from '../../../shared/terrain';
import { scorch, slitherBare } from '../../../shared/world/serpentDen';
import { onFloor } from '../../../shared/structures';
import { TRAILS, trailMask } from '../../../shared/world/trails';

import { grassZones, ZONE_SLOTS } from '../fx/groundZones';

export { PLAZA_RADIUS, TRAILS };

/**
 * Dữ liệu dùng chung giữa các phần đồ họa thế giới:
 * - Thời gian toàn cục cho gió, nước, mây (một uniform, mọi shader cùng tham chiếu).
 * - Texture độ cao + mặt nạ đường mòn để shader (cỏ, nước) đọc địa hình trên GPU.
 * - Hàm noise / hash GLSL.
 */

/** Mức đêm của cảnh: 0 giữa ngày, 1 nửa đêm. Quái đọc để tăng viền sáng. */
export const nightLevel = { value: 0 };

/** Số quái gần nhất làm rạp cỏ quanh chân. */
export const BEAST_SLOTS = 6;

export const globalUniforms = {
  uTime: { value: 0 },
  /** Hướng gió (xz) và cường độ. */
  uWind: { value: new THREE.Vector3(0.8, 0.45, 1) },
  /** Quãng đường luồng gió đã đi (m). Cộng dồn từng khung nên gió đổi hướng không làm thảm cỏ giật. */
  /** Quái đứng gần: x, z, bán kính cỏ rạp (0 là ô trống). */
  uBeasts: { value: Array.from({ length: BEAST_SLOTS }, () => new THREE.Vector3()) },
  uGust: { value: new THREE.Vector2() },
  /** Vị trí người chơi (cho cỏ rẽ ra khi đi qua). */
  uPlayer: { value: new THREE.Vector3() },
};

/** Ánh sáng theo giờ cho cỏ và hoa, vì shader riêng của chúng không đọc đèn của cảnh. */
export const groundLight = {
  sunDir: { value: new THREE.Vector3(0.55, 0.42, 0.35).normalize() },
  sunColor: { value: new THREE.Color(0xffe2b0) },
  skyColor: { value: new THREE.Color(0xbfd6ee) },
};

/**
 * Một luồng gió chung cho cỏ, hoa, bụi và cây: 0..1 tại điểm `p`. `lag` (m) để vật nặng nhận gió trễ hơn.
 * Cần `GLSL_NOISE` đứng trước.
 */
export const GLSL_GUST = /* glsl */ `
uniform float uTime; uniform vec3 uWind; uniform vec2 uGust;
float windGust(vec2 p, float lag) { return vnoise((p - uWind.xy * lag - uGust) * 0.045); }
`;

/** Bí danh giữ tương thích: mặt nạ đường mòn lấy từ Trail_Network dùng chung. */
export const roadMask = trailMask;

/** Bán kính Collider đá dùng chung với shared/world/rockLayout.ts. */
export { ROCK_COLLIDE_HEIGHT, ROCK_KINDS, computeRockSpots, rockColliderRadius, type RockSpot } from '../../../shared/world/rockLayout';

/** Các lớp địa hình và công thức trọng số dùng chung. */
export {
  LAYERS,
  ROCK_SLOPE_DEG,
  SAND_ABOVE_WATER,
  SNOW_HEIGHT,
  SNOW_MAX_SLOPE_DEG,
  layerWeights,
  slopeDegOf,
  topLayers,
  type LayerId,
} from '../../../shared/world/terrainLayers';

let cached: { tex: THREE.DataTexture; hf: Heightfield } | null = null;

/**
 * Texture RGBA float, kích thước (res+1)²: r = độ cao, g = mặt nạ đường, b = mặt nạ "không mọc cỏ" (đường, quảng trường).
 * Dòng iz, cột ix — khớp mảng Heightfield.data.
 */
export function heightTexture(hf: Heightfield): THREE.DataTexture {
  if (cached?.hf === hf) return cached.tex;
  const w = hf.res + 1;
  const data = new Float32Array(w * w * 4);
  const half = hf.size / 2;
  const step = hf.size / hf.res;
  for (let iz = 0; iz < w; iz++) {
    for (let ix = 0; ix < w; ix++) {
      const i = iz * w + ix;
      const x = -half + ix * step;
      const z = -half + iz * step;
      const road = roadMask(x, z);
      const plaza = 1 - THREE.MathUtils.smoothstep(Math.hypot(x, z), PLAZA_RADIUS - 1, PLAZA_RADIUS + 1.5);
      data[i * 4] = hf.data[i];
      data[i * 4 + 1] = road;
      data[i * 4 + 2] = Math.max(road, plaza, scorch(x, z), slitherBare(x, z), nearAltar(x, z, ALTAR_FLOOR + 0.5) || onFloor(hf, x, z, step * 1.42) ? 1 : 0);
      data[i * 4 + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, w, w, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  cached = { tex, hf };
  return tex;
}

export function terrainUniforms(hf: Heightfield) {
  return {
    uHeight: { value: heightTexture(hf) },
    uHalf: { value: hf.size / 2 },
    uStep: { value: hf.size / hf.res },
    uRes: { value: hf.res },
    uWater: { value: WATER_LEVEL },
    uPlateau: { value: SPAWN_PLATEAU_RADIUS },
  };
}

/** GLSL: đọc địa hình (nội suy song tuyến bằng texelFetch, không cần lọc float). */
export const GLSL_TERRAIN = /* glsl */ `
uniform sampler2D uHeight;
uniform float uHalf;
uniform float uStep;
uniform float uRes;
uniform float uWater;
vec4 terrainSample(vec2 p) {
  vec2 f = clamp((p + uHalf) / uStep, 0.0, uRes);
  vec2 fi = min(floor(f), vec2(uRes - 1.0));
  ivec2 i = ivec2(fi);
  vec2 t = f - fi;
  vec4 a = texelFetch(uHeight, i, 0);
  vec4 b = texelFetch(uHeight, i + ivec2(1, 0), 0);
  vec4 c = texelFetch(uHeight, i + ivec2(0, 1), 0);
  vec4 d = texelFetch(uHeight, i + ivec2(1, 1), 0);
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
float terrainH(vec2 p) { return terrainSample(p).r; }
`;

/** GLSL: hash, value noise, fbm. */
export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

/**
 * Thêm gió cho vật liệu chuẩn của three (lá cây, cờ...): đỉnh càng cao (theo y cục bộ) càng lắc.
 * `bendFrom` = độ cao bắt đầu lắc, `strength` = biên độ (m).
 */
export function addWind(mat: THREE.Material, strength = 0.15, bendFrom = 1.5, freq = 1.3, thinLeaf = false): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uWind = globalUniforms.uWind;
    shader.uniforms.uGust = globalUniforms.uGust;
    // Lá mỏng: mặt sau nhận sáng như mặt trước.
    if (thinLeaf) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_GUST}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wpos = modelMatrix * vec4(position, 1.0);
          #ifdef USE_INSTANCING
            wpos = modelMatrix * instanceMatrix * vec4(position, 1.0);
          #endif
          float k = max(0.0, position.y - ${bendFrom.toFixed(2)});
          float ph = dot(wpos.xz, vec2(0.11, 0.07));
          // Cây nặng nhận luồng gió trễ 6 m so với cỏ và ngả nhiều hơn là rung.
          float sway = windGust(wpos.xz, 6.0) * 1.1 + sin(uTime * ${freq.toFixed(2)} + ph) * 0.4 + sin(uTime * ${(freq * 2.7).toFixed(2)} + ph * 2.3) * 0.2;
          transformed.xz += uWind.xy * sway * k * ${strength.toFixed(3)} * uWind.z;
          transformed.y -= abs(sway) * k * ${(strength * 0.15).toFixed(3)};
        }`,
      );
  };
  mat.customProgramCacheKey = () => `wind-${strength}-${bendFrom}-${freq}-${thinLeaf}`;
}

/** Khoảng cách vẽ cây; cây tan dần trước mốc này thay vì biến mất. */
export const treeFade = { value: 240 };

/**
 * Cây và đá đứng giữa camera với nhân vật, hoặc với vùng báo đòn, thì tan thành chấm thưa để nhìn xuyên qua.
 * Bóng đổ giữ nguyên. Gọi sau `addWind`.
 */
export function seeThrough(mat: THREE.Material, fadeFar = false): void {
  const before = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const key = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (shader, renderer) => {
    before?.call(mat, shader, renderer);
    Object.assign(shader.uniforms, { uSeeWho: globalUniforms.uPlayer, uSeeFar: treeFade, uZoneA: grassZones.uZoneA, uZoneB: grassZones.uZoneB, uSeeY: seeHeight });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSee;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vSee = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vSee = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSee; uniform vec3 uSeeWho; uniform float uSeeFar; uniform float uSeeY;
        uniform vec4 uZoneA[${ZONE_SLOTS}]; uniform vec4 uZoneB[${ZONE_SLOTS}];
        float seeCut(vec3 to, float r) {
          vec3 d = to - cameraPosition; float len = length(d); d /= len;
          float t = dot(vSee - cameraPosition, d);
          if (t <= 0.0 || t > len - 0.5) return 0.0;
          float w = length(vSee - cameraPosition - d * t) / (r * max(0.25, t / len));
          return 1.0 - smoothstep(0.7, 1.0, w);
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        // Sát ống kính thì tan hẳn, nếu không một tán cây choán nửa màn hình.
        float cut = max(seeCut(uSeeWho + vec3(0.0, 1.0, 0.0), 1.7), 1.08 * (1.0 - smoothstep(3.0, 6.5, distance(vSee, cameraPosition))));
        for (int i = 0; i < ${ZONE_SLOTS}; i++) {
          if (uZoneB[i].w <= 0.0) continue;
          bool lane = uZoneA[i].w > 1.5;
          vec2 mid = uZoneA[i].xy + (lane ? vec2(sin(uZoneA[i].z), cos(uZoneA[i].z)) * uZoneB[i].x * 0.5 : vec2(0.0));
          cut = max(cut, uZoneB[i].w * seeCut(vec3(mid.x, uSeeY, mid.y), lane ? uZoneB[i].x * 0.5 + 1.0 : uZoneB[i].x + 1.0));
        }
        ${fadeFar ? 'cut = max(cut, smoothstep(uSeeFar - 14.0, uSeeFar, distance(vSee.xz, cameraPosition.xz)) * 1.2);' : ''}
        if (cut > 0.0 && cut * 0.94 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
  };
  mat.customProgramCacheKey = () => `${key}|see-${fadeFar}`;
}

/** Bản sao theo kịp đèn bật tắt của bản gốc. */
export function syncSeeThrough(): void {
  for (const [from, to] of seeCopies) if (from instanceof THREE.MeshStandardMaterial) (to as THREE.MeshStandardMaterial).emissiveIntensity = from.emissiveIntensity;
}

const seeCopies = new Map<THREE.Material, THREE.Material>();
/** Cho mọi vật liệu trong nhóm tan khi che nhân vật, dùng bản sao để công trình khác không bị ảnh hưởng. Gọi sau `mergeStatic`. */
export function seeThroughCopy(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    let copy = seeCopies.get(o.material);
    if (!copy) {
      copy = (o.material as THREE.Material).clone();
      seeThrough(copy);
      seeCopies.set(o.material, copy);
    }
    o.material = copy;
  });
}

/** Độ cao mặt đất quanh người chơi, dùng làm độ cao vùng báo đòn. */
export const seeHeight = { value: 0 };

/** Gộp nhiều hình thành một (không index, có màu đỉnh) — dùng dựng cây, nhà, quái. */
export function mergeColored(parts: { geo: THREE.BufferGeometry; color: THREE.ColorRepresentation; jitter?: number; seed?: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  let s = 1;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position;
    const N = g.attributes.normal;
    c.set(p.color);
    s = p.seed ?? s + 1;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      // Nhiễu màu theo từng tam giác cho bề mặt đỡ phẳng.
      const tri = Math.floor(i / 3);
      const n = p.jitter ? (((tri * 2654435761 + s * 97) >>> 0) / 4294967296 - 0.5) * p.jitter : 0;
      col.push(c.r * (1 + n), c.g * (1 + n), c.b * (1 + n));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Biến dạng đỉnh bằng nhiễu (đá, tán lá) — giữ các đỉnh trùng vị trí đi cùng nhau. */
export function displace(geo: THREE.BufferGeometry, amount: number, seed = 1, scale = 1.7): THREE.BufferGeometry {
  const P = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const n =
      Math.sin(v.x * scale * 3.1 + seed) * Math.cos(v.y * scale * 2.3 + seed * 1.7) * Math.sin(v.z * scale * 2.7 + seed * 0.3) +
      0.5 * Math.sin(v.x * scale * 7.3 + v.z * scale * 5.1 + seed * 2.1);
    const len = v.length() || 1;
    v.multiplyScalar(1 + (n * amount) / len);
    P.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function isGrassAllowed(hf: Heightfield, x: number, z: number): boolean {
  const h = hf.heightAt(x, z);
  return h > WATER_LEVEL + 1 && roadMask(x, z) < 0.2 && Math.hypot(x, z) > PLAZA_RADIUS + 2;
}

/** Ống thuôn theo các điểm: thân và cành cây cháy. */
export function limb(pts: THREE.Vector3[], r: number, sides: number, steps: number, tip = 0.12): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts), pos: number[] = [], idx: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, c = curve.getPoint(t), d = curve.getTangent(t);
    const x = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    const w = r * (1 - (1 - tip) * t);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, q = w * (1 + 0.16 * Math.sin(a * 3 + s * 0.7) + 0.08 * Math.sin(s * 2.3 + k));
      pos.push(c.x + x.x * Math.cos(a) * q + y.x * Math.sin(a) * q, c.y + x.y * Math.cos(a) * q + y.y * Math.sin(a) * q, c.z + x.z * Math.cos(a) * q + y.z * Math.sin(a) * q);
      if (s) {
        const [A, B, C, D] = [(s - 1) * sides + k, (s - 1) * sides + ((k + 1) % sides), s * sides + k, s * sides + ((k + 1) % sides)];
        idx.push(A, C, B, B, C, D);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
