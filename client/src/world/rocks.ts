import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import type { RockSpot } from '../../../shared/world/rockLayout';
import { ROCK_KINDS } from '../../../shared/world/rockLayout';
import { LodInstances } from './lodInstances';
import { WATER_LEVEL } from '../../../shared/constants';
import { CLIFFS, CLIFF_HEIGHT, shoreRocks } from '../../../shared/world/scenery';
import { displace, GLSL_NOISE, mergeColored, seeThrough } from './shared';
import { rockLayerTexture } from './terrain';

/**
 * Đá trang trí: sáu kiểu dựng bằng code (lưới gộp, đỉnh biến dạng bằng `displace`), vẽ bằng
 * `InstancedMesh` theo từng kiểu — tất định và ít draw call.
 */

interface RockKindDef {
  base: number;
  ridge: number;
  flat: number;
  jitter: number;
  noise: number;
  seed: number;
}

const KIND_DEFS: readonly RockKindDef[] = [
  { base: 0x8a857a, ridge: 0xa39d90, flat: 0.85, jitter: 0.22, noise: 0.34, seed: 1 },
  { base: 0x747a80, ridge: 0x939aa2, flat: 1.15, jitter: 0.18, noise: 0.42, seed: 2 },
  { base: 0x8f8878, ridge: 0xb0a791, flat: 0.75, jitter: 0.28, noise: 0.3, seed: 3 },
  { base: 0x6f7264, ridge: 0x8a8f7f, flat: 0.95, jitter: 0.24, noise: 0.38, seed: 4 },
  { base: 0x9a9488, ridge: 0xbab3a2, flat: 1.35, jitter: 0.2, noise: 0.28, seed: 5 },
  { base: 0x676d68, ridge: 0x868d88, flat: 0.65, jitter: 0.3, noise: 0.46, seed: 6 },
];

/**
 * Vật liệu đá chung: vân đá chiếu ba mặt theo toạ độ thế giới (viên nào cũng khớp cỡ vân), rêu ở mặt ngửa và chân đá,
 * phần sát mực nước sẫm và bóng vì ướt.
 */
export function rockMaterial(fadeFar = false): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRockTex = { value: rockLayerTexture() };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockP; varying vec3 vRockN; varying float vRockY;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          mat4 rockM = modelMatrix * instanceMatrix;
        #else
          mat4 rockM = modelMatrix;
        #endif
        vRockP = (rockM * vec4(transformed, 1.0)).xyz;
        vRockN = mat3(rockM) * objectNormal;
        vRockY = transformed.y * length(rockM[1].xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uRockTex; varying vec3 vRockP; varying vec3 vRockN; varying float vRockY;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn = normalize(vRockN);
        vec3 rw = pow(abs(rn), vec3(3.0)); rw /= rw.x + rw.y + rw.z;
        vec3 rq = vRockP * 0.3;
        vec3 vein = texture2D(uRockTex, rq.zy).rgb * rw.x + texture2D(uRockTex, rq.xz).rgb * rw.y + texture2D(uRockTex, rq.xy).rgb * rw.z;
        diffuseColor.rgb *= vein * 4.2;
        float patchy = vnoise(vRockP.xz * 1.7 + vRockP.y * 0.6);
        float moss = smoothstep(0.5, 0.95, rn.y + (patchy - 0.5) * 0.7) * 0.8;
        moss = max(moss, (1.0 - smoothstep(0.05, 0.55, vRockY + (patchy - 0.5) * 0.35)) * smoothstep(-0.7, -0.1, vRockY) * 0.7);
        float wetRock = 1.0 - smoothstep(${(WATER_LEVEL + 0.1).toFixed(2)}, ${(WATER_LEVEL + 0.45).toFixed(2)}, vRockP.y + (patchy - 0.5) * 0.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.2, 0.06) * (0.7 + patchy * 0.7), moss * (1.0 - wetRock * 0.6));
        diffuseColor.rgb *= 1.0 - 0.4 * wetRock;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, 0.28, wetRock);');
  };
  mat.customProgramCacheKey = () => 'rock';
  seeThrough(mat, fadeFar);
  return mat;
}

/**
 * Vách đá: vài cột đá góc cạnh cao thấp khác nhau, mỗi cột chia thành các lớp nằm ngang. Các lớp chung một mặt cắt
 * và chỉ thụt thò vài phân nên nhìn thành vách phân tầng, không phải chồng đĩa.
 */
function cliffGeometry(seed: number): THREE.BufferGeometry {
  const rnd = (i: number) => {
    const v = Math.sin(seed * 71.7 + i * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, k: number) => {
    for (const v of [p, q, r]) {
      pos.push(v.x, v.y, v.z);
      col.push(c.r * k, c.g * k, c.b * k);
    }
  };
  const columns = [[0, 0, 0.8, 1], [0.55, 0.42, 0.6, 0.66], [-0.6, 0.3, 0.55, 0.8], [0.1, -0.62, 0.55, 0.52]];
  columns.forEach(([cx, cz, radius, tall], n) => {
    const sides = 6 + Math.floor(rnd(n * 9) * 2);
    const outline = Array.from({ length: sides }, (_, i) => {
      const a = ((i + (rnd(n * 9 + i + 3) - 0.5) * 0.7) / sides) * Math.PI * 2;
      const r = radius * (0.8 + rnd(n * 17 + i + 60) * 0.42);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const top = CLIFF_HEIGHT * tall;
    const ring = (y: number, inset: number, dx: number, dz: number, rough: number) =>
      outline.map(([x, z], i) => new THREE.Vector3(cx + x * inset + dx, y + (rnd(i + rough) - 0.5) * 0.07, cz + z * inset + dz));
    let below: THREE.Vector3[] | null = null;
    for (let y = -2, i = 0; y < top; i++) {
      const h = Math.min(top - y + 0.02, 0.2 + rnd(n * 31 + i) * 0.5);
      const t = Math.max(0, y / top);
      const inset = (1.08 - t * 0.2) * (0.95 + rnd(n * 13 + i + 200) * 0.1);
      const [dx, dz] = [(rnd(i + n * 7 + 300) - 0.5) * 0.09, (rnd(i + n * 7 + 340) - 0.5) * 0.09];
      const low = ring(y, inset, dx, dz, i * 5 + n);
      const high = ring(y + h, inset * 0.985, dx, dz, i * 5 + n + 2);
      c.set(i % 3 === 1 ? 0xb9b2a4 : i % 3 === 2 ? 0xa39d93 : 0xada698);
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        const tone = 0.92 + rnd(k + i * 11 + n * 3) * 0.16;
        // Gờ dưới của lớp trên phủ lên lớp dưới.
        if (below) {
          tri(below[k], low[j], below[j], 0.7);
          tri(below[k], low[k], low[j], 0.7);
        }
        tri(low[k], high[k], low[j], tone);
        tri(low[j], high[k], high[j], tone);
      }
      below = high;
      y += h;
    }
    const cap = below!.reduce((p, v) => p.add(v), new THREE.Vector3()).divideScalar(sides).add(new THREE.Vector3((rnd(n + 5) - 0.5) * radius, 0.12 + rnd(n + 8) * 0.3, (rnd(n + 6) - 0.5) * radius));
    below!.forEach((v, k) => tri(v, cap, below![(k + 1) % sides], 1.05));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function rockGeometry(kind: number, low = false): THREE.BufferGeometry {
  const def = KIND_DEFS[kind % KIND_DEFS.length];
  const detail = (kind % 2 === 0 ? 1 : 2) - (low ? 1 : 0);
  const parts: { geo: THREE.BufferGeometry; color: THREE.ColorRepresentation; jitter?: number; seed?: number }[] = [];

  // Thân đá: cầu ico méo, chân chôn xuống đất, đỉnh vát.
  const body = new THREE.IcosahedronGeometry(1, detail);
  const P = body.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i);
    let y = P.getY(i);
    let z = P.getZ(i);
    y = y < 0 ? y * 0.35 : y * (0.9 + 0.25 * ((x + 1) * 0.5));
    x *= def.flat * (0.78 + 0.24 * Math.sin(kind * 1.7 + z * 1.4));
    z *= 0.92;
    P.setXYZ(i, x, y, z);
  }
  displace(body, def.noise, def.seed, 1.9);
  body.translate(0, 0.42, 0);
  parts.push({ geo: body, color: def.base, jitter: def.jitter, seed: def.seed });

  // Mặt vát sáng hơn ở phía trên.
  const cap = new THREE.IcosahedronGeometry(0.62, detail);
  const C = cap.attributes.position;
  for (let i = 0; i < C.count; i++) {
    C.setXYZ(i, C.getX(i) * def.flat * 0.9, C.getY(i) * 0.42 + 0.72, C.getZ(i) * 0.86);
  }
  displace(cap, def.noise * 0.7, def.seed + 17, 2.3);
  parts.push({ geo: cap, color: def.ridge, jitter: def.jitter * 0.7, seed: def.seed + 4 });

  // Một mảnh đá vụn bên cạnh cho dáng không đối xứng.
  if (kind % 2 === 0) {
    const chip = new THREE.IcosahedronGeometry(0.38, detail);
    chip.translate(0.78, 0.16, -0.42);
    displace(chip, 0.25, def.seed + 31, 2.0);
    parts.push({ geo: chip, color: def.base, jitter: def.jitter, seed: def.seed + 9 });
  }

  const geo = mergeColored(parts);
  geo.computeVertexNormals();
  return geo;
}

/** Đá vẽ ở mọi khoảng cách, xa thì bớt mặt. */
const ROCK_RANGE = { far: 55, radius: 4000, shadow: 60 } as const;

export function createRocks(hf: Heightfield, spots: readonly RockSpot[], shadowMinHeight: number): { group: THREE.Group; update(cam: THREE.Vector3, player: THREE.Vector3): void } {
  const lods: LodInstances[] = [];
  const last = new THREE.Vector3(Infinity, 0, 0);
  const group = new THREE.Group();
  group.name = 'decorative-rocks';
  const byKind: RockSpot[][] = Array.from({ length: ROCK_KINDS }, () => []);
  for (const s of spots) byKind[s.kind % ROCK_KINDS].push(s);

  const mat = rockMaterial();
  const dummy = new THREE.Object3D();
  for (let k = 0; k < ROCK_KINDS; k++) {
    const list = byKind[k];
    if (list.length === 0) continue;
    const geo = rockGeometry(k);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = `rocks-${k}`;
    inst.receiveShadow = true;
    inst.castShadow = false;
    // Đá lớn mới đổ bóng: tách thành hai lưới để bật/tắt theo chất lượng mà không phải dựng lại.
    let hasTall = false;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const y = hf.heightAt(s.x, s.z) - 0.12 * s.scale;
      dummy.position.set(s.x, y, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.scale, s.scale * (0.82 + (i % 5) * 0.06), s.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (s.height > shadowMinHeight) hasTall = true;
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    const far = new THREE.InstancedMesh(rockGeometry(k, true), mat, list.length);
    far.name = `${inst.name}-xa`;
    far.receiveShadow = true;
    inst.userData.tallRock = far.userData.tallRock = hasTall;
    const lod = new LodInstances(inst, far);
    lods.push(lod);
    group.add(...lod.meshes);
  }
  // Vách đá gần cửa động và đá ven thác: ít viên nên dựng thẳng, không cần bản xa.
  CLIFFS.forEach((c, i) => {
    const m = new THREE.Mesh(cliffGeometry(i + 1), mat);
    m.position.set(c.x, hf.heightAt(c.x, c.z), c.z);
    // Các khối hơi nghiêng khác nhau để đỉnh vách gồ ghề.
    m.rotation.set(Math.sin(c.rot * 5) * 0.11, c.rot, Math.cos(c.rot * 7) * 0.11);
    m.scale.setScalar(c.scale);
    m.castShadow = m.receiveShadow = true;
    m.name = 'cliff';
    group.add(m);
  });
  const shore = shoreRocks(hf);
  for (let k = 0; k < 2; k++) {
    const list = shore.filter((_, i) => i % 2 === k);
    const inst = new THREE.InstancedMesh(rockGeometry(k * 2 + 1, true), mat, list.length);
    list.forEach((s, i) => {
      dummy.position.set(s.x, s.y - 0.1 * s.scale, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.scale * 1.2, s.scale * 0.75, s.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.receiveShadow = true;
    inst.name = `shore-rocks-${k}`;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return {
    group,
    update(cam, player) {
      if ((cam.x - last.x) ** 2 + (cam.z - last.z) ** 2 < 64) return;
      last.copy(cam);
      for (const l of lods) l.update(cam, player, ROCK_RANGE);
    },
  };
}
