import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import { ALTAR, ALTAR_FLOOR, ALTAR_PILLAR, altarPillars } from '../../../shared/world/altar';

const TEX = 1024;

/** Mặt lôi đài: đá xám lát vòng, thái cực ở tâm và tám quẻ ở vành ngoài. Vẽ một lần lên canvas. */
function floorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEX;
  const g = canvas.getContext('2d')!;
  const px = (m: number) => (m / ALTAR_FLOOR) * (TEX / 2);
  g.translate(TEX / 2, TEX / 2);
  g.fillStyle = '#6f7172';
  g.fillRect(-TEX / 2, -TEX / 2, TEX, TEX);
  // Phiến đá so le theo từng vòng.
  const ring = 1.7;
  for (let k = 9; k >= 1; k--) {
    const r = k * ring;
    const n = Math.max(6, Math.round((r * Math.PI * 2) / 2.4));
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2;
      const shade = 98 + ((i * 37 + k * 53) % 26);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, px(r), a, a + (Math.PI * 2) / n);
      g.closePath();
      g.fillStyle = `rgb(${shade},${shade + 2},${shade + 3})`;
      g.fill();
      g.strokeStyle = '#4b4d50';
      g.lineWidth = 3;
      g.stroke();
    }
  }
  const circle = (r: number, w: number, color: string) => {
    g.beginPath();
    g.arc(0, 0, px(r), 0, Math.PI * 2);
    g.lineWidth = w;
    g.strokeStyle = color;
    g.stroke();
  };
  const brass = '#a68a4e';
  circle(16, 9, brass);
  circle(12.6, 4, brass);
  circle(4.2, 7, brass);
  // Thái cực giữa đài, cũng là chỗ đứng để dẫn kiếp.
  const R = px(4);
  g.fillStyle = '#c9c6b8';
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2f3439';
  g.beginPath();
  g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
  g.arc(0, R / 2, R / 2, Math.PI / 2, -Math.PI / 2, true);
  g.arc(0, -R / 2, R / 2, Math.PI / 2, -Math.PI / 2);
  g.fill();
  for (const [y, c] of [[-R / 2, '#c9c6b8'], [R / 2, '#2f3439']] as const) {
    g.fillStyle = c;
    g.beginPath(); g.arc(0, y, R / 7, 0, Math.PI * 2); g.fill();
  }
  // Tám quẻ: ba vạch, vạch đứt hoặc liền theo bit.
  g.fillStyle = brass;
  [7, 3, 5, 1, 0, 4, 2, 6].forEach((bits, i) => {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    for (let row = 0; row < 3; row++) {
      const y = -px(13.4 + row * 0.75);
      const w = px(3);
      if (bits & (1 << row)) g.fillRect(-w / 2, y, w, px(0.38));
      else { g.fillRect(-w / 2, y, w * 0.42, px(0.38)); g.fillRect(w * 0.08, y, w * 0.42, px(0.38)); }
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Nền lôi đài bám địa hình và tám trụ khắc phù. */
export function buildAltar(hf: Heightfield): THREE.Group {
  const group = new THREE.Group();
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const rings = 34;
  const seg = 96;
  for (let r = 0; r <= rings; r++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const d = (r / rings) * ALTAR_FLOOR;
    const x = ALTAR.x + Math.sin(a) * d;
    const z = ALTAR.z + Math.cos(a) * d;
    pos.push(x, hf.heightAt(x, z) + (r === rings ? -0.15 : 0.035), z);
    uv.push(0.5 + (Math.sin(a) * d) / ALTAR_FLOOR / 2, 0.5 - (Math.cos(a) * d) / ALTAR_FLOOR / 2);
    if (r < rings && i < seg) {
      const k = r * (seg + 1) + i;
      index.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: floorTexture(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  mesh.receiveShadow = true;
  group.add(mesh);

  const { radius: r, height: h } = ALTAR_PILLAR;
  const stone = new THREE.MeshStandardMaterial({ color: 0x74777a, roughness: 0.88, flatShading: true });
  const rune = new THREE.MeshStandardMaterial({ color: 0x5b4b86, emissive: 0x8f7bff, emissiveIntensity: 1.1 });
  const parts: [THREE.BufferGeometry, THREE.Material, number, number][] = [
    [new THREE.CylinderGeometry(r * 1.35, r * 1.55, 0.7, 8), stone, 0.1, 0],
    [new THREE.CylinderGeometry(r * 0.72, r, h, 8), stone, h / 2, 0],
    [new THREE.CylinderGeometry(r * 1.15, r * 0.8, 0.4, 8), stone, h + 0.1, 0],
    [new THREE.OctahedronGeometry(0.42), rune, h + 0.95, 0],
    ...[1.5, 2.5, 3.5].map((y): [THREE.BufferGeometry, THREE.Material, number, number] => [new THREE.BoxGeometry(0.34, 0.5, 0.12), rune, y, -r * 0.86]),
  ];
  const pillars = altarPillars();
  const m = new THREE.Matrix4();
  for (const [g, mat, y, out] of parts) {
    const inst = new THREE.InstancedMesh(g, mat, pillars.length);
    pillars.forEach((p, i) => {
      m.makeRotationY(p.yaw).setPosition(p.x + Math.sin(p.yaw) * out, hf.heightAt(p.x, p.z) + y, p.z + Math.cos(p.yaw) * out);
      inst.setMatrixAt(i, m);
    });
    inst.castShadow = inst.receiveShadow = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return group;
}
