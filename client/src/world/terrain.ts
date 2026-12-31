import * as THREE from 'three';
import { WATER_LEVEL } from '../../../shared/constants';
import { hash2, mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import type { LayerId } from '../../../shared/world/terrainLayers';
import { coverTexture, GLSL_COVER } from './groundCover';
import { GLSL_NOISE, GLSL_TERRAIN, PLAZA_RADIUS, terrainUniforms, treeFade } from './shared';

/**
 * Shader trộn 5 lớp địa hình theo điểm ảnh, đồng bộ công thức `layerWeights` trong
 * `shared/world/terrainLayers.ts` (bản TS là gốc; GLSL viết lại từng bước giống hệt).
 * Mỗi lớp đọc texture 512×512 tự sinh, lấy mẫu hai tỉ lệ (4 m và 37 m) trộn nhiễu thấp tần.
 * Ở chất lượng Thấp, macro `LAYER_TOPK` chỉ lấy 3 lớp có trọng số lớn nhất.
 */
export const GLSL_LAYERS = /* glsl */ `
uniform sampler2D uLayerGrass;
uniform sampler2D uLayerDirt;
uniform sampler2D uLayerRock;
uniform sampler2D uLayerSand;
uniform sampler2D uLayerSnow;

const float WATER_LEVEL = ${WATER_LEVEL.toFixed(1)};
const float SAND_ABOVE_WATER = 1.4;
const float SAND_FADE_M = 2.5;
const float ROCK_SLOPE_DEG = 35.0;
const float ROCK_SLOPE_FADE_DEG = 15.0;
const float SNOW_HEIGHT = 105.0;
const float SNOW_HEIGHT_FADE_M = 25.0;
const float SNOW_MAX_SLOPE_DEG = 45.0;
const float SNOW_SLOPE_FADE_DEG = 10.0;
const float SNOW_COVER_MAX_SLOPE_DEG = 35.0;
const float SNOW_COVER_FADE_DEG = 10.0;

struct LayerW { float grass; float dirt; float rock; float sand; float snow; };

LayerW terrainLayerWeights(float h, float slopeDeg, float trail, float snowCover) {
  float sand = 1.0 - smoothstep(WATER_LEVEL + SAND_ABOVE_WATER, WATER_LEVEL + SAND_ABOVE_WATER + SAND_FADE_M, h);
  float rock = smoothstep(ROCK_SLOPE_DEG, ROCK_SLOPE_DEG + ROCK_SLOPE_FADE_DEG, slopeDeg);
  float snowH = smoothstep(SNOW_HEIGHT, SNOW_HEIGHT + SNOW_HEIGHT_FADE_M, h);
  float snowSlope = 1.0 - smoothstep(SNOW_MAX_SLOPE_DEG - SNOW_SLOPE_FADE_DEG, SNOW_MAX_SLOPE_DEG, slopeDeg);
  float snowNatural = snowH * snowSlope;
  float flatFade = 1.0 - smoothstep(SNOW_COVER_MAX_SLOPE_DEG - SNOW_COVER_FADE_DEG, SNOW_COVER_MAX_SLOPE_DEG, slopeDeg);
  float snow = max(snowNatural, snowCover * flatFade);
  float t = clamp(trail, 0.0, 1.0);

  float g = 1.0;
  float sa = 0.0;
  float r = 0.0;
  float sn = 0.0;
  g *= 1.0 - sand; sa = sand;

  g *= 1.0 - rock; sa *= 1.0 - rock; r = rock;

  g *= 1.0 - snow; sa *= 1.0 - snow; r *= 1.0 - snow; sn = snow;

  g *= 1.0 - t; sa *= 1.0 - t; r *= 1.0 - t; sn *= 1.0 - t;

  LayerW w;
  w.grass = g;
  w.dirt = t;
  w.rock = r;
  w.sand = sa;
  w.snow = sn;
  return w;
}

vec3 terrainLayerSample(sampler2D tex, vec2 p) {
  vec3 fine = texture2D(tex, p * 0.25).rgb;
  vec3 macro = texture2D(tex, p * (1.0 / 37.0) + vec2(0.17, 0.43)).rgb;
  float low = vnoise(p * 0.045);
  vec3 mixed = mix(fine, macro, 0.28 + 0.24 * low);
  return mixed * (0.85 + 0.3 * low);
}

vec3 terrainLayerColor(LayerW w, vec2 p) {
  #ifdef LAYER_TOPK
    float gw = w.grass, dw = w.dirt, rw = w.rock, saw = w.sand, snw = w.snow;
    vec3 col = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 3; i++) {
      float mx = max(max(max(gw, dw), max(rw, saw)), snw);
      if (mx <= 0.0001) break;
      total += mx;
      if (mx == gw) { col += gw * terrainLayerSample(uLayerGrass, p); gw = -1.0; }
      else if (mx == dw) { col += dw * terrainLayerSample(uLayerDirt, p); dw = -1.0; }
      else if (mx == rw) { col += rw * terrainLayerSample(uLayerRock, p); rw = -1.0; }
      else if (mx == saw) { col += saw * terrainLayerSample(uLayerSand, p); saw = -1.0; }
      else { col += snw * terrainLayerSample(uLayerSnow, p); snw = -1.0; }
    }
    return col / max(total, 0.0001);
  #else
    vec3 col = vec3(0.0);
    if (w.grass > 0.0005) col += w.grass * terrainLayerSample(uLayerGrass, p);
    if (w.dirt > 0.0005) col += w.dirt * terrainLayerSample(uLayerDirt, p);
    if (w.rock > 0.0005) col += w.rock * terrainLayerSample(uLayerRock, p);
    if (w.sand > 0.0005) col += w.sand * terrainLayerSample(uLayerSand, p);
    if (w.snow > 0.0005) col += w.snow * terrainLayerSample(uLayerSnow, p);
    return col;
  #endif
}
`;

/**
 * Mesh địa hình: trọng số 5 lớp tính theo từng điểm ảnh trong shader (cùng công thức bản TS),
 * texture từng lớp sinh bằng canvas một lần, phủ sàn đá quảng trường và ẩm ướt khi mưa.
 */
export function createTerrain(hf: Heightfield): THREE.Mesh {
  const { res, size, data } = hf;
  const geo = new THREE.PlaneGeometry(size, size, res, res);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, data[i]);
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');

  const layerTex = ensureLayerTextures();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  (mat as THREE.Material & { defines: Record<string, unknown> }).defines = {};
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms(hf));
    shader.uniforms.uWetness = terrainWeatherUniforms.uWetness;
    shader.uniforms.uSnowCover = terrainWeatherUniforms.uSnowCover;
    shader.uniforms.uLayerGrass = { value: layerTex.grass };
    shader.uniforms.uLayerDirt = { value: layerTex.dirt };
    shader.uniforms.uLayerRock = { value: layerTex.rock };
    shader.uniforms.uLayerSand = { value: layerTex.sand };
    shader.uniforms.uLayerSnow = { value: layerTex.snow };
    shader.uniforms.uCover = { value: coverTexture(hf) };
    shader.uniforms.uSeeFar = treeFade;
    shader.uniforms.uGravel = { value: scatterTextures().gravel };
    shader.uniforms.uLitter = { value: scatterTextures().litter };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNor = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uWetness; uniform float uSnowCover;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\n${GLSL_NOISE}\n${GLSL_TERRAIN}\n${GLSL_LAYERS}\n${GLSL_COVER}\nuniform sampler2D uGravel; uniform sampler2D uLitter; uniform float uSeeFar;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vWPos.xz;
          vec4 ts = terrainSample(p);
          float slopeDeg = degrees(acos(clamp(normalize(vWNor).y, 0.0, 1.0)));
          // Cây và đá ngoài tầm vẽ không để lại vệt bóng trên đất trống.
          vec3 cover = groundCover(p);
          cover.rb *= 1.0 - smoothstep(uSeeFar - 40.0, uSeeFar - 4.0, distance(p, cameraPosition.xz));
          float rough = vnoise(p * 1.3) * 0.65 + vnoise(p * 3.7) * 0.35;
          // Mép đường ăn vào cỏ không đều thay vì một dải mờ thẳng.
          float trail = ts.g <= 0.0 ? 0.0 : smoothstep(0.28, 0.72, ts.g + (rough - 0.5) * 0.9 * (1.0 - ts.g));
          LayerW w = terrainLayerWeights(vWPos.y, slopeDeg, trail, uSnowCover);
          vec3 col = terrainLayerColor(w, p);
          // Mảng màu lớn: đồng cỏ sáng / rừng tối thay đổi theo vùng.
          col *= 0.92 + 0.16 * vnoise(p * 0.021);
          // Cỏ ngả lam và bớt gắt cho hợp nền thủy mặc.
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(col, mix(vec3(lum), col, 0.66) * vec3(0.94, 0.98, 1.1), w.grass);
          float bare = 1.0 - w.snow;
          // Đất lẫn cỏ ven đường, rồi sỏi dồn ở hai mép; giữa đường nén chặt nên ít sỏi.
          float band = smoothstep(0.5, 0.95, cover.g);
          col = mix(col, vec3(0.2, 0.15, 0.09), band * w.grass * smoothstep(0.3, 0.7, rough) * 0.6);
          vec4 stones = texture2D(uGravel, p * 0.42);
          float edge = band * (1.0 - smoothstep(0.55, 1.0, trail) * 0.72);
          float strew = smoothstep(0.42, 0.78, edge * 0.75 + vnoise(p * 0.55 + 9.0) * 0.5 + cover.b * 0.35);
          col = mix(col, stones.rgb, stones.a * strew * bare * step(0.02, band + cover.b));
          // Lá rụng quanh gốc và chân bụi, dồn thành đám.
          vec4 leaves = texture2D(uLitter, p * 0.31);
          float fallen = smoothstep(0.3, 0.8, cover.r * 0.95 + (rough - 0.5) * 0.7) * (1.0 - w.rock) * (1.0 - trail * 0.55);
          col = mix(col, col * vec3(0.72, 0.62, 0.5), fallen * 0.6 * bare);
          col = mix(col, leaves.rgb, leaves.a * fallen * bare * 0.92);
          // Rêu ẩm ở chân đá.
          col = mix(col, vec3(0.1, 0.17, 0.05) * (0.7 + rough * 0.8), smoothstep(0.35, 0.9, cover.b + (rough - 0.5) * 0.5) * 0.75 * bare * (1.0 - trail));
          // Đất cháy vì sét: tro sẫm loang lổ, vân nứt mảnh hóa thủy tinh nhạt màu.
          float burn = groundBurn(p);
          if (burn > 0.0) {
            burn = smoothstep(0.12, 0.75, burn + (rough - 0.5) * 0.7) * bare;
            float ash = vnoise(p * 2.3 + 4.0);
            col = mix(col, mix(vec3(0.055, 0.045, 0.045), vec3(0.17, 0.135, 0.11), ash * ash), burn * 0.9);
            float crack = min(abs(vnoise(p * 0.8 + 31.0) - 0.5), abs(vnoise(p * 1.7 + 7.0) - 0.5) * 1.3);
            col = mix(col, vec3(0.34, 0.42, 0.44), smoothstep(0.02, 0.0, crack) * smoothstep(0.45, 0.7, vnoise(p * 0.55 + 17.0)) * burn * 0.38);
          }
          // Bóng tiếp xúc dưới tán, bụi và đá: có cả khi tắt bóng đổ.
          col *= 1.0 - 0.34 * smoothstep(0.1, 1.0, cover.r) - 0.22 * smoothstep(0.5, 1.0, cover.b);
          // Đáy nước sâu ngả xanh rêu.
          col = mix(vec3(0.24, 0.28, 0.22), col, smoothstep(WATER_LEVEL - 4.0, WATER_LEVEL - 0.4, vWPos.y));
          // Sàn đá quảng trường.
          float plaza = 1.0 - smoothstep(${PLAZA_RADIUS.toFixed(1)}, ${(PLAZA_RADIUS + 3).toFixed(1)}, length(p));
          vec3 stone = vec3(0.61, 0.59, 0.53) * (0.92 + 0.16 * vnoise(p * 0.7));
          col = mix(col, stone, plaza);
          diffuseColor.rgb = col;
          // Ẩm ướt khi mưa (không bao gồm thay đổi màu do uSnowCover — đã nằm trong trọng số tuyết).
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.66, 0.72), uWetness);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifndef LAYER_TOPK
        {
          // Gồ ghề suy từ độ sáng của nền: sỏi, vết đất và phiến đá nổi khối dưới nắng xiên. Xa thì tắt để khỏi lấm tấm.
          float near = 1.0 - smoothstep(14.0, 34.0, length(vViewPosition));
          if (near > 0.0) {
            float bump = dot(diffuseColor.rgb, vec3(0.33)) * 0.055;
            vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition);
            vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
            float det = dot(dx, r1);
            vec3 slopeV = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
            normal = normalize(mix(normal, normalize(abs(det) * normal + slopeV), near));
          }
        }
        #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.35, clamp(uWetness, 0.0, 1.0) * 0.85);`,
      );
  };
  return splitTerrain(geo, mat, res);
}

/** Ô đất cách camera hơn `from` mét thì gộp mỗi `step` mắt lưới thành một. Mắt lưới gốc rộng khoảng 2 m. */
export const THIN = [{ step: 2, from: 90 }, { step: 4, from: 230 }] as const;

/**
 * Lưới thưa của một ô, dùng lại đúng các đỉnh sẵn có. Mép ô giữ nguyên mọi đỉnh gốc, nên ô thưa nằm cạnh ô dày
 * vẫn khít, không hở khe nhìn thấy trời.
 */
export function thinTile(res: number, cx: number, cz: number, w: number, h: number, s: number): number[] {
  const at = (x: number, z: number) => (cz + z) * (res + 1) + cx + x, out: number[] = [];
  for (let z = 0; z < h; z += s) for (let x = 0; x < w; x += s) {
    if (x > 0 && z > 0 && x + s < w && z + s < h) {
      out.push(at(x, z), at(x, z + s), at(x + s, z), at(x, z + s), at(x + s, z + s), at(x + s, z));
      continue;
    }
    // Ô sát mép: xòe quạt từ tâm, đi vòng ngược chiều kim đồng hồ nhìn từ trên xuống.
    const ring: number[] = [];
    const side = (edge: boolean, p: (k: number) => number) => { for (let k = 0; k < s; k += edge ? 1 : s) ring.push(p(k)); };
    side(x === 0, (k) => at(x, z + k));
    side(z + s === h, (k) => at(x + k, z + s));
    side(x + s === w, (k) => at(x + s, z + s - k));
    side(z === 0, (k) => at(x + s - k, z));
    const mid = at(x + s / 2, z + s / 2);
    ring.forEach((a, i) => out.push(mid, a, ring[(i + 1) % ring.length]));
  }
  return out;
}

/** Chọn độ dày lưới cho từng ô theo khoảng cách từ camera tới mép gần nhất của ô. */
export function thinTerrain(root: THREE.Mesh, cam: THREE.Vector3): void {
  for (const o of [root, ...root.children]) {
    const { geometry, userData } = o as THREE.Mesh;
    if (!userData.levels) continue;
    const d = geometry.boundingBox!.distanceToPoint(cam);
    const index = userData.levels[THIN.filter((t) => d > t.from).length];
    if (geometry.index !== index) geometry.setIndex(index);
  }
}

/** Chia mặt đất thành các ô dùng chung bộ đỉnh, nhờ vậy ô ngoài tầm nhìn không phải vẽ. */
function splitTerrain(geo: THREE.BufferGeometry, mat: THREE.Material, res: number): THREE.Mesh {
  const CHUNKS = 8;
  const index = geo.index!;
  const step = Math.ceil(res / CHUNKS);
  const v = new THREE.Vector3();
  let root: THREE.Mesh | null = null;
  for (let cz = 0; cz < res; cz += step) for (let cx = 0; cx < res; cx += step) {
    const w = Math.min(step, res - cx), h = Math.min(step, res - cz);
    const ids: number[] = [];
    const box = new THREE.Box3();
    // PlaneGeometry xếp mỗi ô vuông 6 chỉ số, lần lượt theo hàng.
    for (let z = cz; z < Math.min(res, cz + step); z++) for (let x = cx; x < Math.min(res, cx + step); x++) {
      for (let k = 0; k < 6; k++) {
        const id = index.getX((z * res + x) * 6 + k);
        ids.push(id);
        box.expandByPoint(v.fromBufferAttribute(geo.attributes.position, id));
      }
    }
    const part = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) part.setAttribute(name, attr);
    const full = new THREE.BufferAttribute(new Uint32Array(ids), 1);
    part.setIndex(full);
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    mesh.userData.levels = [full, ...THIN.map((t) => (w % t.step || h % t.step ? full : new THREE.BufferAttribute(new Uint32Array(thinTile(res, cx, cz, w, h, t.step)), 1)))];
    if (root) root.add(mesh);
    else root = mesh;
  }
  return root!;
}

/** Chuyển mức chất lượng: Thấp dùng macro LAYER_TOPK 3 (biên dịch lại shader). */
export function setTerrainQuality(mesh: THREE.Mesh, quality: 'high' | 'low'): void {
  const mat = mesh.material as THREE.Material & { defines: Record<string, unknown> };
  const want = quality === 'low';
  const has = mat.defines.LAYER_TOPK !== undefined;
  if (want === has) return;
  if (want) mat.defines.LAYER_TOPK = 3;
  else delete mat.defines.LAYER_TOPK;
  mat.needsUpdate = true;
}

export const terrainWeatherUniforms = {
  uWetness: { value: 0 },
  uSnowCover: { value: 0 },
  uRainRipples: { value: 0 },
};

// ---------- Texture 5 lớp tự sinh bằng canvas ----------

interface LayerTextures {
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  rock: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  snow: THREE.CanvasTexture;
}

let layerTexCache: LayerTextures | null = null;
const LAYER_TEX_SIZE = 512;

/**
 * Bộ lấy mẫu value noise ghép kín đã tiền tính theo cột/hàng cho kích thước texture cố định.
 * Nhờ vậy mỗi điểm ảnh chỉ còn 4 phép đọc mảng + nội suy, không phải floor/modulo/smoothstep lại.
 */
interface TileSampler {
  data: Float32Array;
  period: number;
  ix0: Int32Array;
  ix1: Int32Array;
  ux: Float32Array;
  iy0: Int32Array;
  iy1: Int32Array;
  uy: Float32Array;
}

const samplerCache = new Map<number, TileSampler>();

function tileSampler(period: number, seed: number): TileSampler {
  const key = period * 100_000 + (seed % 100_000);
  let s = samplerCache.get(key);
  if (s) return s;
  const S = LAYER_TEX_SIZE;
  const data = new Float32Array(period * period);
  for (let y = 0; y < period; y++) for (let x = 0; x < period; x++) data[y * period + x] = hash2(x, y, seed);
  const build = () => {
    const i0 = new Int32Array(S);
    const i1 = new Int32Array(S);
    const t = new Float32Array(S);
    for (let i = 0; i < S; i++) {
      const c = ((i + 0.5) / S) * period;
      const f = Math.floor(c);
      const fr = c - f;
      const a = f % period;
      i0[i] = a;
      i1[i] = (a + 1) % period;
      t[i] = fr * fr * (3 - 2 * fr);
    }
    return { i0, i1, t };
  };
  const cx = build();
  const cy = build();
  s = { data, period, ix0: cx.i0, ix1: cx.i1, ux: cx.t, iy0: cy.i0, iy1: cy.i1, uy: cy.t };
  samplerCache.set(key, s);
  return s;
}

/** Value noise ghép kín tại cột x, hàng y (chỉ số điểm ảnh). */
function sampleAt(s: TileSampler, x: number, y: number): number {
  const p = s.period;
  const r0 = s.iy0[y] * p;
  const r1 = s.iy1[y] * p;
  const x0 = s.ix0[x];
  const x1 = s.ix1[x];
  const ux = s.ux[x];
  const uy = s.uy[y];
  const a = s.data[r0 + x0];
  const b = s.data[r0 + x1];
  const c = s.data[r1 + x0];
  const d = s.data[r1 + x1];
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** fbm ghép kín: các octave có chu kỳ 8, 16, 32, 64… (bộ lấy mẫu dùng lại giữa các texture). */
function sampleFbm(samplers: readonly TileSampler[], x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (const s of samplers) {
    sum += amp * sampleAt(s, x, y);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Các bộ lấy mẫu cần cho một lớp, nhóm sẵn để vòng lặp điểm ảnh không cấp phát mảng. */
interface LayerSamplers {
  fbm: readonly TileSampler[];
  extra: readonly TileSampler[];
}

function samplersFor(kind: LayerId): LayerSamplers {
  const fbm = (seeds: readonly number[]) => seeds.map((seed, i) => tileSampler(8 << i, seed));
  switch (kind) {
    case 'grass':
      return { fbm: fbm([11, 112, 213, 314]), extra: [tileSampler(8, 37), tileSampler(16, 138), tileSampler(32, 239), tileSampler(128, 5), tileSampler(64, 9)] };
    case 'dirt':
      return { fbm: fbm([23, 124, 225, 326]), extra: [tileSampler(96, 41), tileSampler(32, 7)] };
    case 'rock':
      return { fbm: fbm([53, 154, 255, 356]), extra: [tileSampler(16, 61), tileSampler(128, 73)] };
    case 'sand':
      return { fbm: fbm([31, 132, 233]), extra: [tileSampler(128, 71)] };
    default:
      return { fbm: fbm([43, 144, 245, 346]), extra: [tileSampler(96, 83), tileSampler(160, 17)] };
  }
}

/**
 * Mảnh vỡ ghép kín (lưới Voronoi `n` ô mỗi cạnh): `gap` là khoảng cách tới khe, `tilt` (-1..1) là độ nghiêng của mặt mảnh
 * tính theo vị trí trong mảnh, để mỗi mảnh chuyển sáng như một mặt phẳng.
 */
function shards(n: number, seed: number, px: number, py: number): { gap: number; tilt: number } {
  const u = (px / LAYER_TEX_SIZE) * n;
  const v = (py / LAYER_TEX_SIZE) * n;
  const [cx, cy] = [Math.floor(u), Math.floor(v)];
  let [d1, d2, tilt] = [9, 9, 0];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const [gx, gy] = [(((cx + i) % n) + n) % n, (((cy + j) % n) + n) % n];
    const dx = cx + i + hash2(gx, gy, seed) - u;
    const dy = cy + j + hash2(gx, gy, seed + 1) - v;
    const d = Math.hypot(dx, dy);
    if (d < d1) {
      d2 = d1;
      d1 = d;
      const a = hash2(gx, gy, seed + 2) * 6.283;
      tilt = (Math.cos(a) * dx + Math.sin(a) * dy) * 0.9 + (hash2(gx, gy, seed + 3) - 0.5) * 0.7;
    } else if (d < d2) d2 = d;
  }
  return { gap: d2 - d1, tilt };
}

function layerColor(kind: LayerId, s: LayerSamplers, x: number, y: number, v: number, out: Float32Array): void {
  switch (kind) {
    case 'grass': {
      const n = sampleFbm(s.fbm, x, y);
      const m = sampleFbm(s.extra, x, y);
      const fine = sampleAt(s.extra[3], x, y);
      const blade = sampleAt(s.extra[4], x, y);
      const k = sstep(0.35, 0.7, n);
      let r = mix(122, 79, k);
      let g = mix(164, 138, k);
      let b = mix(71, 58, k);
      const f = sstep(0.5, 0.8, m) * 0.55;
      r = mix(r, 61, f);
      g = mix(g, 107, f);
      b = mix(b, 49, f);
      const d = (blade > 0.72 ? 1.1 : 0.92) * (0.9 + fine * 0.22);
      out[0] = Math.min(255, r * d);
      out[1] = Math.min(255, g * d);
      out[2] = Math.min(255, b * d);
      break;
    }
    case 'dirt': {
      const n = sampleFbm(s.fbm, x, y);
      const pebble = sampleAt(s.extra[0], x, y);
      const n2 = sampleAt(s.extra[1], x, y);
      const k = sstep(0.3, 0.75, n);
      let r = mix(150, 112, k);
      let g = mix(129, 95, k);
      let b = mix(101, 72, k);
      const d = 0.86 + n2 * 0.28;
      r *= d;
      g *= d;
      b *= d;
      if (pebble > 0.8) {
        const p = sstep(0.8, 0.86, pebble);
        r = mix(r, 172, p * 0.7);
        g = mix(g, 154, p * 0.7);
        b = mix(b, 124, p * 0.7);
      }
      out[0] = Math.min(255, r);
      out[1] = Math.min(255, g);
      out[2] = Math.min(255, b);
      break;
    }
    case 'rock': {
      const n = sampleFbm(s.fbm, x, y);
      // Mặt đá vỡ thành mảnh góc cạnh hai cỡ; mỗi mảnh nghiêng một hướng nên sáng tối khác nhau, khe giữa các mảnh tối.
      const bend = (sampleAt(s.extra[0], x, y) - 0.5) * 34;
      const big = shards(5, 61, x + bend, y - bend);
      const small = shards(13, 67, x - bend, y + bend);
      const crack = Math.max((1 - sstep(0.01, 0.07, big.gap)) * 0.75, (1 - sstep(0.01, 0.09, small.gap)) * 0.34);
      const grain = sampleAt(s.extra[1], x, y);
      const lit = 0.92 + big.tilt * 0.3 + small.tilt * 0.16 + (n - 0.5) * 0.5 + (grain - 0.5) * 0.2;
      const warm = sstep(0.45, 0.75, sampleAt(s.fbm[0], x, y));
      out[0] = Math.min(255, mix(mix(128, 140, warm) * lit, 58, crack));
      out[1] = Math.min(255, mix(mix(129, 132, warm) * lit, 56, crack));
      out[2] = Math.min(255, mix(mix(126, 118, warm) * lit, 54, crack));
      break;
    }
    case 'sand': {
      const n = sampleFbm(s.fbm, x, y);
      const grain = sampleAt(s.extra[0], x, y);
      const ripple = 0.5 + 0.5 * Math.sin((((x + 0.5) / LAYER_TEX_SIZE) * 26 + v * 14) * Math.PI * 2 + n * 6);
      const t = ripple * 0.5 + n * 0.4;
      const d = 0.9 + grain * 0.18;
      out[0] = Math.min(255, mix(206, 230, t) * d);
      out[1] = Math.min(255, mix(186, 210, t) * d);
      out[2] = Math.min(255, mix(134, 160, t) * d);
      break;
    }
    default: {
      const n = sampleFbm(s.fbm, x, y);
      const speck = sampleAt(s.extra[0], x, y);
      const sparkle = sampleAt(s.extra[1], x, y);
      const k = sstep(0.3, 0.8, n);
      let r = mix(236, 248, k);
      let g = mix(240, 250, k);
      let b = mix(246, 253, k);
      if (speck > 0.82) {
        const p = sstep(0.82, 0.88, speck);
        r = mix(r, 214, p);
        g = mix(g, 226, p);
        b = mix(b, 240, p);
      }
      if (sparkle > 0.9) {
        const p = sstep(0.9, 0.95, sparkle);
        r = mix(r, 255, p);
        g = mix(g, 255, p);
        b = mix(b, 255, p);
      }
      out[0] = Math.min(255, r);
      out[1] = Math.min(255, g);
      out[2] = Math.min(255, b);
      break;
    }
  }
}

function makeLayerTexture(kind: LayerId): THREE.CanvasTexture {
  const S = LAYER_TEX_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const samplers = samplersFor(kind);
  const rgb = new Float32Array(3);
  for (let y = 0; y < S; y++) {
    const v = (y + 0.5) / S;
    for (let x = 0; x < S; x++) {
      layerColor(kind, samplers, x, y, v, rgb);
      const k = (y * S + x) * 4;
      d[k] = rgb[0];
      d[k + 1] = rgb[1];
      d[k + 2] = rgb[2];
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Vân đá của mặt đất, đá rải và vách đá dùng lại. */
export const rockLayerTexture = (): THREE.Texture => ensureLayerTextures().rock;

/** Vẽ lặp qua mép để ảnh ghép kín. */
function tiled(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, draw: () => void): void {
  const S = LAYER_TEX_SIZE;
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
    if (x + ox < -r || x + ox > S + r || y + oy < -r || y + oy > S + r) continue;
    ctx.save();
    ctx.translate(x + ox, y + oy);
    draw();
    ctx.restore();
  }
}

/** Lớp rải trên nền: alpha là chỗ có sỏi hoặc lá, phần hở để lộ đất và cỏ bên dưới. */
function scatterTexture(paint: (ctx: CanvasRenderingContext2D, r: () => number) => void, clear: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = LAYER_TEX_SIZE;
  const ctx = c.getContext('2d')!;
  // Nền gần trong suốt nhưng có màu, để ảnh thu nhỏ không bị viền đen.
  ctx.fillStyle = clear;
  ctx.fillRect(0, 0, LAYER_TEX_SIZE, LAYER_TEX_SIZE);
  paint(ctx, mulberry32(0x6ea));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let scatter: { gravel: THREE.CanvasTexture; litter: THREE.CanvasTexture } | null = null;
function scatterTextures(): { gravel: THREE.CanvasTexture; litter: THREE.CanvasTexture } {
  return (scatter ??= {
    gravel: scatterTexture((x, r) => {
      for (let i = 0; i < 900; i++) {
        const s = 2.5 + r() * r() * 11;
        const [px, py, a, sq, tone] = [r() * 512, r() * 512, r() * 6.3, 0.6 + r() * 0.35, 112 + r() * 66];
        tiled(x, px, py, s * 2, () => {
          x.rotate(a);
          const oval = (dx: number, dy: number, k: number, fill: string) => {
            x.beginPath();
            x.ellipse(dx, dy, s * k, s * k * sq, 0, 0, 6.3);
            x.fillStyle = fill;
            x.fill();
          };
          oval(1, 1.6, 1.06, 'rgba(70,60,46,0.6)');
          oval(0, 0, 1, `rgb(${tone * 0.98},${tone * 0.93},${tone * 0.85})`);
          oval(-s * 0.14, -s * 0.16, 0.72, `rgba(${tone * 1.16},${tone * 1.12},${tone * 1.04},0.6)`);
        });
      }
    }, 'rgba(120,112,100,0.02)'),
    litter: scatterTexture((x, r) => {
      for (let i = 0; i < 520; i++) {
        const s = 9 + r() * 11;
        const [px, py, a, t] = [r() * 512, r() * 512, r() * 6.3, r()];
        const c = [mix(104, 164, t), mix(80, 128, t * (0.6 + r() * 0.5)), mix(50, 70, t)];
        tiled(x, px, py, s * 2, () => {
          x.rotate(a);
          for (const [side, k] of [[0, 0.3], [-1, 1.12], [1, 0.82]]) {
            x.beginPath();
            x.moveTo(0, -s);
            x.quadraticCurveTo((side || 1) * s * 0.62, 0, 0, s);
            if (!side) x.quadraticCurveTo(-s * 0.62, 0, 0, -s);
            x.fillStyle = `rgb(${c.map((v) => Math.round(v * k)).join(',')})`;
            if (!side) x.translate(1.4, 1.8);
            x.fill();
            if (!side) x.translate(-1.4, -1.8);
          }
        });
      }
    }, 'rgba(120,84,46,0.02)'),
  });
}

function ensureLayerTextures(): LayerTextures {
  if (!layerTexCache) {
    layerTexCache = {
      grass: makeLayerTexture('grass'),
      dirt: makeLayerTexture('dirt'),
      rock: makeLayerTexture('rock'),
      sand: makeLayerTexture('sand'),
      snow: makeLayerTexture('snow'),
    };
  }
  return layerTexCache;
}
