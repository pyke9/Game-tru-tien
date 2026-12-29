import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { SKY, SUN_DIR } from './sky';
import { GLSL_NOISE, GLSL_TERRAIN, globalUniforms, terrainUniforms } from './shared';

/**
 * Thảm cỏ quanh camera: một InstancedMesh cố định, mỗi ngọn có độ lệch trong ô vuông cạnh `size`.
 * Shader "cuộn" ô vuông theo tâm (vị trí người chơi) nên cỏ luôn phủ quanh người chơi mà không phải tính lại trên CPU,
 * đọc độ cao từ texture địa hình, bỏ cỏ dưới nước / trên đường / quảng trường / vách dốc, mờ dần ở rìa.
 */
export class GrassField {
  readonly mesh: THREE.InstancedMesh;
  private center: THREE.Vector3;

  constructor(hf: Heightfield, count: number, size: number, kind: 'grass' | 'flower' = 'grass') {
    const geo = kind === 'grass' ? bladeGeometry() : flowerGeometry();
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    // Phân bố "jittered grid" cho đều, không chụm.
    const side = Math.ceil(Math.sqrt(count));
    let s = kind === 'grass' ? 1337 : 9001;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const gx = i % side;
      const gz = Math.floor(i / side);
      inst.setXYZW(i, ((gx + rnd()) / side - 0.5) * size, ((gz + rnd()) / side - 0.5) * size, rnd() * Math.PI * 2, rnd());
    }
    geo.setAttribute('aInst', inst);
    this.center = new THREE.Vector3();
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      defines: { FLOWER: kind === 'flower' ? 1 : 0 },
      vertexShader: /* glsl */ `
        attribute vec4 aInst;
        uniform float uTime; uniform vec3 uWind; uniform vec3 uPlayer; uniform vec3 uCenter; uniform float uSize;
        varying float vH; varying vec3 vColor; varying float vFade; varying vec3 vN;
        ${GLSL_TERRAIN}
        ${GLSL_NOISE}
        #include <fog_pars_vertex>
        void main() {
          // Cuộn ô theo tâm: mỗi ngọn chọn bản sao gần tâm nhất.
          vec2 o = aInst.xy;
          vec2 wp = o + uSize * floor((uCenter.xz - o) / uSize + 0.5);
          vec4 ts = terrainSample(wp);
          float ground = ts.r;
          float dist = length(wp - uCenter.xz);
          float fade = 1.0 - smoothstep(uSize * 0.32, uSize * 0.5, dist);
          // Độ dốc: chênh độ cao 2 điểm lân cận.
          float slope = abs(terrainH(wp + vec2(1.0, 0.0)) - ground) + abs(terrainH(wp + vec2(0.0, 1.0)) - ground);
          float ok = step(uWater + 0.9, ground) * (1.0 - step(0.85, slope)) * (1.0 - ts.b);
          float meadow = fbm(wp * 0.05);
          #if FLOWER
            ok *= step(0.58, meadow);
            float scale = (0.6 + aInst.w * 0.6) * ok * fade;
          #else
            float scale = (0.45 + aInst.w * 0.9) * (0.55 + meadow * 0.9) * ok * fade * (1.0 - smoothstep(55.0, 80.0, ground) * 0.5);
          #endif
          #if FLOWER
            vec3 p = position * vec3(scale, scale * 0.75, scale);
          #else
            vec3 p = position * vec3(scale * 0.8, scale * 0.42, scale * 0.8);
          #endif
          float c = cos(aInst.z), s = sin(aInst.z);
          p.xz = mat2(c, -s, s, c) * p.xz;
          float k = position.y * position.y; // gốc đứng yên, ngọn lắc nhiều
          float ph = dot(wp, vec2(0.13, 0.09));
          float gust = vnoise(wp * 0.04 + uWind.xy * uTime * 0.25);
          float sway = (sin(uTime * 2.1 + ph) * 0.35 + gust * 0.9) * uWind.z;
          p.xz += uWind.xy * sway * k * 0.45;
          // Rẽ ra quanh người chơi.
          vec2 away = wp - uPlayer.xz;
          float pd = length(away);
          p.xz += normalize(away + 0.001) * (1.0 - smoothstep(0.3, 1.6, pd)) * k * 0.7 * step(abs(uPlayer.y - ground), 2.5);
          p.y *= 1.0 - (1.0 - smoothstep(0.3, 1.6, pd)) * 0.5 * step(abs(uPlayer.y - ground), 2.5);
          vec3 world = vec3(wp.x, ground, wp.y) + p;
          vH = position.y;
          vFade = fade;
          vN = normalize(vec3(uWind.x * sway * 0.5, 1.0, uWind.y * sway * 0.5));
          float hueN = hash12(floor(wp * 0.7));
          #if FLOWER
            vec3 petals[4] = vec3[4](vec3(1.0, 0.88, 0.35), vec3(0.95, 0.55, 0.75), vec3(0.75, 0.7, 1.0), vec3(1.0, 1.0, 0.95));
            vColor = petals[int(hueN * 3.99)];
          #else
            vec3 base = mix(vec3(0.15, 0.29, 0.17), vec3(0.31, 0.42, 0.22), meadow);
            vColor = mix(base, base * vec3(1.15, 1.05, 0.7), hueN * 0.5);
            vColor = mix(vColor, vec3(0.5, 0.55, 0.3), smoothstep(45.0, 85.0, ground));
          #endif
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 skyColor;
        varying float vH; varying vec3 vColor; varying float vFade; varying vec3 vN;
        #include <fog_pars_fragment>
        void main() {
          #if FLOWER
            vec3 col = vH > 0.7 ? vColor : vec3(0.25, 0.45, 0.18);
            float ao = 1.0;
          #else
            vec3 col = mix(vColor * 0.4, vColor * 1.05, vH);
            float ao = 0.6 + 0.4 * vH;
          #endif
          float diff = 0.55 + 0.45 * max(dot(vN, sunDir), 0.0);
          vec3 lit = col * (skyColor * 0.45 + sunColor * diff * 0.6) * ao;
          // Ngọn cỏ trong nắng sáng xuyên (giả tán xạ).
          lit += sunColor * vColor * pow(vH, 3.0) * 0.08;
          gl_FragColor = vec4(lit, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    Object.assign(mat.uniforms, terrainUniforms(hf), {
      uTime: globalUniforms.uTime,
      uWind: globalUniforms.uWind,
      uPlayer: globalUniforms.uPlayer,
      uCenter: { value: this.center },
      uSize: { value: size },
      sunDir: { value: SUN_DIR },
      sunColor: { value: SKY.sunColor },
      skyColor: { value: new THREE.Color(0xbfd6ee) },
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;
    this.mesh.name = `grass-${kind}`;
  }

  setCenter(p: THREE.Vector3): void {
    this.center.copy(p);
  }

  /** Giảm số ngọn khi chất lượng thấp (không tạo lại bộ nhớ). */
  setDensity(frac: number): void {
    this.mesh.count = Math.max(0, Math.floor((this.mesh.instanceMatrix.count) * frac));
  }
}

/** Ngọn cỏ: dải 3 đoạn thon dần, hơi cong. y đi từ 0 (gốc) tới 1 (ngọn) — shader dùng y làm hệ số uốn và nhân chiều cao. */
function bladeGeometry(): THREE.BufferGeometry {
  const w = 0.07;
  const pts = [[-w, 0], [w, 0], [-w * 0.8, 0.35], [w * 0.8, 0.35], [-w * 0.45, 0.7], [w * 0.45, 0.7], [0, 1]];
  const pos: number[] = [];
  for (const [x, y] of pts) pos.push(x, y, y * y * 0.15);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
  return g;
}

/** Hoa dại: thân mảnh + hai mặt cánh hoa chéo nhau ở ngọn. */
function flowerGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const s = 0.012;
  // thân
  pos.push(-s, 0, 0, s, 0, 0, s, 0.7, 0, -s, 0, 0, s, 0.7, 0, -s, 0.7, 0);
  // hai mặt cánh hoa chéo (y 0.7..0.9)
  const r = 0.11;
  for (const a of [0, Math.PI / 2]) {
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    pos.push(-cx, 0.72, -cz, cx, 0.72, cz, cx, 0.92, cz, -cx, 0.72, -cz, cx, 0.92, cz, -cx, 0.92, -cz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
