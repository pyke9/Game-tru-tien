import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { decalFill, decalVertices, paddedCover, type DecalShape } from './groundDecal';
import { claimZone, GLSL_ZONE } from './groundZones';

/** Handle của một Ground_Decal đang hiện trong scene. */
export interface GroundDecalHandle {
  /** Cập nhật lấp đầy theo đồng hồ monotonic millisecond. */
  update(nowMs: number): void;
  /** Tan rồi hủy; `fade = 0` hủy ngay. */
  stop(fade?: number): void;
  dispose(): void;
}

export interface GroundDecalOpts {
  /** Nới mép (mét) theo bán kính thân người chơi khi server cũng tính vậy. */
  pad?: number;
  /** `danger`: phải né, vạch chạy ra phía mép; `heal`: địch hồi máu, viền đứt và vạch chạy vào tâm; `plain`: chiêu phe mình, chỉ có viền mảnh, không tô nền. */
  style?: 'plain' | 'danger' | 'heal';
  /** Làm mờ vùng của người khác. */
  alpha?: number;
}

/**
 * Dựng decal bám Heightfield. Mép sáng nằm đúng ranh giới trúng đòn, có dải tối bên trong để thấy trên nền sáng lẫn
 * nền tối; loại vùng nhận ra bằng vạch chuyển động, không cần màu. Không ghi depth và kéo nhẹ về phía camera để
 * không bị nếp địa hình cắt.
 */
export function createGroundDecal(
  scene: THREE.Scene,
  hf: Heightfield,
  shape: DecalShape,
  center: { x: number; z: number },
  yaw: number,
  color: number,
  startMs: number,
  impactMs: number,
  opts: GroundDecalOpts = {},
): GroundDecalHandle {
  const pad = Math.max(0, opts.pad ?? 0);
  const strength = opts.alpha ?? 1;
  const style = opts.style ?? 'plain';
  const cover = paddedCover(shape, pad);
  const data = decalVertices(
    cover.shape,
    center.x - Math.sin(yaw) * cover.back,
    center.z - Math.cos(yaw) * cover.back,
    yaw,
    (x, z) => hf.heightAt(x, z),
    0.45,
  );
  const geometry = new THREE.BufferGeometry();
  // `decalVertices` trả triangle list không index để mỗi ô bám Heightfield độc lập.
  geometry.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));

  const kind = shape.kind === 'circle' ? 0 : shape.kind === 'cone' ? 1 : 2;
  const dim = shape.kind === 'line'
    ? new THREE.Vector3(shape.len, shape.width / 2, pad)
    : new THREE.Vector3(shape.r, shape.kind === 'cone' ? shape.angle / 2 : 0, pad);
  const uniforms = {
    uColor: { value: new THREE.Color(color) },
    uFill: { value: 0 },
    uAlpha: { value: strength },
    uTime: { value: 0 },
    uCenter: { value: new THREE.Vector2(center.x, center.z) },
    uYaw: { value: yaw },
    uKind: { value: kind },
    uDim: { value: dim },
    uStyle: { value: style === 'danger' ? 1 : style === 'heal' ? 2 : 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 v = viewMatrix * w;
        gl_Position = projectionMatrix * v;
        // Chỉ kéo độ sâu về phía camera 0,3 m, vị trí trên màn hình giữ nguyên.
        vec4 near = projectionMatrix * vec4(v.xyz * (1.0 - min(0.5, 0.3 / max(0.001, length(v.xyz)))), 1.0);
        if (near.w > 0.0) gl_Position.z = near.z / near.w * gl_Position.w;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFill;
      uniform float uAlpha;
      uniform float uTime;
      uniform vec2 uCenter;
      uniform float uYaw;
      uniform float uKind;
      uniform vec3 uDim;
      uniform float uStyle;
      varying vec3 vWorld;
      ${GLSL_ZONE}
      void main() {
        vec2 l = zoneLocal(vWorld.xz, uCenter, uYaw);
        float edge = zoneEdge(l, uKind, uDim);
        float aa = max(fwidth(edge), 0.004);
        if (edge > 0.0) discard;
        float inside = -edge;
        bool line = uKind > 1.5;
        float reach = line ? uDim.x + uDim.z * 2.0 : uDim.x + uDim.z;
        float q = line ? l.y + uDim.z : length(l);
        // Viền dày dần khi sắp nổ.
        float w = 0.12 * (1.0 + smoothstep(0.7, 1.0, uFill));
        float rim = 1.0 - smoothstep(w, w + aa, inside);
        float dark = (1.0 - smoothstep(w + 0.16, w + 0.16 + aa, inside)) * (1.0 - rim);
        float filled = 1.0 - smoothstep(uFill * reach - aa, uFill * reach + aa, q);
        float front = (1.0 - smoothstep(0.0, 0.1 + aa, abs(q - uFill * reach))) * step(uFill, 0.999);
        float mark = 0.0;
        if (uStyle > 0.5) {
          // Thẳng: mũi tên chạy theo hướng lao. Tròn, quạt: vòng sóng từ tâm ra mép; hồi máu thì ngược lại.
          float phase = q + (line ? abs(l.x) * 0.9 : 0.0);
          float run = fract(phase / 1.5 - uTime * (uStyle > 1.5 ? -0.9 : 1.3));
          mark = smoothstep(0.0, 0.08, run) * (1.0 - smoothstep(0.3, 0.38, run));
        }
        if (uStyle > 1.5) {
          float dash = step(0.5, fract(atan(l.x, l.y) * floor(max(6.0, reach * 3.0)) / 6.2831853));
          rim *= dash;
          dark *= dash;
        }
        float alpha = 0.13 + filled * 0.19 + mark * (0.12 + filled * 0.1);
        if (uStyle < 0.5) {
          alpha = filled * 0.05;
          rim = 1.0 - smoothstep(0.07, 0.07 + aa, inside);
          dark = 0.0;
          front = 0.0;
        }
        vec3 col = uColor * (0.8 + mark * 0.5);
        alpha = mix(alpha, 0.62, dark);
        col = mix(col, vec3(0.02, 0.01, 0.01), dark);
        float bright = max(rim, front * 0.8);
        alpha = mix(alpha, 0.95, bright);
        col = mix(col, mix(uColor, vec3(1.0), 0.6), bright);
        gl_FragColor = vec4(col, alpha * uAlpha);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  // Báo nguy vẽ sau mọi hiệu ứng cộng sáng (tối đa 6) để không bị chìm.
  mesh.renderOrder = style === 'plain' ? 2 : 7;
  scene.add(mesh);
  const grass = style === 'plain' ? null : claimZone(new THREE.Vector4(center.x, center.z, yaw, kind), dim);

  let disposed = false;
  let fadeStart = -1;
  let fadeDur = 0;
  const api: GroundDecalHandle = {
    update(nowMs) {
      if (disposed) return;
      uniforms.uFill.value = decalFill(nowMs, startMs, impactMs);
      uniforms.uTime.value = Math.max(0, nowMs - startMs) / 1000;
      if (fadeStart >= 0 || Number.isNaN(fadeStart)) {
        if (!Number.isFinite(fadeStart)) fadeStart = nowMs;
        const t = fadeDur > 0 ? Math.min(1, (nowMs - fadeStart) / (fadeDur * 1000)) : 1;
        uniforms.uAlpha.value = strength * (1 - t);
        if (t >= 1) api.dispose();
      }
      grass?.press(Math.min(1, uniforms.uTime.value / 0.15) * uniforms.uAlpha.value);
    },
    stop(fade = 0) {
      if (disposed) return;
      if (!(fade > 0)) api.dispose();
      else {
        // Lấy clock từ lần update kế tiếp để tương thích cả performance clock và server epoch clock.
        fadeStart = Number.NaN;
        fadeDur = fade;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      grass?.free();
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
  return api;
}
