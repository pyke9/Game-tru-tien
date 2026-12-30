import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { GLSL_ZONE, grassZones, ZONE_SLOTS } from '../fx/groundZones';
import { ATLAS_GRID, CELLS, foliageAtlas, LEAF_CUT, type CellId } from './foliageAtlas';
import { coverTexture, GLSL_COVER } from './groundCover';
import { BEAST_SLOTS, GLSL_GUST, GLSL_NOISE, GLSL_TERRAIN, globalUniforms, groundLight, terrainUniforms } from './shared';

/**
 * Thảm cỏ quanh camera: một InstancedMesh cố định, mỗi ngọn có độ lệch trong ô vuông cạnh `size`.
 * Shader "cuộn" ô vuông theo tâm (vị trí người chơi) nên cỏ luôn phủ quanh người chơi mà không phải tính lại trên CPU,
 * đọc độ cao từ texture địa hình, bỏ cỏ dưới nước / trên đường / quảng trường / vách dốc, mờ dần ở rìa.
 */
export class GrassField {
  readonly mesh: THREE.InstancedMesh;
  private center: THREE.Vector3;

  constructor(hf: Heightfield, count: number, size: number, kind: 'grass' | 'plant' = 'grass') {
    const geo = kind === 'grass' ? bladeGeometry() : plantGeometry();
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    // Phân bố "jittered grid" cho đều, không chụm.
    const side = Math.ceil(Math.sqrt(count));
    let s = kind === 'grass' ? 1337 : 9001;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    // Xáo thứ tự ô: mức đồ hoạ thấp chỉ vẽ phần đầu danh sách, xếp theo hàng thì cỏ dồn vào một nửa bãi.
    const cells = Array.from({ length: count }, (_, i) => i);
    const mixer = mulberry32(kind === 'grass' ? 71 : 72);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(mixer() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (let i = 0; i < count; i++) {
      const gx = cells[i] % side;
      const gz = Math.floor(cells[i] / side);
      inst.setXYZW(i, ((gx + rnd()) / side - 0.5) * size, ((gz + rnd()) / side - 0.5) * size, rnd() * Math.PI * 2, rnd());
    }
    geo.setAttribute('aInst', inst);
    this.center = new THREE.Vector3();
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      defines: { PLANT: kind === 'plant' ? 1 : 0 },
      vertexShader: /* glsl */ `
        attribute vec4 aInst;
        uniform vec3 uPlayer; uniform vec3 uCenter; uniform float uSize;
        varying float vH; varying vec3 vColor; varying vec3 vN; varying float vShade;
        ${GLSL_TERRAIN}
        ${GLSL_NOISE}
        ${GLSL_GUST}
        ${GLSL_COVER}
        #if PLANT
          varying vec2 vUv;
        #endif
        uniform vec3 uBeasts[${BEAST_SLOTS}];
        uniform vec4 uZoneA[${ZONE_SLOTS}]; uniform vec4 uZoneB[${ZONE_SLOTS}];
        ${GLSL_ZONE}
        #include <fog_pars_vertex>
        void main() {
          // Cuộn ô theo tâm: mỗi ngọn chọn bản sao gần tâm nhất.
          vec2 o = aInst.xy;
          vec2 wp = o + uSize * floor((uCenter.xz - o) / uSize + 0.5);
          #if !PLANT
            // Dồn ngọn về tâm cụm; mỗi cụm có chiều cao, hướng ngả và sắc riêng.
            vec2 cell = floor(wp / 1.15);
            vec2 heart = (cell + 0.2 + 0.6 * vec2(hash12(cell + 3.7), hash12(cell + 9.1))) * 1.15;
            float clump = hash12(cell + 21.3);
            wp = mix(wp, heart, 0.42 * clump);
          #endif
          vec4 ts = terrainSample(wp);
          float ground = ts.r;
          float dist = length(wp - uCenter.xz);
          float fade = 1.0 - smoothstep(uSize * 0.32, uSize * 0.5, dist);
          // Độ dốc: chênh độ cao 2 điểm lân cận.
          float rx = terrainH(wp + vec2(1.0, 0.0)) - ground;
          float rz = terrainH(wp + vec2(0.0, 1.0)) - ground;
          float slope = abs(rx) + abs(rz);
          float ok = step(uWater + 0.9, ground) * (1.0 - step(0.85, slope)) * (1.0 - ts.b);
          float meadow = fbm(wp * 0.05);
          vec3 cover = groundCover(wp);
          #if PLANT
            ${plantRules()}
            float scale = size * (0.78 + aInst.w * 0.44) * ok * fade;
            // Cây sát ống kính sẽ choán cả màn hình nên thu lại.
            scale *= smoothstep(0.9, 2.2, distance(cameraPosition, vec3(wp.x, ground + 0.4, wp.y)));
            vec3 p = vec3(position.x * scale, position.y * scale, position.z * scale);
            // Thẻ ảnh ngả ra ngoài: nhìn từ trên vẫn thấy mặt lá, không lộ hình chữ thập.
            p.xz += normal.xz * position.y * scale * splay;
          #else
            float scale = (0.4 + aInst.w * 0.6 + clump * 0.55) * (0.55 + meadow * 0.9) * ok * fade * (1.0 - smoothstep(55.0, 80.0, ground) * 0.5);
            // Sát đường cỏ bị giẫm: thấp và thưa dần.
            float near = smoothstep(0.55, 1.0, cover.g);
            scale *= 1.0 - 0.62 * near;
            scale *= step(near * 0.55, aInst.w + 0.25 * clump);
            scale *= smoothstep(0.5, 2.4, distance(cameraPosition, vec3(wp.x, ground + 0.2, wp.y)));
            vec3 p = position * vec3(scale * 0.72, scale * 0.5, scale * 0.8);
          #endif
          float c = cos(aInst.z), s = sin(aInst.z);
          p.xz = mat2(c, -s, s, c) * p.xz;
          float k = position.y * position.y; // gốc đứng yên, ngọn lắc nhiều
          float ph = dot(wp, vec2(0.13, 0.09));
          #if PLANT
            float lag = 2.0; float give = 0.2 * tall;
          #else
            float lag = 0.0; float give = 0.45;
            float turn = clump * 6.283;
            p.xz += vec2(cos(turn), sin(turn)) * k * scale * 0.2;
          #endif
          float gust = windGust(wp, lag);
          float sway = (sin(uTime * 2.1 + ph) * 0.3 + gust * 1.1) * uWind.z;
          p.xz += uWind.xy * sway * k * give * min(1.0, scale * 2.0);
          // Rẽ ra quanh người chơi.
          vec2 away = wp - uPlayer.xz;
          float pd = length(away);
          p.xz += normalize(away + 0.001) * (1.0 - smoothstep(0.3, 1.6, pd)) * k * 0.7 * min(1.0, scale * 2.0) * step(abs(uPlayer.y - ground), 2.5);
          p.y *= 1.0 - (1.0 - smoothstep(0.3, 1.6, pd)) * 0.5 * step(abs(uPlayer.y - ground), 2.5);
          // Quái giẫm rạp cỏ quanh mình, nếu không con nhỏ chìm hẳn trong bãi cao.
          float trod = 0.0;
          for (int i = 0; i < ${BEAST_SLOTS}; i++) {
            float r = uBeasts[i].z;
            if (r > 0.0) trod = max(trod, 1.0 - smoothstep(r * 0.7, r * 1.6, distance(wp, uBeasts[i].xy)));
          }
          p.y *= 1.0 - 0.7 * trod;
          // Rạp xuống trong vùng báo đòn để thấy rõ mép.
          for (int i = 0; i < ${ZONE_SLOTS}; i++) {
            if (uZoneB[i].w <= 0.0) continue;
            float edge = zoneEdge(zoneLocal(wp, uZoneA[i].xy, uZoneA[i].z), uZoneA[i].w, uZoneB[i].xyz);
            float press = uZoneB[i].w * (1.0 - smoothstep(0.1, 0.5, edge));
            p.y *= 1.0 - 0.92 * press;
          }
          vec3 world = vec3(wp.x, ground, wp.y) + p;
          vH = position.y;
          vShade = 1.0 - cover.r * 0.55;
          // Hứng sáng theo mặt đất: sườn khuất nắng thì cỏ cũng tối.
          vN = normalize(vec3(uWind.x * sway * 0.35 - rx, 1.0, uWind.y * sway * 0.35 - rz));
          float hueN = hash12(floor(wp * 0.7));
          #if PLANT
            vColor = vec3(0.86 + hueN * 0.28);
            vec2 at = vec2(mod(kind, ${ATLAS_GRID}.0), floor(kind / ${ATLAS_GRID}.0));
            vUv = (at + vec2(uv.x, 1.0 - uv.y) * 0.98 + 0.01) / ${ATLAS_GRID}.0;
          #else
            vec3 base = mix(vec3(0.15, 0.29, 0.17), vec3(0.31, 0.42, 0.22), meadow);
            vColor = mix(base, base * vec3(1.35, 1.12, 0.62), clump * clump * 0.7) * (0.9 + hueN * 0.2);
            // Đầu cỏ bị giẫm ven đường ngả vàng.
            vColor = mix(vColor, vec3(0.42, 0.4, 0.2), near * 0.55);
            vColor = mix(vColor, vec3(0.5, 0.55, 0.3), smoothstep(45.0, 85.0, ground));
          #endif
          vec4 mvPosition = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 skyColor;
        varying float vH; varying vec3 vColor; varying vec3 vN; varying float vShade;
        #if PLANT
          uniform sampler2D uAtlas; varying vec2 vUv;
        #endif
        #include <fog_pars_fragment>
        void main() {
          #if PLANT
            vec4 tex = texture2D(uAtlas, vUv);
            if (tex.a < ${LEAF_CUT}) discard;
            vec3 col = tex.rgb * vColor;
            float ao = 0.5 + 0.5 * smoothstep(0.0, 0.45, vH);
          #else
            vec3 col = mix(vColor * 0.4, vColor * 1.05, vH);
            float ao = 0.6 + 0.4 * vH;
          #endif
          float diff = 0.2 + 0.85 * max(dot(vN, sunDir), 0.0);
          // Dưới tán chỉ mất nắng, ánh trời vẫn còn.
          float sun = vShade * vShade;
          vec3 lit = col * (skyColor * 0.45 * mix(vShade, 1.0, 0.5) + sunColor * diff * 0.6 * sun) * ao;
          // Ngọn cỏ trong nắng sáng xuyên (giả tán xạ).
          lit += sunColor * col * pow(vH, 3.0) * 0.12 * sun;
          gl_FragColor = vec4(lit, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    Object.assign(mat.uniforms, terrainUniforms(hf), {
      uTime: globalUniforms.uTime,
      uWind: globalUniforms.uWind,
      uGust: globalUniforms.uGust,
      uCover: { value: coverTexture(hf) },
      ...(kind === 'plant' ? { uAtlas: { value: foliageAtlas() } } : {}),
      ...groundLight,
      uPlayer: globalUniforms.uPlayer,
      uBeasts: globalUniforms.uBeasts,
      ...grassZones,
      uCenter: { value: this.center },
      uSize: { value: size },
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

/** Hai thẻ ảnh bắt chéo, mỗi thẻ ba hàng đỉnh để thân uốn được. Pháp tuyến là hướng ngả ra của thẻ. */
function plantGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const [card, a] of [0, Math.PI / 2].entries()) {
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    for (const y of [0, 0.5, 1]) for (const x of [-0.5, 0.5]) {
      pos.push(cx * x, y, cz * x);
      nor.push(-cz, 0, cx);
      uv.push(x + 0.5, y);
    }
    const o = card * 6;
    for (const r of [0, 2]) idx.push(o + r, o + r + 1, o + r + 2, o + r + 2, o + r + 1, o + r + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Chọn loài cho từng cây theo nơi mọc: lau ở mép nước, dương xỉ và lá rộng dưới tán, hoa thành vạt ở khoảng sáng,
 * cỏ bông viền quanh vạt hoa. Phần còn lại bỏ trống. Quanh cổng tây nhiều cỏ bông, quanh cửa động nhiều dương xỉ.
 */
function plantRules(): string {
  const id = (c: CellId) => `${CELLS[c]}.0`;
  return /* glsl */ `
            float kind = ${id('tuft')}, size = 0.0, tall = 1.0, splay = 0.16;
            float pick = hash12(aInst.xy * 7.3 + 1.7);
            float gate = 1.0 - smoothstep(16.0, 44.0, distance(wp, vec2(-52.0, 3.0)));
            float cave = 1.0 - smoothstep(10.0, 26.0, distance(wp, vec2(-99.0, -26.0)));
            float patch_ = vnoise(wp * 0.085 + 31.0) * 0.7 + vnoise(wp * 0.27 + 5.0) * 0.3;
            float wet = ground - uWater;
            ok = (1.0 - step(0.95, slope)) * (1.0 - ts.b);
            if (wet < 1.15) {
              // Lau mọc thưa thành khóm, gốc ngập nước nông.
              ok = step(-0.4, wet) * step(0.5, patch_) * step(pick, 0.5);
              kind = ${id('reed')}; size = 1.75; splay = 0.1;
            } else if (cover.r > 0.3 || cave > 0.35) {
              float shade = max(cover.r, cave);
              ok *= step(pick, 0.34 * shade) * step(cover.r, 0.97);
              kind = hash12(floor(wp * 0.22) + 4.0) < 0.62 + cave * 0.3 ? ${id('fern')} : ${id('rosette')};
              size = kind == ${id('fern')} ? 0.86 : 0.62; tall = 0.5; splay = 0.5;
            } else if (patch_ > 0.6 - gate * 0.02) {
              // Mỗi vạt một loài chính, lẫn vài bông loài khác.
              float spot = vnoise(wp * 0.05 + 77.0) + (pick > 0.52 ? 0.27 : 0.0);
              ok *= step(pick, 0.6);
              kind = fract(spot * 1.9) < 0.25 ? ${id('daisy')} : fract(spot * 1.9) < 0.5 ? ${id('umbel')} : fract(spot * 1.9) < 0.75 ? ${id('spike')} : ${id('lily')};
              size = 0.66;
            } else if (patch_ > 0.5 - gate * 0.2) {
              ok *= step(pick, 0.34 + gate * 0.26);
              kind = ${id('plume')}; size = 0.98;
            } else {
              ok *= step(pick, 0.1);
              size = 0.55;
            }
            // Sát mép đường chừa trống để thấy lối đi.
            ok *= 1.0 - smoothstep(0.86, 0.93, cover.g);
            size *= 1.0 - 0.35 * smoothstep(0.55, 0.9, cover.g);
            ok *= 1.0 - smoothstep(48.0, 75.0, ground);`;
}
