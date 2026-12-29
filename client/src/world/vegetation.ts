import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { computeVegetationSpots, type VegetationSpecies, type VegetationSpot } from '../../../shared/world/vegetationLayout';
import { addWind, displace, mergeColored } from './shared';

/**
 * Cây cỏ rải tất định theo seed (mọi người chơi thấy giống nhau): mỗi loài một cặp InstancedMesh thân + tán,
 * màu đỉnh trong hình + màu riêng từng cây (instanceColor) cho đỡ đồng loạt.
 */

type Species = VegetationSpecies;

const rngOf = (seed: number) => mulberry32(seed);

// ---------- Hình từng loài (đơn vị: cây cao ~6–9 m với scale 1) ----------

function pineGeo(seed: number) {
  const r = rngOf(seed);
  const trunk = mergeColored([{ geo: new THREE.CylinderGeometry(0.16, 0.34, 3.2, 7).translate(0, 1.6, 0), color: 0x5b3f2a, jitter: 0.25 }]);
  const parts = [];
  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const rad = 2.3 * (1 - t * 0.78);
    const cone = new THREE.ConeGeometry(rad, 2.1 - t * 0.6, 9, 1, true).translate(0, 2.4 + t * 5.0, 0);
    // Rủ nhẹ mép tán + lệch ngẫu nhiên.
    const P = cone.attributes.position;
    for (let k = 0; k < P.count; k++) {
      const y = P.getY(k);
      const d = Math.hypot(P.getX(k), P.getZ(k));
      if (d > rad * 0.6) P.setY(k, y - 0.25 - r() * 0.25);
    }
    cone.computeVertexNormals();
    parts.push({ geo: cone, color: new THREE.Color(0x24493f).lerp(new THREE.Color(0x47705a), t * 0.7), jitter: 0.3 });
  }
  return { trunk, crown: mergeColored(parts), crownH: 2 };
}

function blobCrown(seed: number, center: THREE.Vector3, spread: number, n: number, colA: number, colB: number, size: number) {
  const r = rngOf(seed);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = displace(new THREE.IcosahedronGeometry(size * (0.75 + r() * 0.45), 2), size * 0.18, seed + i, 1.3);
    const a = r() * Math.PI * 2;
    const d = i === 0 ? 0 : spread * (0.5 + r() * 0.5);
    g.scale(1, 0.78, 1);
    const at = new THREE.Vector3(center.x + Math.cos(a) * d, center.y + (r() - 0.3) * size * 0.7, center.z + Math.sin(a) * d);
    g.translate(at.x, at.y, at.z);
    // Pháp tuyến tỏa từ tâm khối lá: tán chuyển sáng tối mềm như mảng mực loang, không lộ mặt tam giác.
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const v = new THREE.Vector3();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).sub(at).normalize();
      N.setXYZ(k, v.x, v.y, v.z);
    }
    parts.push({ geo: g, color: new THREE.Color(colA).lerp(new THREE.Color(colB), r()), jitter: 0.1, seed: seed + i * 7 });
  }
  return mergeColored(parts);
}

function branchyTrunk(seed: number, h: number, color: number, branches: number) {
  const r = rngOf(seed);
  const parts = [{ geo: new THREE.CylinderGeometry(0.22, 0.42, h, 8).translate(0, h / 2, 0), color, jitter: 0.25 }];
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * Math.PI * 2 + r();
    const len = 1.6 + r();
    const b = new THREE.CylinderGeometry(0.08, 0.16, len, 6).translate(0, len / 2, 0);
    b.rotateZ(0.9 + r() * 0.3);
    b.rotateY(a);
    b.translate(0, h * (0.65 + r() * 0.25), 0);
    parts.push({ geo: b, color, jitter: 0.25 });
  }
  return mergeColored(parts);
}

function broadGeo(seed: number) {
  return { trunk: branchyTrunk(seed, 3.4, 0x5e4630, 3), crown: blobCrown(seed, new THREE.Vector3(0, 5.2, 0), 1.7, 6, 0x3c6a4c, 0x7c9d62, 1.8), crownH: 3.5 };
}
function blossomGeo(seed: number) {
  return { trunk: branchyTrunk(seed, 2.8, 0x4a3328, 4), crown: blobCrown(seed, new THREE.Vector3(0, 4.3, 0), 2.0, 7, 0xe9aebf, 0xfbe3e6, 1.45), crownH: 3 };
}
function mapleGeo(seed: number) {
  return { trunk: branchyTrunk(seed, 3.0, 0x4d3426, 3), crown: blobCrown(seed, new THREE.Vector3(0, 4.6, 0), 1.6, 6, 0xb04a34, 0xdd8f4a, 1.6), crownH: 3 };
}
function bushGeo(seed: number) {
  return { trunk: null, crown: blobCrown(seed, new THREE.Vector3(0, 0.55, 0), 0.6, 3, 0x3d6849, 0x6b8e5c, 0.7), crownH: 0.3 };
}

function bambooGeo(seed: number) {
  const r = rngOf(seed);
  const stalks = [];
  const leaves = [];
  const n = 7 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 1.3;
    const h = 6 + r() * 4;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const tilt = (r() - 0.5) * 0.18;
    const segs = Math.floor(h / 0.9);
    for (let k = 0; k < segs; k++) {
      const seg = new THREE.CylinderGeometry(0.075, 0.085, 0.86, 5, 1, true).translate(0, 0.45 + k * 0.9, 0);
      const node = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 5, 1, true).translate(0, 0.9 + k * 0.9, 0);
      for (const g of [seg, node]) {
        g.rotateZ(tilt);
        g.translate(x, 0, z);
      }
      stalks.push({ geo: seg, color: new THREE.Color(0x688f58).lerp(new THREE.Color(0x9fb27a), k / segs), jitter: 0.1 });
      stalks.push({ geo: node, color: 0x55752c, jitter: 0.1 });
    }
    // Chùm lá: mặt phẳng nhọn xòe ra từ nửa trên.
    for (let k = 0; k < 9; k++) {
      const y = h * (0.5 + r() * 0.5);
      const leaf = new THREE.PlaneGeometry(0.16, 1.0, 1, 2);
      const P = leaf.attributes.position;
      for (let q = 0; q < P.count; q++) if (Math.abs(P.getY(q)) > 0.45) P.setX(q, 0);
      leaf.translate(0, 0.5, 0);
      leaf.rotateX(0.9 + r() * 0.6);
      leaf.rotateY(r() * Math.PI * 2);
      leaf.translate(x + Math.sin(tilt) * -y, y, z);
      // Lá mỏng nhận sáng từ trên xuống ở cả hai mặt, tránh mặt sau đen kịt.
      const N = leaf.attributes.normal;
      for (let q = 0; q < N.count; q++) N.setXYZ(q, 0, 1, 0);
      leaves.push({ geo: leaf, color: new THREE.Color(0x4c8052).lerp(new THREE.Color(0x92b070), r()), jitter: 0.2 });
    }
  }
  return { trunk: mergeColored(stalks), crown: mergeColored(leaves), crownH: 5 };
}

function rockGeo(seed: number) {
  const r = rngOf(seed);
  const g = displace(new THREE.DodecahedronGeometry(1, 1), 0.28, seed, 1.1);
  g.scale(1 + r() * 0.6, 0.6 + r() * 0.4, 1 + r() * 0.4);
  const geo = mergeColored([{ geo: g, color: 0x8b867c, jitter: 0.35 }]);
  // Rêu phủ mặt trên.
  const N = geo.attributes.normal;
  const C = geo.attributes.color;
  const moss = new THREE.Color(0x58743c);
  const c = new THREE.Color();
  for (let i = 0; i < N.count; i++) {
    const up = N.getY(i);
    if (up > 0.55) {
      c.setRGB(C.getX(i), C.getY(i), C.getZ(i)).lerp(moss, THREE.MathUtils.smoothstep(up, 0.55, 0.85) * 0.85);
      C.setXYZ(i, c.r, c.g, c.b);
    }
  }
  geo.translate(0, 0.2, 0);
  return { trunk: geo, crown: null, crownH: 0 };
}

// ---------- Rải cây ----------

export class Vegetation {
  readonly group = new THREE.Group();
  /** Tán lá (để bật/tắt bóng đổ theo chất lượng). */
  private meshes: THREE.InstancedMesh[] = [];
  private sources = new Map<THREE.InstancedMesh,{matrices:Float32Array;colors:Float32Array}>();
  private lastX=Infinity;
  private lastZ=Infinity;
  private radius=240;
  private shadowRadius=60;

  // Compact from immutable placement data only when the camera crosses a distance threshold.
  // Cây gần người chơi xếp trước, để lượt vẽ bóng chỉ lấy đúng phần đầu danh sách.
  updateVisible(p:THREE.Vector3,player:THREE.Vector3=p) {
    if ((p.x-this.lastX)**2+(p.z-this.lastZ)**2<64) return;
    this.lastX=p.x;
    this.lastZ=p.z;
    const near=(this.shadowRadius+10)**2;
    for (const [mesh,{matrices,colors}] of this.sources) {
      let n=0;
      const dst=mesh.instanceMatrix.array;
      const tint=mesh.instanceColor!.array;
      for(let pass=0;pass<2;pass++) {
      for(let i=0;i<matrices.length;i+=16) {
        if((matrices[i+12]-p.x)**2+(matrices[i+14]-p.z)**2>this.radius**2) continue;
        if(((matrices[i+12]-player.x)**2+(matrices[i+14]-player.z)**2<near)!==(pass===0)) continue;
        for(let j=0;j<16;j++) dst[n*16+j]=matrices[i+j];
        for(let j=0;j<3;j++) tint[n*3+j]=colors[i/16*3+j];
        n++;
      }
      if(pass===0) mesh.userData.near=n;
      }
      mesh.count=n;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor!.needsUpdate=true;
    }
  }

  constructor(hf: Heightfield) {
    const spots = computeVegetationSpots(hf);

    const crownMat = (wind: number, from: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...extra });
      addWind(m, wind, from);
      return m;
    };
    const trunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    const tint = (base: number, varAmt: number) => (r: () => number) =>
      new THREE.Color(base).offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * varAmt, (r() - 0.5) * varAmt);

    this.addSpecies('pine', spots.pine, pineGeo, trunkMat, crownMat(0.05, 2.5), tint(0xffffff, 0.2));
    this.addSpecies('broad', spots.broad, broadGeo, trunkMat, crownMat(0.06, 3), tint(0xffffff, 0.25));
    this.addSpecies('blossom', spots.blossom, blossomGeo, trunkMat, crownMat(0.07, 2.5, { emissive: new THREE.Color(0x3a1020), roughness: 0.7 }), tint(0xffffff, 0.12));
    this.addSpecies('maple', spots.maple, mapleGeo, trunkMat, crownMat(0.06, 2.5), tint(0xffffff, 0.2));
    this.addSpecies('bush', spots.bush, bushGeo, trunkMat, crownMat(0.08, 0.2), tint(0xffffff, 0.25));
    const bambooLeaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    addWind(bambooLeaf, 0.12, 3, undefined, true);
    const bambooStalk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    addWind(bambooStalk, 0.035, 2);
    this.addSpecies('bamboo', spots.bamboo, bambooGeo, bambooStalk, bambooLeaf, tint(0xffffff, 0.15));
    this.addSpecies('rock', spots.rock, rockGeo, rockMat, null, tint(0xffffff, 0.15));
    this.group.name = 'vegetation';
  }

  /** Mỗi loài 3 biến thể hình dạng, chia đều các cây. */
  private addSpecies(
    name: Species,
    spots: VegetationSpot[],
    build: (seed: number) => { trunk: THREE.BufferGeometry | null; crown: THREE.BufferGeometry | null; crownH: number },
    trunkMat: THREE.Material,
    crownMat: THREE.Material | null,
    tint: (r: () => number) => THREE.Color,
  ): void {
    const variants = 3;
    const r = mulberry32(name.length * 131 + spots.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let v = 0; v < variants; v++) {
      const list = spots.filter((_, i) => i % variants === v);
      if (!list.length) continue;
      const geo = build(v * 17 + name.length);
      for (const [g, mat, part] of [[geo.trunk, trunkMat, 'trunk'], [geo.crown, crownMat, 'crown']] as const) {
        if (!g || !mat) continue;
        const im = new THREE.InstancedMesh(g, mat, list.length);
        list.forEach((s, i) => {
          q.setFromAxisAngle(up, s.rot);
          // Chìm gốc xuống chút để không lơ lửng trên dốc.
          m4.compose(new THREE.Vector3(s.x, s.y - 0.15 * s.s, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
          im.setMatrixAt(i, m4);
          im.setColorAt(i, part === 'crown' || name === 'rock' ? tint(r) : new THREE.Color(1, 1, 1));
        });
        im.castShadow = true;
        im.receiveShadow = true;
        let full = 0;
        im.onBeforeShadow = () => {
          full = im.count;
          im.count = Math.min(full, im.userData.near ?? full);
        };
        im.onAfterShadow = () => { im.count = full; };
        im.name = `${name}-${part}-${v}`;
        im.computeBoundingSphere();
        this.sources.set(im,{matrices:new Float32Array(im.instanceMatrix.array),colors:new Float32Array(im.instanceColor!.array)});
        this.meshes.push(im);
        this.group.add(im);
      }
    }
  }

  /** Bán kính vẽ cây và bán kính cây đổ bóng (0 = cây không đổ bóng). */
  setRange(radius: number, shadowRadius: number): void {
    this.radius=radius;
    this.shadowRadius=shadowRadius;
    this.lastX=Infinity;
    for (const m of this.meshes) m.castShadow = shadowRadius > 0;
  }
}
