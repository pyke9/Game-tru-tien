import * as THREE from 'three';
import type { AssetLease } from './assetCache';
import type { Weapon } from './characterLooks';
import { add, geoScope, markSwing, type Mats } from './characterParts';
import { paintingTexture } from './characterTextures';

/** Một bản vũ khí (gốc tọa độ ở chuôi, lưỡi hướng +Y). */
export function buildWeapon(w: Weapon, M: Mats, accent: number, lease?: AssetLease): THREE.Group {
  const g = new THREE.Group();
  const G = geoScope(`weapon-${w}`, lease);
  switch (w) {
    case 'sword': {
      add(g, G(() => new THREE.BoxGeometry(0.038, 0.86, 0.01).translate(0, 0.56, 0)), M.steel);
      add(g, G(() => new THREE.BoxGeometry(0.008, 0.82, 0.014).translate(0, 0.55, 0)), M.gold); // sống kiếm
      add(g, G(() => new THREE.ConeGeometry(0.019, 0.11, 4).scale(1, 1, 0.3).translate(0, 1.04, 0)), M.steel);
      add(g, G(() => new THREE.TorusGeometry(0.05, 0.014, 6, 12, Math.PI).rotateZ(Math.PI).translate(0, 0.13, 0)), M.gold);
      add(g, G(() => new THREE.BoxGeometry(0.13, 0.025, 0.035).translate(0, 0.12, 0)), M.gold);
      for (let i = 0; i < 5; i++) add(g, G(() => new THREE.CylinderGeometry(0.019, 0.019, 0.028, 8).translate(0, 0.08 - i * 0.034, 0)), i % 2 ? M.leather : M.trim);
      add(g, G(() => new THREE.SphereGeometry(0.025, 8, 6).translate(0, -0.1, 0)), M.gold);
      add(g, G(() => new THREE.CylinderGeometry(0.004, 0.016, 0.2, 5).translate(0, -0.22, 0)), M.trim);
      break;
    }
    case 'staff': {
      add(g, G(() => new THREE.CylinderGeometry(0.022, 0.024, 1.9, 10).translate(0, 0.4, 0)), M.wood);
      for (const y of [-0.3, 0.2, 0.9]) add(g, G(() => new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10).translate(0, y, 0)), M.gold);
      add(g, G(() => new THREE.ConeGeometry(0.03, 0.1, 8).rotateX(Math.PI).translate(0, -0.6, 0)), M.gold);
      add(g, G(() => new THREE.TorusGeometry(0.11, 0.013, 8, 20).translate(0, 1.45, 0)), M.gold);
      add(g, G(() => new THREE.TorusGeometry(0.07, 0.01, 6, 16).translate(0, 1.45, 0).rotateY(Math.PI / 2)), M.gold);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        add(g, G(() => new THREE.TorusGeometry(0.028, 0.006, 4, 10).translate(Math.cos(a) * 0.11, 1.45 + Math.sin(a) * 0.11, 0)), M.gold);
      }
      add(g, G(() => new THREE.ConeGeometry(0.032, 0.14, 8).translate(0, 1.6, 0)), M.gold);
      break;
    }
    case 'talisman': {
      const disc = new THREE.Group();
      add(disc, G(() => new THREE.CylinderGeometry(0.13, 0.13, 0.025, 28).rotateX(Math.PI / 2)), M.gold);
      add(disc, G(() => new THREE.CylinderGeometry(0.105, 0.105, 0.03, 28).rotateX(Math.PI / 2)), M.robeDark);
      add(disc, G(() => new THREE.TorusGeometry(0.075, 0.006, 4, 24)), M.gold);
      add(disc, G(() => new THREE.TorusGeometry(0.045, 0.005, 4, 20)), M.gold);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(disc, G(() => new THREE.BoxGeometry(0.01, 0.02, 0.01)), M.gold, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0.018);
      }
      add(disc, G(() => new THREE.BoxGeometry(0.01, 0.15, 0.012)), M.glow, 0, 0, 0.02);
      disc.position.set(0, 0.08, 0.05);
      g.add(disc);
      break;
    }
    case 'fan': {
      const paper = new THREE.MeshStandardMaterial({ map: paintingTexture('landscape', accent, lease), side: THREE.DoubleSide, roughness: 0.8 });
      add(g, G(() => new THREE.CircleGeometry(0.34, 20, Math.PI * 0.1, Math.PI * 0.8)), paper, 0, 0.04, 0);
      for (let i = 0; i <= 8; i++) {
        const rib = add(g, G(() => new THREE.BoxGeometry(0.007, 0.35, 0.006).translate(0, 0.175, 0.004)), M.wood, 0, 0.04, 0);
        rib.rotation.z = Math.PI * 0.1 + (i / 8) * Math.PI * 0.8 - Math.PI / 2;
      }
      add(g, G(() => new THREE.TorusGeometry(0.34, 0.008, 4, 24, Math.PI * 0.8).rotateZ(Math.PI * 0.1).translate(0, 0.04, 0)), M.gold);
      add(g, G(() => new THREE.CylinderGeometry(0.004, 0.012, 0.16, 5).translate(0, -0.06, 0)), M.trim);
      break;
    }
    case 'banner': {
      add(g, G(() => new THREE.CylinderGeometry(0.016, 0.018, 1.65, 8).translate(0, 0.45, 0)), M.wood);
      add(g, G(() => new THREE.SphereGeometry(0.045, 10, 8).translate(0, 1.3, 0)), M.glow);
      add(g, G(() => new THREE.BoxGeometry(0.4, 0.02, 0.02).translate(0.18, 1.2, 0)), M.wood);
      const clothMat = new THREE.MeshStandardMaterial({ map: paintingTexture('glyph', accent, lease), side: THREE.DoubleSide, roughness: 0.8 });
      // Cờ hồn treo trên thanh ngang (y = 1,2): khớp bản lề ở thanh, lay theo gió.
      const flag = new THREE.Group();
      flag.position.set(0, 1.2, 0);
      g.add(flag);
      add(flag, G(() => new THREE.PlaneGeometry(0.36, 0.72, 3, 6).translate(0.18, 0.84, 0)), clothMat, 0, -1.2, 0);
      for (let i = 0; i < 3; i++) add(flag, G(() => new THREE.PlaneGeometry(0.03, 0.2).translate(0.06 + i * 0.12, 0.38, 0.001)), M.trim, 0, -1.2, 0);
      markSwing(flag, { kind: 'banner', len: 0.8, hingeX: true });
      break;
    }
    case 'daggers': {
      const blade = G(() => {
        const b = new THREE.ConeGeometry(0.022, 0.46, 4, 4).scale(1, 1, 0.28).translate(0, 0.3, 0);
        const P = b.attributes.position;
        for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) + Math.pow(Math.max(0, P.getY(i) - 0.07) / 0.46, 2) * 0.06);
        b.computeVertexNormals();
        return b;
      });
      add(g, blade, M.steel);
      add(g, G(() => new THREE.BoxGeometry(0.09, 0.022, 0.03).translate(0, 0.07, 0)), M.trim);
      add(g, G(() => new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6)), M.leather);
      add(g, G(() => new THREE.TorusGeometry(0.02, 0.006, 4, 8).translate(0, -0.07, 0)), M.gold);
      break;
    }
    case 'hammer': {
      add(g, G(() => new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8).translate(0, 0.15, 0)), M.wood);
      add(g, G(() => new THREE.BoxGeometry(0.2, 0.11, 0.11).translate(0, 0.45, 0)), M.steel);
      add(g, G(() => new THREE.CylinderGeometry(0.06, 0.06, 0.13, 8).rotateZ(Math.PI / 2).translate(0.13, 0.45, 0)), M.steel);
      break;
    }
    case 'none':
      break;
  }
  return g;
}
