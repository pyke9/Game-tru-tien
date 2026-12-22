import * as THREE from 'three';
import { WATER_LEVEL, WORLD_SIZE } from '../../../shared/constants';
import { hash2 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import type { LayerId } from '../../../shared/world/terrainLayers';
import { SKY, SUN_DIR } from './sky';
import { GLSL_NOISE, GLSL_TERRAIN, PLAZA_RADIUS, globalUniforms, terrainUniforms } from './shared';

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
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNor = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uWetness; uniform float uSnowCover;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\n${GLSL_NOISE}\n${GLSL_TERRAIN}\n${GLSL_LAYERS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vWPos.xz;
          vec4 ts = terrainSample(p);
          float slopeDeg = degrees(acos(clamp(normalize(vWNor).y, 0.0, 1.0)));
          LayerW w = terrainLayerWeights(vWPos.y, slopeDeg, ts.g, uSnowCover);
          vec3 col = terrainLayerColor(w, p);
          // Mảng màu lớn: đồng cỏ sáng / rừng tối thay đổi theo vùng.
          col *= 0.92 + 0.16 * vnoise(p * 0.021);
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
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.35, clamp(uWetness, 0.0, 1.0) * 0.85);`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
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
      return { fbm: fbm([53, 154, 255, 356]), extra: [tileSampler(16, 61)] };
    case 'sand':
      return { fbm: fbm([31, 132, 233]), extra: [tileSampler(128, 71)] };
    default:
      return { fbm: fbm([43, 144, 245, 346]), extra: [tileSampler(96, 83), tileSampler(160, 17)] };
  }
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
      let r = mix(168, 132, k);
      let g = mix(140, 108, k);
      let b = mix(98, 72, k);
      const d = 0.88 + n2 * 0.24;
      r *= d;
      g *= d;
      b *= d;
      if (pebble > 0.8) {
        const p = sstep(0.8, 0.86, pebble);
        r = mix(r, 190, p);
        g = mix(g, 174, p);
        b = mix(b, 138, p);
      }
      out[0] = Math.min(255, r);
      out[1] = Math.min(255, g);
      out[2] = Math.min(255, b);
      break;
    }
    case 'rock': {
      const n = sampleFbm(s.fbm, x, y);
      const crackN = sampleAt(s.extra[0], x, y);
      const ridged = 1 - Math.abs(crackN * 2 - 1);
      const crack = sstep(0.86, 0.96, ridged);
      const strata = 0.5 + 0.5 * Math.sin((v * 14 + n * 0.6) * Math.PI * 2);
      const k = sstep(0.35, 0.7, n);
      const d = 0.86 + strata * 0.2;
      out[0] = Math.min(255, mix(mix(150, 112, k) * d, 76, crack * 0.8));
      out[1] = Math.min(255, mix(mix(143, 107, k) * d, 71, crack * 0.8));
      out[2] = Math.min(255, mix(mix(131, 99, k) * d, 66, crack * 0.8));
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

/** Mặt nước: sóng tổng sin + nhiễu, Fresnel phản chiếu trời, ánh mặt trời lấp lánh, nông thì trong, bọt ven bờ. */
export function createWater(hf: Heightfield): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 3, WORLD_SIZE * 3, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      #include <fog_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
       uniform float uTime; uniform float uRainRipples; uniform vec3 sunDir; uniform vec3 skyTop; uniform vec3 skyHorizon; uniform vec3 sunColor;
      varying vec3 vWPos;
      ${GLSL_TERRAIN}
      ${GLSL_NOISE}
      #include <fog_pars_fragment>
      vec2 waveGrad(vec2 p, float t) {
        vec2 g = vec2(0.0);
        g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 0.35 + t * 1.1) * 0.35;
        g += vec2(-0.5, 0.9) * cos(dot(p, vec2(-0.5, 0.9)) * 0.6 + t * 1.6) * 0.22;
        g += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 1.3 + t * 2.3) * 0.12;
        float e = 0.15;
        float n0 = vnoise(p * 0.9 + t * 0.4);
        g += vec2(vnoise(p * 0.9 + vec2(e, 0.0) + t * 0.4) - n0, vnoise(p * 0.9 + vec2(0.0, e) + t * 0.4) - n0) / e * 0.08;
        return g;
      }
      void main() {
        float ground = terrainH(vWPos.xz);
        float depth = uWater - ground;
        if (depth < -0.05) discard;
         vec2 g = waveGrad(vWPos.xz, uTime);
         g += vec2(sin(vWPos.x * 5.0 + uTime * 8.0), cos(vWPos.z * 5.4 - uTime * 7.0)) * 0.025 * uRainRipples;
        vec3 n = normalize(vec3(-g.x * 0.25, 1.0, -g.y * 0.25));
        vec3 v = normalize(cameraPosition - vWPos);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(skyHorizon, skyTop, smoothstep(0.0, 0.6, r.y));
        vec3 deep = vec3(0.04, 0.2, 0.28);
        vec3 shallow = vec3(0.18, 0.55, 0.55);
        vec3 body = mix(shallow, deep, smoothstep(0.0, 6.0, depth));
        vec3 col = mix(body, sky, clamp(fres * 1.1, 0.0, 0.85));
        float spec = pow(max(dot(r, sunDir), 0.0), 220.0) * 6.0 + pow(max(dot(r, sunDir), 0.0), 24.0) * 0.25;
        col += sunColor * spec;
        // Bọt sóng ven bờ: dải nhấp nhô theo thời gian.
        float foamLine = smoothstep(0.7, 0.0, depth) * (0.55 + 0.45 * sin(depth * 9.0 - uTime * 2.2 + vnoise(vWPos.xz * 0.6) * 5.0));
        float foam = smoothstep(0.35, 0.8, foamLine * vnoise(vWPos.xz * 2.5 + uTime * 0.3) * 1.6);
        col = mix(col, vec3(0.95, 0.97, 1.0), foam * 0.85);
        float alpha = mix(0.35, 0.92, smoothstep(0.0, 2.5, depth));
        alpha = max(alpha, foam);
        alpha *= smoothstep(-0.05, 0.15, depth);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(mat.uniforms, terrainUniforms(hf), {
    uTime: globalUniforms.uTime,
    sunDir: { value: SUN_DIR },
    skyTop: { value: SKY.mid },
    skyHorizon: { value: SKY.horizon },
    sunColor: { value: SKY.sunColor },
    uRainRipples: terrainWeatherUniforms.uRainRipples,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = WATER_LEVEL;
  m.renderOrder = 2;
  m.name = 'water';
  return m;
}
