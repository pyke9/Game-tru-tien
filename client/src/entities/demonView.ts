import * as THREE from 'three';
import type { Appearance } from '../../../shared/appearance';
import type { MonsterDef } from '../../../shared/data/monsters';
import type { SectDef } from '../../../shared/data/sects';
import { MonsterView } from './avatar';
import { proceduralFactory, type GearVis, type ModelFactory, type MonsterView as MonsterModelView } from './modelApi';

/** Tâm ma: bóng tối của chính người độ kiếp, cùng dáng, cùng vũ khí. */
export function createDemonView(id: number, base: MonsterDef, level: number, name: string, sect: SectDef, ap: Appearance, gear: GearVis | null): MonsterView {
  const factory: ModelFactory = { ...proceduralFactory, monster: () => shadowModel(sect, ap, gear) };
  return new MonsterView(id, { ...base, noElement: true, name: 'Tâm ma · ' + name, scale: 1.1 }, level, factory);
}

function shadowModel(sect: SectDef, ap: Appearance, gear: GearVis | null): MonsterModelView {
  const c = proceduralFactory.character(sect, ap);
  if (gear) c.setGear(gear);
  const root = new THREE.Group();
  root.add(c.root);
  root.scale.setScalar(1.12);
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0716, emissive: 0x4a1a86, emissiveIntensity: 0.55, roughness: 0.55, side: THREE.DoubleSide });
  const eyes = new THREE.MeshBasicMaterial({ color: 0xff3b6e, fog: false });
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 6);
  // Đổi vật liệu bề mặt đặc sang bóng tối; lớp trong suốt (hào quang, dấu ấn) ẩn đi để giữ dáng gọn.
  const paint = () => c.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.material === dark || o.material === eyes) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m.transparent || m.blending === THREE.AdditiveBlending)) o.visible = false;
    else o.material = dark;
  });
  paint();
  const glare = new THREE.Group();
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, eyes);
    e.position.set(side * 0.035, 1.66, 0.12);
    glare.add(e);
  }
  c.root.add(glare);
  let since = 0;
  return {
    root,
    height: 2.35,
    update(dt, speed, dead, time) {
      c.update(dt, { speed, flying: false, grounded: true, vy: 0, dead, combat: true, level: 1 }, time);
      dark.emissiveIntensity = 0.5 + 0.2 * Math.sin(time * 4);
      // Model có thể dựng thêm phần sau khi nạp trang bị.
      since += dt;
      if (since > 0.5) {
        since = 0;
        paint();
      }
    },
    playAttack: () => c.playAttack(),
    charge: () => {},
    attackTiming: () => c.attackTiming(),
    flashHit: () => c.flashHit(),
    knock: (x, z) => c.knock(x, z),
    setTimeScale: (s) => c.setTimeScale(s),
    dispose() {
      c.dispose();
      dark.dispose();
      eyes.dispose();
      eyeGeo.dispose();
    },
  };
}
