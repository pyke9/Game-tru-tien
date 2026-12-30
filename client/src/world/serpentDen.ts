import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { SCORCHED } from '../../../shared/world/serpentDen';
import { displace, globalUniforms, mergeColored, seeThrough } from './shared';

/** Khe Lôi Xà và ổ Xà Vương: cây bị sét đánh, phiến đá thấp để rắn phơi mình, tinh thạch và tia điện nhảy giữa chúng. */

/** Ra xa hơn chừng này (m) thì không vẽ cả cụm. */
const FAR = 150;
type Part = { geo: THREE.BufferGeometry; color: THREE.ColorRepresentation; jitter?: number; seed?: number };

/** Ống thuôn theo các điểm: thân và cành cây cháy. */
function limb(pts: THREE.Vector3[], r: number, sides: number, steps: number, tip = 0.12): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts), pos: number[] = [], idx: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, c = curve.getPoint(t), d = curve.getTangent(t);
    const x = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    const w = r * (1 - (1 - tip) * t);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, q = w * (1 + 0.16 * Math.sin(a * 3 + s * 0.7) + 0.08 * Math.sin(s * 2.3 + k));
      pos.push(c.x + x.x * Math.cos(a) * q + y.x * Math.sin(a) * q, c.y + x.y * Math.cos(a) * q + y.y * Math.sin(a) * q, c.z + x.z * Math.cos(a) * q + y.z * Math.sin(a) * q);
      if (s) {
        const [A, B, C, D] = [(s - 1) * sides + k, (s - 1) * sides + ((k + 1) % sides), s * sides + k, s * sides + ((k + 1) % sides)];
        idx.push(A, C, B, B, C, D);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cây chết cháy đen, ngọn chẻ đôi vì sét, thớ gỗ trong còn ánh vàng. Trả vị trí hai chót ngọn để bắn tia điện. */
function charredTree(parts: Part[], at: THREE.Vector3, tall: number, rand: () => number): THREE.Vector3[] {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(at.x + x, at.y + y, at.z + z);
  const lean = (rand() - 0.5) * 0.7, turn = rand() * Math.PI * 2, [c, s] = [Math.cos(turn), Math.sin(turn)];
  const p = (x: number, y: number, z = 0) => v(x * c - z * s, y, x * s + z * c);
  const fork = tall * 0.5, tips = [p(lean - 0.75, tall), p(lean + 0.65, tall * 0.86, 0.3)];
  const wood = 0x2a2420;
  parts.push({ geo: limb([p(0, -0.4), p(lean * 0.3, fork * 0.5), p(lean * 0.7, fork)], 0.36, 9, 7, 0.72), color: wood, jitter: 0.35, seed: 3 });
  parts.push({ geo: limb([p(lean * 0.65 - 0.05, fork * 0.92), p(lean - 0.42, tall * 0.76), tips[0]], 0.25, 7, 7), color: wood, jitter: 0.35, seed: 5 });
  parts.push({ geo: limb([p(lean * 0.65 + 0.08, fork * 0.92), p(lean + 0.36, tall * 0.7, 0.12), tips[1]], 0.22, 7, 7), color: wood, jitter: 0.35, seed: 7 });
  // Vết chẻ: gỗ non lộ ra ở chỗ hai nhánh tách.
  parts.push({ geo: limb([p(lean * 0.6 + 0.04, fork * 0.7, 0.2), p(lean * 0.8 + 0.02, fork * 1.06, 0.13), p(lean * 0.9 - 0.12, fork * 1.35, 0.02)], 0.17, 6, 5, 0.1), color: 0xb98d55, jitter: 0.25, seed: 9 });
  for (let i = 0; i < 4; i++) {
    const y = tall * (0.36 + 0.13 * i), a = i * 2.3 + rand(), l = 0.6 + rand() * 0.7;
    parts.push({ geo: limb([p(lean * 0.6, y), p(lean * 0.6 + Math.cos(a) * l * 0.6, y + l * 0.35, Math.sin(a) * l * 0.6), p(lean * 0.6 + Math.cos(a) * l, y + l * 0.9, Math.sin(a) * l)], 0.085, 5, 4), color: 0x342c26, jitter: 0.3, seed: 11 + i });
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + rand() * 0.5, l = 0.7 + rand() * 0.5;
    parts.push({ geo: limb([p(Math.cos(a) * 0.12, 0.28, Math.sin(a) * 0.12), p(Math.cos(a) * l * 0.6, 0.08, Math.sin(a) * l * 0.6), p(Math.cos(a) * l, -0.18, Math.sin(a) * l)], 0.15, 5, 4), color: wood, jitter: 0.3, seed: 21 + i });
  }
  return tips;
}

/** Cụm tinh thạch sáu cạnh vát nhọn. */
function crystals(parts: Part[], at: THREE.Vector3, size: number, deep: number, light: number, rand: () => number): THREE.Vector3 {
  let top = at;
  for (let i = 0; i < 5; i++) {
    const h = size * (i ? 0.35 + rand() * 0.4 : 1), r = h * 0.17, a = i * 1.4 + rand(), off = i ? size * (0.16 + rand() * 0.14) : 0;
    const body = new THREE.CylinderGeometry(r * 0.86, r * 0.7, h * 0.72, 6).translate(0, h * 0.3, 0), cap = new THREE.ConeGeometry(r * 0.86, h * 0.3, 6).translate(0, h * 0.81, 0);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(i ? Math.cos(a) * 0.5 : 0.08, a, i ? Math.sin(a) * 0.5 : -0.06)).setPosition(at.x + Math.cos(a) * off, at.y - 0.08, at.z + Math.sin(a) * off);
    parts.push({ geo: body.applyMatrix4(m), color: deep, jitter: 0.5, seed: i + 1 }, { geo: cap.applyMatrix4(m), color: light, jitter: 0.3, seed: i + 9 });
    if (!i) top = new THREE.Vector3(0, h * 0.95, 0).applyMatrix4(m);
  }
  return top;
}

/** Tia điện: dải luôn quay mặt về máy quay, đổi nét gãy 14 lần mỗi giây, phần lớn thời gian tắt. */
function arcs(pairs: readonly [THREE.Vector3, THREE.Vector3, THREE.Color][]): THREE.Mesh {
  const N = 14, a: number[] = [], b: number[] = [], info: number[] = [], col: number[] = [], idx: number[] = [];
  pairs.forEach(([p, q, c], n) => {
    for (let i = 0; i <= N; i++) for (const s of [-1, 1]) {
      a.push(p.x, p.y, p.z);
      b.push(q.x, q.y, q.z);
      info.push(i / N, s, n + 1);
      col.push(c.r, c.g, c.b);
      if (i && s > 0) {
        const k = (n * (N + 1) + i) * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  g.setAttribute('to', new THREE.Float32BufferAttribute(b, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: globalUniforms.uTime },
    vertexShader: /* glsl */ `
      attribute vec3 to, info, color; uniform float uTime; varying vec3 vC; varying float vS;
      float h(float n) { return fract(sin(n * 91.345) * 47453.21); }
      void main() {
        float beat = floor(uTime * 14.0), slot = floor(uTime * 1.6 + info.z * 0.37);
        float on = step(0.62, h(slot * 7.1 + info.z * 3.3)) * step(0.3, h(beat + info.z * 5.7));
        float t = info.x, len = distance(position, to);
        vec3 p = mix(position, to, t);
        float k = t * 14.0, env = sin(t * 3.14159) * len * 0.13;
        p += env * (vec3(h(k + beat * 1.7 + info.z), h(k * 1.3 + beat * 2.1), h(k * 1.9 + beat * 0.7 + info.z)) - 0.5) * 2.0;
        p.y += sin(t * 3.14159) * len * 0.12;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vec3 dir = normalize((viewMatrix * vec4(to - position, 0.0)).xyz);
        mv.xyz += normalize(cross(dir, normalize(mv.xyz))) * info.y * 0.075 * on;
        vC = color * on; vS = info.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vS;
      void main() {
        float d = abs(vS);
        gl_FragColor = vec4(mix(vC, vec3(1.0) * length(vC), smoothstep(0.35, 0.0, d)) * pow(1.0 - d, 1.4), 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; // cả cụm đã ẩn theo khoảng cách
  m.renderOrder = 4;
  return m;
}

export class SerpentDen {
  readonly group = new THREE.Group();
  private readonly crystal: THREE.MeshStandardMaterial;

  constructor(hf: Heightfield) {
    const rand = mulberry32(8181), wood: Part[] = [], stone: Part[] = [], gems: Part[] = [];
    const on = (x: number, z: number, y = 0) => new THREE.Vector3(x, hf.heightAt(x, z) + y, z);
    const around = (s: { x: number; z: number; r: number }, a: number, k: number) => on(s.x + Math.sin(a) * s.r * k, s.z + Math.cos(a) * s.r * k);
    const [field, , , , lair] = SCORCHED;
    const teal = new THREE.Color(0x62e8ff), gold = new THREE.Color(0xffc45a), pairs: [THREE.Vector3, THREE.Vector3, THREE.Color][] = [];
    for (const [s, kids, deep, light, glow] of [[field, 3, 0x1a7f96, 0x9ff4ff, teal], [lair, 5, 0x7a4a9c, 0xffd98a, gold]] as const) {
      const start = rand() * 6;
      for (let i = 0; i < kids; i++) {
        const a = start + (i / kids) * Math.PI * 2;
        const tips = charredTree(wood, around(s, a, 1.12), 4.2 + rand() * 1.8, rand);
        const gem = crystals(gems, around(s, a + 0.34, 1.02), s === lair ? 1.35 : 0.95, deep, light, rand);
        pairs.push([gem, tips[0], glow], [tips[0], tips[1], glow]);
        // Phiến đá thấp dưới tầm đầu gối: bước qua được nên không cần khối va chạm.
        for (let n = 0; n < 2; n++) {
          const r = 0.7 + rand() * 0.7, at = around(s, a + 0.75 + n * 0.32, 0.98 + rand() * 0.16);
          const slab = displace(new THREE.IcosahedronGeometry(1, 2), 0.34, i * 7 + n, 1.9).scale(r * 1.1, 0.4, r * 0.8).rotateY(rand() * 6).translate(at.x, at.y + 0.08, at.z);
          stone.push({ geo: slab, color: 0x716d76, jitter: 0.3, seed: i + n });
        }
      }
    }
    const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    seeThrough(bark); // cây chắn giữa máy quay và nhân vật thì mờ đi như cây khác
    const trees = new THREE.Mesh(mergeColored(wood), bark);
    const rocks = new THREE.Mesh(mergeColored(stone), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true }));
    this.crystal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.1, flatShading: true });
    // Phát sáng theo đúng màu của từng cụm.
    this.crystal.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor.rgb * emissive;');
    };
    const shards = new THREE.Mesh(mergeColored(gems), this.crystal);
    trees.castShadow = shards.castShadow = true;
    for (const m of [trees, rocks, shards]) m.receiveShadow = true;
    this.group.add(trees, rocks, shards, arcs(pairs));
    this.group.name = 'serpent-den';
    this.setNight(false);
  }

  setNight(on: boolean): void {
    this.crystal.emissive.setScalar(on ? 1.9 : 0.6);
  }

  update(player: THREE.Vector3): void {
    this.group.visible = Math.hypot(player.x + 300, player.z - 19) < FAR;
  }
}
