import * as THREE from 'three';
import { WATER_LEVEL, WORLD_SIZE } from '../../../shared/constants';
import type { Heightfield } from '../../../shared/terrain';
import type { SkyState } from './skyState';
import { SKY, SUN_DIR } from './sky';
import { coverTexture, GLSL_COVER } from './groundCover';
import { GLSL_NOISE, GLSL_TERRAIN, globalUniforms, terrainUniforms } from './shared';
import { terrainWeatherUniforms } from './terrain';

/**
 * Water_Renderer (Yêu cầu 7).
 * - Cao: phản chiếu thật (7.1) ở nửa độ phân giải màn hình, méo UV theo pháp tuyến sóng.
 * - Thấp: giữ đúng shader Fresnel màu trời hiện có, không có render target phản chiếu (7.2).
 * - Màu trời, hướng mặt trời / mặt trăng và độ nhám theo SkyState + thời tiết (7.3).
 * - Sóng, bọt ven bờ, độ trong theo độ sâu giữ nguyên; thêm gợn nước quanh Player đang lội (7.4).
 */

export const MAX_RIPPLES = 8;
/** Thời gian sống một vòng gợn (giây). */
export const RIPPLE_LIFE = 2.2;

interface RippleSlot {
  x: number;
  z: number;
  start: number;
}

export interface WaterRenderer {
  mesh: THREE.Mesh;
  setQuality(q: 'high' | 'low'): void;
  setSky(sky: SkyState, wetness: number): void;
  update(dt: number, playerPos: THREE.Vector3, inWater: boolean, moving: boolean): void;
  dispose(): void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWPos;
  varying vec4 vReflect;
  uniform mat4 uReflectMatrix;
  #include <fog_pars_vertex>
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    vReflect = uReflectMatrix * wp;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const COMMON_FRAG = /* glsl */ `
  #define MAX_RIPPLES ${MAX_RIPPLES}
  uniform vec4 uRipples[MAX_RIPPLES];
`;

/** Gợn nước quanh Player: vòng sóng lan ra, tắt dần theo thời gian. */
const RIPPLE_FN = /* glsl */ `
  float rippleHeight(vec2 p, float now) {
    float h = 0.0;
    for (int i = 0; i < MAX_RIPPLES; i++) {
      vec4 r = uRipples[i];
      if (r.w < 0.5) continue;
      float age = now - r.z;
      if (age < 0.0 || age > ${RIPPLE_LIFE.toFixed(2)}) continue;
      float d = length(p - r.xy);
      float radius = age * 2.4;
      float ring = exp(-pow((d - radius) * 1.6, 2.0));
      float ring2 = exp(-pow((d - radius * 0.55) * 2.4, 2.0)) * 0.5;
      h += (ring + ring2) * (1.0 - age / ${RIPPLE_LIFE.toFixed(2)});
    }
    return h;
  }
`;

/** Xuất ra để kiểm thử: mọi uniform dùng trong shader phải được khai báo. */
export function fragmentShader(useReflection: boolean): string {
  return /* glsl */ `
    uniform float uTime;
    uniform float uRainRipples;
    uniform vec3 sunDir;
    uniform vec3 moonDir;
    uniform vec3 skyTop;
    uniform vec3 skyHorizon;
    uniform vec3 sunColor;
    uniform vec3 moonColor;
    uniform float uRoughness;
    ${useReflection ? 'uniform sampler2D tReflect;' : ''}
    varying vec3 vWPos;
    varying vec4 vReflect;
    ${COMMON_FRAG}
    ${GLSL_TERRAIN}
    ${GLSL_COVER}
    ${GLSL_NOISE}
    #include <fog_pars_fragment>
    ${RIPPLE_FN}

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
      // Gợn quanh Player: đạo hàm xấp xỉ của chiều cao gợn.
      float e = 0.12;
      float rh = rippleHeight(vWPos.xz, uTime);
      vec2 rg = vec2(rippleHeight(vWPos.xz + vec2(e, 0.0), uTime) - rh, rippleHeight(vWPos.xz + vec2(0.0, e), uTime) - rh) / e;
      g += rg * 0.5;

      vec3 n = normalize(vec3(-g.x * 0.25, 1.0, -g.y * 0.25));
      vec3 v = normalize(cameraPosition - vWPos);
      float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);

      // Phản chiếu: ảnh thật (Cao) hoặc màu trời (Thấp).
      vec3 reflection;
      ${
        useReflection
          ? `vec2 uv = vReflect.xy / max(vReflect.w, 0.0001);
      // Méo theo sóng (7.1).
      uv += n.xz * 0.045;
      reflection = texture2D(tReflect, clamp(uv, vec2(0.001), vec2(0.999))).rgb;`
          : `vec3 r = reflect(-v, n);
      reflection = mix(skyHorizon, skyTop, smoothstep(0.0, 0.6, r.y));`
      }

      vec3 deep = vec3(0.04, 0.2, 0.28);
      vec3 shallow = vec3(0.18, 0.55, 0.55);
      vec3 body = mix(shallow, deep, smoothstep(0.0, 6.0, depth));
      // Mưa làm mặt nước đục hơn.
      body = mix(body, vec3(0.16, 0.24, 0.27), uRoughness * 0.55);
      vec3 col = mix(body, reflection, clamp(fres * (1.0 - uRoughness * 0.35), 0.0, 0.9));

      // Lấp lánh mặt trời ban ngày, ánh trăng ban đêm (7.3).
      vec3 rdir = reflect(-v, n);
      float sunSpec = pow(max(dot(rdir, sunDir), 0.0), 220.0) * 6.0 + pow(max(dot(rdir, sunDir), 0.0), 24.0) * 0.25;
      float moonSpec = pow(max(dot(rdir, moonDir), 0.0), 180.0) * 2.2;
      col += sunColor * sunSpec * (1.0 - uRoughness);
      col += moonColor * moonSpec * (1.0 - uRoughness * 0.5);

      // Bọt sóng ven bờ.
      float foamLine = smoothstep(0.7, 0.0, depth) * (0.55 + 0.45 * sin(depth * 9.0 - uTime * 2.2 + vnoise(vWPos.xz * 0.6) * 5.0));
      float foam = smoothstep(0.35, 0.8, foamLine * vnoise(vWPos.xz * 2.5 + uTime * 0.3) * 1.6);
      // Nước vỗ quanh đá và chân thác: vòng bọt đứt đoạn, loang ra rồi co lại theo nhịp sóng.
      float hit = groundCover(vWPos.xz).b;
      if (hit > 0.02) {
        float lap = hit + 0.12 * sin(uTime * 1.7 + vnoise(vWPos.xz * 0.8) * 6.0);
        float lace = vnoise(vWPos.xz * 4.5 + uTime * 0.5) * 0.6 + vnoise(vWPos.xz * 9.0 - uTime * 0.7) * 0.4;
        foam = max(foam, smoothstep(0.18, 0.75, lap) * smoothstep(0.38, 0.62, lace + lap * 0.18));
      }
      foam = max(foam, smoothstep(0.25, 0.9, rh) * 0.5);
      col = mix(col, vec3(0.95, 0.97, 1.0), foam * 0.85);

      float alpha = mix(0.35, 0.92, smoothstep(0.0, 2.5, depth));
      alpha = max(alpha, foam);
      alpha *= smoothstep(-0.05, 0.15, depth);
      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
}

export function createWater(hf: Heightfield): WaterRenderer {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 3, WORLD_SIZE * 3, 1, 1);
  geo.rotateX(-Math.PI / 2);

  let quality: 'high' | 'low' = 'high';
  const reflectionTarget = new THREE.WebGLRenderTarget(512, 512, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    samples: 0,
  });
  reflectionTarget.texture.name = 'WaterReflection';
  const reflectionCamera = new THREE.PerspectiveCamera();
  const reflectMatrix = new THREE.Matrix4();
  const lookAt = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const rot = new THREE.Matrix4();

  const ripples: RippleSlot[] = [];
  const rippleData = new Float32Array(MAX_RIPPLES * 4);
  const UP = new THREE.Vector3(0, 1, 0);
  const mirrorPoint = new THREE.Vector3(0, WATER_LEVEL, 0);
  const reflectorPlane = new THREE.Plane();
  const clipPlane = new THREE.Vector4();
  const q = new THREE.Vector4();

  const makeMaterial = (reflection: boolean) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      depthWrite: false,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: VERTEX_SHADER,
      fragmentShader: fragmentShader(reflection),
    });
    Object.assign(mat.uniforms, terrainUniforms(hf), {
      uTime: globalUniforms.uTime,
      uCover: { value: coverTexture(hf) },
      uRainRipples: terrainWeatherUniforms.uRainRipples,
      uRipples: { value: rippleData },
      sunDir: { value: SUN_DIR.clone() },
      moonDir: { value: SUN_DIR.clone().negate() },
      skyTop: { value: SKY.mid.clone() },
      skyHorizon: { value: SKY.horizon.clone() },
      sunColor: { value: SKY.sunColor.clone() },
      moonColor: { value: new THREE.Color(0x9fb6e0) },
      uRoughness: { value: 0 },
      uReflectMatrix: { value: reflectMatrix },
      ...(reflection ? { tReflect: { value: reflectionTarget.texture } } : {}),
    });
    // `uRipples` và `uReflectMatrix` phải giữ đúng tham chiếu đã tạo (không bị uniform merge nhân bản).
    mat.uniforms.uRipples.value = rippleData;
    mat.uniforms.uReflectMatrix.value = reflectMatrix;
    return mat;
  };

  let mat = makeMaterial(false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  mesh.renderOrder = 2;
  mesh.name = 'water';

  const resizeTarget = () => {
    const size = Math.max(256, Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.5));
    if (reflectionTarget.width !== size) reflectionTarget.setSize(size, size);
  };
  resizeTarget();

  /** Camera phản chiếu gương qua mặt phẳng ngang y = WATER_LEVEL. */
  const updateReflectionCamera = (camera: THREE.PerspectiveCamera) => {
    camPos.setFromMatrixPosition(camera.matrixWorld);
    const mirroredY = 2 * WATER_LEVEL - camPos.y;
    reflectionCamera.position.set(camPos.x, mirroredY, camPos.z);
    rot.extractRotation(camera.matrixWorld);
    lookAt.set(0, 0, -1).applyMatrix4(rot).add(camPos);
    lookAt.y = 2 * WATER_LEVEL - lookAt.y;
    reflectionCamera.up.set(0, 1, 0).applyMatrix4(rot);
    reflectionCamera.up.y = -reflectionCamera.up.y;
    reflectionCamera.lookAt(lookAt);
    reflectionCamera.near = camera.near;
    reflectionCamera.far = camera.far;
    reflectionCamera.fov = camera.fov;
    reflectionCamera.aspect = camera.aspect;
    reflectionCamera.updateProjectionMatrix();
    reflectionCamera.updateMatrixWorld();

    // Cắt bỏ phần dưới mặt nước bằng mặt phẳng xiên (Lengyel oblique near plane) —
    // cùng cách `Reflector` của three làm, tránh bật clippingPlanes toàn cục (buộc biên dịch lại shader).
    reflectorPlane.setFromNormalAndCoplanarPoint(UP, mirrorPoint);
    reflectorPlane.applyMatrix4(reflectionCamera.matrixWorldInverse);
    clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant);
    const pm = reflectionCamera.projectionMatrix;
    q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
    pm.elements[2] = clipPlane.x;
    pm.elements[6] = clipPlane.y;
    pm.elements[10] = clipPlane.z + 1.0 - 0.003;
    pm.elements[14] = clipPlane.w;

    reflectMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    reflectMatrix.multiply(reflectionCamera.projectionMatrix);
    reflectMatrix.multiply(reflectionCamera.matrixWorldInverse);
  };

  // Ẩn các đối tượng không thuộc ảnh phản chiếu (cỏ, hạt, bảng tên, đá vụn, hiệu ứng).
  const shouldHideInReflection = (o: THREE.Object3D): boolean =>
    o.name.startsWith('grass') ||
    o.name.startsWith('flower') ||
    o.name === 'ambient' ||
    o.name === 'decorative-rocks' ||
    (o as THREE.Sprite).isSprite === true ||
    o.userData.noReflect === true;

  // Mặt nước là tấm phẳng phủ cả bản đồ nên luôn "trong tầm nhìn"; phần lớn thời gian nó nằm dưới đất.
  // Dò vài tia trước mặt, không gặp chỗ nào thấp hơn mực nước thì khỏi vẽ ảnh phản chiếu.
  const dir = new THREE.Vector3();
  const seesWater = (camera: THREE.PerspectiveCamera): boolean => {
    camPos.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(dir);
    const yaw = Math.atan2(dir.z, dir.x);
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) + 0.1;
    for (let i = -6; i <= 6; i++) {
      const a = yaw + (half * i) / 6;
      for (let r = 3; r < 700; r *= 1.25) {
        if (hf.heightAt(camPos.x + Math.cos(a) * r, camPos.z + Math.sin(a) * r) < WATER_LEVEL) return true;
      }
    }
    return false;
  };

  let lastReflection=-Infinity;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (quality !== 'high' || !(camera instanceof THREE.PerspectiveCamera)) return;
    const now=performance.now();
    if(now-lastReflection<65) return;
    lastReflection=now;
    if (!seesWater(camera)) return;
    updateReflectionCamera(camera);
    const hidden: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.visible && shouldHideInReflection(o)) {
        o.visible = false;
        hidden.push(o);
      }
    });
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    const prevVisible = mesh.visible;
    renderer.shadowMap.autoUpdate = false;
    mesh.visible = false;
    renderer.setRenderTarget(reflectionTarget);
    renderer.clear();
    renderer.render(scene, reflectionCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
    mesh.visible = prevVisible;
    for (const o of hidden) o.visible = true;
  };

  return {
    mesh,
    setQuality(q) {
      if (q === quality) return;
      quality = q;
      const next = makeMaterial(q === 'high');
      next.uniforms.sunDir.value.copy(mat.uniforms.sunDir.value);
      next.uniforms.moonDir.value.copy(mat.uniforms.moonDir.value);
      next.uniforms.skyTop.value.copy(mat.uniforms.skyTop.value);
      next.uniforms.skyHorizon.value.copy(mat.uniforms.skyHorizon.value);
      next.uniforms.sunColor.value.copy(mat.uniforms.sunColor.value);
      next.uniforms.uRoughness.value = mat.uniforms.uRoughness.value;
      mat.dispose();
      mat = next;
      mesh.material = next;
    },
    setSky(sky, wetness) {
      const u = mat.uniforms;
      u.sunDir.value.set(sky.sunDir.x, sky.sunDir.y, sky.sunDir.z);
      u.moonDir.value.set(sky.moonDir.x, sky.moonDir.y, sky.moonDir.z);
      u.skyTop.value.setHex(sky.top);
      u.skyHorizon.value.setHex(sky.horizon);
      u.sunColor.value.setHex(0xffe2b0).multiplyScalar(Math.min(1, Math.max(0, sky.sunIntensity)));
      u.moonColor.value.setHex(0x9fb6e0).multiplyScalar(sky.stars);
      u.uRoughness.value = Math.max(0, Math.min(1, wetness));
    },
    update(dt, playerPos, inWater, moving) {
      const now = globalUniforms.uTime.value;
      if (inWater && moving) {
        const last = ripples[ripples.length - 1];
        if (!last || now - last.start > 0.28) {
          ripples.push({ x: playerPos.x, z: playerPos.z, start: now });
          if (ripples.length > MAX_RIPPLES) ripples.shift();
        }
      }
      while (ripples.length > 0 && now - ripples[0].start > RIPPLE_LIFE) ripples.shift();
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const r = ripples[i];
        const k = i * 4;
        if (r) {
          rippleData[k] = r.x;
          rippleData[k + 1] = r.z;
          rippleData[k + 2] = r.start;
          rippleData[k + 3] = 1;
        } else {
          rippleData[k + 3] = 0;
        }
      }
      if (quality === 'high') resizeTarget();
      void dt;
    },
    dispose() {
      mat.dispose();
      reflectionTarget.dispose();
      geo.dispose();
    },
  };
}
