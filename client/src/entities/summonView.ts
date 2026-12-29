import * as THREE from 'three';
import { getMonster } from '../../../shared/data/monsters';
import { getSummon } from '../../../shared/data/summons';
import type { SummonInfo } from '../../../shared/protocol';
import { MonsterView } from './avatar';

export class SummonView extends MonsterView {
  private aura: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(id: number, level: number, public info: SummonInfo) {
    const def = getSummon(info.summonId)!;
    super(id, { ...getMonster(def.model)!, noElement: true, name: info.name, color: def.color, scale: 0.85, aggressive: false }, level);
    this.aura = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.64, 48),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.06;
    this.root.add(this.aura);
  }

  override setHp(pct: number): void {
    super.setHp(pct);
    this.hpBar.sprite.visible = !this.dead;
  }

  override dispose(): void {
    this.aura.geometry.dispose();
    this.aura.material.dispose();
    super.dispose();
  }
}
