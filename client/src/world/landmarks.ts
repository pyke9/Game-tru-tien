import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { CAVE_PILLAR, CAVE_PILLARS, cavePosts, skyRoute } from '../../../shared/world/routes';
import { MAT, mesh, stoneLanternPost } from './architecture';
import { mergeStatic } from './mergeStatic';
import { globalUniforms, seeThroughCopy } from './shared';

const SILK = new THREE.MeshStandardMaterial({ color: 0xc8322a, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x401008 });
const JADE = new THREE.MeshStandardMaterial({ color: 0x8ff0d8, emissive: 0x2fbf9f, emissiveIntensity: 1.2, roughness: 0.3 });
const LEG_COLOR = { out: 0x3fa9ff, secret: 0xffb820, back: 0x2fd07a } as const;

/** Chấm sáng mềm dùng một lệnh vẽ; to nhỏ theo khoảng cách nhưng không nhỏ hơn vài điểm ảnh để thấy từ xa. */
function glowPoints(at: readonly THREE.Vector3[], colors: readonly THREE.Color[], size: number, float: number): THREE.Points {
  // Đốm lơ lửng nằm trên nền trời sáng nên dùng màu đặc, cộng sáng sẽ chìm mất.
  const solid = float > 0;
  const geo = new THREE.BufferGeometry().setFromPoints(at as THREE.Vector3[]);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors.flatMap((c) => [c.r, c.g, c.b]), 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    defines: solid ? { SOLID: '' } : {},
    uniforms: { uTime: globalUniforms.uTime, uSize: { value: size }, uFloat: { value: float }, uAlpha: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color; uniform float uTime, uSize, uFloat; varying vec3 vC;
      void main() {
        vec3 p = position; float ph = position.x * 0.37 + position.z * 0.21;
        p.y += sin(uTime * 0.9 + ph) * uFloat;
        vC = color;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * 620.0 / max(1.0, -mv.z), uFloat > 0.0 ? 20.0 : 3.0, 110.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha; varying vec3 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.2) + 0.9 * smoothstep(0.28, 0.12, d);
        #ifdef SOLID
          float core = smoothstep(0.42, 0.26, d);
          gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.85), max(core, pow(max(0.0, 1.0 - d), 1.3) * 0.8));
          #include <colorspace_fragment>
        #else
          gl_FragColor = vec4(vC * a * uAlpha, 1.0);
        #endif
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return pts;
}

export class Landmarks {
  readonly group = new THREE.Group();
  private readonly lamps: THREE.Points;

  constructor(hf: Heightfield) {
    const solid = new THREE.Group();
    const lamps: THREE.Vector3[] = [];
    for (const p of cavePosts()) {
      const g = stoneLanternPost();
      const y = hf.heightAt(p.x, p.z) - 0.1;
      // Dải lụa vươn về phía trước đường đi, nhìn ban ngày cũng biết hướng.
      const pole = mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), MAT.darkWood, 0, 4.3, 0);
      const silk = mesh(new THREE.PlaneGeometry(1.7, 0.75), SILK, 0, 5, 0.85);
      silk.rotation.y = -Math.PI / 2;
      g.add(pole, silk);
      g.position.set(p.x, y, p.z);
      g.rotation.y = p.yaw;
      solid.add(g);
      lamps.push(new THREE.Vector3(p.x, y + 2.4, p.z));
    }
    const { radius, height } = CAVE_PILLAR;
    for (const p of CAVE_PILLARS) {
      const y = hf.heightAt(p.x, p.z);
      solid.add(mesh(new THREE.CylinderGeometry(radius * 0.55, radius, height + 1, 6), MAT.darkStone, p.x, y + height / 2 - 0.5, p.z));
      const gem = mesh(new THREE.OctahedronGeometry(0.8), JADE, p.x, y + height + 0.9, p.z, false);
      gem.scale.y = 1.7;
      solid.add(gem);
      lamps.push(new THREE.Vector3(p.x, y + height + 0.9, p.z));
    }
    mergeStatic(solid);
    seeThroughCopy(solid);
    const n = cavePosts().length;
    this.lamps = glowPoints(lamps, lamps.map((_, i) => new THREE.Color(i < n ? 0xffc070 : 0x7dffe0)), 1.7, 0);
    const route = skyRoute(hf);
    this.group.add(solid, this.lamps, glowPoints(route.map((w) => new THREE.Vector3(w.x, w.y, w.z)), route.map((w) => new THREE.Color(LEG_COLOR[w.leg])), 3, 0.5));
    this.group.name = 'landmarks';
  }

  setNight(on: boolean): void {
    (this.lamps.material as THREE.ShaderMaterial).uniforms.uAlpha.value = on ? 1 : 0.35;
  }
}
