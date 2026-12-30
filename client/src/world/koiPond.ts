import * as THREE from 'three';
import { WATER_LEVEL } from '../../../shared/constants';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { POND, swim } from '../../../shared/world/koiPond';
import { loadModel } from '../entities/modelFetch';
import { GLSL_NOISE, mergeColored } from './shared';

/** Xa hơn chừng này (m) thì không vẽ; gần hơn mức tải thì mới tải file cá. */
export const POND_FAR = 80;
const LOAD = 130;
/** Giây chờ trước khi tải lại file cá bị lỗi. */
const RETRY = 20;
/** Người đứng gần hơn chừng này thì cá dạt ra. */
const SCARE = 3.2;
/** Tốc độ bơi cao nhất (m/s). */
const TOP = 3.2;
const URL = '/models/ca_canh.glb';

type Loader = (url: string) => Promise<{ scene: THREE.Object3D }>;

export class KoiPond {
  readonly group = new THREE.Group();
  fish: THREE.InstancedMesh | null = null;
  private loading = false;
  private retryAt = 0;
  /** Mỗi con: đồng hồ bơi riêng, độ hoảng, hướng đang quay và độ dạt. */
  private readonly state = Array.from({ length: POND.fish }, () => ({ t: 40, fear: 0, yaw: NaN, dx: 0, dz: 0, beat: 0, x: NaN, z: 0 }));
  private last = NaN;

  constructor(private readonly hf: Heightfield, private readonly load: Loader = loadModel) {
    this.group.name = 'koi-pond';
    this.group.visible = false;
    this.group.add(lilies(hf));
  }

  /** `time` là giờ của cảnh (giây). */
  update(player: THREE.Vector3, time: number): void {
    const d = Math.hypot(player.x - POND.x, player.z - POND.z);
    if (d < LOAD && !this.fish && !this.loading && time >= this.retryAt) this.fetch(time);
    this.group.visible = d < POND_FAR;
    const dt = Number.isFinite(this.last) ? THREE.MathUtils.clamp(time - this.last, 0, 0.1) : 0;
    this.last = time;
    if (!this.group.visible || !this.fish) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), beat = this.fish.geometry.getAttribute('beat') as THREE.InstancedBufferAttribute;
    this.state.forEach((s, i) => {
      const a = swim(i, s.t), [px, pz] = [player.x - POND.x, player.z - POND.z];
      const near = Math.hypot(a.x + s.dx - px, a.z + s.dz - pz), scared = player.y < WATER_LEVEL + 1.5 && near < SCARE ? 1 : 0;
      s.fear = THREE.MathUtils.damp(s.fear, scared, scared ? 7 : 0.9, dt);
      s.t += dt * (1 + s.fear * 2.6);
      const away = Math.hypot(a.x - px, a.z - pz) || 1;
      s.dx = THREE.MathUtils.damp(s.dx, ((a.x - px) / away) * s.fear * 1.6, 3, dt);
      s.dz = THREE.MathUtils.damp(s.dz, ((a.z - pz) / away) * s.fear * 1.6, 3, dt);
      let [x, z] = [a.x + s.dx, a.z + s.dz];
      const out = Math.hypot(x, z) / POND.r;
      if (out > 1) [x, z] = [x / out, z / out];
      // Người lội ngang qua làm hướng dạt đổi đột ngột: cá vẫn phải bơi tới, không nhảy tới.
      const go = Math.hypot(x - s.x, z - s.z), reach = (TOP / Math.max(TOP, go / Math.max(dt, 1e-3)));
      if (Number.isFinite(go)) [x, z] = [s.x + (x - s.x) * reach, s.z + (z - s.z) * reach];
      [s.x, s.z] = [x, z];
      const next = swim(i, s.t + 0.25), want = Math.atan2(next.x - a.x, next.z - a.z);
      if (!Number.isFinite(s.yaw)) s.yaw = want;
      const turn = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
      s.yaw += turn * (1 - Math.exp(-dt * 5));
      s.beat += dt * (5.2 + s.fear * 11);
      const k = 0.5 + ((i * 5) % 4) * 0.06, [wx, wz] = [POND.x + x, POND.z + z];
      // Dưới mặt nước đủ để vây lưng không nhô lên, trên đáy đủ để bụng không chạm.
      const y = Math.max(this.hf.heightAt(wx, wz) + 0.3, WATER_LEVEL - 0.2 - (i % 3) * 0.09 - s.fear * 0.12);
      m.compose(at.set(wx, Math.min(y, WATER_LEVEL - 0.13), wz), q.setFromEuler(new THREE.Euler(0, s.yaw, THREE.MathUtils.clamp(turn, -0.4, 0.4))), size.setScalar(k));
      this.fish!.setMatrixAt(i, m);
      beat.setXYZ(i, s.beat, i, THREE.MathUtils.clamp(turn, -0.6, 0.6));
    });
    this.fish.instanceMatrix.needsUpdate = beat.needsUpdate = true;
  }

  private fetch(time: number): void {
    this.loading = true;
    this.load(URL).then(({ scene }) => {
      let src: THREE.Mesh | null = null;
      scene.updateMatrixWorld(true);
      scene.traverse((o) => void (o instanceof THREE.Mesh && (src = o)));
      const mesh = src as THREE.Mesh | null;
      if (!mesh) throw new Error('file cá không có lưới');
      const g = plain(mesh);
      g.setAttribute('beat', new THREE.InstancedBufferAttribute(new Float32Array(POND.fish * 3), 3));
      this.fish = new THREE.InstancedMesh(g, koiMaterial(), POND.fish);
      this.fish.name = 'koi';
      this.fish.frustumCulled = false; // cả vũng đã ẩn theo khoảng cách
      this.fish.renderOrder = 3; // vẽ sau mặt nước, nếu không nước đục che gần hết màu cá
      this.group.add(this.fish);
    }).catch((e) => {
      this.retryAt = time + RETRY;
      console.warn('[model] Chưa tải được cá, sẽ thử lại', { url: URL, error: String(e) });
    }).finally(() => (this.loading = false));
  }
}

/** Lưới trong file bị lượng tử hóa: đưa về mét, đổi sang số thực để ghép với dữ liệu từng con. */
function plain(mesh: THREE.Mesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), floats = (n: string, k: number) => {
    const a = mesh.geometry.getAttribute(n), o = new Float32Array(a.count * k);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < k; c++) o[i * k + c] = a.getComponent(i, c);
    return new THREE.BufferAttribute(o, k);
  };
  for (const n of ['position', 'normal']) g.setAttribute(n, floats(n, 3));
  g.setAttribute('part', floats('color', 3));
  g.setIndex(mesh.geometry.index);
  return g.applyMatrix4(mesh.matrixWorld);
}

/** Vảy trắng loang đỏ, vàng kim hoặc loang mực tùy con; thân uốn theo nhịp bơi; nhìn xiên thì mờ vào mặt nước. */
function koiMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.35, transparent: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 beat, part; varying vec3 vFish, vPart, vFishW; varying float vKind;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        vFish = position; vPart = part; vKind = beat.y;
        float back = clamp(0.35 - position.z, 0.0, 1.0);
        transformed.x += sin(beat.x + position.z * 5.5) * back * back * 0.2 - beat.z * back * back * 0.35;
        // Vây ngực khua chậm.
        if (part.g > 0.5 && position.z > -0.1 && position.y < 0.02) transformed.y += sin(beat.x * 0.5) * abs(position.x) * 0.35;
        vFishW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFish, vPart, vFishW; varying float vKind;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `
        vec2 skin = vec2(vFish.x * 5.0 + vFish.y * 3.0, vFish.z * 5.5) + vKind * 13.7;
        float kind = mod(vKind, 3.0), spot = smoothstep(0.5, 0.56, vnoise(skin)), ink = smoothstep(0.66, 0.7, vnoise(skin * 1.7 + 31.0));
        vec3 white = vec3(0.95, 0.92, 0.86), red = vec3(0.86, 0.1, 0.03), gold = vec3(0.98, 0.6, 0.1);
        vec3 c = kind < 0.5 ? mix(white, red, spot) : kind < 1.5 ? mix(gold, white, smoothstep(0.0, -0.09, vFish.y)) : mix(mix(white, red, spot), vec3(0.03, 0.03, 0.05), ink);
        // Hàng vảy trên lưng, bụng nhạt dần.
        float scale = sin(vFish.z * 120.0) * sin((vFish.y + abs(vFish.x)) * 130.0);
        c *= 1.0 - 0.14 * smoothstep(0.1, 0.8, scale) * step(vPart.g, 0.5) * smoothstep(0.42, 0.3, vFish.z);
        c = mix(c, mix(c, white, 0.45) * (0.86 + 0.14 * sin(vFish.y * 190.0)), vPart.g);
        c = mix(c, vec3(0.015), vPart.b);
        float under = max(0.0, ${WATER_LEVEL.toFixed(3)} - vFishW.y);
        diffuseColor.rgb = mix(c, vec3(0.1, 0.36, 0.38), clamp(under * 0.9, 0.0, 0.55));
        float look = clamp(normalize(cameraPosition - vFishW).y, 0.0, 1.0);
        diffuseColor.a = smoothstep(0.04, 0.42, look) * mix(0.96, 0.72, vPart.g);`);
  };
  return mat;
}

/** Lá súng xẻ khía và hoa sen hồng quanh vũng: dấu hiệu nhìn từ bờ để biết có cá. */
function lilies(hf: Heightfield): THREE.Mesh {
  const rand = mulberry32(5150), parts: Parameters<typeof mergeColored>[0][number][] = [], put: { x: number; z: number; r: number }[] = [];
  const leaf = (r: number) => {
    const N = 26, pos = [0, 0.012, 0], idx: number[] = [], cut = 0.32;
    for (let ring = 1; ring <= 2; ring++) for (let i = 0; i <= N; i++) {
      const a = cut + (i / N) * (Math.PI * 2 - cut * 2), w = (r * ring) / 2;
      pos.push(Math.sin(a) * w, ring === 2 ? 0.03 + 0.014 * Math.sin(a * 5) : 0.008, Math.cos(a) * w);
    }
    for (let i = 1; i <= N; i++) idx.push(0, i, i + 1, i, i + N + 1, i + 1, i + 1, i + N + 1, i + N + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  /** Cánh sen lòng máng, chót nhọn. */
  const petal = (l: number, open: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, w = l * 0.27 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)), up = Math.sin(t * open) * l, out = (1 - Math.cos(t * open)) * l * 0.45 + t * l * 0.42;
      for (const s of [-1, 0, 1]) pos.push(s * w, up + Math.abs(s) * w * 0.4, out);
      if (i) for (const s of [0, 1]) { const n = i * 3 + s; idx.push(n - 3, n - 2, n, n, n - 2, n + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  for (let n = 0; n < 400 && put.length < 26; n++) {
    const a = rand() * Math.PI * 2, d = 2.6 + rand() * 4.2, r = 0.24 + rand() * 0.3, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d;
    // Mọc thành ba cụm để chừa khoảng nước trống nhìn cá.
    if (Math.cos(a * 3 + 0.6) < 0.25 || hf.heightAt(x, z) > WATER_LEVEL - 0.35 || put.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.95)) continue;
    put.push({ x, z, r });
    parts.push({ geo: leaf(r).rotateY(rand() * 6.28).translate(x, WATER_LEVEL + 0.02 + put.length * 0.0006, z), color: [0x3f7a3a, 0x4f8c42, 0x5e8a3c][put.length % 3], jitter: 0.25, seed: put.length });
    if (put.length % 4 !== 1) continue;
    const l = 0.2 + rand() * 0.06, [fx, fz] = [x + r * 0.5, z + r * 0.4];
    for (const [count, open, len, color] of [[8, 0.75, 1, 0xf3a6bd], [7, 1.05, 0.9, 0xf8c4d2], [5, 1.35, 0.72, 0xfde6ea]] as const)
      for (let k = 0; k < count; k++) parts.push({ geo: petal(l * len, open).rotateY((k / count) * Math.PI * 2 + open * 3).translate(fx, WATER_LEVEL + 0.05, fz), color, jitter: 0.08, seed: k });
    parts.push({ geo: new THREE.SphereGeometry(l * 0.16, 8, 6).scale(1, 0.7, 1).translate(fx, WATER_LEVEL + 0.1, fz), color: 0xf0c040, jitter: 0.2, seed: 3 });
  }
  const m = new THREE.Mesh(mergeColored(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
  m.name = 'lilies';
  m.receiveShadow = true;
  return m;
}
