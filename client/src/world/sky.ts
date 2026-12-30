import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import { GLSL_NOISE, globalUniforms } from './shared';
import type { SkyState } from './skyState';

/** Bảng màu bầu trời: chiều muộn trong vắt, chân trời ấm, xa xa sương lam. */
export const SKY = {
  top: new THREE.Color(0x4a7ba6),
  mid: new THREE.Color(0x93b8cf),
  horizon: new THREE.Color(0xf0e4d3),
  fog: new THREE.Color(0xccd8dc),
  sunColor: new THREE.Color(0xffe2b0),
};

/** Hướng tới mặt trời (đơn vị). Ánh sáng chính chiếu ngược hướng này. */
export const SUN_DIR = new THREE.Vector3(0.55, 0.42, 0.35).normalize();

interface SkyUniforms {
  top: { value: THREE.Color };
  mid: { value: THREE.Color };
  horizon: { value: THREE.Color };
  sunDir: { value: THREE.Vector3 };
  moonDir: { value: THREE.Vector3 };
  sunColor: { value: THREE.Color };
  stars: { value: number };
  day: { value: number };
}

/** Vòm trời: gradient + đĩa mặt trời + quầng + mây fbm trôi theo thời gian. Luôn đi theo camera. */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(2400, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: globalUniforms.uTime,
      top: { value: SKY.top },
      mid: { value: SKY.mid },
      horizon: { value: SKY.horizon },
      sunDir: { value: SUN_DIR },
      moonDir: { value: SUN_DIR.clone().negate() },
      sunColor: { value: SKY.sunColor },
      stars: { value: 0 },
      day: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float stars; uniform float day; uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 moonDir; uniform vec3 sunColor;
      varying vec3 vDir;
      ${GLSL_NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.18, h));
        col = mix(col, top, smoothstep(0.18, 0.75, h));
        col = mix(col, horizon * 0.85, smoothstep(0.0, -0.25, h));
        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 6.0) * 0.35 + pow(s, 64.0) * 0.6);
        col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 4.0;
        float moon = smoothstep(0.9988, 0.9996, max(dot(d, moonDir), 0.0));
        col += vec3(0.65, 0.75, 1.0) * moon * stars * 1.8;
        float starNoise = hash12(floor(vec2(atan(d.z, d.x), acos(clamp(d.y, -1.0, 1.0))) * vec2(900.0, 450.0)));
        col += vec3(0.75, 0.85, 1.0) * step(0.997, starNoise) * stars * smoothstep(-0.05, 0.3, h);
        // Mây: chiếu lên mặt phẳng trời, hai lớp fbm trôi khác tốc độ.
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 1.6;
          float t = uTime * 0.012;
          float n = fbm(uv * 1.1 + vec2(t, t * 0.4));
          n = n * 0.7 + fbm(uv * 3.2 - vec2(t * 1.7, 0.0)) * 0.3;
          float cover = smoothstep(0.48, 0.78, n) * smoothstep(0.0, 0.12, h);
          vec3 cloudLit = mix(vec3(0.82, 0.86, 0.93), vec3(1.0, 0.97, 0.92), pow(s, 3.0));
          cloudLit *= mix(vec3(0.13, 0.16, 0.26), vec3(1.0), day);
          float shade = smoothstep(0.5, 0.9, n);
          vec3 cloud = mix(cloudLit, cloudLit * vec3(0.78, 0.8, 0.88), shade * 0.6);
          col = mix(col, cloud, cover * 0.92);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  m.name = 'sky';
  return m;
}

export function applySkyState(mesh: THREE.Mesh, state: SkyState): void {
  const mat = mesh.material as THREE.ShaderMaterial;
  const u = mat.uniforms as unknown as SkyUniforms;
  u.top.value.setHex(state.top);
  u.mid.value.setHex(state.top).lerp(new THREE.Color(state.horizon), 0.45);
  u.horizon.value.setHex(state.horizon);
  u.sunDir.value.set(state.sunDir.x, state.sunDir.y, state.sunDir.z);
  u.moonDir.value.set(state.moonDir.x, state.moonDir.y, state.moonDir.z);
  u.stars.value = state.stars;
  const day = Math.min(1, state.sunIntensity / 1.15);
  u.day.value = day;
  mountainDay.value = day;
  mountainHaze.value.setHex(state.fog);
}

/**
 * Dãy núi xa bao quanh thế giới (ngoài vùng chơi): 4 lớp vòng, lớp càng xa càng nhạt và lam,
 * tự tô màu sương mù (không dùng fog chuẩn để vẫn thấy được ở 1–2 km).
 */
const mountainStorm = { value: 0 };
/** Màu sương và độ sáng của núi xa theo giờ: ban đêm núi chìm xuống nền trời thay vì trắng sáng. */
const mountainHaze = { value: SKY.fog.clone() };
const mountainDay = { value: 1 };
/** Núi xa tối và ngả tím theo thiên kiếp (0..1). */
export const setMountainStorm = (k: number) => { mountainStorm.value = k; };

export function createDistantMountains(): THREE.Group {
  const g = new THREE.Group();
  const rand = mulberry32(4242);
  const layers = [
    { r: 760, h: 170, color: 0x4c666f, haze: 0.35 },
    { r: 980, h: 260, color: 0x64808a, haze: 0.5 },
    { r: 1250, h: 380, color: 0x829da6, haze: 0.66 },
    { r: 1600, h: 520, color: 0xa2b8be, haze: 0.8 },
  ];
  layers.forEach((L, li) => {
    const seg = 220;
    const pos: number[] = [];
    const heights: number[] = [];
    const ph = [rand() * 10, rand() * 10, rand() * 10];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      // Đỉnh nhọn kiểu núi đá vôi: tổng sin + đỉnh sắc (abs) ở tần số cao.
      let n = 0.45 + 0.3 * Math.sin(a * 3 + ph[0]) + 0.18 * Math.sin(a * 7 + ph[1]);
      n += 0.35 * Math.pow(Math.abs(Math.sin(a * 13 + ph[2])), 3) + 0.25 * Math.pow(Math.abs(Math.sin(a * 29 + ph[0] * 2)), 4);
      heights.push(Math.max(0.15, n));
    }
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const h0 = heights[i] * L.h;
      const h1 = heights[i + 1] * L.h;
      const x0 = Math.cos(a0) * L.r, z0 = Math.sin(a0) * L.r;
      const x1 = Math.cos(a1) * L.r, z1 = Math.sin(a1) * L.r;
      pos.push(x0, -40, z0, x1, -40, z1, x1, h1, z1, x0, -40, z0, x1, h1, z1, x0, h0, z0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      fog: false,
      depthWrite: li === 0,
      transparent: false,
      side: THREE.DoubleSide,
      uniforms: { base: { value: new THREE.Color(L.color) }, haze: mountainHaze, uDay: mountainDay, hz: { value: L.haze }, top: { value: L.h }, uStorm: mountainStorm, uTime: globalUniforms.uTime, uLayer: { value: li } },
      vertexShader: /* glsl */ `varying float vY; varying vec2 vRim; void main(){ vY = position.y; vRim = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 base; uniform vec3 haze; uniform float hz; uniform float top; uniform float uStorm; uniform float uDay; uniform float uTime; uniform float uLayer; varying float vY; varying vec2 vRim;
        ${GLSL_NOISE}
        void main(){
          float t = clamp(vY / top, 0.0, 1.0);
          vec3 c = mix(base * 0.85, base * 1.12, t) * mix(vec3(0.16, 0.19, 0.3), vec3(1.0), uDay);
          // Chân núi chìm trong sương.
          c = mix(c, haze, hz + (1.0 - hz) * (1.0 - smoothstep(0.0, 0.45, t)) * 0.7);
          // Dải sương mỏng trôi giữa các lớp núi: mỗi lớp một tốc độ, tách núi gần khỏi núi xa.
          vec2 drift = vRim * 0.0085 + vec2(uTime * (0.004 + uLayer * 0.0015), uLayer * 7.0);
          float veil = vnoise(drift + vec2(0.0, vY * 0.012)) * 0.65 + vnoise(drift * 2.7 + vY * 0.02) * 0.35;
          float line = 0.16 + 0.12 * vnoise(vRim * 0.004 + uLayer * 3.0);
          c = mix(c, haze * 1.04, smoothstep(0.32, 0.72, veil) * (1.0 - smoothstep(0.0, 0.26, abs(t - line))) * 0.75);
          c = mix(c, c * vec3(0.24, 0.2, 0.36), uStorm);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = -9 + (3 - li) * 0.1;
    m.frustumCulled = false;
    g.add(m);
  });
  // Vẽ lớp xa trước.
  g.children.reverse();
  g.children.forEach((c, i) => (c.renderOrder = -9 + i));
  g.name = 'distant-mountains';
  return g;
}
