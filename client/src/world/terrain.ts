import * as THREE from 'three';
import { WATER_LEVEL, WORLD_SIZE } from '../../../shared/constants';
import type { Heightfield } from '../../../shared/terrain';
import { SKY, SUN_DIR } from './sky';
import { GLSL_NOISE, GLSL_TERRAIN, PLAZA_RADIUS, globalUniforms, roadMask, terrainUniforms } from './shared';

/**
 * Mesh địa hình: màu đỉnh theo độ cao / độ dốc / đường mòn / mảng cỏ, cộng vân chi tiết tính trong shader
 * (nhiễu theo tọa độ thế giới) để nhìn gần không bị phẳng lì.
 */
export function createTerrain(hf: Heightfield): THREE.Mesh {
  const { res, size, data } = hf;
  const geo = new THREE.PlaneGeometry(size, size, res, res);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, data[i]);
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');

  const normals = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const P = {
    seabed: new THREE.Color(0x5d6a58),
    sand: new THREE.Color(0xd8c48e),
    meadow: new THREE.Color(0x7aa447),
    lush: new THREE.Color(0x4f8a3a),
    forest: new THREE.Color(0x3d6b31),
    highland: new THREE.Color(0x7b8a55),
    rock: new THREE.Color(0x8a8378),
    darkRock: new THREE.Color(0x5e5953),
    snow: new THREE.Color(0xf4f6fa),
    road: new THREE.Color(0xa88c62),
    plaza: new THREE.Color(0x9b9688),
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = pos.getY(i);
    const flat = normals.getY(i);
    // Mảng màu lớn (đồng cỏ sáng / rừng tối) bằng tổng sin — rẻ, tất định.
    const patch = 0.5 + 0.25 * Math.sin(x * 0.021 + Math.cos(z * 0.017) * 2) + 0.25 * Math.sin(z * 0.029 - x * 0.011);
    if (h < WATER_LEVEL - 0.8) c.copy(P.seabed).lerp(P.sand, THREE.MathUtils.smoothstep(h, WATER_LEVEL - 4, WATER_LEVEL - 0.8));
    else if (h < WATER_LEVEL + 1.4) c.copy(P.sand);
    else {
      c.copy(P.meadow).lerp(P.lush, patch);
      c.lerp(P.forest, THREE.MathUtils.smoothstep(h, 25, 55) * 0.8);
      c.lerp(P.highland, THREE.MathUtils.smoothstep(h, 60, 95));
      c.lerp(P.sand, 1 - THREE.MathUtils.smoothstep(h, WATER_LEVEL + 1.4, WATER_LEVEL + 3));
    }
    if (flat < 0.8) c.lerp(P.rock, THREE.MathUtils.smoothstep(flat, 0.8, 0.6));
    if (flat < 0.6) c.lerp(P.darkRock, THREE.MathUtils.smoothstep(flat, 0.6, 0.35) * 0.7);
    if (h > 105) c.lerp(P.snow, THREE.MathUtils.smoothstep(h, 105, 135) * THREE.MathUtils.smoothstep(flat, 0.4, 0.72));
    const road = roadMask(x, z);
    if (road > 0) c.lerp(P.road, road * 0.9);
    const pr = Math.hypot(x, z);
    if (pr < PLAZA_RADIUS + 3) c.lerp(P.plaza, 1 - THREE.MathUtils.smoothstep(pr, PLAZA_RADIUS, PLAZA_RADIUS + 3));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = terrainWeatherUniforms.uWetness;
    shader.uniforms.uSnowCover = terrainWeatherUniforms.uSnowCover;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNor;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNor = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWetness; uniform float uSnowCover;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\n${GLSL_NOISE}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 p = vWPos.xz;
          float n1 = fbm(p * 0.08);
          float n2 = vnoise(p * 0.9);
          float n3 = vnoise(p * 3.7);
          float grassy = smoothstep(0.75, 0.9, vWNor.y);
          // Vân cỏ: đốm sáng tối nhỏ + mảng vừa; vân đá: sọc theo độ cao.
          float detail = mix(0.86 + 0.22 * n2 + 0.08 * n3, 0.82 + 0.3 * vnoise(vec2(p.x * 0.4, vWPos.y * 2.2)), 1.0 - grassy);
          diffuseColor.rgb *= detail * (0.92 + 0.16 * n1);
          // Hoa dại li ti trên đồng cỏ phẳng.
          float fl = step(0.985, hash12(floor(p * 2.2))) * grassy * smoothstep(3.0, 6.0, vWPos.y) * (1.0 - smoothstep(40.0, 60.0, vWPos.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(1.0, 0.92, 0.55), vec3(0.95, 0.75, 0.9), hash12(floor(p * 2.2) + 3.0)), fl * 0.7);
          // Ẩm ướt ven nước.
          diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(${WATER_LEVEL.toFixed(1)} - 0.5, ${WATER_LEVEL.toFixed(1)} + 0.8, vWPos.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.66, 0.72), uWetness);
          float weatherSnow = uSnowCover * smoothstep(0.72, 0.92, vWNor.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 1.0), weatherSnow);
        }`,
      );
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

export const terrainWeatherUniforms = {
  uWetness: { value: 0 },
  uSnowCover: { value: 0 },
  uRainRipples: { value: 0 },
};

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
