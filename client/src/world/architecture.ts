import { HUNTING_GROUNDS } from '../../../shared/data/monsters';
import * as THREE from 'three';
import { SPAWN_PLATEAU_HEIGHT } from '../../../shared/constants';
import { SECTS } from '../../../shared/data/sects';
import type { Heightfield } from '../../../shared/terrain';
import { PLAZA_RADIUS, addWind, displace, globalUniforms, syncSeeThrough } from './shared';

/**
 * Kiến trúc tiên môn dựng bằng code (không asset ngoài): mái cong vểnh góc lợp ngói, cột son, đèn lồng,
 * cổng tam quan, đình, chính điện, đỉnh hương, cờ phướn sáu môn phái, sàn đá khắc vòng.
 * Công trình chỉ để trang trí (chưa có va chạm), nên đặt ở rìa, không chắn đường chính.
 */

export const MAT = {
  red: new THREE.MeshStandardMaterial({ color: 0x9a2a1f, roughness: 0.55 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x4a2a1c, roughness: 0.7 }),
  stone: new THREE.MeshStandardMaterial({ color: 0xc9c2b2, roughness: 0.85 }),
  darkStone: new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 0.75, roughness: 0.3 }),
  bronze: new THREE.MeshStandardMaterial({ color: 0x6d5a3a, metalness: 0.8, roughness: 0.4 }),
  jade: new THREE.MeshStandardMaterial({ color: 0x6fbfa0, roughness: 0.3, metalness: 0.1 }),
  lantern: new THREE.MeshStandardMaterial({ color: 0xff5a2a, emissive: new THREE.Color(0xff6a20), emissiveIntensity: 2.2, roughness: 0.6 }),
  lanternGlow: new THREE.MeshBasicMaterial({ color: 0xffc070 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xf3e6c8, emissive: new THREE.Color(0xffd890), emissiveIntensity: 1.4 }),
};

/** Ngói: màu lam đen, có sọc rãnh ngói theo chiều dốc (màu đỉnh). */
export const ROOF_TILE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide });

/** Đèn kiến trúc bật ở bình minh/hoàng hôn/đêm, tắt ban ngày. */
export function setNightLights(on: boolean): void {
  MAT.lantern.emissiveIntensity = on ? 2.2 : 0.08;
  MAT.paper.emissiveIntensity = on ? 1.4 : 0.03;
  MAT.lanternGlow.opacity = on ? 1 : 0.08;
  MAT.lanternGlow.transparent = !on;
  syncSeeThrough();
}

/**
 * Mái chóp (hip roof) cong kiểu Á Đông: mặt lõm, 4 góc vểnh lên.
 * w, d = kích thước đáy (đã gồm phần mái đua), h = chiều cao, curl = độ vểnh góc.
 */
export function curvedRoof(w: number, d: number, h: number, curl = 0.9, color = 0x2d3f4f): THREE.BufferGeometry {
  const seg = 24;
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const P = geo.attributes.position;
  const col: number[] = [];
  const base = new THREE.Color(color);
  const ridgeTop = 0.18; // nóc mái dạng đường thẳng dọc trục dài
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i);
    const v = P.getZ(i);
    // Khoảng cách tới "nóc" (đoạn thẳng trên trục x), chuẩn hóa 0 (nóc) .. 1 (mép).
    const au = Math.max(0, Math.abs(u) - ridgeTop) / (1 - ridgeTop);
    const e = Math.max(au, Math.abs(v));
    // Mặt lõm: y = h * (1 - e)^1.6, cộng vểnh ở mép (đặc biệt góc).
    let y = h * Math.pow(1 - e, 1.7);
    const corner = Math.pow(Math.min(1, Math.abs(u)) * Math.abs(v), 2.2);
    y += curl * Math.pow(e, 6) * (0.25 + corner * 1.6);
    P.setXYZ(i, (u * w) / 2, y, (v * d) / 2);
    // Sọc ngói theo hướng vuông góc với mép gần nhất.
    const stripeCoord = au > Math.abs(v) ? v * d : u * w;
    const stripe = 0.82 + 0.18 * Math.abs(Math.sin(stripeCoord * 5.5));
    const c = base.clone().multiplyScalar(stripe * (0.9 + 0.2 * (1 - e)));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  return geo;
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Đèn lồng treo: thân phát sáng (bloom), chóp + đáy gỗ, tua. */
export function lantern(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10).scale(1, 1.2, 1), MAT.lantern);
  g.add(body);
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10), MAT.darkWood, 0, 0.4, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.1, 10), MAT.darkWood, 0, -0.4, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.35, 4), MAT.gold, 0, -0.62, 0, false));
  g.scale.setScalar(scale);
  return g;
}

/** Đình (pavilion) mở bốn phía: bệ đá có bậc, cột son, xà, mái 1–2 tầng, đèn lồng ở góc. */
export function pavilion(size = 6, tiers = 2, roofColor = 0x2d3f4f): THREE.Group {
  const g = new THREE.Group();
  const s = size;
  g.add(mesh(new THREE.BoxGeometry(s + 1.6, 0.6, s + 1.6), MAT.stone, 0, 0.3, 0));
  g.add(mesh(new THREE.BoxGeometry(s + 2.2, 0.25, s + 2.2), MAT.darkStone, 0, 0.12, 0));
  // bậc thang 4 phía
  for (let i = 0; i < 4; i++) {
    const step = mesh(new THREE.BoxGeometry(2.4, 0.3, 0.8), MAT.stone, 0, 0.15, (s + 2.2) / 2 + 0.3);
    const p = new THREE.Group();
    p.add(step);
    p.rotation.y = (i * Math.PI) / 2;
    g.add(p);
  }
  const colH = 3.6;
  const half = s / 2;
  const colGeo = new THREE.CylinderGeometry(0.22, 0.26, colH, 12);
  const baseGeo = new THREE.CylinderGeometry(0.36, 0.4, 0.3, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(colGeo, MAT.red, sx * half, 0.6 + colH / 2, sz * half));
      g.add(mesh(baseGeo, MAT.darkStone, sx * half, 0.75, sz * half));
      const l = lantern(0.8);
      l.position.set(sx * (half + 0.9), 0.6 + colH - 0.5, sz * (half + 0.9));
      g.add(l);
    }
  }
  // Lan can thấp giữa các cột (chừa lối giữa).
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    for (const sx of [-1, 1]) {
      side.add(mesh(new THREE.BoxGeometry(half - 1.1, 0.12, 0.12), MAT.red, sx * (half / 2 + 0.55), 1.35, half, false));
      side.add(mesh(new THREE.BoxGeometry(half - 1.1, 0.08, 0.08), MAT.red, sx * (half / 2 + 0.55), 0.95, half, false));
    }
    side.rotation.y = (i * Math.PI) / 2;
    g.add(side);
  }
  // Xà và đấu củng (khối vàng dưới mái).
  const beamY = 0.6 + colH;
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group();
    b.add(mesh(new THREE.BoxGeometry(s + 0.6, 0.35, 0.3), MAT.red, 0, beamY, half));
    b.add(mesh(new THREE.BoxGeometry(s + 0.4, 0.14, 0.34), MAT.gold, 0, beamY - 0.25, half, false));
    for (let k = -2; k <= 2; k++) b.add(mesh(new THREE.BoxGeometry(0.3, 0.25, 0.5), MAT.jade, (k * s) / 5, beamY + 0.28, half, false));
    b.rotation.y = (i * Math.PI) / 2;
    g.add(b);
  }
  let y = beamY + 0.4;
  let w = s + 3.2;
  for (let t = 0; t < tiers; t++) {
    const roof = mesh(curvedRoof(w, w, t === tiers - 1 ? 2.6 : 1.4, 0.9, roofColor), ROOF_TILE, 0, y, 0);
    g.add(roof);
    if (t < tiers - 1) {
      // Thân tầng trên
      g.add(mesh(new THREE.BoxGeometry(w * 0.48, 1.3, w * 0.48), MAT.red, 0, y + 1.6, 0));
      y += 1.9;
      w *= 0.72;
    }
  }
  // Chóp hồ lô
  g.add(mesh(new THREE.SphereGeometry(0.28, 12, 8), MAT.gold, 0, y + 2.75, 0));
  g.add(mesh(new THREE.SphereGeometry(0.18, 12, 8), MAT.gold, 0, y + 3.15, 0));
  return g;
}

/** Cổng tam quan: 4 cột, 3 mái (giữa cao), biển hiệu vàng. */
export function grandGate(): THREE.Group {
  const g = new THREE.Group();
  const colGeo = new THREE.CylinderGeometry(0.42, 0.48, 9, 14);
  const xs = [-6.5, -2.6, 2.6, 6.5];
  for (const x of xs) {
    g.add(mesh(colGeo, MAT.red, 0, 4.5, x));
    g.add(mesh(new THREE.BoxGeometry(1.3, 1.2, 1.3), MAT.stone, 0, 0.6, x));
    // Sư tử đá cách điệu ở hai cột ngoài
  }
  const beam = (z0: number, z1: number, y: number) => mesh(new THREE.BoxGeometry(0.7, 0.75, Math.abs(z1 - z0) + 1.2), MAT.red, 0, y, (z0 + z1) / 2);
  g.add(beam(-2.6, 2.6, 8.4));
  g.add(beam(-6.5, -2.6, 6.6));
  g.add(beam(2.6, 6.5, 6.6));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.25, 5.8), MAT.gold, 0, 7.9, 0, false));
  const mainRoof = mesh(curvedRoof(3.4, 8.8, 1.8, 0.8), ROOF_TILE, 0, 8.85, 0);
  g.add(mainRoof);
  for (const sz of [-1, 1]) g.add(mesh(curvedRoof(2.8, 5.4, 1.3, 0.6), ROOF_TILE, 0, 7.0, sz * 4.55));
  // Biển hiệu
  const plaque = mesh(new THREE.BoxGeometry(0.25, 1.5, 3.2), MAT.darkWood, -0.45, 7.3, 0);
  g.add(plaque);
  g.add(mesh(new THREE.BoxGeometry(0.28, 1.2, 2.8), MAT.gold, -0.5, 7.3, 0, false));
  // Đèn lồng treo ở xà giữa
  for (const sz of [-1.5, 1.5]) {
    const l = lantern(1);
    l.position.set(0, 6.9, sz);
    g.add(l);
  }
  // Tượng thú đá hai bên lối vào
  for (const sz of [-1, 1]) {
    const lion = guardianStatue();
    lion.position.set(-2.4, 0, sz * 4.3);
    lion.rotation.y = -Math.PI / 2;
    g.add(lion);
  }
  return g;
}

/** Tượng linh thú đá cách điệu trên bệ (hình khối mềm, không dựa theo tạo hình có sẵn nào). */
function guardianStatue(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.4, 1.0, 1.0), MAT.darkStone, 0, 0.5, 0));
  const body = displace(new THREE.IcosahedronGeometry(0.55, 2), 0.06, 3);
  body.scale(0.8, 1.1, 0.75);
  g.add(mesh(body, MAT.stone, 0, 1.55, 0));
  const head = displace(new THREE.IcosahedronGeometry(0.42, 2), 0.06, 5);
  g.add(mesh(head, MAT.stone, 0.12, 2.25, 0));
  for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.1, 0.3, 6), MAT.stone, 0.05, 2.62, s * 0.2));
  g.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), MAT.stone, 0.45, 1.25, 0.25));
  return g;
}

/** Chính điện: bệ cao nhiều bậc, tường gỗ có cửa sổ phát sáng, mái hai tầng lớn. */
export function mainHall(): THREE.Group {
  const g = new THREE.Group();
  const W = 22, D = 13;
  g.add(mesh(new THREE.BoxGeometry(W + 6, 1.6, D + 6), MAT.darkStone, 0, 0.8, 0));
  g.add(mesh(new THREE.BoxGeometry(W + 4, 1.0, D + 4), MAT.stone, 0, 2.1, 0));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(7, 0.52, 1), MAT.stone, 0, 0.26 + i * 0.52, (D + 6) / 2 + 2.4 - i * 0.8));
  const colH = 6;
  for (let i = 0; i <= 6; i++) {
    const x = -W / 2 + (i * W) / 6;
    for (const sz of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.4, 0.45, colH, 14), MAT.red, x, 2.6 + colH / 2, (sz * D) / 2));
  }
  // Tường lùi vào trong, cửa sổ giấy phát sáng.
  g.add(mesh(new THREE.BoxGeometry(W - 2, colH, D - 2.4), MAT.darkWood, 0, 2.6 + colH / 2, 0));
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 + 2.6 + (i * (W - 5.2)) / 4;
    g.add(mesh(new THREE.BoxGeometry(2.4, 3.2, 0.1), MAT.paper, x, 2.6 + colH / 2, (D - 2.4) / 2 + 0.06, false));
  }
  const beamY = 2.6 + colH;
  g.add(mesh(new THREE.BoxGeometry(W + 1, 0.6, D + 1), MAT.red, 0, beamY + 0.3, 0));
  g.add(mesh(new THREE.BoxGeometry(W + 1.2, 0.2, D + 1.2), MAT.gold, 0, beamY - 0.1, 0, false));
  g.add(mesh(curvedRoof(W + 6, D + 6, 2.6, 1.3), ROOF_TILE, 0, beamY + 0.6, 0));
  g.add(mesh(new THREE.BoxGeometry(W * 0.62, 2.2, D * 0.5), MAT.red, 0, beamY + 3.4, 0));
  g.add(mesh(curvedRoof(W * 0.82, D * 0.78, 3.4, 1.1), ROOF_TILE, 0, beamY + 4.4, 0));
  // Biển hiệu chính điện
  g.add(mesh(new THREE.BoxGeometry(4.4, 1.6, 0.25), MAT.darkWood, 0, beamY + 3.4, D * 0.25 + 0.15));
  g.add(mesh(new THREE.BoxGeometry(4.0, 1.25, 0.28), MAT.gold, 0, beamY + 3.4, D * 0.25 + 0.17, false));
  for (let i = 0; i < 6; i++) {
    const l = lantern(1.1);
    l.position.set(-W / 2 + 1 + (i * (W - 2)) / 5, beamY - 0.9, D / 2 + 1.2);
    g.add(l);
  }
  return g;
}

/** Đỉnh hương đồng ba chân, khói hương bốc lên (do Ambient vẽ). */
export function incenseCauldron(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(2.4, 2.7, 0.6, 24), MAT.darkStone, 0, 0.3, 0));
  const bowl = new THREE.LatheGeometry(
    [new THREE.Vector2(0.01, 0), new THREE.Vector2(1.1, 0.05), new THREE.Vector2(1.45, 0.5), new THREE.Vector2(1.5, 1.2), new THREE.Vector2(1.6, 1.3), new THREE.Vector2(1.45, 1.35)],
    28,
  );
  g.add(mesh(bowl, MAT.bronze, 0, 1.25, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 8), MAT.bronze, Math.cos(a) * 1.0, 0.95, Math.sin(a) * 1.0);
    g.add(leg);
  }
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.TorusGeometry(0.35, 0.08, 6, 12, Math.PI), MAT.bronze, s * 1.45, 2.75, 0);
    ear.rotation.y = Math.PI / 2;
    g.add(ear);
  }
  // Tro hương phát sáng nhẹ
  g.add(mesh(new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a7a66, emissive: 0xff7a30, emissiveIntensity: 0.25 }), 0, 2.45, 0, false));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), MAT.lantern, -0.4 + i * 0.2, 3.0, (i % 2) * 0.15, false));
  return g;
}

/** Cột đèn đá. */
export function stoneLanternPost(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.4, 6), MAT.darkStone, 0, 0.2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.6, 6), MAT.stone, 0, 1.2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), MAT.stone, 0, 2.05, 0));
  g.add(mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), MAT.paper, 0, 2.4, 0, false));
  const cap = mesh(new THREE.ConeGeometry(0.75, 0.55, 4), MAT.stone, 0, 2.95, 0);
  cap.rotation.y = Math.PI / 4;
  g.add(cap);
  g.add(mesh(new THREE.SphereGeometry(0.12, 8, 6), MAT.stone, 0, 3.3, 0));
  return g;
}

/** Cờ phướn: cột + dải vải dọc màu môn phái, vải bay theo gió (shader). */
export function banner(color: number, accent: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 8, 8), MAT.darkWood, 0, 4, 0));
  g.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), MAT.gold, 0, 8.1, 0));
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 1.6), MAT.darkWood, 0, 7.6, 0.8, false));
  const cloth = new THREE.PlaneGeometry(1.4, 4.2, 6, 16);
  cloth.rotateY(Math.PI / 2);
  cloth.translate(0, -2.1, 0.75);
  // Viền màu phụ: tô màu đỉnh
  const P = cloth.attributes.position;
  const col: number[] = [];
  const c1 = new THREE.Color(color), c2 = new THREE.Color(accent);
  for (let i = 0; i < P.count; i++) {
    const edge = Math.abs(P.getZ(i) - 0.75) > 0.55 || P.getY(i) < -3.9;
    const c = edge ? c2 : c1;
    col.push(c.r, c.g, c.b);
  }
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  // Vải: lắc theo khoảng cách từ cột (z), dồn xuống dưới.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float k = (position.z) * 0.6 + (-position.y) * 0.15;
        transformed.x += sin(uTime * 2.6 + position.y * 1.3 + position.z * 2.0) * 0.18 * k;
        transformed.z += sin(uTime * 1.7 + position.y * 0.8) * 0.06 * k;`,
      );
  };
  const m = mesh(cloth, mat, 0, 7.6, 0, true);
  g.add(m);
  return g;
}

/** Sàn quảng trường: texture vẽ bằng canvas (gạch đá xếp vòng, vòng khắc, ô la bàn trung tâm). */
function plazaFloorTexture(): THREE.CanvasTexture {
  const S = 2048;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const cx = S / 2;
  x.fillStyle = '#a8a294';
  x.fillRect(0, 0, S, S);
  const R = S / 2;
  // Vòng gạch: mỗi vòng chia nhiều viên, màu lệch nhẹ.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 60; r < R; r += 46) {
    const n = Math.max(8, Math.floor((2 * Math.PI * r) / 70));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + (r % 92 ? 0 : Math.PI / n);
      const a1 = ((i + 1) / n) * Math.PI * 2 + (r % 92 ? 0 : Math.PI / n);
      const v = 150 + rnd() * 40;
      x.fillStyle = `rgb(${v + 12},${v + 8},${v - 4})`;
      x.beginPath();
      x.arc(cx, cx, r + 44, a0, a1);
      x.arc(cx, cx, r + 2, a1, a0, true);
      x.closePath();
      x.fill();
      x.strokeStyle = 'rgba(60,55,45,0.55)';
      x.lineWidth = 3;
      x.stroke();
    }
  }
  // Vòng khắc vàng sẫm và tám hướng
  x.strokeStyle = 'rgba(150,115,50,0.85)';
  for (const r of [230, 250, 560, 600, 980]) {
    x.lineWidth = r === 250 || r === 600 ? 10 : 5;
    x.beginPath();
    x.arc(cx, cx, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * 250, cx + Math.sin(a) * 250);
    x.lineTo(cx + Math.cos(a) * 560, cx + Math.sin(a) * 560);
    x.stroke();
    // Ký hiệu hình học ở mỗi hướng (vạch liền / đứt), tự thiết kế
    for (let k = 0; k < 3; k++) {
      const rr = 380 + k * 40;
      const broken = (i >> k) & 1;
      const a0 = a + Math.PI / 8 - 0.18;
      const a1 = a + Math.PI / 8 + 0.18;
      x.lineWidth = 16;
      x.beginPath();
      if (broken) {
        x.arc(cx, cx, rr, a0, a0 + 0.14);
        x.moveTo(cx + Math.cos(a1 - 0.14) * rr, cx + Math.sin(a1 - 0.14) * rr);
        x.arc(cx, cx, rr, a1 - 0.14, a1);
      } else x.arc(cx, cx, rr, a0, a1);
      x.stroke();
    }
  }
  // Bụi bẩn / loang
  for (let i = 0; i < 2500; i++) {
    x.fillStyle = `rgba(${rnd() < 0.5 ? '40,35,30' : '255,250,235'},${rnd() * 0.06})`;
    const r = 4 + rnd() * 30;
    x.beginPath();
    x.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2);
    x.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Toàn bộ khu sơn môn quanh điểm xuất phát. Trả về vị trí đỉnh hương (cho khói). */
/** Paired stone needles and floating realm crystals, two draw calls for all zones. */
function zoneBeacons(hf: Heightfield): THREE.Group {
  const group = new THREE.Group();
  const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.85, 6, 5),
    new THREE.MeshStandardMaterial({ color: 0x656374 }), HUNTING_GROUNDS.length * 2);
  const crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial(), HUNTING_GROUNDS.length);
  const matrix = new THREE.Matrix4();
  HUNTING_GROUNDS.forEach((zone, i) => {
    const { x, z, monster } = zone;
    const height = monster.boss ? 9 : 6;
    const y = hf.heightAt(x, z);
    for (let side = 0; side < 2; side++) {
      const px = x + (side ? 3 : -3);
      const base = hf.heightAt(px, z);
      pillars.setMatrixAt(i * 2 + side, matrix.makeScale(1, height / 6, 1).setPosition(px, base + height / 2 - 0.4, z));
    }
    crystals.setMatrixAt(i, matrix.makeScale(1, 1.8, 1).setPosition(x, y + height, z));
    crystals.setColorAt(i, new THREE.Color(monster.color));
  });
  group.add(pillars, crystals);
  return group;
}

export function buildSanctuary(hf: Heightfield): { group: THREE.Group; incense: THREE.Vector3; lanterns: THREE.Vector3[] } {
  const g = new THREE.Group();
  const y = SPAWN_PLATEAU_HEIGHT;
  const lanterns: THREE.Vector3[] = [];

  const floor = mesh(new THREE.CylinderGeometry(PLAZA_RADIUS, PLAZA_RADIUS + 0.8, 0.5, 96), new THREE.MeshStandardMaterial({ roughness: 0.85 }), 0, y - 0.2, 0, false);
  // Texture chỉ cho mặt trên.
  const topMat = new THREE.MeshStandardMaterial({ map: plazaFloorTexture(), roughness: 0.82 });
  const sideMat = MAT.darkStone;
  floor.material = [sideMat, topMat, sideMat];
  g.add(floor);
  // Bờ đá viền quanh sàn
  const curb = mesh(new THREE.TorusGeometry(PLAZA_RADIUS + 0.2, 0.35, 6, 96).rotateX(Math.PI / 2), MAT.stone, 0, y + 0.05, 0, false);
  g.add(curb);

  const cauldron = incenseCauldron();
  cauldron.position.set(0, y, 0);
  // Chừa chỗ: NPC Vân Hạc đứng gần tâm → đặt đỉnh hương lệch về phía đông bắc.
  cauldron.position.set(9, y, -9);
  g.add(cauldron);

  // Cột đèn đá quanh vòng (chừa cổng phía -X)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    if (Math.cos(a) < -0.9) continue;
    const p = stoneLanternPost();
    p.position.set(Math.cos(a) * (PLAZA_RADIUS - 1.6), y, Math.sin(a) * (PLAZA_RADIUS - 1.6));
    g.add(p);
    lanterns.push(p.position.clone().setY(y + 2.4));
  }

  // Cờ sáu môn phái ở nửa vòng phía đông
  SECTS.forEach((s, i) => {
    const a = -Math.PI / 2.6 + (i / (SECTS.length - 1)) * (Math.PI / 1.3);
    const b = banner(s.color, s.accent);
    b.position.set(Math.cos(a) * (PLAZA_RADIUS + 2.5), y, Math.sin(a) * (PLAZA_RADIUS + 2.5));
    b.rotation.y = -a + Math.PI;
    g.add(b);
  });

  // Cổng tam quan ở lối ra phía tây
  const gate = grandGate();
  gate.position.set(-PLAZA_RADIUS - 1.5, y, 0);
  g.add(gate);

  // Hai đình ở góc bắc / nam ngoài sàn
  for (const [px, pz, rot] of [[14, 38, 0.3], [14, -38, -0.3]] as const) {
    const pv = pavilion(5.5, 2, 0x274a52);
    pv.position.set(px, Math.min(hf.heightAt(px, pz), y + 2) - 0.3, pz);
    pv.rotation.y = rot;
    g.add(pv);
  }
  // Chính điện phía đông xa, trên nền cao
  const hall = mainHall();
  const hx = 62, hz = 0;
  hall.position.set(hx, hf.heightAt(hx, hz) - 0.8, hz);
  hall.rotation.y = -Math.PI / 2;
  g.add(hall);
  // Bậc đá dẫn từ quảng trường tới chính điện
  const hy = hall.position.y + 2.6;
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const sx = PLAZA_RADIUS + 1 + t * (hx - 14 - PLAZA_RADIUS - 1);
    const sy = THREE.MathUtils.lerp(y, hy, t);
    const ground = hf.heightAt(sx, 0);
    const top = Math.max(sy, ground + 0.1);
    g.add(mesh(new THREE.BoxGeometry(2.0, Math.max(0.4, top - ground + 0.6), 6), MAT.stone, sx, (top + ground - 0.6) / 2, 0));
  }
  g.add(zoneBeacons(hf));
  return { group: g, incense: new THREE.Vector3(9, y + 3, -9), lanterns };
}

export { addWind };
