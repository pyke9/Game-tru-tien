import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { buildings, RAIL_HEIGHT, STAIR_RISE, STAIR_RUN, type Building, type Part } from '../../../shared/world/buildings';
import { curvedRoof, lantern, MAT, mesh, ROOF_TILE } from './architecture';

/** Dựng hình từng mảnh của bộ kiến trúc; số đo lấy nguyên từ `shared/world/buildings.ts`. */
function part(p: Part, b: Building): THREE.Object3D {
  const g = new THREE.Group();
  switch (p.kind) {
    case 'column': {
      g.add(mesh(new THREE.CylinderGeometry(p.r * 0.92, p.r, p.h, 12), MAT.red, p.x, p.y + p.h / 2, p.z));
      // Đế đá chỉ có ở cột chạm nền.
      if (p.r > 0.3) g.add(mesh(new THREE.CylinderGeometry(p.r * 1.35, p.r * 1.5, 0.5, 12), MAT.darkStone, p.x, 0.15, p.z));
      break;
    }
    case 'slab': {
      const h = p.top - p.bottom;
      g.add(mesh(new THREE.BoxGeometry(p.w, h - 0.18, p.d), MAT.darkStone, p.x, p.bottom + (h - 0.18) / 2, p.z));
      g.add(mesh(new THREE.BoxGeometry(p.w, 0.18, p.d), MAT.stone, p.x, p.top - 0.09, p.z));
      break;
    }
    case 'stairs':
      for (let i = 1; i <= p.steps; i++) g.add(mesh(new THREE.BoxGeometry(p.w, 2, STAIR_RUN + 0.02), MAT.stone, p.x, p.top - i * STAIR_RISE - 1, p.z + (i - 0.5) * STAIR_RUN));
      break;
    case 'rail': {
      const r = new THREE.Group();
      const n = Math.max(1, Math.round(p.w / 1.6));
      for (let i = 0; i <= n; i++) r.add(mesh(new THREE.BoxGeometry(0.16, RAIL_HEIGHT + 0.12, 0.16), MAT.red, -p.w / 2 + (i * p.w) / n, (RAIL_HEIGHT + 0.12) / 2, 0));
      for (const y of [RAIL_HEIGHT - 0.06, RAIL_HEIGHT * 0.45]) r.add(mesh(new THREE.BoxGeometry(p.w, 0.09, 0.09), MAT.red, 0, y, 0, false));
      r.position.set(p.x, p.y, p.z);
      r.rotation.y = (p.turn * Math.PI) / 2;
      g.add(r);
      break;
    }
    case 'beam':
      g.add(mesh(new THREE.BoxGeometry(p.w, 0.42, p.d), MAT.red, p.x, p.y, p.z));
      g.add(mesh(new THREE.BoxGeometry(p.w - 0.3, 0.12, p.d + 0.06), MAT.gold, p.x, p.y - 0.26, p.z, false));
      break;
    case 'roof':
      g.add(mesh(curvedRoof(p.w, p.d, p.h, 0.7, b.roofColor), ROOF_TILE, p.x, p.y, p.z));
      g.add(mesh(new THREE.BoxGeometry(p.w * 0.2, 0.16, 0.2), MAT.gold, p.x, p.y + p.h, p.z, false));
      break;
    case 'lantern': {
      const l = lantern(0.85);
      l.position.set(p.x, p.y, p.z);
      g.add(l);
    }
  }
  return g;
}

export function createBuildings(hf: Heightfield): THREE.Group[] {
  return buildings(hf).map((b) => {
    const g = new THREE.Group();
    g.name = b.id;
    for (const p of b.parts) g.add(part(p, b));
    g.position.set(b.x, b.baseY, b.z);
    g.rotation.y = b.rot;
    return g;
  });
}
