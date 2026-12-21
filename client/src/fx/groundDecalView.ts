import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { decalFill, decalVertices, type DecalShape } from './groundDecal';

/** Handle của một Ground_Decal đang hiện trong scene. */
export interface GroundDecalHandle {
  /** Cập nhật lấp đầy theo đồng hồ monotonic millisecond. */
  update(nowMs: number): void;
  /** Tan rồi hủy; `fade = 0` hủy ngay. */
  stop(fade?: number): void;
  dispose(): void;
}

/**
 * Dựng decal bám Heightfield. Shader tách phần đã lấp và đường viền, không ghi depth và dùng
 * polygonOffset để không z-fight với địa hình.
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
): GroundDecalHandle {
  const data = decalVertices(shape, center.x, center.z, yaw, (x, z) => hf.heightAt(x, z), 0.45);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  // `decalVertices` trả triangle list không index để mỗi ô bám Heightfield độc lập.
  geometry.computeVertexNormals();

  const uniforms = {
    uColor: { value: new THREE.Color(color) },
    uFill: { value: 0 },
    uAlpha: { value: 1 },
    uCenter: { value: new THREE.Vector2(center.x, center.z) },
    uYaw: { value: yaw },
    uShape: { value: shape.kind === 'circle' ? 0 : shape.kind === 'cone' ? 1 : 2 },
    uAngle: { value: shape.kind === 'cone' ? Math.max(0.01, shape.angle) : Math.PI * 2 },
    uWidth: { value: shape.kind === 'line' ? Math.max(0.01, shape.width) : 1 },
    uLength: { value: shape.kind === 'line' ? Math.max(0.01, shape.len) : shape.r },
    uRadius: {
      value: shape.kind === 'line'
        ? Math.max(0.1, Math.hypot(shape.len, shape.width) * 0.5)
        : Math.max(0.1, shape.r),
    },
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
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uFill;
      uniform float uAlpha;
      uniform vec2 uCenter;
      uniform float uRadius;
      uniform float uYaw;
      uniform int uShape;
      uniform float uAngle;
      uniform float uWidth;
      uniform float uLength;
      varying vec3 vWorld;
      void main() {
        vec2 d = vWorld.xz - uCenter;
        float s = sin(uYaw), c = cos(uYaw);
        vec2 local = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
        float radial = clamp(length(local) / max(0.001, uRadius), 0.0, 1.0);
        float metric = radial;
        float edge = smoothstep(0.90, 1.0, radial);
        if (uShape == 1) {
          float angle = abs(atan(local.x, local.y));
          float side = smoothstep(uAngle * 0.44, uAngle * 0.5, angle);
          edge = max(edge, side);
          metric = radial;
        } else if (uShape == 2) {
          float along = clamp(local.y / max(0.001, uLength), 0.0, 1.0);
          float side = clamp(abs(local.x) / max(0.001, uWidth * 0.5), 0.0, 1.0);
          metric = along;
          edge = max(smoothstep(0.90, 1.0, along), smoothstep(0.82, 1.0, side));
        }
        float filled = 1.0 - smoothstep(uFill - 0.035, uFill + 0.035, metric);
        float alpha = max(edge * 0.85, filled * 0.28) * uAlpha;
        gl_FragColor = vec4(uColor * (0.75 + edge * 0.65), alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  scene.add(mesh);

  let disposed = false;
  let fadeStart = -1;
  let fadeDur = 0;
  const api: GroundDecalHandle = {
    update(nowMs) {
      if (disposed) return;
      uniforms.uFill.value = decalFill(nowMs, startMs, impactMs);
      if (fadeStart >= 0 || Number.isNaN(fadeStart)) {
        if (!Number.isFinite(fadeStart)) fadeStart = nowMs;
        const t = fadeDur > 0 ? Math.min(1, (nowMs - fadeStart) / (fadeDur * 1000)) : 1;
        uniforms.uAlpha.value = 1 - t;
        if (t >= 1) api.dispose();
      }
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
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
  return api;
}
