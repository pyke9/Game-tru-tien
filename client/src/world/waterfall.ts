import * as THREE from 'three';
import { WATERFALLS, type WaterfallDef } from '../../../shared/data/waterfalls';
import { mulberry32 } from '../../../shared/rng';
import { GLSL_NOISE, globalUniforms } from './shared';

/**
 * Waterfall renderer (7.6): dải nước chảy uốn theo vách, texture dòng chảy tự sinh cuộn theo thời gian,
 * đĩa bọt ở chân và `Points` bụi nước. Một draw call cho mỗi thác (dải), một cho bọt, một cho sương.
 */

/** Texture dòng chảy: vệt sáng dọc xen kẽ, ghép kín theo chiều dọc. */
function flowTexture(): THREE.CanvasTexture {
  const W = 64;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  const d = img.data;
  const rnd = mulberry32(0x5ea);
  // Vệt dọc: mỗi cột có cường độ riêng, cộng thêm các sợi ngẫu nhiên.
  const cols = new Float32Array(W);
  for (let i = 0; i < W; i++) cols[i] = 0.55 + rnd() * 0.45;
  const strands = Array.from({ length: 26 }, () => ({ u: rnd() * W, w: 0.7 + rnd() * 2.2, a: 0.25 + rnd() * 0.5 }));
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let xx = 0; xx < W; xx++) {
      let lum = cols[xx] * (0.72 + 0.28 * Math.sin(v * Math.PI * 2 * 6 + xx * 0.4));
      for (const s of strands) {
        const dd = Math.abs(xx - s.u);
        if (dd < s.w) lum += s.a * (1 - dd / s.w);
      }
      // Bọt trắng cuộn xuống: đốm sáng ngẫu nhiên, ghép kín theo y.
      const foam = Math.sin((v * 9 + xx * 0.31) * Math.PI * 2);
      lum += Math.max(0, foam) * 0.18;
      const k = (y * W + xx) * 4;
      const val = Math.max(0, Math.min(255, 150 + lum * 105));
      d[k] = val * 0.86;
      d[k + 1] = val * 0.94;
      d[k + 2] = val;
      d[k + 3] = Math.max(0, Math.min(255, 120 + lum * 135));
    }
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Dải nước: lưới phẳng dọc theo đường từ đỉnh tới chân, uốn cong nhẹ theo hướng chảy. */
function ribbonGeometry(def: WaterfallDef): THREE.BufferGeometry {
  const segs = 18;
  const across = 3;
  const pos: number[] = [];
  const uv: number[] = [];
  const along: number[] = [];
  const idx: number[] = [];
  const dx = def.bottom.x - def.top.x;
  const dz = def.bottom.z - def.top.z;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;
  const halfW = def.width * 0.5;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    // Cong ra ngoài ở giữa dải cho giống nước đổ.
    const bulge = Math.sin(t * Math.PI) * 1.1;
    const cx = def.top.x + dx * t + nx * bulge;
    const cz = def.top.z + dz * t + nz * bulge;
    // Độ cao theo parabol rơi tự do: chậm ở đỉnh, nhanh ở chân.
    const y = def.top.y + (def.bottom.y - def.top.y) * (t * t * 0.7 + t * 0.3);
    for (let j = 0; j <= across; j++) {
      const s = j / across - 0.5;
      // Mép dải hẹp hơn ở đỉnh, xòe ở chân.
      const w = halfW * (0.75 + 0.35 * t);
      pos.push(cx + nx * s * 2 * w, y, cz + nz * s * 2 * w);
      uv.push(j / across, t * (len / 6));
      along.push(t);
    }
  }
  const row = across + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const VERT = /* glsl */ `
  attribute float along;
  varying float vAlong;
  varying vec2 vUv;
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vAlong = along;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uFlow;
  uniform float uTime;
  uniform vec3 uTint;
  varying vec2 vUv;
  varying float vAlong;
  varying vec3 vWorld;
  ${GLSL_NOISE}
  #include <fog_pars_fragment>
  void main() {
    // Cuộn texture xuống theo thời gian; hai lớp lệch pha cho dòng chảy không lặp.
    float a = texture2D(uFlow, vec2(vUv.x, vUv.y - uTime * 0.9)).a;
    float b = texture2D(uFlow, vec2(vUv.x * 1.7, vUv.y * 1.3 - uTime * 1.5)).a;
    // Texture chỉ nằm trong khoảng 0,7..1 nên kéo giãn ra, không thì cả dải thành một mảng trắng.
    float flow = smoothstep(0.74, 1.0, a) * 0.6 + smoothstep(0.74, 1.0, b) * 0.4;
    flow *= 0.55 + 0.6 * vnoise(vec2(vUv.x * 9.0, vUv.y * 2.2 - uTime * 2.6));
    // Bọt trắng ở chân thác. Dùng vAlong (0 đỉnh, 1 chân) vì vUv.y lặp nhiều vòng.
    float foot = smoothstep(0.86, 1.0, vAlong);
    flow += foot * (0.35 + 0.35 * vnoise(vWorld.xz * 2.0 + uTime * 1.4));
    vec3 col = mix(uTint * 0.55, vec3(1.0), clamp(flow, 0.0, 1.0));
    // Mép dải tơi ra thành sợi, không cắt thẳng.
    float side = min(vUv.x, 1.0 - vUv.x) + 0.12 * (vnoise(vec2(vUv.x * 5.0, vUv.y * 3.0 - uTime * 2.0)) - 0.5);
    float alpha = clamp(0.38 + flow * 0.5, 0.0, 0.9) * smoothstep(0.0, 0.16, side) * smoothstep(0.0, 0.05, vAlong);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

interface FallVisual {
  def: WaterfallDef;
  ribbon: THREE.Mesh;
  foam: THREE.Mesh;
  spray: THREE.Points;
  mist: THREE.Points;
  sprayBase: Float32Array;
  spraySeed: number;
}

const SPRAY_COUNT = 90;
const MIST_COUNT = 9;

export class WaterfallRenderer {
  readonly group = new THREE.Group();
  private falls: FallVisual[] = [];
  private flow: THREE.CanvasTexture;
  private ribbonMat: THREE.ShaderMaterial;
  private foamTex: THREE.CanvasTexture;

  constructor() {
    this.group.name = 'waterfalls';
    this.flow = flowTexture();
    this.ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uFlow: { value: this.flow },
          uTint: { value: new THREE.Color(0xbfe2ee) },
        },
      ]),
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    this.ribbonMat.uniforms.uFlow.value = this.flow;
    this.ribbonMat.uniforms.uTime = globalUniforms.uTime;
    this.foamTex = foamTexture();
    for (const def of WATERFALLS) this.falls.push(this.build(def));
  }

  private build(def: WaterfallDef): FallVisual {
    const ribbon = new THREE.Mesh(ribbonGeometry(def), this.ribbonMat);
    ribbon.renderOrder = 3;
    ribbon.name = `waterfall-${def.id}`;
    ribbon.userData.noReflect = false;
    this.group.add(ribbon);

    // Đĩa bọt ở chân thác.
    const foamGeo = new THREE.CircleGeometry(def.width * 0.9, 24).rotateX(-Math.PI / 2);
    const foam = new THREE.Mesh(
      foamGeo,
      new THREE.MeshBasicMaterial({ map: this.foamTex, color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    foam.position.set(def.bottom.x, def.bottom.y + 0.06, def.bottom.z);
    foam.renderOrder = 4;
    foam.userData.noReflect = true;
    this.group.add(foam);

    // Bụi nước: hạt bay lên quanh chân thác.
    const seed = hashString(def.id);
    const rnd = mulberry32(seed);
    const base = new Float32Array(SPRAY_COUNT * 3);
    const pos = new Float32Array(SPRAY_COUNT * 3);
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * def.width * 0.75;
      base[i * 3] = Math.cos(a) * r;
      base[i * 3 + 1] = rnd();
      base[i * 3 + 2] = Math.sin(a) * r;
      pos[i * 3] = def.bottom.x + base[i * 3];
      pos[i * 3 + 1] = def.bottom.y + base[i * 3 + 1] * 2.5;
      pos[i * 3 + 2] = def.bottom.z + base[i * 3 + 2];
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const spray = new THREE.Points(
      sprayGeo,
      new THREE.PointsMaterial({
        color: 0xe8f6ff,
        size: 0.34,
        map: this.foamTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    spray.frustumCulled = false;
    spray.renderOrder = 5;
    spray.userData.noReflect = true;
    this.group.add(spray);

    // Sương chân thác: ít đốm to, rất mờ, dạt chậm quanh chỗ nước đổ.
    const mistAt = Array.from({ length: MIST_COUNT }, (_, i) => {
      const a = (i / MIST_COUNT) * Math.PI * 2 + rnd();
      return new THREE.Vector3(Math.cos(a) * def.width * (0.3 + rnd() * 0.6), 0.5 + rnd() * 1.5, Math.sin(a) * def.width * (0.3 + rnd() * 0.6));
    });
    const mistMat = new THREE.PointsMaterial({ color: 0xe6f1f6, size: def.width * 0.95, map: this.foamTex, transparent: true, opacity: 0.12, depthWrite: false });
    // Lại gần thì sương tan, nếu không vài đốm to phủ trắng cả màn hình.
    mistMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <fog_vertex>', '#include <fog_vertex>\n  vNear = smoothstep(16.0, 42.0, -mvPosition.z);');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vNear;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= vNear;\n  #include <opaque_fragment>');
    };
    mistMat.customProgramCacheKey = () => 'fall-mist';
    const mist = new THREE.Points(new THREE.BufferGeometry().setFromPoints(mistAt), mistMat);
    mist.position.set(def.bottom.x, def.bottom.y, def.bottom.z);
    mist.renderOrder = 5;
    mist.userData.noReflect = true;
    this.group.add(mist);

    return { def, ribbon, foam, spray, mist, sprayBase: base, spraySeed: seed };
  }

  update(time: number): void {
    for (const f of this.falls) {
      // Bụi nước dâng lên rồi tắt dần, lặp theo chu kỳ riêng từng hạt.
      const attr = f.spray.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < SPRAY_COUNT; i++) {
        const k = i * 3;
        const ph = (time * 0.55 + (f.sprayBase[k + 1] + i * 0.017)) % 1;
        arr[k] = f.def.bottom.x + f.sprayBase[k] * (1 + ph * 0.5);
        arr[k + 1] = f.def.bottom.y + ph * 2.6;
        arr[k + 2] = f.def.bottom.z + f.sprayBase[k + 2] * (1 + ph * 0.5);
      }
      attr.needsUpdate = true;
      f.mist.rotation.y = time * 0.06 + f.spraySeed;
      f.mist.position.y = f.def.bottom.y + Math.sin(time * 0.4 + f.spraySeed) * 0.25;
      // Bọt phập phồng nhẹ.
      const s = 1 + Math.sin(time * 2.1 + f.spraySeed) * 0.06;
      f.foam.scale.set(s, 1, s);
    }
  }

  setQuality(q: 'high' | 'low'): void {
    for (const f of this.falls) {
      f.spray.visible = f.mist.visible = q === 'high';
      (f.foam.material as THREE.MeshBasicMaterial).opacity = q === 'high' ? 0.45 : 0.4;
    }
  }

  dispose(): void {
    for (const f of this.falls) {
      f.ribbon.geometry.dispose();
      f.foam.geometry.dispose();
      (f.foam.material as THREE.Material).dispose();
      f.mist.geometry.dispose();
      (f.mist.material as THREE.Material).dispose();
      f.spray.geometry.dispose();
      (f.spray.material as THREE.Material).dispose();
    }
    this.ribbonMat.dispose();
    this.flow.dispose();
    this.foamTex.dispose();
  }
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = (h ^ s.charCodeAt(i)) * 16777619;
  return h >>> 0;
}

/** Texture bọt: vòng tròn mờ trắng, dùng cho đĩa bọt và hạt bụi nước. */
function foamTexture(): THREE.CanvasTexture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
