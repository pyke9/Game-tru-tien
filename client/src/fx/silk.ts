import * as THREE from 'three';
import { getHeightfield } from '../../../shared/terrain';
import type { FxManager } from './effects';

/** Phần thời gian tơ phóng hết tầm, và số đoạn dọc đường tơ. */
const SHOOT = 0.13, SEG = 26;

/**
 * Đường tơ của Ngân Ti Chu: năm sợi phóng từ thân tới cuối vệt đỏ rồi rơi xuống đất thành dải lưới mảnh và tan dần.
 * Chỉ là hình, rộng đúng bằng vùng trúng đã báo; không làm chậm hay chặn ai.
 */
export function silk(fx: FxManager, from: THREE.Vector3, yaw: number, o: { length: number; width: number; life: number; color: number; high: number }): void {
  const pos: number[] = [], next: number[] = [], info: number[] = [], idx: number[] = [];
  const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)], hf = getHeightfield(), tall = from.y + o.high;
  const point = (d: number, side: number) => {
    const x = from.x + sx * d + sz * side, z = from.z + sz * d - sx * side;
    return [x, hf.heightAt(x, z) + 0.06, z];
  };
  const strand = (pts: number[][], thick: number, at: (i: number) => number) => pts.forEach((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)];
    for (const s of [-1, 1]) {
      pos.push(...p);
      next.push(q[0] - r[0], q[1] - r[1], q[2] - r[2]);
      info.push(at(i), s * thick);
    }
    if (i) {
      const n = pos.length / 3;
      idx.push(n - 4, n - 3, n - 2, n - 2, n - 3, n - 1);
    }
  });
  const edge = (t: number) => (o.width / 2) * 0.92 * Math.min(1, 0.25 + t * 2.4);
  // Năm sợi dọc, sợi giữa dày hơn; các vòng ngang võng về phía con nhện như lưới thật.
  for (let n = -2; n <= 2; n++) strand(Array.from({ length: SEG + 1 }, (_, i) => point(0.5 + (i / SEG) * (o.length - 0.5), (n / 2) * edge(i / SEG) + Math.sin(i * 1.9 + n * 2.1) * 0.05)), n ? 0.016 : 0.028, (i) => i / SEG);
  for (let r = 1; r <= 12; r++) {
    const t = r / 12.4;
    strand(Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return point(0.5 + t * (o.length - 0.5) - (1 - Math.abs(Math.sin(u * Math.PI))) * 0.14, u * edge(t)); }), 0.011, () => t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(next, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uHigh: { value: tall }, uColor: { value: new THREE.Color(o.color) }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 along; attribute vec2 info; uniform float uT, uHigh; varying float vA; varying float vS;
      void main() {
        float front = uT / ${SHOOT.toFixed(2)};
        // Tơ bay ở tầm thân nhện rồi rơi xuống đất, đầu gần rơi trước.
        float fall = smoothstep(0.0, 1.0, (uT - ${SHOOT.toFixed(2)} - info.x * 0.05) / 0.16);
        vec3 p = position;
        p.y = mix(max(position.y, mix(uHigh, position.y + 0.35, info.x)), position.y, fall);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vec3 dir = normalize((viewMatrix * vec4(along, 0.0)).xyz);
        // Nhìn từ xa sợi không mảnh hơn một điểm ảnh.
        mv.xyz += normalize(cross(dir, normalize(mv.xyz))) * info.y * max(1.0, -mv.z * 0.055);
        vS = sign(info.y);
        vA = step(info.x, front) * (1.0 - smoothstep(0.55, 1.0, uT + info.x * 0.08));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uAlpha; varying float vA; varying float vS;
      void main() { gl_FragColor = vec4(uColor * (1.15 - 0.35 * abs(vS)), vA * uAlpha * 0.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  fx.add(mesh, o.life, (t) => { m.uniforms.uT.value = t; });
}
