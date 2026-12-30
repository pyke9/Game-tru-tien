import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { computeVegetationSpots, type VegetationSpecies, type VegetationSpot } from '../../../shared/world/vegetationLayout';
import { LodInstances } from './lodInstances';
import { barkTexture, foliageAtlas, LEAF_CUT } from './foliageAtlas';
import { displace, mergeColored, seeThrough, addWind, treeFade } from './shared';
import { rockMaterial } from './rocks';
import { OLD_TREE } from '../../../shared/world/scenery';
import { ancientTree, blossomTree, broadTree, bush, mapleTree, pineTree } from './treeShapes';

/**
 * Cây cỏ rải tất định theo seed (mọi người chơi thấy giống nhau): mỗi loài một cặp InstancedMesh thân + tán,
 * màu đỉnh trong hình + màu riêng từng cây (instanceColor) cho đỡ đồng loạt.
 */

type Species = VegetationSpecies;

const rngOf = (seed: number) => mulberry32(seed);

// ---------- Tre dựng ở đây, các cây khác ở `treeShapes.ts` ----------

function bambooGeo(seed: number, low = false) {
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
    // Nhìn xa không thấy đốt tre: mỗi thân một ống liền.
    if (low) {
      const pole = new THREE.CylinderGeometry(0.08, 0.085, segs * 0.9, 4, 1, true).translate(0, segs * 0.45, 0).rotateZ(tilt);
      stalks.push({ geo: pole.translate(x, 0, z), color: new THREE.Color(0x688f58).lerp(new THREE.Color(0x9fb27a), 0.5), jitter: 0.1 });
    }
    for (let k = 0; !low && k < segs; k++) {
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
  return { trunk: mergeColored(stalks), crown: mergeColored(leaves) };
}

function rockGeo(seed: number) {
  const r = rngOf(seed);
  const g = displace(new THREE.DodecahedronGeometry(1, 1), 0.28, seed, 1.1);
  g.scale(1 + r() * 0.6, 0.6 + r() * 0.4, 1 + r() * 0.4);
  const geo = mergeColored([{ geo: g, color: 0x8b867c, jitter: 0.35 }]);
  geo.translate(0, 0.2, 0);
  return { trunk: geo, crown: null };
}

/** Nắng chiếu từ phía sau xuyên qua lá: nhìn về phía mặt trời thì mép và khe tán sáng lên. Gọi sau `addWind`. */
function glowThrough(mat: THREE.Material): void {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 0.95, 0.6) * directionalLights[0].color * pow(max(0.0, dot(-geometryViewDir, directionalLights[0].direction)), 3.0) * 0.04;
      #endif`);
  };
  mat.customProgramCacheKey = () => `${key}|glow`;
}

// ---------- Rải cây ----------

/** Cây xa hơn mức này (m) dùng tán thưa đỉnh. */
const TREE_FAR = 45;

export class Vegetation {
  readonly group = new THREE.Group();
  private readonly lods: LodInstances[] = [];
  private lastX = Infinity;
  private lastZ = Infinity;
  private radius = 240;
  private shadowRadius = 60;

  /** Xếp lại danh sách cây khi camera đã dời đủ xa. */
  updateVisible(p: THREE.Vector3, player: THREE.Vector3 = p): void {
    if ((p.x - this.lastX) ** 2 + (p.z - this.lastZ) ** 2 < 64) return;
    this.lastX = p.x;
    this.lastZ = p.z;
    for (const l of this.lods) l.update(p, player, { far: TREE_FAR, radius: this.radius + 8, shadow: this.shadowRadius });
  }

  constructor(hf: Heightfield) {
    const spots = computeVegetationSpots(hf);

    const crownMat = (wind: number, from: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: foliageAtlas(), alphaTest: LEAF_CUT, side: THREE.DoubleSide, roughness: 0.85, ...extra });
      m.color.setScalar(1.22);
      addWind(m, wind, from, undefined, true);
      glowThrough(m);
      seeThrough(m, true);
      return m;
    };
    const trunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: barkTexture(), roughness: 0.95 });
    // Thân uốn theo gió cùng mức với tán, nếu không lá rời khỏi cành.
    addWind(trunkMat, 0.05, 2.5);
    seeThrough(trunkMat, true);
    const rockMat = rockMaterial(true);
    const tint = (base: number, varAmt: number) => (r: () => number) =>
      new THREE.Color(base).offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * varAmt, (r() - 0.5) * varAmt);

    this.addSpecies('pine', spots.pine, pineTree, trunkMat, crownMat(0.05, 2.5), tint(0xffffff, 0.2));
    const leafMat = crownMat(0.05, 2.5);
    this.addSpecies('broad', spots.broad, broadTree, trunkMat, leafMat, tint(0xffffff, 0.25));
    this.addSpecies('blossom', spots.blossom, blossomTree, trunkMat, crownMat(0.05, 2.5, { emissive: new THREE.Color(0x1c080e), roughness: 0.7 }), tint(0xffffff, 0.12));
    this.addSpecies('maple', spots.maple, mapleTree, trunkMat, crownMat(0.05, 2.5), tint(0xffffff, 0.2));
    this.addSpecies('bush', spots.bush, bush, trunkMat, crownMat(0.08, 0.2), tint(0xffffff, 0.25));
    const bambooLeaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    addWind(bambooLeaf, 0.12, 3, undefined, true);
    const bambooStalk = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    addWind(bambooStalk, 0.035, 2);
    seeThrough(bambooLeaf, true);
    seeThrough(bambooStalk, true);
    this.addSpecies('bamboo', spots.bamboo, bambooGeo, bambooStalk, bambooLeaf, tint(0xffffff, 0.15));
    this.addSpecies('rock', spots.rock, rockGeo, rockMat, null, tint(0xffffff, 0.15));
    // Cổ thụ ở khúc cua: một cây duy nhất nên không cần bản xa.
    const old = ancientTree(7, false, 1, OLD_TREE.lean);
    const oldTree = new THREE.Group();
    for (const [g, m] of [[old.trunk!, trunkMat], [old.crown!, leafMat]] as const) {
      const part = new THREE.Mesh(g, m);
      part.castShadow = part.receiveShadow = true;
      oldTree.add(part);
    }
    oldTree.position.set(OLD_TREE.x, hf.heightAt(OLD_TREE.x, OLD_TREE.z), OLD_TREE.z);
    oldTree.scale.setScalar(OLD_TREE.scale);
    oldTree.name = 'old-tree';
    this.group.add(oldTree);
    this.group.name = 'vegetation';
  }

  /** Mỗi loài 3 biến thể hình dạng, chia đều các cây. */
  private addSpecies(
    name: Species,
    spots: VegetationSpot[],
    build: (seed: number, low?: boolean) => { trunk: THREE.BufferGeometry | null; crown: THREE.BufferGeometry | null },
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
      const thin = name === 'rock' ? null : build(v * 17 + name.length, true);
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
        im.name = `${name}-${part}-${v}`;
        im.computeBoundingSphere();
        const sparse = thin && (part === 'crown' ? thin.crown : thin.trunk);
        const far = sparse && new THREE.InstancedMesh(sparse, mat, list.length);
        if (far) {
          far.instanceColor = im.instanceColor!.clone() as THREE.InstancedBufferAttribute;
          far.castShadow = far.receiveShadow = true;
          far.name = `${im.name}-xa`;
        }
        const lod = new LodInstances(im, far);
        this.lods.push(lod);
        this.group.add(...lod.meshes);
      }
    }
  }

  /** Bán kính vẽ cây và bán kính cây đổ bóng (0 = cây không đổ bóng). */
  setRange(radius: number, shadowRadius: number): void {
    this.radius=radius;
    treeFade.value=radius;
    this.shadowRadius=shadowRadius;
    this.lastX=Infinity;
    for (const l of this.lods) for (const m of l.meshes) m.castShadow = shadowRadius > 0;
  }
}
