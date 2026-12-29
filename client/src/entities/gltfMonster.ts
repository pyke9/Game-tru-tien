import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { MonsterDef } from '../../../shared/data/monsters';
import type { MonsterModelAsset } from '../assets';
import { KNOCK_DUR, knockOffset } from '../fx/hitFeedback';
import { ATTACK_PHASES, advanceAttack, attackDuration, impactAt, type AttackPhases } from './attackTiming';
import type { MonsterView } from './modelApi';

/** Phần của file GLB mà game dùng. */
export interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

/** Clip bắt buộc phải có; các clip khác thiếu thì thay bằng clip gần nhất. */
export const REQUIRED_CLIPS = ['Idle', 'Attack'] as const;
const FALLBACK: Record<string, string> = { Run: 'Walk', Walk: 'Idle', Charge: 'Attack', Death: '', Hit: '' };

/** Lỗi khiến file chưa dùng được, bằng lời để ghi ra nhật ký; mảng rỗng là đạt. */
export function modelProblems(m: LoadedModel): string[] {
  const out: string[] = [];
  let meshes = 0;
  m.scene.traverse((o) => void (o instanceof THREE.Mesh && meshes++));
  if (!meshes) out.push('không có mesh nào');
  for (const c of REQUIRED_CLIPS) if (!m.animations.some((a) => a.name === c)) out.push(`thiếu clip ${c}`);
  return out;
}

/** Quái dựng từ file GLB: tự co về đúng chiều cao, chân chạm đất, pha đòn khớp với `attackTiming.ts`. */
export class GltfMonster implements MonsterView {
  readonly root = new THREE.Group();
  readonly height: number;
  private body = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private materials: { m: THREE.MeshStandardMaterial; base: THREE.Color; intensity: number }[] = [];
  private skeletons = new Set<THREE.Skeleton>();
  private attackE = -1;
  private attackScale = 1;
  private chargeLeft = 0;
  private chargeDuration = 1;
  private hitT = 0;
  private flashing = false;
  private knockT = KNOCK_DUR;
  private knockX = 0;
  private knockZ = 0;
  private deadT = 0;

  constructor(def: MonsterDef, asset: MonsterModelAsset, source: LoadedModel) {
    const model = cloneRig(source.scene);
    this.height = asset.height * def.scale;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const k = this.height / Math.max(1e-3, box.max.y - box.min.y);
    model.scale.multiplyScalar(k);
    model.position.y += model.position.y * (k - 1) - box.min.y * k;
    model.rotation.y += asset.yaw ?? 0;
    // Vật liệu tách riêng từng con để chớp đỏ không lan sang con khác; hình khối và texture dùng chung.
    const own = new Map<THREE.Material, THREE.Material>();
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o instanceof THREE.SkinnedMesh) this.skeletons.add(o.skeleton);
      const copy = (m: THREE.Material) => {
        let c = own.get(m);
        if (!c) {
          own.set(m, (c = m.clone()));
          if (c instanceof THREE.MeshStandardMaterial) this.materials.push({ m: c, base: c.emissive.clone(), intensity: c.emissiveIntensity });
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
    });
    this.body.add(model);
    this.root.add(this.body);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of source.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    const death = this.actions.get('Death');
    if (death) {
      death.setLoop(THREE.LoopOnce, 1);
      death.clampWhenFinished = true;
    }
    this.play('Idle');
  }

  private find(name: string): THREE.AnimationAction | null {
    for (let n = name; n; n = FALLBACK[n] ?? '') {
      const a = this.actions.get(n);
      if (a) return a;
    }
    return null;
  }

  private play(name: string, fade = 0.15): THREE.AnimationAction | null {
    const next = this.find(name);
    if (!next || next === this.current) return next;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (this.current) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
    return next;
  }

  /** Đặt clip ở đúng tỉ lệ `t` (0 đến 1) thay vì để tự chạy. */
  private pose(name: string, t: number): void {
    const a = this.play(name, 0.06);
    if (!a) return;
    a.setEffectiveTimeScale(0);
    a.time = Math.min(0.999, Math.max(0, t)) * a.getClip().duration;
  }

  playAttack(): void {
    this.chargeLeft = 0;
    this.attackE = 0;
    this.attackScale = 1;
  }

  charge(duration: number): void {
    this.attackE = -1;
    this.chargeDuration = Math.max(0.01, duration);
    this.chargeLeft = Math.max(0, duration);
  }

  attackTiming(): { elapsed: number; phases: Readonly<AttackPhases> } | null {
    return this.attackE >= 0 ? { elapsed: this.attackE, phases: ATTACK_PHASES.monster } : null;
  }

  setTimeScale(s: number): void {
    if (this.attackE >= 0 && s > 0 && Number.isFinite(s)) this.attackScale = s;
  }

  flashHit(): void {
    this.hitT = 0.15;
  }

  knock(dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ);
    if (!(len > 1e-4)) return;
    const yaw = this.root.parent?.rotation.y ?? 0;
    this.knockX = (dirX * Math.cos(yaw) - dirZ * Math.sin(yaw)) / len;
    this.knockZ = (dirZ * Math.cos(yaw) + dirX * Math.sin(yaw)) / len;
    this.knockT = 0;
  }

  update(dt: number, speed: number, dead: boolean): void {
    if (dt <= 0) return;
    this.hitT = Math.max(0, this.hitT - dt);
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const { m, base, intensity } of this.materials) {
        if (flashing) m.emissive.setRGB(0.8, 0.1, 0.1);
        else m.emissive.copy(base);
        m.emissiveIntensity = flashing ? 1 : intensity;
      }
    }
    if (this.knockT < KNOCK_DUR) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const off = this.knockT < KNOCK_DUR ? knockOffset(this.knockT) : 0;
    this.body.position.set(this.knockX * off, 0, this.knockZ * off);

    if (dead) {
      this.attackE = -1;
      this.chargeLeft = 0;
      this.deadT = Math.min(1, this.deadT + dt * 3);
      // Không có clip gục thì ngả cả thân.
      if (!this.play('Death')) this.body.rotation.z = (Math.PI / 2) * this.deadT;
    } else {
      this.deadT = 0;
      this.body.rotation.z = 0;
      if (this.chargeLeft > 0) {
        this.chargeLeft = Math.max(0, this.chargeLeft - dt);
        const t = 1 - this.chargeLeft / this.chargeDuration;
        // Có clip tụ lực riêng thì chạy hết clip; không thì giữ dần tư thế lấy đà của đòn đánh.
        if (this.actions.has('Charge')) this.pose('Charge', t);
        else this.pose('Attack', t * 0.25);
      } else if (this.attackE >= 0) {
        const ph = ATTACK_PHASES.monster;
        this.attackE = advanceAttack(this.attackE, dt, ph, this.attackScale);
        if (this.attackE >= attackDuration(ph)) this.attackE = -1;
        // Khung trúng đòn của clip nằm ở giữa (50%), khớp với cuối pha ra đòn của game.
        else {
          const hit = impactAt(ph);
          this.pose('Attack', this.attackE < hit ? (this.attackE / hit) * 0.5 : 0.5 + ((this.attackE - hit) / (attackDuration(ph) - hit)) * 0.5);
        }
      } else this.play(speed > 4 ? 'Run' : speed > 0.3 ? 'Walk' : 'Idle');
    }
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot() as THREE.Object3D);
    for (const s of this.skeletons) s.dispose();
    const mats = new Set<THREE.Material>();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) mats.add(m);
    });
    for (const m of mats) m.dispose();
    this.root.removeFromParent();
  }
}
