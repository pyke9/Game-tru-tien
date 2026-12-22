import * as THREE from 'three';
import type { DeployableTuple } from '../../../shared/protocol';
import type { Heightfield } from '../../../shared/terrain';
import { floorAt } from '../../../shared/structures';

export function zoneRing([, x, z, radius]: DeployableTuple, hf: Heightfield): THREE.RingGeometry {
  const ring = new THREE.RingGeometry(Math.max(0, radius - 0.16), radius, 128);
  ring.rotateX(-Math.PI / 2);
  const pos = ring.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = x + pos.getX(i), pz = z + pos.getZ(i);
    const ground = hf.heightAt(px, pz);
    pos.setXYZ(i, px, Math.max(ground, floorAt(hf, px, pz, ground)) + 0.06, pz);
  }
  ring.computeBoundingSphere();
  return ring;
}

export class DeployableView {
  private rings = new Map<number, THREE.Mesh>();
  private material = new THREE.MeshBasicMaterial({
    color: 0x65eede, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
  });

  constructor(private scene: THREE.Scene) {}

  sync(rows: DeployableTuple[], hf: Heightfield): void {
    const visible = new Set(rows.map(row => row[0]));
    for (const [id, mesh] of this.rings) if (!visible.has(id)) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      this.rings.delete(id);
    }
    for (const row of rows) if (!this.rings.has(row[0])) {
      const mesh = new THREE.Mesh(zoneRing(row, hf), this.material);
      this.rings.set(row[0], mesh);
      this.scene.add(mesh);
    }
  }

  dispose(): void {
    for (const mesh of this.rings.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    this.rings.clear();
    this.material.dispose();
  }
}
