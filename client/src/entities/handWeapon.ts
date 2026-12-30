import * as THREE from 'three';
import type { VisualDef, WeaponKind } from '../../../shared/data/visuals';
import type { Mats } from './characterParts';
import { GearKit, buildGearWeapon } from './gearParts';
import { shadowCaster } from './rig';

/** Mảnh vũ khí đã tải từ GLB, theo kiểu dựng của món đồ. */
const files = new Map<string, { part: THREE.Object3D; worn?: THREE.Object3D }>();
export function registerWeaponModel(shape: string, part: THREE.Object3D | undefined, worn?: THREE.Object3D): void {
  if (part) files.set(shape, { part, worn });
  else console.warn('[model] File vũ khí thiếu mảnh', { shape });
}

/** Ba bản của một món vũ khí (tay, lưng, dưới chân khi bay) cho người GLB, tạm dùng tới khi có model vũ khí riêng. */
export interface HandWeapon {
  visId: string;
  /** Trục chuôi tới ngọn là +X, như file kiếm. */
  hand: THREE.Group;
  back: THREE.Group;
  /** Món thứ hai cầm tay trái (song nhận), null nếu chỉ có một. */
  off: THREE.Group | null;
  fly: THREE.Group;
  /** Bản từ GLB: `fly` đã đặt sẵn cỡ và hướng. */
  placed: boolean;
  /** Món đeo lưng là đồ riêng (đàn), vẫn ở trên lưng khi rút vũ khí. */
  worn: boolean;
  mats: THREE.MeshStandardMaterial[];
  onDispose(f: () => void): void;
  dispose(): void;
}

/** Chiều dài (mét) của bản dưới chân lúc bay và mặt quay lên: 1 là +Z, -1 là -Z. */
const FLY: Record<WeaponKind, readonly [length: number, up: 1 | -1]> = { sword: [1.7, -1], staff: [2, -1], daggers: [1.5, -1], fan: [1.1, -1], talisman: [1.15, 1], banner: [1.9, -1] };

/** Dựng từ GLB: lưới dùng chung, vật liệu riêng từng người, nhuộm theo màu của món đồ. */
function fromFile(vis: VisualDef, { part, worn }: { part: THREE.Object3D; worn?: THREE.Object3D }): HandWeapon {
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const [main, dark, accent] = vis.palette;
  const adopt = (src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    let m = own.get(src);
    if (m) return m;
    m = src.clone();
    own.set(src, m);
    if (m.name.startsWith('Art')) {
      // Màu đã vẽ sẵn theo bậc trong file; bậc cao hơn chỉ ngả sang màu phụ của món đồ.
      if (vis.tier > 3) m.color.lerp(new THREE.Color(dark), 0.45);
      return m;
    }
    if (m.name === 'Edge') m.color.setHex(main).lerp(new THREE.Color(0xffffff), 0.35);
    else if (m.name === 'Blade') m.color.setHex(vis.tier < 3 ? main : dark);
    else m.color.setHex(m.name === 'Accent' ? accent : dark);
    // Bậc cao dùng màu phụ rất sáng: hạ xuống để thân lưỡi, chắn tay, chuôi còn tách nhau.
    if (vis.tier > 3 && m.name !== 'Edge' && m.name !== 'Accent') m.color.multiplyScalar(m.name === 'Guard' ? 0.4 : 0.14);
    // Ảnh vân gốc đã tối sẵn, nhân bù để không thành đen.
    if (m.map) m.color.multiplyScalar(1.8);
    if (m.name === 'Accent' && vis.tier >= 3) m.emissive.setHex(accent).multiplyScalar(0.6);
    return m;
  };
  const copy = (from = part): THREE.Group => {
    const g = new THREE.Group();
    const o = from.clone(true);
    o.scale.multiplyScalar(vis.size);
    const pieces: THREE.Mesh[] = [];
    o.traverse((x) => {
      if (!(x instanceof THREE.Mesh)) return;
      x.material = adopt(x.material as THREE.MeshStandardMaterial);
      pieces.push(x);
    });
    g.add(o);
    const caster = shadowCaster(pieces);
    if (caster) pieces[0].parent!.add(caster);
    else for (const p of pieces) p.castShadow = true;
    return g;
  };
  const box = new THREE.Box3();
  const mid = (g: THREE.Group) => box.setFromObject(g).getCenter(new THREE.Vector3());
  const pair = vis.weaponKind === 'daggers';
  const back = new THREE.Group();
  // Song nhận bắt chéo sau thắt lưng, mỗi món lùi nửa chiều dài để giao nhau ở giữa.
  for (const s of pair ? [1, -1] : [0]) {
    const o = copy(worn);
    if (s) {
      const half = mid(o).x;
      o.rotation.z = s * 0.85;
      o.position.set(-half * Math.cos(0.85), -s * half * Math.sin(0.85), s * 0.012);
    }
    back.add(o);
  }
  const [hand, off] = [copy(), pair ? copy() : null];
  // Lúc bay đứng trên món vũ khí phóng to (hoặc trên đàn): đặt giữa, nằm ngang, mặt chính lên trên.
  const under = copy(worn);
  const [length, up] = worn ? ([1.45, 1] as const) : FLY[vis.weaponKind ?? 'sword'];
  under.position.copy(mid(under)).negate();
  const size = box.getSize(new THREE.Vector3());
  const fly = new THREE.Group();
  fly.add(under);
  fly.scale.setScalar(length / Math.max(size.x, size.y));
  // Ngọn hướng ra trước (+Z của người), mặt chính hướng lên.
  fly.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(up, 0, 0).cross(new THREE.Vector3(0, up, 0)), new THREE.Vector3(up, 0, 0), new THREE.Vector3(0, up, 0)));
  const mats = [...own.values()];
  const after: (() => void)[] = [];
  return {
    visId: vis.id, hand, back, off, fly, mats, placed: true, worn: !!worn,
    onDispose: (f) => void after.push(f),
    dispose() {
      for (const o of [hand, back, off, fly]) o?.removeFromParent();
      for (const f of after) f();
      for (const m of mats) m.dispose();
    },
  };
}

export function handWeapon(vis: VisualDef, accent: number): HandWeapon {
  const file = files.get(vis.baseShape ?? vis.shape);
  if (file) return fromFile(vis, file);
  const std = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const base = {
    gold: std(0xd8b060, 0.3, 0.8),
    steel: std(0xc8d0da, 0.3, 0.6),
    wood: std(0x5a3a22, 0.8),
    leather: std(0x3a2618, 0.65),
    trim: std(accent, 0.6),
    robeDark: std(0x2a1e48, 0.8),
    glow: new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.2 }),
  };
  const kit = new GearKit(base as unknown as Mats, accent);
  const turn = (): THREE.Group => {
    const outer = new THREE.Group();
    const inner = buildGearWeapon(vis, kit);
    inner.rotation.z = -Math.PI / 2;
    outer.add(inner);
    outer.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    return outer;
  };
  const [hand, back, fly] = [turn(), turn(), turn()];
  const mats = [...kit.mats, ...Object.values(base)];
  const after: (() => void)[] = [];
  return {
    visId: vis.id,
    hand,
    back,
    off: null,
    fly,
    placed: false,
    worn: false,
    mats,
    onDispose: (f) => void after.push(f),
    dispose() {
      for (const o of [hand, back, fly]) o.removeFromParent();
      for (const f of after) f();
      for (const m of mats) m.dispose();
      kit.lease.releaseAll();
    },
  };
}
