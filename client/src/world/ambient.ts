import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import { pavilion } from './architecture';
import { mergeStatic } from './mergeStatic';
import { GLSL_NOISE, displace, globalUniforms, mergeColored } from './shared';

/**
 * Không khí tiên hiệp: đảo bay lơ lửng (thác nước, đình nhỏ), biển mây quanh đảo,
 * hạt bay quanh người chơi (cánh hoa, linh quang), khói hương ở đỉnh hương.
 */

/** Texture mây mềm vẽ bằng canvas (nhiều vòng tròn mờ chồng nhau). */
function cloudTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const px = S * (0.25 + rnd() * 0.5);
    const py = S * (0.35 + rnd() * 0.3);
    const r = S * (0.1 + rnd() * 0.16);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Chấm sáng tròn mềm cho hạt. */
function dotTexture(): THREE.CanvasTexture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(c);
}

interface Island {
  root: THREE.Group;
  baseY: number;
  phase: number;
}

export class Ambient {
  readonly group = new THREE.Group();
  private islands: Island[] = [];
  private fields: { points: THREE.Points; center: { value: THREE.Vector3 } }[] = [];
  private smoke: THREE.Points | null = null;
  private clouds: THREE.SpriteMaterial[] = [];

  constructor(incense: THREE.Vector3) {
    this.buildIslands();
    this.buildCloudSea();
    this.fields.push(this.particleField('petal', 700, 80, 18));
    this.fields.push(this.particleField('mote', 500, 70, 14));
    this.smoke = this.incenseSmoke(incense);
    this.group.name = 'ambient';
  }

  /** Mây tối theo giờ (0 đêm, 1 ngày), nếu không biển mây trắng loá giữa trời đêm. */
  setDaylight(day: number): void {
    for (const m of this.clouds) m.color.setRGB(0.12 + day * 0.88, 0.15 + day * 0.85, 0.24 + day * 0.76);
  }

  // ---------- Đảo bay ----------

  private buildIslands(): void {
    const rand = mulberry32(2024);
    const spots = [
      { a: 0.3, r: 330, y: 150, s: 1.6 },
      { a: 1.4, r: 420, y: 190, s: 2.2 },
      { a: 2.5, r: 360, y: 120, s: 1.2 },
      { a: 3.6, r: 450, y: 210, s: 2.6 },
      { a: 4.6, r: 300, y: 170, s: 1.4 },
      { a: 5.5, r: 400, y: 140, s: 1.8 },
    ];
    for (const sp of spots) {
      const g = new THREE.Group();
      const seed = Math.floor(rand() * 1000);
      // Khối đá lộn ngược (nón) + mặt cỏ phẳng phía trên
      const rock = displace(new THREE.ConeGeometry(14, 30, 12, 6), 2.4, seed, 0.12);
      rock.rotateX(Math.PI);
      rock.translate(0, -15, 0);
      const top = displace(new THREE.CylinderGeometry(14.5, 14, 2.5, 18, 1), 0.8, seed + 1, 0.2);
      const geo = mergeColored([
        { geo: rock, color: 0x7a6e60, jitter: 0.3 },
        { geo: top, color: 0x68926a, jitter: 0.2 },
      ]);
      // Rễ / đá con treo bên dưới
      const bits = [];
      for (let i = 0; i < 5; i++) {
        const b = displace(new THREE.DodecahedronGeometry(2 + rand() * 2.5, 0), 0.5, seed + i);
        b.translate((rand() - 0.5) * 14, -24 - rand() * 14, (rand() - 0.5) * 14);
        bits.push({ geo: b, color: 0x6b6052, jitter: 0.3 });
      }
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
      g.add(m, new THREE.Mesh(mergeColored(bits), m.material));
      // Đình nhỏ + vài cây trên đảo
      const pv = pavilion(4, rand() < 0.5 ? 1 : 2, rand() < 0.5 ? 0x274a52 : 0x5a2a2a);
      pv.position.set((rand() - 0.5) * 6, 1.2, (rand() - 0.5) * 6);
      pv.scale.setScalar(0.9);
      g.add(pv);
      for (let i = 0; i < 4; i++) {
        const tree = new THREE.Mesh(
          displace(new THREE.IcosahedronGeometry(2.2, 1), 0.4, seed + 9 + i),
          new THREE.MeshStandardMaterial({ color: rand() < 0.4 ? 0xe9aebf : 0x446f55, roughness: 0.8, flatShading: true }),
        );
        const a = rand() * Math.PI * 2;
        tree.position.set(Math.cos(a) * 10, 4, Math.sin(a) * 10);
        g.add(tree);
      }
      // Thác nước chảy từ mép đảo
      g.add(this.waterfall(new THREE.Vector3(13, 0.5, 0), 55));
      g.scale.setScalar(sp.s);
      const y = sp.y;
      g.position.set(Math.cos(sp.a) * sp.r, y, Math.sin(sp.a) * sp.r);
      g.rotation.y = rand() * Math.PI * 2;
      // Đảo xa: không đổ bóng (ngoài khung bóng), không cần
      mergeStatic(g);
      this.islands.push({ root: g, baseY: y, phase: rand() * 10 });
      this.group.add(g);
    }
  }

  private waterfall(at: THREE.Vector3, height: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(4, height, 1, 12);
    geo.translate(0, -height / 2, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: globalUniforms.uTime },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.x += sin(p.y * 0.2) * 0.4; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv;
        ${GLSL_NOISE}
        void main(){
          float n = vnoise(vec2(vUv.x * 6.0, vUv.y * 20.0 + uTime * 3.0));
          float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
          float a = (0.35 + n * 0.5) * edge * smoothstep(0.0, 0.25, vUv.y);
          gl_FragColor = vec4(mix(vec3(0.7, 0.85, 0.95), vec3(1.0), n), a);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(at);
    m.rotation.y = Math.PI / 2;
    return m;
  }

  /** Biển mây: sprite mây lớn lơ lửng quanh tầm đảo và chân núi xa. */
  private buildCloudSea(): void {
    const tex = cloudTexture();
    const rand = mulberry32(55);
    for (let i = 0; i < 70; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55 + rand() * 0.35, fog: false });
      this.clouds.push(mat);
      const s = new THREE.Sprite(mat);
      const a = rand() * Math.PI * 2;
      const r = 280 + rand() * 480;
      s.position.set(Math.cos(a) * r, 70 + rand() * 120, Math.sin(a) * r);
      const sc = 80 + rand() * 140;
      s.scale.set(sc, sc * 0.45, 1);
      s.renderOrder = 1;
      this.group.add(s);
    }
  }

  // ---------- Hạt quanh người chơi ----------

  /**
   * Trường hạt cuộn theo người chơi (giống cỏ): cánh hoa rơi xoay / linh quang trôi lên nhấp nháy.
   */
  private particleField(kind: 'petal' | 'mote', count: number, size: number, height: number) {
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const r = mulberry32(kind === 'petal' ? 3 : 4);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (r() - 0.5) * size;
      p[i * 3 + 1] = r() * height;
      p[i * 3 + 2] = (r() - 0.5) * size;
      seed[i] = r();
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const center = { value: new THREE.Vector3() };
    const petal = kind === 'petal';
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: petal ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uTime: globalUniforms.uTime, uCenter: center, uSize: { value: size }, uHeight: { value: height }, uTex: { value: dotTexture() }, uWind: globalUniforms.uWind },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime; uniform vec3 uCenter; uniform float uSize; uniform float uHeight; uniform vec3 uWind;
        varying float vSeed; varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime * (0.4 + aSeed * 0.5);
          ${petal ? 'p.y = mod(p.y - t * 1.6, uHeight); p.xz += uWind.xy * t * 2.5 + vec2(sin(t * 1.3 + aSeed * 30.0), cos(t * 1.1 + aSeed * 20.0)) * 1.2;' : 'p.y = mod(p.y + t * 0.6, uHeight); p.xz += vec2(sin(t + aSeed * 40.0), cos(t * 0.8 + aSeed * 17.0)) * 1.5;'}
          vec2 w = p.xz + uSize * floor((uCenter.xz - p.xz) / uSize + 0.5);
          vec3 world = vec3(w.x, uCenter.y - 4.0 + p.y, w.y);
          float d = length(w - uCenter.xz) / (uSize * 0.5);
          vA = (1.0 - smoothstep(0.6, 1.0, d)) * smoothstep(0.0, 2.0, p.y) * smoothstep(uHeight, uHeight - 3.0, p.y);
          ${petal ? '' : 'vA *= 0.5 + 0.5 * sin(uTime * 3.0 + aSeed * 60.0);'}
          vSeed = aSeed;
          vec4 mv = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(${petal ? '(0.07 + aSeed * 0.05)' : '(0.05 + aSeed * 0.06)'} * projectionMatrix[1][1] * 480.0 / -mv.z, 1.0, 24.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; varying float vSeed; varying float vA;
        void main(){
          vec2 uv = gl_PointCoord;
          ${
            petal
              ? `// Cánh hoa: elip xoay theo seed
                 vec2 q = uv - 0.5; float a = vSeed * 6.28; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
                 float e = 1.0 - smoothstep(0.18, 0.25, length(q * vec2(1.0, 2.2)));
                 vec3 c = mix(vec3(1.0, 0.72, 0.82), vec3(1.0, 0.9, 0.94), vSeed);
                 gl_FragColor = vec4(c, e * vA * 0.9);`
              : `float m = texture2D(uTex, uv).a;
                 vec3 c = mix(vec3(0.75, 1.0, 0.6), vec3(1.0, 0.9, 0.55), vSeed);
                 gl_FragColor = vec4(c * 1.6, m * vA);`
          }
          if (gl_FragColor.a < 0.01) discard;
        }`,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 3;
    this.group.add(points);
    return { points, center };
  }

  /** Khói hương: hạt bay lên, nở to, mờ dần, lượn theo gió. */
  private incenseSmoke(at: THREE.Vector3): THREE.Points {
    const n = 120;
    const geo = new THREE.BufferGeometry();
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = i / n;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: globalUniforms.uTime, uOrigin: { value: at }, uTex: { value: dotTexture() } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform vec3 uOrigin; varying float vLife;
        void main(){
          float life = fract(uTime * 0.12 + aSeed);
          vLife = life;
          vec3 p = uOrigin + vec3(sin(life * 6.0 + aSeed * 50.0) * life * 1.4 + life * 2.0, life * 9.0, cos(life * 5.0 + aSeed * 30.0) * life * 1.2);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.25 + life * 1.6) * projectionMatrix[1][1] * 480.0 / -mv.z, 1.0, 160.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; varying float vLife;
        void main(){
          float a = texture2D(uTex, gl_PointCoord).a * smoothstep(0.0, 0.1, vLife) * (1.0 - vLife) * 0.1;
          gl_FragColor = vec4(vec3(0.9, 0.9, 0.92), a);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    this.group.add(pts);
    return pts;
  }

  update(center: THREE.Vector3, time: number): void {
    for (const f of this.fields) f.center.value.copy(center);
    for (const isl of this.islands) {
      isl.root.position.y = isl.baseY + Math.sin(time * 0.25 + isl.phase) * 3;
      isl.root.rotation.y += 0.0004;
    }
  }

  setParticles(on: boolean): void {
    for (const f of this.fields) f.points.visible = on;
    if (this.smoke) this.smoke.visible = true;
  }
}
