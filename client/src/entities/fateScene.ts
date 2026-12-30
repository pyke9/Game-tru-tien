import * as THREE from 'three';
import type { FateLook } from '../../../shared/data/fates';
import { getMonster } from '../../../shared/data/monsters';
import { getSect } from '../../../shared/data/sects';
import type { Heightfield } from '../../../shared/terrain';
import { proceduralFactory, type CharacterView, type MonsterView, type NpcStyle } from './modelApi';

const PEOPLE: Partial<Record<FateLook, { style?: NpcStyle; color: number; accent: number }>> = {
  elder: { style: 'beggar', color: 0x6d6a5e, accent: 0x9a8f74 },
  merchant: { style: 'merchant', color: 0x7a4a2c, accent: 0xd9a94e },
  youth: { color: 0x4f7f8c, accent: 0xe4dcc2 },
};
const BEASTS: Partial<Record<FateLook, { id: string; scale: number }>> = {
  pup: { id: 'thanh_lang', scale: 0.5 },
  wolf: { id: 'hac_lang', scale: 1.1 },
};

/** Cảnh của một kỳ ngộ, chỉ người gặp mới thấy: nhân vật hoặc vật ở giữa, cột sáng vàng để tìm từ xa. */
export class FateScene {
  private root = new THREE.Group();
  private props = new THREE.Group();
  private person?: CharacterView;
  private beast?: MonsterView;
  private beamMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  private beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.6, 16, 14, 1, true).translate(0, 8, 0), this.beamMat);
  private pulse: THREE.MeshStandardMaterial[] = [];
  private key = '';

  constructor(scene: THREE.Scene, private hf: Heightfield) {
    this.root.add(this.props, this.beam);
    this.root.visible = false;
    scene.add(this.root);
  }

  show(key: string, look: FateLook, at: { x: number; z: number }): void {
    if (key === this.key) return;
    this.hide();
    this.key = key;
    this.root.position.set(at.x, this.hf.heightAt(at.x, at.z), at.z);
    this.root.visible = true;
    this.build(look);
  }

  hide(): void {
    this.key = '';
    this.root.visible = false;
    this.person?.dispose();
    this.beast?.dispose();
    this.person = this.beast = undefined;
    this.pulse = [];
    this.props.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.fate) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    this.props.clear();
    this.props.rotation.set(0, 0, 0);
  }

  update(dt: number, time: number, player: { x: number; z: number }): void {
    if (!this.root.visible) return;
    const dx = player.x - this.root.position.x;
    const dz = player.z - this.root.position.z;
    const d = Math.hypot(dx, dz);
    // Lại gần thì cột sáng mờ đi để không che nhân vật.
    this.beamMat.opacity = (0.24 + 0.08 * Math.sin(time * 2)) * Math.min(1, Math.max(0, (d - 4) / 8));
    if (this.person || this.beast) this.props.rotation.y = Math.atan2(dx, dz);
    this.person?.update(dt, { speed: 0, flying: false, grounded: true, vy: 0, talking: d < 6 }, time);
    this.beast?.update(dt, 0, false, time);
    for (const m of this.pulse) m.emissiveIntensity = 0.7 + 0.45 * Math.sin(time * 2.4);
  }

  dispose(): void {
    this.hide();
    this.beam.geometry.dispose();
    this.beamMat.dispose();
    this.root.removeFromParent();
  }

  private part(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, glow = 0): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: glow, flatShading: true });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.userData.fate = true;
    this.props.add(m);
    if (glow) this.pulse.push(mat);
    return m;
  }

  private build(look: FateLook): void {
    const who = PEOPLE[look];
    const beast = BEASTS[look];
    if (who) {
      this.person = proceduralFactory.character({ ...getSect('lang_tieu')!, color: who.color, accent: who.accent }, undefined, who.style);
      this.props.add(this.person.root);
      return;
    }
    if (beast) {
      this.beast = proceduralFactory.monster(getMonster(beast.id)!);
      this.beast.root.scale.setScalar(beast.scale);
      this.props.add(this.beast.root);
      if (look === 'pup') for (let i = 0; i < 7; i++) {
        const leaf = this.part(new THREE.ConeGeometry(0.07, 0.5, 5), 0x5fbf8a, -0.7 + Math.cos(i * 2.4) * 0.05 * i, 0.22, -0.35 + Math.sin(i * 2.4) * 0.05 * i, 0x1f7a52);
        leaf.rotation.set(Math.sin(i * 2.4) * 0.5, 0, Math.cos(i * 2.4) * -0.5);
      }
      return;
    }
    if (look === 'cart') {
      const bed = this.part(new THREE.BoxGeometry(2.2, 0.14, 1.2), 0x6b4a2f, 0, 0.62, 0);
      bed.rotation.z = 0.32;
      for (const z of [-0.6, 0.6]) this.part(new THREE.BoxGeometry(2.2, 0.4, 0.08), 0x7d5836, 0, 0.82, z).rotation.z = 0.32;
      for (const [x, y, z, lean] of [[-0.75, 0.45, 0.72, 0], [0.9, 0.12, 1.3, Math.PI / 2]] as const) {
        this.part(new THREE.TorusGeometry(0.45, 0.07, 6, 18), 0x4a3221, x, y, z).rotation.x = lean;
        for (let i = 0; i < 3; i++) {
          const spoke = this.part(new THREE.BoxGeometry(0.86, 0.06, 0.05), 0x6b4a2f, x, y, z);
          spoke.rotation.set(lean, 0, (i * Math.PI) / 3);
        }
      }
      for (const [x, z, s, c] of [[1.5, 0.3, 0.5, 0x8d6b45], [1.9, -0.5, 0.42, 0x9c7a52], [1.2, -1.1, 0.36, 0xb08c5a]] as const) {
        this.part(new THREE.BoxGeometry(s, s, s), c, x, s / 2, z).rotation.y = x * 2;
      }
      return;
    }
    if (look === 'sword') {
      for (const [x, z, s] of [[0, 0, 0.55], [0.5, 0.25, 0.32], [-0.42, 0.3, 0.38]] as const) this.part(new THREE.DodecahedronGeometry(s), 0x59646b, x, s * 0.35, z);
      const blade = this.part(new THREE.BoxGeometry(0.11, 0.95, 0.025), 0xcfe6ee, 0.05, 0.95, 0, 0x4fb4d8);
      const guard = this.part(new THREE.BoxGeometry(0.38, 0.06, 0.09), 0x9c7f45, 0.13, 1.43, 0);
      const grip = this.part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), 0x3a2a22, 0.165, 1.6, 0);
      for (const m of [blade, guard, grip]) m.rotation.z = -0.2;
      return;
    }
    if (look === 'chest') {
      this.part(new THREE.BoxGeometry(1.1, 0.5, 0.7), 0x5c4030, 0, 0.2, 0);
      const lid = this.part(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 12, 1, false, 0, Math.PI), 0x6c4c38, 0, 0.45, 0);
      lid.rotation.set(0, 0, Math.PI / 2);
      for (const x of [-0.42, 0.42]) this.part(new THREE.BoxGeometry(0.09, 0.52, 0.74), 0x8f7a4a, x, 0.21, 0);
      const charm = this.part(new THREE.BoxGeometry(0.2, 0.46, 0.01), 0xe8c55a, 0, 0.38, 0.37, 0x7a3410);
      charm.rotation.z = 0.08;
      return;
    }
    // Mạch linh tuyền
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = 0.24 + (i % 3) * 0.07;
      this.part(new THREE.DodecahedronGeometry(s), i % 2 ? 0x667178 : 0x55616a, Math.cos(a) * 1.05, s * 0.4, Math.sin(a) * 1.05);
    }
    const water = this.part(new THREE.CircleGeometry(0.95, 28), 0x7fdcea, 0, 0.12, 0, 0x2f93ad);
    water.rotation.x = -Math.PI / 2;
  }
}
