import * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { SectDef } from '../../../shared/data/sects';
import { proceduralFactory, type GearVis, type MonsterView as MonsterModelView } from './modelApi';

export interface SpectreLook {
  /** Màu thân và màu viền sáng. */
  body: number;
  edge: number;
  /** Phần màu gốc của áo, da còn giữ lại, 0..1. */
  keep?: number;
  /** Độ đục giữa thân và ở mép; bỏ trống là hình đặc. */
  alpha?: readonly [core: number, rim: number];
  eyes?: number;
  /** Tan dần xuống chân trong khoảng độ cao này (mét). */
  fade?: readonly [from: number, to: number];
}

const VERT = `#include <project_vertex>
  vSpectreY = (modelMatrix * vec4(transformed, 1.0)).y;`;
const TINT = `#include <map_fragment>
  { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(uBody * (0.45 + 2.2 * min(l, 0.6)), diffuseColor.rgb, uKeep); }`;
const RIM = `#include <emissivemap_fragment>
  { float f = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.2);
    float flow = 0.88 + 0.12 * sin((vSpectreY - uGround) * 5.0 - uTime * 3.0);
    totalEmissiveRadiance = uEdge * f * flow + uFlash;
    diffuseColor.a *= mix(uAlpha.x, uAlpha.y, f) * flow * uShow * smoothstep(uFade.x, uFade.y, vSpectreY - uGround); }`;

/** Chất bóng cho hình bóng (tâm ma, phân thân, hồn ma, pháp tướng): thay vật liệu của model thật, giữ nguyên xương, động tác, đường nét. */
export class Spectre {
  readonly ground = { value: 0 };
  readonly show = { value: 1 };
  private readonly time = { value: 0 };
  private readonly flash = { value: new THREE.Color(0) };
  private readonly swaps = new Map<THREE.Material, THREE.Material>();
  private readonly own = new Set<THREE.Material>();
  private readonly hidden = new THREE.MeshBasicMaterial({ visible: false });
  private hitT = 0;

  constructor(private readonly look: SpectreLook) {
    this.own.add(this.hidden);
  }

  /** Gọi mỗi khung: model có thể thêm hoặc gộp mảnh khi đổi trang bị, mức chi tiết. */
  paint(root: THREE.Object3D, dt: number, time: number): void {
    this.time.value = time;
    this.hitT = Math.max(0, this.hitT - dt);
    this.flash.value.setRGB(1, 0.75, 0.75).multiplyScalar(this.hitT > 0 ? 0.35 : 0);
    root.traverse((o) => {
      if (o instanceof THREE.Sprite || o instanceof THREE.Points || o instanceof THREE.Line) o.layers.disableAll();
      if (!(o instanceof THREE.Mesh)) return;
      if (this.look.alpha) o.castShadow = o.receiveShadow = false;
      if (Array.isArray(o.material)) {
        if (o.material.some((m) => !this.own.has(m))) o.material = o.material.map((m) => this.swap(m));
      } else if (!this.own.has(o.material)) o.material = this.swap(o.material);
    });
  }

  hit(): void {
    this.hitT = 0.15;
  }

  private swap(src: THREE.Material): THREE.Material {
    if (this.own.has(src)) return src;
    let m = this.swaps.get(src);
    if (!m) {
      m = this.make(src);
      this.swaps.set(src, m);
      this.own.add(m);
    }
    return m;
  }

  private make(src: THREE.Material): THREE.Material {
    if (src.name === 'ShadowOnly') return this.look.alpha ? this.hidden : src;
    // Hào quang, dấu ấn, vầng sáng cường hóa của người thật không theo sang bóng.
    if (src.transparent || src.blending === THREE.AdditiveBlending) return this.hidden;
    const { eyes, alpha, keep = 0, fade = [-9, -8] } = this.look;
    if (eyes !== undefined && src.name === 'Eye') return new THREE.MeshBasicMaterial({ color: eyes, fog: false });
    const from = src as THREE.MeshStandardMaterial;
    const m = new THREE.MeshStandardMaterial({
      color: from.color, map: from.map ?? null, normalMap: from.normalMap ?? null, alphaTest: from.alphaTest, vertexColors: from.vertexColors,
      roughness: 0.6, side: from.side, transparent: !!alpha, depthWrite: !alpha || alpha[0] > 0.2,
    });
    if (from.normalScale) m.normalScale.copy(from.normalScale);
    const { ground, show, time, flash, look } = this;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uBody: { value: new THREE.Color(look.body) }, uEdge: { value: new THREE.Color(look.edge) }, uKeep: { value: keep },
        uAlpha: { value: new THREE.Vector2(...(alpha ?? [1, 1])) }, uFade: { value: new THREE.Vector2(...fade) },
        uGround: ground, uShow: show, uTime: time, uFlash: flash,
      });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSpectreY;').replace('#include <project_vertex>', VERT);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSpectreY;\nuniform vec3 uBody, uEdge, uFlash;\nuniform vec2 uAlpha, uFade;\nuniform float uKeep, uGround, uShow, uTime;')
        .replace('#include <map_fragment>', TINT)
        .replace('#include <emissivemap_fragment>', RIM);
    };
    m.customProgramCacheKey = () => 'spectre';
    return m;
  }

  /** `sources`: hủy luôn vật liệu gốc đã bị thay, khi model không tự giữ danh sách (quái). */
  dispose(sources = false): void {
    if (sources) for (const m of this.swaps.keys()) if (m.name !== 'ShadowOnly') m.dispose();
    for (const m of this.own) if (m.name !== 'ShadowOnly') m.dispose();
    this.own.clear();
    this.swaps.clear();
  }
}

export interface PersonLook {
  sect: SectDef;
  appearance: Appearance;
  gear: GearVis | null;
}

/** Bóng mang đúng dáng, trang bị, động tác của một người, dùng ở chỗ của model quái. */
export function personSpectre({ sect, appearance, gear }: PersonLook, look: SpectreLook, scale: number): MonsterModelView {
  const c = proceduralFactory.character(sect, appearance);
  if (gear) c.setGear(gear);
  const root = new THREE.Group();
  root.add(c.root);
  root.scale.setScalar(scale);
  const spectre = new Spectre(look);
  return {
    root,
    height: 2.1 * scale,
    update(dt, speed, dead, time) {
      c.update(dt, { speed, flying: false, grounded: true, vy: 0, dead, combat: true, level: 1 }, time);
      spectre.paint(c.root, dt, time);
    },
    playAttack: () => c.playAttack(),
    charge: () => {},
    setLod: (l) => c.setLod(l),
    attackTiming: () => c.attackTiming(),
    flashHit() {
      c.flashHit();
      spectre.hit();
    },
    knock: (x, z) => c.knock(x, z),
    setTimeScale: (s) => c.setTimeScale(s),
    dispose() {
      c.dispose();
      spectre.dispose();
    },
  };
}

/** Bóng của một con quái. */
export function monsterSpectre(model: MonsterModelView, look: SpectreLook): MonsterModelView {
  const spectre = new Spectre(look);
  return {
    root: model.root,
    height: model.height,
    update(dt, speed, dead, time) {
      model.update(dt, speed, dead, time);
      spectre.paint(model.root, dt, time);
    },
    playAttack: () => model.playAttack(),
    charge: (d) => model.charge(d),
    setLod: (l) => model.setLod?.(l),
    attackTiming: () => model.attackTiming(),
    flashHit() {
      model.flashHit();
      spectre.hit();
    },
    knock: (x, z) => model.knock(x, z),
    setTimeScale: (s) => model.setTimeScale(s),
    dispose() {
      model.dispose();
      spectre.dispose(true);
    },
  };
}
