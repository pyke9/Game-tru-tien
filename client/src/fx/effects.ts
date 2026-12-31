import * as THREE from 'three';
import { getSkill, type SkillFx } from '../../../shared/data/skills';

/**
 * Hiệu ứng kỹ năng (vẽ bằng code, không asset ngoài), tự hủy sau thời gian sống.
 * - Hệ hạt dùng chung (THREE.Points, cộng sáng và khói tối), cập nhật trên CPU.
 * - Mỗi môn phái có bộ hiệu ứng riêng: kiếm khí / phi kiếm / mưa kiếm (Lăng Tiêu), chuông vàng / ấn chưởng (Huyền Nham),
 *   bùa giấy / trận pháp / sét (Thiên Cơ), sóng âm / sen nước (Bích Thủy), u hồn / trận hút hồn (U Minh), song nhận / khói ảnh (Huyết Ảnh).
 * Vị trí truyền vào là hàm để hiệu ứng bám theo đơn vị đang di chuyển.
 */

type PosFn = () => THREE.Vector3;

interface Effect {
  obj: THREE.Object3D;
  age: number;
  life: number;
  delay: number;
  tick(t: number, dt: number): void;
  onEnd?: () => void;
  group: Group | null;
  fade: Fade;
  /** Độ đục do `tick` đặt và giá trị đã nhân lần cuối, để nhân lại mỗi khung mà không cộng dồn. */
  mats?: { get(): number; set(v: number): void; base: number; written: number }[];
}

/** `left < 0`: chưa dừng. */
interface Fade {
  left: number;
  dur: number;
}

/** Mọi thứ một lớp hiệu ứng sinh ra, kể cả phần hẹn giờ và phần nổ ở cuối đường bay. */
interface Group {
  fade: Fade;
  alpha: number;
  particles: number;
}

const running = (): Fade => ({ left: -1, dur: 0 });
const stopping = (f: Fade): boolean => f.left >= 0;
function beginStop(f: Fade, sec: number): void {
  if (stopping(f)) return;
  f.dur = Math.max(0, sec);
  f.left = f.dur;
}
const level = (f: Fade): number => (!stopping(f) ? 1 : f.dur > 0 ? f.left / f.dur : 0);

/** Handle hủy một hiệu ứng đang chạy; tương thích cấu trúc với `skillFx/types.ts`. */
export interface EffectHandle {
  stop(fade?: number): void;
}

export const additive = (color: THREE.ColorRepresentation, opacity = 0.9, map?: THREE.Texture) =>
  new THREE.MeshBasicMaterial({ color, map: map ?? null, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

// ======================= Texture canvas (cache) =======================

const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

/** Vệt kiếm khí hình trăng khuyết: đầu sáng, đuôi mờ dần. */
export const crescentTex = () =>
  canvasTex('crescent', 256, 256, (x) => {
    for (let i = 0; i < 60; i++) {
      const t = i / 59;
      x.strokeStyle = `rgba(255,255,255,${0.04 + t * t * 0.5})`;
      x.lineWidth = 2 + t * 26;
      x.beginPath();
      x.arc(128, 128, 100 - t * 6, Math.PI * (0.15 + t * 0.7), Math.PI * (0.18 + t * 0.7));
      x.stroke();
    }
    x.strokeStyle = 'rgba(255,255,255,0.95)';
    x.lineWidth = 4;
    x.beginPath();
    x.arc(128, 128, 104, Math.PI * 0.6, Math.PI * 0.9);
    x.stroke();
  });

/** Pháp trận tròn: vòng đồng tâm + ký hiệu theo từng môn phái. */
type RuneKind = 'sword' | 'lotus' | 'trigram' | 'water' | 'ghost' | 'blood';
const runeTex = (kind: RuneKind) =>
  canvasTex(`rune-${kind}`, 512, 512, (x) => {
    const C = 256;
    x.translate(C, C);
    x.strokeStyle = 'rgba(255,255,255,0.95)';
    x.fillStyle = 'rgba(255,255,255,0.95)';
    const ring = (r: number, w: number) => {
      x.lineWidth = w;
      x.beginPath();
      x.arc(0, 0, r, 0, Math.PI * 2);
      x.stroke();
    };
    ring(246, 6);
    ring(228, 2);
    ring(150, 4);
    ring(60, 3);
    // Vành ngoài: ký tự giả (nét ngắn) xếp quanh vòng
    let seed = kind.length * 977;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 36; i++) {
      x.save();
      x.rotate((i / 36) * Math.PI * 2);
      x.translate(0, -237);
      x.lineWidth = 2.5;
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.moveTo((rnd() - 0.5) * 12, (rnd() - 0.5) * 10);
        x.lineTo((rnd() - 0.5) * 12, (rnd() - 0.5) * 10);
        x.stroke();
      }
      x.restore();
    }
    const n = kind === 'trigram' ? 8 : kind === 'lotus' ? 12 : kind === 'sword' ? 16 : 10;
    for (let i = 0; i < n; i++) {
      x.save();
      x.rotate((i / n) * Math.PI * 2);
      switch (kind) {
        case 'sword':
          x.beginPath();
          x.moveTo(0, -215);
          x.lineTo(7, -170);
          x.lineTo(0, -75);
          x.lineTo(-7, -170);
          x.closePath();
          x.fill();
          x.fillRect(-14, -172, 28, 5);
          break;
        case 'lotus':
          x.lineWidth = 4;
          x.beginPath();
          x.moveTo(0, -65);
          x.quadraticCurveTo(48, -140, 0, -215);
          x.quadraticCurveTo(-48, -140, 0, -65);
          x.stroke();
          break;
        case 'trigram':
          // Ba vạch liền / đứt theo mã nhị phân của i
          for (let b = 0; b < 3; b++) {
            const y = -200 + b * 22;
            if ((i >> b) & 1) x.fillRect(-36, y, 72, 10);
            else {
              x.fillRect(-36, y, 30, 10);
              x.fillRect(6, y, 30, 10);
            }
          }
          x.lineWidth = 3;
          x.beginPath();
          x.moveTo(0, -150);
          x.lineTo(0, -62);
          x.stroke();
          break;
        case 'water':
          x.lineWidth = 4;
          x.beginPath();
          for (let k = 0; k <= 20; k++) {
            const a = (k / 20) * ((Math.PI * 2) / n);
            const r = 190 + Math.sin(k * 0.9) * 14;
            x.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
          }
          x.stroke();
          x.beginPath();
          x.arc(0, -110, 16, 0, Math.PI * 2);
          x.stroke();
          break;
        case 'ghost':
        case 'blood':
          x.beginPath();
          x.moveTo(-14, -150);
          x.lineTo(0, kind === 'ghost' ? -222 : -205);
          x.lineTo(14, -150);
          x.closePath();
          x.fill();
          x.lineWidth = 2;
          x.beginPath();
          x.moveTo(0, -150);
          x.bezierCurveTo(30, -120, -30, -90, 0, -62);
          x.stroke();
          break;
      }
      x.restore();
    }
    // Tâm: ngôi sao nhiều cánh
    x.lineWidth = 3;
    x.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = i % 2 ? 22 : 52;
      x.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
    }
    x.stroke();
  });

/** Bùa giấy vàng có ký hiệu đỏ. */
const talismanTex = () =>
  canvasTex('talisman', 64, 160, (x) => {
    x.fillStyle = '#f2d36b';
    x.fillRect(0, 0, 64, 160);
    x.strokeStyle = '#b3261e';
    x.lineWidth = 3;
    x.strokeRect(4, 4, 56, 152);
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(32, 16);
    for (let i = 0; i < 10; i++) x.lineTo(32 + (i % 2 ? 14 : -14), 26 + i * 12);
    x.stroke();
    x.beginPath();
    x.arc(32, 140, 8, 0, Math.PI * 2);
    x.stroke();
  });

/** Chấm sáng mềm (lửa, hồn ma, lóe sáng). */
export const glowTex = () =>
  canvasTex('glow', 64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  });

/** Cột sáng: đậm ở chân, mờ dần lên trên. */
export const beamTex = () =>
  canvasTex('beam', 8, 128, (x) => {
    const g = x.createLinearGradient(0, 128, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 8, 128);
  });

// ======================= Hệ hạt =======================

interface EmitOpts {
  at: THREE.Vector3;
  count: number;
  color: THREE.ColorRepresentation;
  speed?: number;
  /** Hướng phun chính (mặc định tỏa đều). */
  dir?: THREE.Vector3;
  spread?: number;
  up?: number;
  gravity?: number;
  drag?: number;
  size?: [number, number];
  life?: [number, number];
  /** Bán kính vùng sinh hạt. */
  area?: number;
}

/** Bể hạt dùng chung: mỗi hạt có vận tốc, trọng lực, lực cản, cỡ, màu, tuổi; vẽ một lần cho cả bể. */
class ParticlePool {
  readonly points: THREE.Points;
  private n = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private meta: Float32Array; // age, life, gravity, drag, size0
  private owner: (Group | null)[] = [];
  private geo = new THREE.BufferGeometry();

  constructor(
    private max: number,
    blending: THREE.Blending,
  ) {
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.meta = new Float32Array(max * 5);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const dark = blending === THREE.NormalBlending;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTex() } },
      vertexShader: `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * projectionMatrix[1][1] * 480.0 / -mv.z, 1.0, 256.0);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vColor * ${dark ? '1.0' : '1.6'}, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  get count(): number {
    return this.n;
  }

  /** Cắt bể về số hạt yêu cầu; dùng khi đổi quality, không cấp phát lại buffer GPU. */
  trim(count: number): void {
    this.n = Math.max(0, Math.min(this.n, Math.floor(count)));
    this.geo.setDrawRange(0, this.n);
  }

  clear(): void {
    this.n = 0;
    this.geo.setDrawRange(0, 0);
  }

  /** Hạt của một lớp vừa bị dừng tan hết trong `sec` giây. */
  hurry(g: Group, sec: number): void {
    for (let i = 0; i < this.n; i++) if (this.owner[i] === g) this.meta[i * 5 + 1] = Math.min(this.meta[i * 5 + 1], this.meta[i * 5] + Math.max(1e-3, sec));
  }

  emit(o: EmitOpts, owner: Group | null = null): void {
    const c = new THREE.Color(o.color);
    const speed = o.speed ?? 3;
    const spread = o.spread ?? 1;
    const [s0, s1] = o.size ?? [0.15, 0.3];
    const [l0, l1] = o.life ?? [0.4, 0.8];
    for (let k = 0; k < o.count; k++) {
      if (this.n >= this.max) return;
      const i = this.n++;
      this.owner[i] = owner;
      const area = o.area ?? 0;
      const ar = Math.sqrt(Math.random()) * area;
      const aa = Math.random() * Math.PI * 2;
      this.pos[i * 3] = o.at.x + Math.cos(aa) * ar;
      this.pos[i * 3 + 1] = o.at.y;
      this.pos[i * 3 + 2] = o.at.z + Math.sin(aa) * ar;
      // Hướng ngẫu nhiên, nghiêng về `dir` theo độ tỏa `spread`
      const r = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      const v = o.dir ? o.dir.clone().normalize().lerp(r, spread).normalize() : r;
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = v.x * sp;
      this.vel[i * 3 + 1] = v.y * sp + (o.up ?? 0);
      this.vel[i * 3 + 2] = v.z * sp;
      const tint = 0.8 + Math.random() * 0.4;
      this.col[i * 3] = c.r * tint;
      this.col[i * 3 + 1] = c.g * tint;
      this.col[i * 3 + 2] = c.b * tint;
      const m = i * 5;
      this.meta[m] = 0;
      this.meta[m + 1] = l0 + Math.random() * (l1 - l0);
      this.meta[m + 2] = o.gravity ?? 0;
      this.meta[m + 3] = o.drag ?? 1.5;
      this.meta[m + 4] = s0 + Math.random() * (s1 - s0);
      this.size[i] = this.meta[m + 4];
      this.alpha[i] = 1;
    }
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.n) {
      const m = i * 5;
      this.meta[m] += dt;
      const t = this.meta[m] / this.meta[m + 1];
      if (t >= 1) {
        this.kill(i);
        continue;
      }
      const drag = Math.exp(-this.meta[m + 3] * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - this.meta[m + 2] * dt;
      this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      this.size[i] = this.meta[m + 4] * (1 - t * 0.5);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) (this.geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Xóa hạt i bằng cách chép hạt cuối vào chỗ của nó. */
  private kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    for (let k = 0; k < 3; k++) {
      this.pos[i * 3 + k] = this.pos[j * 3 + k];
      this.col[i * 3 + k] = this.col[j * 3 + k];
      this.vel[i * 3 + k] = this.vel[j * 3 + k];
    }
    for (let k = 0; k < 5; k++) this.meta[i * 5 + k] = this.meta[j * 5 + k];
    this.size[i] = this.size[j];
    this.alpha[i] = this.alpha[j];
    this.owner[i] = this.owner[j];
  }
}

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class FxManager {
  private list: Effect[] = [];
  private glow: ParticlePool;
  private smoke: ParticlePool;
  /** Tắt bớt hạt khi đồ họa thấp. */
  particleScale = 1;
  /** Giảm chớp: điểm lóe mờ đi, sét không nhấp nháy. */
  soft = false;
  private group: Group | null = null;
  /** Vật thể sinh ra trong lúc cập nhật, cần chạy khung đầu ngay để không lóe lên ở trạng thái gốc. */
  private fresh: Effect[] | null = null;

  constructor(private scene: THREE.Scene) {
    // Tổng sức chứa khớp FX_BUDGET.high.total = 6000.
    this.glow = new ParticlePool(4800, THREE.AdditiveBlending);
    this.smoke = new ParticlePool(1200, THREE.NormalBlending);
    scene.add(this.glow.points, this.smoke.points);
  }

  /** Hệ số độ sáng của các điểm lóe. */
  get flare(): number {
    return this.soft ? 0.35 : 1;
  }

  /** Hệ số số hạt của lớp đang dựng. */
  get density(): number {
    return this.group?.particles ?? this.particleScale;
  }

  /**
   * Dựng một lớp: mọi thứ `build` tạo ra, ngay hoặc về sau, thuộc cùng một nhóm. Dừng nhóm thì cả vật thể, phần hẹn giờ
   * và hạt của nó đều tan; lớp khác không bị ảnh hưởng. `alpha` làm mờ cả vật thể, `particles` nhân số hạt.
   */
  layer(opts: { alpha: number; particles: number }, build: () => void): EffectHandle {
    const g: Group = { fade: running(), ...opts };
    this.within(g, build);
    return {
      stop: (fade = 0) => {
        if (stopping(g.fade)) return;
        beginStop(g.fade, fade);
        this.glow.hurry(g, fade);
        this.smoke.hurry(g, fade);
      },
    };
  }

  private within(g: Group | null, run: () => void): void {
    const prev = this.group;
    this.group = g;
    try {
      run();
    } finally {
      this.group = prev;
    }
  }

  add(obj: THREE.Object3D, life: number, tick: Effect['tick'], onEnd?: () => void, delay = 0): EffectHandle {
    const group = this.group;
    // Lớp đang tắt không sinh thêm gì.
    if (group && stopping(group.fade)) {
      dispose(obj);
      return { stop: () => undefined };
    }
    obj.visible = delay <= 0;
    this.scene.add(obj);
    const effect: Effect = { obj, age: -delay, life, delay, tick, onEnd, group, fade: running() };
    this.list.push(effect);
    this.fresh?.push(effect);
    return {
      stop: (fade = 0) => beginStop(effect.fade, fade),
    };
  }

  update(dt: number): void {
    const fades = new Set<Fade>();
    const fresh: Effect[] = (this.fresh = []);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      for (const f of [e.fade, e.group?.fade]) {
        if (!f || !stopping(f) || fades.has(f)) continue;
        fades.add(f);
        f.left = Math.max(0, f.left - dt);
      }
      const shown = level(e.fade) * (e.group ? level(e.group.fade) : 1);
      e.age += dt;
      // Phần hẹn giờ chưa hiện mà lớp đã dừng thì bỏ luôn.
      if (e.age < 0 && shown === 1) continue;
      if (e.age < 0 || shown <= 0) {
        this.drop(i);
        continue;
      }
      e.obj.visible = true;
      const t = Math.min(1, e.age / e.life);
      this.within(e.group, () => e.tick(t, dt));
      dim(e, shown * (e.group?.alpha ?? 1));
      if (t >= 1) {
        this.drop(i);
        // Chỉ nổ ở cuối khi chạy hết đường; bị dừng giữa chừng thì không.
        if (e.onEnd && shown === 1) this.within(e.group, e.onEnd);
      }
    }
    for (const e of fresh) {
      if (e.age < 0) continue;
      this.within(e.group, () => e.tick(0, 0));
      dim(e, e.group?.alpha ?? 1);
    }
    this.fresh = null;
    this.glow.update(dt);
    this.smoke.update(dt);
  }

  private drop(i: number): void {
    const [e] = this.list.splice(i, 1);
    this.scene.remove(e.obj);
    dispose(e.obj);
  }

  get count(): number {
    return this.list.length;
  }

  get particles(): number {
    return this.glow.count + this.smoke.count;
  }

  /** Đèn động do skill FX sở hữu. Builder hiện chưa tạo light nên giá trị đo thực là 0. */
  get dynamicLights(): number {
    return 0;
  }

  /** Dọn mọi effect/hạt đang sống, dùng khi reset Showroom/Benchmark. */
  clear(): void {
    while (this.list.length) this.drop(this.list.length - 1);
    this.glow.clear();
    this.smoke.clear();
  }

  /** Áp quality ngay cho emission mới và cắt hạt sống về ngân sách trong tối đa một frame. */
  setQuality(q: 'high' | 'low'): void {
    this.particleScale = q === 'high' ? 1 : 0.45;
    const cap = q === 'high' ? 6000 : 2500;
    const excess = this.particles - cap;
    if (excess <= 0) return;
    // Cắt smoke trước, rồi glow; `ParticlePool.trim` giữ các hạt đầu đang sống.
    const smokeCut = Math.min(excess, this.smoke.count);
    this.smoke.trim(this.smoke.count - smokeCut);
    const left = excess - smokeCut;
    if (left > 0) this.glow.trim(this.glow.count - left);
  }

  sparks(o: EmitOpts): void {
    if (this.group && stopping(this.group.fade)) return;
    this.glow.emit({ ...o, count: Math.max(1, Math.round(o.count * this.density)) }, this.group);
  }

  puff(o: EmitOpts): void {
    if (this.group && stopping(this.group.fade)) return;
    this.smoke.emit({ ...o, count: Math.max(1, Math.round(o.count * this.density)) }, this.group);
  }

  // ======================= Điều phối theo kỹ năng / môn phái =======================

  /**
   * Hiệu ứng của một kỹ năng người chơi: chọn bộ hiệu ứng theo môn phái, rơi về hiệu ứng chung nếu không có.
   */
  playSkill(skillId: string, sectId: string, kind: SkillFx, color: number, from: PosFn, to: PosFn | null, yaw: number, radius = 3, onImpact?: () => void): void {
    const skill = getSkill(skillId);
    const tgt = to ?? from;
    const center = skill?.target === 'enemy_area' || skill?.target === 'ally' ? tgt : from;
    const tint = (base: number) => skill?.daoId ? color : base;
    switch (sectId) {
      case 'lang_tieu':
        if (kind === 'slash') {
          const n = skillId === 'lt_luu_van' ? 3 : 1;
          for (let i = 0; i < n; i++) this.swordQi(from, yaw, 0x9cc8ff, 1.1 + i * 0.15, (i % 2 ? -1 : 1) * (0.5 + i * 0.2), i * 0.11);
          return;
        }
        if (kind === 'bolt') return this.flyingSword(from, tgt, 0x8fc4ff, onImpact);
        if (kind === 'ring') return this.swordRing(center, radius, tint(0x9cc8ff));
        if (kind === 'heavy_slash') return this.swordRain(tgt, tint(0xa8d4ff), 2.2);
        if (kind === 'dash') return this.dashTrail(from, yaw, 0xbfe0ff, false);
        break;
      case 'huyen_nham':
        if (kind === 'slash') return this.staffStrike(from, yaw, 0xffc85a, 1);
        if (kind === 'heavy_slash') {
          this.staffStrike(from, yaw, 0xffc85a, 1.5);
          return this.palmStamp(tgt, 0xffc04a, 2.2);
        }
        if (kind === 'ring') {
          this.bell(center, tint(0xffd070), 0.9);
          return this.shockwave(center, radius, tint(0xffc85a));
        }
        if (kind === 'shield') {
          this.bell(center, tint(0xffd070), 1.6);
          return this.runeCircle(center, 2.2, tint(0xffc85a), 'lotus', 1.6);
        }
        if (kind === 'buff') {
          this.pillar(from, 0xffc85a);
          return this.runeCircle(from, 1.8, 0xffc85a, 'lotus', 1.2);
        }
        if (kind === 'stun') {
          this.palmStamp(tgt, 0xffc04a, 1.3);
          return this.stars(tgt);
        }
        break;
      case 'thien_co':
        if (kind === 'heal') return this.runeCircle(center, radius, color, 'trigram', 1.4);
        if (kind === 'shield') return this.shield(tgt, color);
        if (kind === 'bolt') return this.talisman(from, tgt, skillId === 'tc_hoa_phu', onImpact);
        if (kind === 'ring') {
          this.runeCircle(tgt, radius, tint(0xb08aff), 'trigram', 1.4);
          if (skillId === 'tc_pha_tran' || skillId === 'ngu_hanh_8') for (let i = 0; i < 3; i++) this.lightning(tgt, 0xd8c8ff, radius * 0.6, 0.15 + i * 0.18);
          else this.talismanCircle(tgt, radius, 0.1);
          return;
        }
        if (kind === 'dash') {
          this.talismanCircle(from, 1.2, 0);
          return this.dashTrail(from, yaw, 0xd8c8ff, true);
        }
        break;
      case 'bich_thuy':
        if (kind === 'bolt') return this.soundWave(from, tgt, skillId === 'bt_thanh_am' ? 0x9ff8ea : 0x6fe0d2, skillId === 'bt_thanh_am', onImpact);
        if (kind === 'heal') return this.healLotus(tgt, skill?.radius ?? 1.4, tint(0x7dffd8));
        if (kind === 'shield') return this.waterMirror(center);
        break;
      case 'u_minh':
        if (kind === 'buff' && skill?.effects.some(e => e.type === 'summon')) return this.runeCircle(from, 2.5, tint(0x9be36a), 'ghost', 1.4);
        if (kind === 'bolt') return this.ghostWisp(from, tgt, 0x9be36a, false, onImpact);
        if (kind === 'stun') return this.curse(tgt);
        if (kind === 'ring') return this.soulCircle(center, radius);
        if (kind === 'dash') return this.dashTrail(from, yaw, 0x6fbf5a, true);
        break;
      case 'huyet_anh':
        if (kind === 'ring') {
          this.xSlash(center, yaw, color, 1.5);
          return this.runeCircle(center, radius, color, 'blood', 1.1);
        }
        if (kind === 'slash') return this.xSlash(from, yaw, 0xff3a4a, skillId === 'ha_song_nhan' ? 1.25 : 1);
        if (kind === 'heavy_slash') {
          this.xSlash(tgt, yaw, tint(0xff2a3a), 1.5);
          return this.sparks({ at: tgt().clone().setY(tgt().y + 1.1), count: 40, color: 0xc0101e, speed: 5, gravity: 9, life: [0.4, 0.8], size: [0.1, 0.2] });
        }
        if (kind === 'dash') return this.dashTrail(from, yaw, 0xff3a4a, true);
        if (kind === 'buff') return this.smokeBurst(from);
        break;
    }
    this.play(kind, color, from, to, yaw, radius, onImpact);
  }

  /** Hiệu ứng chung theo loại (quái, kỹ năng chưa có bộ riêng). */
  play(kind: SkillFx, color: number, from: PosFn, to: PosFn | null, yaw: number, radius = 3, onImpact?: () => void): void {
    switch (kind) {
      case 'slash':
        return this.slash(from, yaw, color, 1);
      case 'heavy_slash':
        this.slash(from, yaw, color, 1.6);
        return this.ring(to ?? from, 2.5, color, 0.4);
      case 'bolt':
        return this.bolt(from, to ?? from, color, onImpact);
      case 'ring':
        return this.ring(to ?? from, radius, color, 0.55);
      case 'heal':
        return this.heal(to ?? from);
      case 'shield':
        return this.shield(from, color);
      case 'buff':
        return this.buff(from, color);
      case 'dash':
        this.ring(from, 1.5, color, 0.3);
        return this.buff(from, color);
      case 'stun':
        this.bolt(from, to ?? from, color);
        return this.stars(to ?? from);
    }
  }

  /** Vòng pháp trận dưới chân khi vận công (theo màu môn phái). */
  castCircle(at: PosFn, sectId: string, duration: number): void {
    const kind: RuneKind = ({ lang_tieu: 'sword', huyen_nham: 'lotus', thien_co: 'trigram', bich_thuy: 'water', u_minh: 'ghost', huyet_anh: 'blood' } as Record<string, RuneKind>)[sectId] ?? 'trigram';
    const color = ({ lang_tieu: 0x9cc8ff, huyen_nham: 0xffc85a, thien_co: 0xb08aff, bich_thuy: 0x6fe0d2, u_minh: 0x9be36a, huyet_anh: 0xff3a4a } as Record<string, number>)[sectId] ?? 0xffffff;
    this.runeCircle(at, 1.6, color, kind, Math.max(0.4, duration), true);
  }

  /** Hạt gom về tâm khi vận công; trả handle để interrupt fade chính xác. */
  chargeGather(at: PosFn, color: number, life = 0.8): EffectHandle {
    const g = new THREE.Group();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(1.6);
    g.add(halo);
    return this.add(g, Math.max(0.12, life), (t) => {
      const p = at();
      g.position.set(p.x, p.y + 1.1, p.z);
      g.rotation.y = t * Math.PI * 4;
      halo.scale.setScalar(1.6 - t * 0.9);
      halo.material.opacity = 0.8 * (1 - t * 0.35);
      if (Math.floor(t * 30) % 3 === 0) this.sparks({ at: g.position, count: 2, color, speed: 0.6, area: 1.1, life: [0.2, 0.45] });
    });
  }

  /** Vận công bị ngắt: co nhanh rồi tan. */
  fizzle(at: PosFn, color: number): EffectHandle {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
    return this.add(s, 0.2, (t) => {
      const p = at();
      s.position.set(p.x, p.y + 1.1, p.z);
      s.scale.setScalar(1.2 * (1 - t));
      s.material.opacity = 0.65 * (1 - t);
    });
  }

  critFlare(at: PosFn, color: number): EffectHandle {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    return this.add(s, 0.28, (t) => {
      const p = at();
      s.position.set(p.x, p.y + 1.25, p.z);
      s.scale.setScalar(0.8 + t * 3.2);
      s.material.opacity = (1 - t) * this.flare;
    });
  }

  shieldShatter(at: PosFn, color: number): EffectHandle {
    const g = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.12), additive(color, 0.8));
      const a = (i / 10) * Math.PI * 2;
      shard.userData.dir = new THREE.Vector3(Math.cos(a), 0.4 + (i % 3) * 0.15, Math.sin(a));
      g.add(shard);
    }
    return this.add(g, 0.45, (t) => {
      const p = at();
      g.position.set(p.x, p.y + 1, p.z);
      for (const shard of g.children) {
        const d = shard.userData.dir as THREE.Vector3;
        shard.position.copy(d).multiplyScalar(t * 1.8);
        shard.rotation.x = shard.rotation.y = t * 8;
      }
      for (const shard of g.children) ((shard as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    });
  }

  missStreak(at: PosFn, yaw = 0): EffectHandle {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.08), additive(0xdce8ff, 0.65));
    m.rotation.y = yaw;
    return this.add(m, 0.22, (t) => {
      const p = at();
      m.position.set(p.x + Math.sin(yaw) * t, p.y + 1.2, p.z + Math.cos(yaw) * t);
      m.scale.x = 0.5 + t;
      (m.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - t);
    });
  }

  immuneRing(at: PosFn): EffectHandle {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 32), additive(0xf5f7ff, 0.8));
    m.rotation.x = -Math.PI / 2;
    return this.add(m, 0.35, (t) => {
      const p = at();
      m.position.set(p.x, p.y + 0.9 + t * 0.7, p.z);
      m.scale.setScalar(0.7 + t * 0.8);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
    });
  }

  // ======================= Hiệu ứng chung (giữ từ bản trước) =======================

  /** Nhát chém hình vòng cung trước mặt. */
  slash(at: PosFn, yaw: number, color: number, size: number): void {
    this.swordQi(at, yaw, color, size, 0.3, 0);
  }

  /** Cầu năng lượng bay tới mục tiêu. */
  bolt(from: PosFn, to: PosFn, color: number, onImpact?: () => void): void {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), additive(0xffffff, 1));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(1.3);
    const g = new THREE.Group();
    g.add(core, halo);
    this.projectile(g, from, to, 35, 0.6, (p) => this.sparks({ at: p, count: 2, color, speed: 0.6, life: [0.2, 0.4] }), () => {
      this.burst(to, color);
      onImpact?.();
    });
  }

  /** Lóe sáng + tia lửa ở điểm trúng. */
  burst(at: PosFn, color: number): void {
    const p = at().clone().setY(at().y + 1.2);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(p);
    this.add(s, 0.25, (t) => {
      s.scale.setScalar(1 + t * 2.5);
      s.material.opacity = (1 - t) * this.flare;
    });
    this.sparks({ at: p, count: 18, color, speed: 6, drag: 4, life: [0.2, 0.5], size: [0.08, 0.16] });
  }

  /** Vòng sóng lan trên mặt đất (kỹ năng diện rộng). */
  ring(at: PosFn, radius: number, color: number, life: number): void {
    const p = at();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), additive(color));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), additive(color, 0.25));
    for (const m of [ring, disc]) m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(ring, disc);
    g.position.set(p.x, p.y + 0.15, p.z);
    this.add(g, life, (t) => {
      g.scale.setScalar(radius * (0.3 + 0.7 * Math.sqrt(t)));
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.25 * (1 - t);
    });
  }

  /** Hạt sáng xanh bay lên (hồi máu). */
  heal(at: PosFn): void {
    this.healLotus(at, 1.2, 0x7dff9a);
  }

  /** Bong bóng khiên chớp quanh nhân vật. */
  shield(at: PosFn, color: number): void {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), fresnelMat(color));
    this.add(m, 0.9, (t) => {
      const p = at();
      m.position.set(p.x, p.y + 1, p.z);
      m.scale.setScalar(0.8 + 0.3 * Math.sin(t * Math.PI));
      (m.material as THREE.ShaderMaterial).uniforms.uAlpha.value = 1 - t;
    });
  }

  /** Vòng sáng bay lên quanh người (buff, lên cấp). */
  buff(at: PosFn, color: number): void {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.15, 32, 1, true), additive(color, 0.7));
    this.add(m, 0.6, (t) => {
      const p = at();
      m.position.set(p.x, p.y + t * 2.2, p.z);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    });
    this.pillar(at, color);
  }

  /** Sao xoay trên đầu (choáng). */
  stars(at: PosFn): void {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), additive(0xffe066));
      const a = (i / 4) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
      g.add(s);
    }
    this.add(g, 1.2, (t) => {
      const p = at();
      g.position.set(p.x, p.y + 2.3, p.z);
      g.rotation.y = t * 12;
    });
  }

  // ======================= Viên đạn dùng chung =======================

  /** Đưa vật thể bay từ `from` tới `to` (bám theo mục tiêu), gọi `trail` mỗi khung và `impact` khi tới. */
  private projectile(obj: THREE.Object3D, from: PosFn, to: PosFn, speed: number, arc: number, trail: (p: THREE.Vector3, dir: THREE.Vector3) => void, impact: () => void, orient = false): void {
    const start = from().clone().add(v3(0, 1.3, 0));
    const dist = start.distanceTo(to());
    const life = Math.max(0.15, Math.min(0.8, dist / speed));
    obj.position.copy(start);
    const prev = start.clone();
    const dir = v3();
    this.add(
      obj,
      life,
      (t) => {
        const end = to().clone().add(v3(0, 1.15, 0));
        obj.position.lerpVectors(start, end, t);
        obj.position.y += Math.sin(t * Math.PI) * arc;
        dir.subVectors(obj.position, prev);
        if (orient && dir.lengthSq() > 1e-6) obj.lookAt(obj.position.clone().add(dir));
        trail(obj.position, dir);
        prev.copy(obj.position);
      },
      impact,
    );
  }

  // ======================= Lăng Tiêu Kiếm Tông =======================

  /** Vệt kiếm khí trăng khuyết quét ngang trước mặt; `tilt` nghiêng mặt phẳng chém. */
  swordQi(at: PosFn, yaw: number, color: number, size: number, tilt: number, delay: number): void {
    const mat = additive(color, 1, crescentTex());
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2 * size, 3.2 * size), mat);
    mesh.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    const inner = new THREE.Group();
    inner.add(mesh);
    inner.rotation.z = tilt;
    g.add(inner);
    const core = new THREE.Mesh(new THREE.PlaneGeometry(3.0 * size, 3.0 * size), additive(0xffffff, 0.8, crescentTex()));
    core.rotation.x = -Math.PI / 2;
    core.scale.setScalar(0.94);
    inner.add(core);
    let sparked = false;
    this.add(
      g,
      0.28,
      (t) => {
        const p = at();
        g.position.set(p.x, p.y + 1.1, p.z);
        g.rotation.y = yaw + 2.2 - t * 2.6;
        mat.opacity = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 1;
        (core.material as THREE.MeshBasicMaterial).opacity = mat.opacity * 0.7;
        if (!sparked && t > 0.4) {
          sparked = true;
          const f = v3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(1.4 * size);
          this.sparks({ at: p.clone().add(f).setY(p.y + 1.1), count: 14, color, speed: 4, dir: f, spread: 0.7, drag: 5, life: [0.2, 0.45], size: [0.06, 0.13] });
        }
      },
      undefined,
      delay,
    );
  }

  /** Phi kiếm phát sáng lao tới mục tiêu, kéo vệt sáng. */
  flyingSword(from: PosFn, to: PosFn, color: number, onImpact?: () => void): void {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.5, 4).rotateX(Math.PI / 2).scale(1, 0.25, 1), additive(0xffffff, 1));
    const glow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.9, 4).rotateX(Math.PI / 2).scale(1, 0.35, 1), additive(color, 0.6));
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.08), additive(color, 0.9));
    guard.position.z = -0.7;
    g.add(blade, glow, guard);
    this.projectile(g, from, to, 40, 0.25, (p) => this.sparks({ at: p, count: 3, color, speed: 0.4, life: [0.2, 0.45], size: [0.1, 0.22] }), () => {
      this.burst(to, color);
      this.ring(to, 1.6, color, 0.3);
      onImpact?.();
    }, true);
  }

  /** Vòng kiếm xoay tỏa ra quanh mình + sóng kiếm khí. */
  swordRing(at: PosFn, radius: number, color: number): void {
    const g = new THREE.Group();
    const n = 12;
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.1, 4).rotateX(Math.PI / 2).scale(1, 0.3, 1), additive(i % 2 ? 0xffffff : color, 0.95));
      const a = (i / n) * Math.PI * 2;
      b.position.set(Math.cos(a), 0, Math.sin(a));
      b.rotation.y = -a;
      g.add(b);
    }
    const p0 = at();
    this.add(g, 0.55, (t) => {
      const p = at();
      g.position.set(p.x, p.y + 1.0, p.z);
      g.rotation.y = t * 7;
      g.scale.setScalar(0.6 + radius * Math.sqrt(t));
      g.children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - t * t));
    });
    this.ring(at, radius, color, 0.45);
    this.runeCircle(at, radius * 0.8, color, 'sword', 0.6);
    for (let i = 0; i < 3; i++) this.swordQi(at, (i / 3) * Math.PI * 2, color, radius * 0.45, 0, i * 0.04);
    this.sparks({ at: p0.clone().setY(p0.y + 1), count: 30, color, speed: radius * 2, dir: v3(0, 0.15, 0), spread: 1, drag: 3, life: [0.3, 0.6] });
  }

  /** Mưa kiếm: nhiều thanh kiếm sáng rơi từ trời cắm xuống quanh mục tiêu. */
  swordRain(at: PosFn, color: number, radius: number): void {
    this.runeCircle(at, radius + 0.8, color, 'sword', 1.3);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = i === 0 ? 0 : Math.sqrt(Math.random()) * radius;
      const ox = Math.cos(a) * r;
      const oz = Math.sin(a) * r;
      const big = i === 0;
      const s = big ? 2.2 : 1;
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.1 * s, 1.8 * s, 4).rotateX(Math.PI).scale(1, 1, 0.3), additive(0xffffff, 1));
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.26 * s, 2.3 * s, 4).rotateX(Math.PI).scale(1, 1, 0.35), additive(color, 0.55));
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.07 * s, 0.1 * s), additive(color, 1));
      guard.position.y = 0.9 * s;
      g.add(blade, glow, guard);
      const delay = big ? 0.55 : i * 0.05;
      let landed = false;
      this.add(
        g,
        0.75,
        (t) => {
          const p = at();
          const fall = Math.min(1, t / 0.3);
          g.position.set(p.x + ox, p.y + 0.9 * s + (1 - fall * fall) * 14, p.z + oz);
          g.rotation.y = a;
          const fade = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
          (blade.material as THREE.MeshBasicMaterial).opacity = fade;
          (glow.material as THREE.MeshBasicMaterial).opacity = 0.55 * fade;
          (guard.material as THREE.MeshBasicMaterial).opacity = fade;
          if (!landed && fall >= 1) {
            landed = true;
            const hit = v3(p.x + ox, p.y + 0.15, p.z + oz);
            this.sparks({ at: hit, count: big ? 40 : 10, color, speed: big ? 8 : 4, dir: v3(0, 1, 0), spread: 0.8, gravity: 6, drag: 2, life: [0.25, 0.55], size: [0.07, 0.15] });
            if (big) this.shockwave(at, radius + 1.5, color);
          }
        },
        undefined,
        delay,
      );
    }
  }

  /** Lướt: vệt gió + bóng mờ, `dark` = có khói. */
  dashTrail(at: PosFn, yaw: number, color: number, dark: boolean): void {
    const p0 = at().clone();
    const back = v3(-Math.sin(yaw), 0, -Math.cos(yaw));
    for (let i = 0; i < 6; i++) {
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 2.4), additive(color, 0.8, beamTex()));
      streak.rotation.x = Math.PI / 2;
      const g = new THREE.Group();
      g.add(streak);
      g.position.set(p0.x + (Math.random() - 0.5) * 1, p0.y + 0.3 + Math.random() * 1.6, p0.z + (Math.random() - 0.5) * 1);
      g.rotation.y = yaw;
      this.add(g, 0.4, (t) => {
        g.position.addScaledVector(back, 0.08);
        (streak.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
      });
    }
    this.sparks({ at: p0.clone().setY(p0.y + 1), count: 16, color, speed: 2, dir: back, spread: 0.5, area: 0.5, life: [0.3, 0.6] });
    if (dark) this.puff({ at: p0.clone().setY(p0.y + 0.8), count: 14, color: 0x15121a, speed: 1, up: 0.8, area: 0.6, size: [0.5, 0.9], life: [0.5, 0.9] });
    this.ring(at, 1.4, color, 0.3);
  }

  // ======================= Huyền Nham Tự =======================

  /** Đòn trượng: sóng đất hình nón phía trước + bụi vàng. */
  staffStrike(at: PosFn, yaw: number, color: number, size: number): void {
    const p = at();
    const f = v3(Math.sin(yaw), 0, Math.cos(yaw));
    const hit = p.clone().addScaledVector(f, 1.6 * size);
    this.swordQi(at, yaw, color, size * 0.9, Math.PI / 2 - 0.2, 0);
    this.ring(() => hit, 1.3 * size, color, 0.35);
    this.sparks({ at: hit.clone().setY(hit.y + 0.2), count: 20, color, speed: 4, dir: v3(0, 1, 0), spread: 0.9, gravity: 8, life: [0.3, 0.6] });
    this.puff({ at: hit.clone().setY(hit.y + 0.2), count: 8, color: 0x8a7458, speed: 1.2, up: 0.4, area: 0.4, size: [0.4, 0.7], life: [0.5, 0.8] });
  }

  /** Chuông vàng trùm xuống người. */
  bell(at: PosFn, color: number, life: number): void {
    const prof = [[0.2, 2.6], [0.55, 2.45], [0.8, 2.0], [0.95, 1.0], [1.25, 0.15], [1.35, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), fresnelMat(color, 1.4));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.15, 0.35, 32, 1, true), additive(color, 0.8, runeTex('lotus')));
    band.position.y = 0.9;
    const g = new THREE.Group();
    g.add(m, band);
    this.add(g, life, (t) => {
      const p = at();
      const drop = Math.min(1, t * 5);
      g.position.set(p.x, p.y + (1 - drop) * 3, p.z);
      g.rotation.y = t * 1.5;
      const a = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      (m.material as THREE.ShaderMaterial).uniforms.uAlpha.value = a;
      (band.material as THREE.MeshBasicMaterial).opacity = 0.8 * a;
      g.scale.setScalar(1 + Math.max(0, 0.2 - t) * 0.6);
    });
  }

  /** Sóng lan trên mặt đất + đá vụn văng. */
  shockwave(at: PosFn, radius: number, color: number): void {
    this.ring(at, radius, color, 0.5);
    const p = at();
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.8, 48, 1, true), additive(color, 0.6, beamTex()));
    wall.position.set(p.x, p.y + 0.4, p.z);
    this.add(wall, 0.45, (t) => {
      wall.scale.set(radius * Math.sqrt(t) + 0.3, 1 - t * 0.6, radius * Math.sqrt(t) + 0.3);
      (wall.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
    });
    this.puff({ at: p.clone().setY(p.y + 0.2), count: 18, color: 0x7a6a55, speed: radius * 1.5, dir: v3(0, 0.2, 0), spread: 1, drag: 3, size: [0.5, 0.9], life: [0.5, 0.9], up: 0.5 });
  }

  /** Cột sáng dâng lên từ chân. */
  pillar(at: PosFn, color: number): void {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 4, 32, 1, true), additive(color, 0.7, beamTex()));
    this.add(m, 0.9, (t) => {
      const p = at();
      m.position.set(p.x, p.y + 2, p.z);
      m.scale.set(1 - t * 0.3, 0.3 + Math.min(1, t * 3) * 0.7, 1 - t * 0.3);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    });
    const p = at();
    this.sparks({ at: p.clone().setY(p.y + 0.1), count: 30, color, speed: 0.5, up: 3, area: 0.8, drag: 0.5, life: [0.6, 1.1] });
  }

  /** Ấn chưởng: pháp ấn tròn khổng lồ giáng từ trên xuống mục tiêu. */
  palmStamp(at: PosFn, color: number, size: number): void {
    const m = new THREE.Mesh(new THREE.CircleGeometry(size, 48), additive(color, 0.95, runeTex('lotus')));
    m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    let hit = false;
    this.add(g, 0.7, (t) => {
      const p = at();
      const fall = Math.min(1, t / 0.35);
      g.position.set(p.x, p.y + 0.2 + (1 - fall * fall) * 6, p.z);
      g.rotation.y = t * 3;
      (m.material as THREE.MeshBasicMaterial).opacity = t < 0.5 ? 0.95 : 0.95 * (1 - (t - 0.5) / 0.5);
      if (!hit && fall >= 1) {
        hit = true;
        this.shockwave(at, size * 1.6, color);
        this.burst(at, color);
      }
    });
  }

  // ======================= Thiên Cơ Các =======================

  /** Bùa giấy xoay bay tới mục tiêu; `fire` = bùa lửa (kéo lửa, nổ). */
  talisman(from: PosFn, to: PosFn, fire: boolean, onImpact?: () => void): void {
    const mat = new THREE.MeshBasicMaterial({ map: talismanTex(), side: THREE.DoubleSide, transparent: true });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.75), mat);
    const g = new THREE.Group();
    g.add(paper);
    const color = fire ? 0xff7a2a : 0xd8b8ff;
    this.projectile(
      g,
      from,
      to,
      28,
      0.5,
      (p) => {
        paper.rotation.z += 0.4;
        paper.rotation.y += 0.25;
        this.sparks({ at: p, count: fire ? 4 : 2, color, speed: fire ? 1.2 : 0.4, up: fire ? 1 : 0, life: [0.25, 0.5], size: fire ? [0.18, 0.32] : [0.08, 0.15] });
      },
      () => {
        this.burst(to, color);
        if (fire) {
          const p = to().clone().setY(to().y + 1);
          this.sparks({ at: p, count: 40, color: 0xff8a30, speed: 4, up: 2, drag: 3, life: [0.4, 0.8], size: [0.2, 0.4] });
          this.puff({ at: p, count: 10, color: 0x2a2220, speed: 1, up: 1.2, size: [0.5, 0.9], life: [0.6, 1.0] });
        }
        onImpact?.();
      },
    );
  }

  /** Vòng bùa giấy xoay quanh một điểm rồi bung ra. */
  talismanCircle(at: PosFn, radius: number, delay: number): void {
    const g = new THREE.Group();
    const n = 8;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.7), new THREE.MeshBasicMaterial({ map: talismanTex(), side: THREE.DoubleSide, transparent: true }));
      const a = (i / n) * Math.PI * 2;
      m.position.set(Math.cos(a), 0, Math.sin(a));
      m.rotation.y = -a + Math.PI / 2;
      g.add(m);
    }
    this.add(
      g,
      1.0,
      (t) => {
        const p = at();
        g.position.set(p.x, p.y + 1 + Math.sin(t * Math.PI) * 0.4, p.z);
        g.rotation.y = t * 5;
        // Chỉ nới bán kính vòng; lá bùa giữ nguyên cỡ
        const R = radius * (0.5 + t * 0.6);
        g.children.forEach((c, i) => {
          const a = (i / n) * Math.PI * 2;
          c.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
          ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        });
      },
      undefined,
      delay,
    );
  }

  /** Tia sét đánh từ trời xuống (gấp khúc, có nhánh), lóe sáng ở chân. */
  lightning(at: PosFn, color: number, scatter: number, delay: number): void {
    const p = at();
    const target = v3(p.x + (Math.random() - 0.5) * scatter * 2, p.y, p.z + (Math.random() - 0.5) * scatter * 2);
    const pts: THREE.Vector3[] = [];
    const top = target.clone().add(v3((Math.random() - 0.5) * 3, 14, (Math.random() - 0.5) * 3));
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const q = top.clone().lerp(target, i / N);
      if (i > 0 && i < N) q.add(v3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2));
      pts.push(q);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const g = new THREE.Group();
    g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    // Thân sét dày: chuỗi tấm cộng sáng nối các điểm
    for (let i = 0; i < N; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 4, 1, true), additive(color, 0.9));
      seg.position.copy(a).lerp(b, 0.5);
      seg.lookAt(b);
      seg.rotateX(Math.PI / 2);
      g.add(seg);
    }
    let struck = false;
    this.add(
      g,
      0.3,
      (t) => {
        g.visible = this.soft || Math.sin(t * 40) > -0.3;
        g.children.forEach((c) => {
          const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
          m.opacity = 1 - t;
        });
        if (!struck) {
          struck = true;
          this.burst(() => target.clone().setY(target.y - 1), color);
          this.ring(() => target, 1.5, color, 0.3);
          this.sparks({ at: target.clone().setY(target.y + 0.2), count: 24, color: 0xffffff, speed: 6, dir: v3(0, 1, 0), spread: 0.9, gravity: 10, life: [0.2, 0.4], size: [0.05, 0.1] });
        }
      },
      undefined,
      delay,
    );
  }

  // ======================= Bích Thủy Cung =======================

  /** Sóng âm: chuỗi vòng cung lan tới mục tiêu; `blade` = âm nhận sắc. */
  soundWave(from: PosFn, to: PosFn, color: number, blade: boolean, onImpact?: () => void): void {
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, blade ? 0.04 : 0.06, 6, 24, Math.PI * 0.9), additive(i === 0 ? 0xffffff : color, 0.9));
      arc.rotation.z = Math.PI * 0.05;
      const g = new THREE.Group();
      const holder = new THREE.Group();
      holder.add(arc);
      g.add(holder);
      const last = i === 2;
      this.projectile(
        g,
        from,
        to,
        30,
        0.1,
        (p, dir) => {
          holder.scale.setScalar(1 + i * 0.3 + (blade ? 0.4 : 0));
          if (dir.lengthSq() > 1e-6) g.lookAt(p.clone().add(dir));
          holder.rotation.x = Math.PI / 2;
          if (i === 0) this.sparks({ at: p, count: 1, color, speed: 0.3, life: [0.3, 0.6], size: [0.1, 0.2] });
        },
        () => {
          if (!last) return;
          this.burst(to, color);
          this.ring(to, 1.6, color, 0.4);
          onImpact?.();
        },
      );
      // So le nhẹ cho thành chuỗi
      const e = this.list[this.list.length - 1];
      e.age = -i * 0.06;
      e.obj.visible = false;
    }
  }

  /** Sen nước nở dưới chân + hạt sáng xoắn bay lên (hồi máu). */
  healLotus(at: PosFn, radius: number, color = 0x7dffd8): void {
    const g = new THREE.Group();
    const petals: THREE.Mesh[] = [];
    const n = 10;
    for (let i = 0; i < n; i++) {
      const pg = new THREE.SphereGeometry(0.5, 10, 6, 0, Math.PI, 0, Math.PI / 2).scale(0.35, 1, 1).translate(0, 0, 0.5);
      const m = new THREE.Mesh(pg, additive(i % 2 ? 0xffffff : color, 0.6));
      const holder = new THREE.Group();
      holder.rotation.y = (i / n) * Math.PI * 2;
      holder.add(m);
      g.add(holder);
      petals.push(m);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), additive(color, 0.6, runeTex('water')));
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    this.add(g, 1.1, (t) => {
      const p = at();
      g.position.set(p.x, p.y + 0.05, p.z);
      g.scale.setScalar(radius * 0.8);
      g.rotation.y = t * 1.2;
      const open = Math.min(1, t * 3);
      for (const m of petals) {
        m.rotation.x = -1.3 + open * 0.9;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
      }
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
    });
    const p = at();
    this.sparks({ at: p.clone().setY(p.y + 0.2), count: 36, color, speed: 0.6, up: 2.6, area: radius * 0.8, drag: 0.6, life: [0.7, 1.2], size: [0.1, 0.22] });
    this.sparks({ at: p.clone().setY(p.y + 0.2), count: 14, color: 0xffffff, speed: 0.4, up: 1.8, area: radius * 0.6, drag: 0.6, life: [0.6, 1.0], size: [0.06, 0.12] });
  }

  /** Thủy kính: màng nước bao quanh, gợn sóng. */
  waterMirror(at: PosFn): void {
    this.shield(at, 0x6fe0d2);
    this.ring(at, 2, 0x9ff8ea, 0.6);
    const p = at();
    this.sparks({ at: p.clone().setY(p.y + 1), count: 24, color: 0x9ff8ea, speed: 2.5, drag: 3, life: [0.4, 0.8], size: [0.08, 0.16] });
  }

  // ======================= U Minh Tông =======================

  /** U hồn: đốm lửa ma uốn lượn bay tới, kéo đuôi dài; `fire` = U Minh Hỏa (to hơn, cháy lan). */
  ghostWisp(from: PosFn, to: PosFn, color: number, fire: boolean, onImpact?: () => void): void {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(fire ? 1.4 : 0.9);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.setScalar(fire ? 0.6 : 0.4);
    const g = new THREE.Group();
    g.add(s, core);
    let k = 0;
    this.projectile(
      g,
      from,
      to,
      20,
      0.9,
      (p) => {
        k += 1;
        s.position.x = Math.sin(k * 0.5) * 0.25;
        s.position.y = Math.cos(k * 0.4) * 0.2;
        this.sparks({ at: p, count: fire ? 5 : 3, color, speed: 0.5, up: 0.5, life: [0.3, 0.7], size: fire ? [0.2, 0.4] : [0.12, 0.25] });
        if (fire) this.puff({ at: p, count: 1, color: 0x0c140c, speed: 0.3, up: 0.4, size: [0.4, 0.6], life: [0.4, 0.7] });
      },
      () => {
        this.burst(to, color);
        const p = to().clone().setY(to().y + 1);
        this.sparks({ at: p, count: fire ? 40 : 18, color, speed: 2, up: 1.5, drag: 2, life: [0.5, 1.0], size: [0.15, 0.3] });
        onImpact?.();
      },
    );
  }

  /** Thực Cốt Chú: vòng chú tối bám mục tiêu, hồn xoắn ốc siết quanh. */
  curse(at: PosFn): void {
    this.runeCircle(at, 1.3, 0x9be36a, 'ghost', 1.2);
    const g = new THREE.Group();
    const n = 3;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9be36a, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(0.5);
      g.add(s);
    }
    this.add(g, 1.2, (t) => {
      const p = at();
      g.position.set(p.x, p.y, p.z);
      g.children.forEach((c, i) => {
        const a = t * 12 + (i / n) * Math.PI * 2;
        const r = 1.1 * (1 - t * 0.6);
        c.position.set(Math.cos(a) * r, 0.3 + t * 1.8 + i * 0.1, Math.sin(a) * r);
        this.sparks({ at: c.getWorldPosition(v3()), count: 1, color: 0x9be36a, speed: 0.2, life: [0.3, 0.5], size: [0.1, 0.18] });
      });
    });
    this.stars(at);
  }

  /** Hấp Huyết Phiên: trận tối dưới chân, hồn từ mặt đất bị hút về người thi triển. */
  soulCircle(at: PosFn, radius: number): void {
    const p = at();
    const dark = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshBasicMaterial({ color: 0x050805, transparent: true, opacity: 0.5, depthWrite: false }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.set(p.x, p.y + 0.08, p.z);
    this.add(dark, 1.3, (t) => {
      (dark.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.sin(t * Math.PI);
    });
    this.runeCircle(at, radius, 0x9be36a, 'ghost', 1.3);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = radius * (0.5 + Math.random() * 0.5);
      const start = v3(p.x + Math.cos(a) * r, p.y + 0.3, p.z + Math.sin(a) * r);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: i % 3 ? 0x9be36a : 0xff4a4a, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.setScalar(0.45);
      this.add(
        s,
        0.7,
        (t) => {
          const end = at().clone().setY(at().y + 1.2);
          s.position.lerpVectors(start, end, t * t);
          s.position.y += Math.sin(t * Math.PI) * 1.5;
          this.sparks({ at: s.position, count: 1, color: 0x9be36a, speed: 0.2, life: [0.2, 0.4], size: [0.08, 0.15] });
        },
        undefined,
        0.2 + i * 0.06,
      );
    }
  }

  // ======================= Huyết Ảnh Môn =======================

  /** Hai vệt chém chéo hình chữ X màu máu. */
  xSlash(at: PosFn, yaw: number, color: number, size: number): void {
    this.swordQi(at, yaw, color, size * 0.85, 0.8, 0);
    this.swordQi(at, yaw, color, size * 0.85, -0.8, 0.08);
    const p = at();
    const f = v3(Math.sin(yaw), 0, Math.cos(yaw));
    this.sparks({ at: p.clone().addScaledVector(f, 1.2).setY(p.y + 1.1), count: 16, color: 0xc0101e, speed: 3, dir: f, spread: 0.8, gravity: 9, life: [0.3, 0.6], size: [0.07, 0.14] });
  }

  /** Khói đen bùng ra (ẩn thân). */
  smokeBurst(at: PosFn): void {
    const p = at();
    this.puff({ at: p.clone().setY(p.y + 0.9), count: 40, color: 0x141018, speed: 2.4, drag: 2.5, up: 0.5, area: 0.4, size: [0.6, 1.1], life: [0.7, 1.2] });
    this.sparks({ at: p.clone().setY(p.y + 1), count: 12, color: 0xff3a4a, speed: 2, life: [0.3, 0.6] });
  }

  // ======================= Pháp trận =======================

  /** Pháp trận tròn trên mặt đất, xoay, có hạt bay lên; `follow` = bám theo vị trí suốt thời gian sống. */
  runeCircle(at: PosFn, radius: number, color: number, kind: RuneKind, life: number, follow = false): void {
    const tex = runeTex(kind);
    const outer = new THREE.Mesh(new THREE.CircleGeometry(1, 64), additive(color, 0.9, tex));
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.55, 48), additive(0xffffff, 0.5, tex));
    for (const m of [outer, inner]) m.rotation.x = -Math.PI / 2;
    inner.position.y = 0.02;
    const g = new THREE.Group();
    g.add(outer, inner);
    const p0 = at().clone();
    let acc = 0;
    this.add(g, life, (t, dt) => {
      const p = follow ? at() : p0;
      g.position.set(p.x, p.y + 0.12, p.z);
      const grow = Math.min(1, t * life * 6);
      g.scale.setScalar(radius * (0.6 + 0.4 * grow));
      outer.rotation.z = t * life * 0.8;
      inner.rotation.z = -t * life * 1.6;
      const a = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
      (outer.material as THREE.MeshBasicMaterial).opacity = 0.9 * a * grow;
      (inner.material as THREE.MeshBasicMaterial).opacity = 0.5 * a * grow;
      acc += dt * radius * 10;
      while (acc > 1) {
        acc -= 1;
        const ang = Math.random() * Math.PI * 2;
        this.sparks({ at: v3(p.x + Math.cos(ang) * radius * 0.95, p.y + 0.1, p.z + Math.sin(ang) * radius * 0.95), count: 1, color, speed: 0.2, up: 1.8, drag: 0.8, life: [0.5, 0.9], size: [0.08, 0.16] });
      }
    });
  }
}

/** Vỏ cầu sáng ở rìa (fresnel), dùng cho khiên / chuông. */
function fresnelMat(color: number, power = 2.2): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 1 }, uPow: { value: power } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uAlpha; uniform float uPow;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), uPow);
        gl_FragColor = vec4(uColor * (0.6 + f * 1.8), (0.08 + f * 0.85) * uAlpha);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Nhân độ đục hiện tại của mọi vật liệu với `k`, tính lại từ giá trị `tick` vừa đặt. */
function dim(e: Effect, k: number): void {
  if (k >= 1 && !e.mats) return;
  if (!e.mats) {
    const seen = new Set<THREE.Material>();
    e.obj.traverse((c) => {
      if (c instanceof THREE.Mesh || c instanceof THREE.Line || c instanceof THREE.Sprite) for (const m of [c.material].flat() as THREE.Material[]) seen.add(m);
    });
    e.mats = [...seen].map((m) => {
      const u = m instanceof THREE.ShaderMaterial ? (m.uniforms.uAlpha as { value: number } | undefined) : undefined;
      return u
        ? { get: () => u.value, set: (v: number) => void (u.value = v), base: u.value, written: NaN }
        : { get: () => m.opacity, set: (v: number) => void (m.opacity = v), base: m.opacity, written: NaN };
    });
  }
  for (const m of e.mats) {
    const now = m.get();
    if (now !== m.written) m.base = now;
    m.written = m.base * k;
    m.set(m.written);
  }
}

function dispose(o: THREE.Object3D): void {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh || c instanceof THREE.Line || c instanceof THREE.Sprite) {
      // Sprite dùng chung một geometry toàn cục của three: không dispose.
      if (!(c instanceof THREE.Sprite)) c.geometry.dispose();
      // Texture dùng chung trong cache: không dispose map.
      (c.material as THREE.Material).dispose();
      if (c instanceof THREE.InstancedMesh) c.dispose();
    }
  });
}
