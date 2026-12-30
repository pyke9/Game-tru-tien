import * as THREE from 'three';
import { getMonster } from '../../../shared/data/monsters';
import { getSummon } from '../../../shared/data/summons';
import type { SummonInfo } from '../../../shared/protocol';
import { defaultAppearance } from '../../../shared/appearance';
import { getSect } from '../../../shared/data/sects';
import { MonsterView } from './avatar';
import { proceduralFactory, type ModelFactory } from './modelApi';
import { monsterSpectre, personSpectre, type PersonLook, type SpectreLook } from './spectre';

export const GHOST_LOOK: SpectreLook = { body: 0x1f9c78, edge: 0x9dffe0, keep: 0.12, alpha: [0.34, 0.95], eyes: 0xeafff6 };
export const CLONE_LOOK: SpectreLook = { body: 0x8c1230, edge: 0xff4a72, keep: 0.22, eyes: 0xffd0da };

/** Phân thân mang hình chủ nhân, hồn ma là bóng áo giáp Ngân Linh; vật triệu hồi khác giữ hình quái. */
function summonFactory(summonId: string, owner?: PersonLook): ModelFactory {
  if (summonId === 'phan_than') {
    const who = owner ?? { sect: getSect('huyet_anh')!, appearance: defaultAppearance('huyet_anh'), gear: null };
    return { ...proceduralFactory, monster: () => personSpectre(who, CLONE_LOOK, 1) };
  }
  if (summonId === 'hon_ma') return { ...proceduralFactory, monster: () => monsterSpectre(proceduralFactory.monster({ ...getMonster('ngan_linh')!, scale: 1.1 }), GHOST_LOOK) };
  return proceduralFactory;
}

/** Khóa hình dáng chủ nhân; chỉ phân thân mang hình chủ. */
const looks = (summonId: string, o?: PersonLook): string => (summonId === 'phan_than' && o ? JSON.stringify([o.sect.id, o.appearance, o.gear]) : '');

export class SummonView extends MonsterView {
  private readonly worn: string;
  private aura: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(id: number, level: number, public info: SummonInfo, owner?: PersonLook) {
    const def = getSummon(info.summonId)!;
    super(id, { ...getMonster(def.model)!, noElement: true, name: info.name, color: def.color, scale: 0.85, aggressive: false }, level, summonFactory(info.summonId, owner));
    this.worn = looks(info.summonId, owner);
    this.aura = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.64, 48),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    this.aura.rotation.x = -Math.PI / 2;
    this.aura.position.y = 0.06;
    this.root.add(this.aura);
  }

  /** Chủ vừa hiện ra, đổi chủ hoặc đổi đồ: phân thân phải dựng lại. Chủ khuất tầm nhìn thì giữ hình đang có. */
  outdated(owner?: PersonLook): boolean {
    const want = looks(this.info.summonId, owner);
    return want !== '' && want !== this.worn;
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
