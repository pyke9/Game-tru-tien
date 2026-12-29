import * as THREE from 'three';
import type { FaceDef, Gender } from '../../../shared/data/appearance';
import { RefCache, type AssetLease } from './assetCache';
import {
  ATLAS,
  EXPRESSIONS,
  faceFeatures,
  type BrowShape,
  type EyeShape,
  type Expression,
  type MouthShape,
} from './faceLayout';

/**
 * Texture vẽ bằng canvas cho nhân vật (không asset ngoài): vải có viền thêu hoa văn, khuôn mặt.
 * Đi qua `RefCache` với khóa là chuỗi tham số để nhiều nhân vật cùng phái dùng chung (14.6).
 * Truyền `lease` để chủ sở hữu trả tham chiếu khi dispose; không truyền thì texture giữ mãi trong bộ đệm.
 */

export const textureCache = new RefCache<string, THREE.CanvasTexture>();

function acquireTex(key: string, lease: AssetLease | undefined, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
  return lease ? lease.acquire(textureCache, key, make) : textureCache.acquire(key, make);
}
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Màu canvas (sRGB) từ hex nhân hệ số sáng; đổi qua không gian tuyến tính để nhân cho đúng. */
const shade = (c: number, k: number) => {
  const rgb = { r: 0, g: 0, b: 0 };
  new THREE.Color(c).multiplyScalar(k).getRGB(rgb, THREE.SRGBColorSpace);
  return `rgb(${Math.min(255, rgb.r * 255) | 0},${Math.min(255, rgb.g * 255) | 0},${Math.min(255, rgb.b * 255) | 0})`;
};

export type Motif = 'cloud' | 'wave' | 'flame' | 'lattice' | 'vine' | 'plain';

function drawMotif(x: CanvasRenderingContext2D, motif: Motif, y0: number, h: number, w: number, color: string): void {
  x.strokeStyle = color;
  x.fillStyle = color;
  x.lineWidth = 3;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * (w / n);
    const cy = y0 + h / 2;
    const r = h * 0.32;
    x.beginPath();
    switch (motif) {
      case 'cloud':
        // Mây cuộn: xoắn ốc + hai vòng nhỏ
        for (let t = 0; t < 4.5 * Math.PI; t += 0.2) {
          const rr = (r * t) / (4.5 * Math.PI);
          const px = cx + Math.cos(t) * rr;
          const py = cy + Math.sin(t) * rr * 0.75;
          if (t === 0) x.moveTo(px, py);
          else x.lineTo(px, py);
        }
        x.stroke();
        x.beginPath();
        x.arc(cx + r * 1.15, cy + r * 0.3, r * 0.45, Math.PI, Math.PI * 2.2);
        x.stroke();
        break;
      case 'wave':
        x.arc(cx, cy + r * 0.6, r, Math.PI, Math.PI * 2);
        x.arc(cx, cy + r * 0.6, r * 0.6, Math.PI * 2, Math.PI, true);
        x.stroke();
        break;
      case 'flame':
        x.moveTo(cx - r * 0.7, cy + r);
        x.quadraticCurveTo(cx - r, cy, cx, cy - r * 1.2);
        x.quadraticCurveTo(cx + r * 0.2, cy, cx + r * 0.7, cy + r);
        x.closePath();
        x.globalAlpha = 0.8;
        x.fill();
        x.globalAlpha = 1;
        break;
      case 'lattice':
        x.rect(cx - r, cy - r * 0.8, r * 2, r * 1.6);
        x.moveTo(cx - r, cy);
        x.lineTo(cx + r, cy);
        x.moveTo(cx, cy - r * 0.8);
        x.lineTo(cx, cy + r * 0.8);
        x.stroke();
        break;
      case 'vine':
        x.moveTo(cx - w / n / 2, cy);
        x.bezierCurveTo(cx - r, cy - r, cx + r, cy + r, cx + w / n / 2, cy);
        x.stroke();
        x.beginPath();
        x.ellipse(cx, cy - r * 0.55, r * 0.3, r * 0.15, 0.6, 0, Math.PI * 2);
        x.fill();
        break;
      case 'plain':
        break;
    }
  }
}

/**
 * Vải: nền chuyển sắc nhẹ + sợi vải + dải thêu ở HAI đầu (v=0 và v=1) để dùng được cho vạt áo, ống tay, thân áo.
 * `band` = tỉ lệ chiều cao dải thêu.
 */
export function fabricTexture(base: number, accent: number, motif: Motif, band = 0.16, lease?: AssetLease): THREE.CanvasTexture {
  const key = `fab-${base}-${accent}-${motif}-${band}`;
  return acquireTex(key, lease, () => drawFabric(base, accent, motif, band));
}

function drawFabric(base: number, accent: number, motif: Motif, band: number): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(base, 0.92));
  g.addColorStop(0.5, shade(base, 1.05));
  g.addColorStop(1, shade(base, 0.95));
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // Sợi vải
  let seed = base % 9973 + 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1800; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    x.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1);
  }
  // Nếp gấp dọc mờ
  for (let i = 0; i < 9; i++) {
    const px = (i / 9) * W + rnd() * 10;
    const lg = x.createLinearGradient(px - 10, 0, px + 10, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.5, 'rgba(0,0,0,0.08)');
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg;
    x.fillRect(px - 10, 0, 20, H);
  }
  // Woven brocade: stagger the repeats so folds break the pattern naturally.
  if (motif !== 'plain') {
    x.save();
    x.globalAlpha=.19;
    for(let y=100;y<H-90;y+=60) {
      x.save();
      x.translate((y%120)-60,y);
      drawMotif(x,motif,0,32,W+64,shade(accent,1.24));
      x.restore();
    }
    x.restore();
  }
  const bh = H * band;
  for (const y0 of [0, H - bh]) {
    x.fillStyle = shade(accent, 0.85);
    x.fillRect(0, y0, W, bh);
    x.fillStyle = shade(accent, 1.15);
    x.fillRect(0, y0 === 0 ? bh - 5 : y0, W, 5);
    x.fillRect(0, y0 === 0 ? 2 : H - 7, W, 3);
    drawMotif(x, motif, y0 + 6, bh - 12, W, shade(base, 0.75));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// ======================= Khuôn mặt =======================

/** Phần của mặt không thuộc Appearance_Catalog: lấy từ Look (màu tóc cho lông mày, môi, nếp nhăn, ấn ký, râu). */
export interface FaceExtras {
  brow: number;
  soft: boolean;
  lips?: number;
  wrinkles?: boolean;
  markColor?: number;
  beard?: number;
}

/**
 * Atlas mặt (1.18): canvas 3×2 ô, mỗi ô một Expression theo thứ tự `EXPRESSIONS`, vẽ mắt (lòng trắng, mí),
 * lông mày, miệng theo `faceFeatures`. Ô phủ vùng `FACE_UV` của khối sọ; shader mặt chọn ô bằng `uExpr`
 * và tô màu da phẳng ngoài vùng. Mống mắt không vẽ ở đây: con ngươi là đĩa riêng (`irisTexture`)
 * xoay trong hốc mắt (1.19), nên màu mắt không nằm trong khóa atlas.
 */
export function faceAtlas(face: FaceDef, gender: Gender, skin: number, extras: FaceExtras, lease?: AssetLease): THREE.CanvasTexture {
  const key = `faceAtlas-${face.id}-${gender}-${skin}-${JSON.stringify(extras)}`;
  return acquireTex(key, lease, () => drawAtlas(face, gender, skin, extras));
}

function drawAtlas(face: FaceDef, gender: Gender, skin: number, o: FaceExtras): THREE.CanvasTexture {
  const S = ATLAS.cell;
  const c = document.createElement('canvas');
  c.width = S * ATLAS.cols;
  c.height = S * ATLAS.rows;
  const x = c.getContext('2d')!;
  x.fillStyle = hex(skin);
  x.fillRect(0, 0, c.width, c.height);
  EXPRESSIONS.forEach((e, i) => {
    x.save();
    x.translate((i % ATLAS.cols) * S, Math.floor(i / ATLAS.cols) * S);
    x.beginPath();
    x.rect(0, 0, S, S);
    x.clip();
    drawFaceCell(x, face, gender, skin, o, e);
    x.restore();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const INK = '#1c1310';

function drawFaceCell(x: CanvasRenderingContext2D, face: FaceDef, gender: Gender, skin: number, o: FaceExtras, e: Expression): void {
  const f = faceFeatures(face, gender, e);
  const fem = gender === 'female';
  const cx = 128;
  x.lineCap = 'round';
  x.lineJoin = 'round';

  // Má hồng (đậm hơn khi quát, nhạt khi trọng thương)
  const blush = (o.soft ? 0.43 : 0.21) * (e === 'shout' ? 1.5 : e === 'down' ? 0.4 : 1);
  for (const s of [-1, 1]) {
    const bx = cx + s * 72;
    const g = x.createRadialGradient(bx, 168, 0, bx, 168, 32);
    g.addColorStop(0, `rgba(228,112,104,${blush})`);
    g.addColorStop(1, 'rgba(228,112,104,0)');
    x.fillStyle = g;
    x.fillRect(bx - 32, 136, 64, 64);
  }
  // Sắc mặt nhợt khi trọng thương
  if (e === 'down') {
    const g = x.createRadialGradient(cx, 150, 10, cx, 150, 110);
    g.addColorStop(0, 'rgba(150,160,175,0.18)');
    g.addColorStop(1, 'rgba(150,160,175,0)');
    x.fillStyle = g;
    x.fillRect(0, 40, 256, 216);
  }

  if (o.wrinkles) {
    x.strokeStyle = 'rgba(110,70,50,0.4)';
    x.lineWidth = 2.2;
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(cx + s * 20, 178);
      x.quadraticCurveTo(cx + s * 30, 193, cx + s * 25, 210);
      x.stroke();
    }
    for (const y of [60, 72]) {
      x.beginPath();
      x.moveTo(cx - 34, y);
      x.quadraticCurveTo(cx, y - 4, cx + 34, y);
      x.stroke();
    }
  }
  if (o.markColor !== undefined) {
    // Ấn ký giữa trán
    x.fillStyle = hex(o.markColor);
    x.beginPath();
    x.moveTo(cx, 63);
    x.quadraticCurveTo(cx + 2, 70, cx + 6, 74);
    x.quadraticCurveTo(cx + 2, 78, cx, 85);
    x.quadraticCurveTo(cx - 2, 78, cx - 6, 74);
    x.quadraticCurveTo(cx - 2, 70, cx, 63);
    x.fill();
  }

  // Mũi: bóng sống mũi, đầu mũi, cánh mũi
  x.strokeStyle = 'rgba(125,72,52,0.4)';
  x.lineWidth = fem ? 2.2 : 2.8;
  x.beginPath();
  x.moveTo(cx - 8, 166);
  x.quadraticCurveTo(cx, 173, cx + 8, 166);
  x.stroke();
  x.fillStyle = 'rgba(95,52,40,0.35)';
  for (const s of [-1, 1]) {
    x.beginPath();
    x.ellipse(cx + s * 6, 168, fem ? 2 : 2.6, 1.4, s * 0.4, 0, Math.PI * 2);
    x.fill();
  }

  for (const eye of f.eyes) drawEye(x, eye, fem, o.soft, e);
  for (const b of f.brows) drawBrow(x, b, o.brow);
  drawMouth(x, f.mouth, skin, o.lips ?? (fem ? 0xb34b56 : 0xb57364), fem);

  if (o.beard !== undefined) {
    // Ria mép
    x.fillStyle = hex(o.beard);
    x.beginPath();
    x.moveTo(cx - 32, 194);
    x.quadraticCurveTo(cx - 14, 180, cx, 186);
    x.quadraticCurveTo(cx + 14, 180, cx + 32, 194);
    x.quadraticCurveTo(cx + 18, 192, cx, 192);
    x.quadraticCurveTo(cx - 18, 192, cx - 32, 194);
    x.fill();
  }
}

function drawEye(x: CanvasRenderingContext2D, e: EyeShape, fem: boolean, soft: boolean, expr: Expression): void {
  const s = e.side;
  const rot = -s * e.tilt;
  const cy = e.cy + e.dy;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  /** Điểm trên trục mắt đã xoay: a dọc trục (âm = khóe trong với s = 1), b vuông góc (dương = xuống). */
  const at = (a: number, b: number): [number, number] => [e.cx + a * cos - b * sin, cy + a * sin + b * cos];
  const inner = at(-s * e.rx, 0);
  const outer = at(s * e.rx, 0);
  x.strokeStyle = INK;

  // Quầng bóng nhẹ trên mí (hốc mắt)
  const g = x.createRadialGradient(e.cx, cy - 4, 2, e.cx, cy - 4, e.rx * 1.35);
  g.addColorStop(0, 'rgba(120,70,60,0.16)');
  g.addColorStop(1, 'rgba(120,70,60,0)');
  x.fillStyle = g;
  x.fillRect(e.cx - e.rx * 1.4, cy - e.rx * 1.4, e.rx * 2.8, e.rx * 2.8);

  if (e.kind === 'open') {
    // Lòng trắng, bóng mí trên đổ xuống
    x.save();
    x.beginPath();
    x.ellipse(e.cx, cy, e.rx, e.ry, rot, 0, Math.PI * 2);
    x.fillStyle = '#f4efe7';
    x.fill();
    x.clip();
    const sh = x.createLinearGradient(0, cy - e.ry, 0, cy + e.ry * 0.2);
    sh.addColorStop(0, 'rgba(95,62,52,0.4)');
    sh.addColorStop(1, 'rgba(95,62,52,0)');
    x.fillStyle = sh;
    x.fillRect(e.cx - e.rx, cy - e.ry, e.rx * 2, e.ry * 1.2);
    x.restore();
    // Nếp mí đôi
    if (fem || soft) {
      x.strokeStyle = 'rgba(100,55,45,0.42)';
      x.lineWidth = 1.6;
      x.beginPath();
      x.ellipse(e.cx, cy - 2, e.rx * 0.96, e.ry + 5, rot, Math.PI + 0.35, Math.PI * 2 - 0.35);
      x.stroke();
    }
    // Mí trên đậm, dày dần ra đuôi mắt
    x.strokeStyle = INK;
    x.lineWidth = fem ? 5.8 : 4.2;
    x.beginPath();
    x.ellipse(e.cx, cy, e.rx, e.ry, rot, Math.PI + 0.12, Math.PI * 2 - 0.12);
    x.stroke();
    // Mí dưới mảnh
    x.strokeStyle = 'rgba(105,58,48,0.5)';
    x.lineWidth = 1.5;
    x.beginPath();
    x.ellipse(e.cx, cy, e.rx, e.ry, rot, 0.25, Math.PI - 0.25);
    x.stroke();
    if (fem) {
      // Đuôi mắt vểnh + hàng mi
      x.strokeStyle = INK;
      x.lineWidth = 3;
      const [ox, oy] = at(s * e.rx * 0.92, -e.ry * 0.25);
      x.beginPath();
      x.moveTo(ox, oy);
      x.lineTo(ox + s * 6, oy - 4);
      x.stroke();
      x.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = s * e.rx * (0.25 + i * 0.22);
        const [lx, ly] = at(a, -e.ry * Math.sqrt(Math.max(0, 1 - (a / e.rx) ** 2)) - 1);
        x.beginPath();
        x.moveTo(lx, ly);
        x.lineTo(lx + s * 2.5, ly - 4.5);
        x.stroke();
      }
    }
    if (expr === 'shout') {
      // Mắt trợn: nét căng ở mí dưới
      x.strokeStyle = 'rgba(160,60,50,0.35)';
      x.lineWidth = 1.2;
      x.beginPath();
      x.ellipse(e.cx, cy + 2, e.rx * 0.9, e.ry + 3, rot, 0.4, Math.PI - 0.4);
      x.stroke();
    }
    return;
  }

  x.lineWidth = fem ? 3.8 : 3.4;
  x.beginPath();
  if (e.kind === 'closed') {
    // Nhắm: mí cong võng xuống, có mi
    const c = at(0, 6);
    x.moveTo(inner[0], inner[1]);
    x.quadraticCurveTo(c[0], c[1], outer[0], outer[1]);
    x.stroke();
    if (fem) {
      x.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const t = 0.55 + i * 0.17;
        const px = (1 - t) * (1 - t) * inner[0] + 2 * (1 - t) * t * c[0] + t * t * outer[0];
        const py = (1 - t) * (1 - t) * inner[1] + 2 * (1 - t) * t * c[1] + t * t * outer[1];
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + s * 2.5, py + 4);
        x.stroke();
      }
    }
    x.strokeStyle = 'rgba(100,55,45,0.35)';
    x.lineWidth = 1.4;
    x.beginPath();
    const c2 = at(0, -3);
    x.moveTo(inner[0], inner[1] - 5);
    x.quadraticCurveTo(c2[0], c2[1] - 5, outer[0], outer[1] - 5);
    x.stroke();
  } else if (e.kind === 'squeeze') {
    // Nhắm nghiến vì đau: hình "><", đỉnh nhọn về phía sống mũi
    const tip = at(-s * e.rx * 0.6, 0);
    const up = at(s * e.rx, -7);
    const dn = at(s * e.rx * 0.9, 5);
    x.moveTo(up[0], up[1]);
    x.lineTo(tip[0], tip[1]);
    x.lineTo(dn[0], dn[1]);
    x.stroke();
    x.strokeStyle = 'rgba(100,55,45,0.4)';
    x.lineWidth = 1.4;
    x.beginPath();
    x.moveTo(tip[0] - s * 2, tip[1] - 9);
    x.quadraticCurveTo(e.cx, cy - 14, up[0], up[1] - 6);
    x.stroke();
  } else {
    // Trọng thương: mí rũ, đuôi mắt trễ, quầng thâm
    const a = at(-s * e.rx, -2);
    const b = at(s * e.rx, 4);
    const c = at(0, 5);
    x.moveTo(a[0], a[1]);
    x.quadraticCurveTo(c[0], c[1], b[0], b[1]);
    x.stroke();
    x.fillStyle = 'rgba(90,70,95,0.22)';
    x.beginPath();
    x.ellipse(e.cx, cy + 9, e.rx * 0.8, 4, rot, 0, Math.PI * 2);
    x.fill();
  }
}

/** Lông mày: nét cong thon dần về đuôi, vẽ bằng hình tô để đầu dày đuôi mảnh. */
function drawBrow(x: CanvasRenderingContext2D, b: BrowShape, color: number): void {
  const [p0, m, p2] = [b.inner, b.mid, b.outer];
  const c: [number, number] = [2 * m[0] - (p0[0] + p2[0]) / 2, 2 * m[1] - (p0[1] + p2[1]) / 2];
  const N = 18;
  const top: [number, number][] = [];
  const bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const px = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0];
    const py = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1];
    const dx = 2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p2[0] - c[0]);
    const dy = 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p2[1] - c[1]);
    const l = Math.hypot(dx, dy) || 1;
    const w = (b.thick / 2) * (1 - 0.65 * Math.pow(t, 1.5)) * (0.7 + 0.3 * Math.min(1, t * 5));
    // Pháp tuyến hướng lên (y âm)
    let nx = -dy / l;
    let ny = dx / l;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    top.push([px + nx * w, py + ny * w]);
    bot.push([px - nx * w, py - ny * w]);
  }
  x.fillStyle = hex(color);
  x.globalAlpha = 0.95;
  x.beginPath();
  x.moveTo(top[0][0], top[0][1]);
  for (const p of top) x.lineTo(p[0], p[1]);
  for (let i = bot.length - 1; i >= 0; i--) x.lineTo(bot[i][0], bot[i][1]);
  x.closePath();
  x.fill();
  x.globalAlpha = 1;
}

function drawMouth(x: CanvasRenderingContext2D, m: MouthShape, skin: number, lips: number | undefined, fem: boolean): void {
  const lc = lips ?? new THREE.Color(skin).lerp(new THREE.Color(0x9a3c38), 0.45).getHex();
  const line = shade(lc, 0.55);
  const { cx, cy, w, h, curve } = m;
  if (m.kind === 'line') {
    if (lips !== undefined) {
      // Môi: môi trên có cung, môi dưới đầy hơn
      x.fillStyle = hex(lips);
      x.beginPath();
      x.moveTo(cx - w, cy - curve);
      x.quadraticCurveTo(cx - w * 0.5, cy - 6, cx - 3, cy - 5.5);
      x.lineTo(cx, cy - 4);
      x.lineTo(cx + 3, cy - 5.5);
      x.quadraticCurveTo(cx + w * 0.5, cy - 6, cx + w, cy - curve);
      x.quadraticCurveTo(cx, cy + 9, cx - w, cy - curve);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,0.28)';
      x.beginPath();
      x.ellipse(cx + 2, cy + 4, w * 0.3, 1.6, 0, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = line;
      x.lineWidth = 2;
    } else {
      x.strokeStyle = line;
      x.lineWidth = 2.8;
    }
    x.beginPath();
    x.moveTo(cx - w, cy - curve);
    x.quadraticCurveTo(cx, cy + curve * 1.4, cx + w, cy - curve);
    x.stroke();
    if (lips === undefined) {
      // Bóng môi dưới
      x.strokeStyle = 'rgba(120,60,50,0.25)';
      x.lineWidth = 2.2;
      x.beginPath();
      x.moveTo(cx - w * 0.4, cy + 7);
      x.quadraticCurveTo(cx, cy + 9, cx + w * 0.4, cy + 7);
      x.stroke();
    }
    return;
  }
  const outline = lips !== undefined ? hex(lips) : line;
  const p = new Path2D();
  if (m.kind === 'grimace') {
    // Nghiến răng: miệng rộng, khóe trễ xuống
    p.moveTo(cx - w, cy - curve);
    p.quadraticCurveTo(cx, cy - h * 1.3, cx + w, cy - curve);
    p.quadraticCurveTo(cx, cy + h * 1.6, cx - w, cy - curve);
  } else if (m.kind === 'open') {
    // Quát: miệng mở to
    p.moveTo(cx - w, cy - h * 0.3);
    p.quadraticCurveTo(cx, cy - h * 1.1, cx + w, cy - h * 0.3);
    p.quadraticCurveTo(cx + w * 0.6, cy + h * 1.15, cx, cy + h);
    p.quadraticCurveTo(cx - w * 0.6, cy + h * 1.15, cx - w, cy - h * 0.3);
  } else {
    // Hé miệng, khóe trễ
    p.moveTo(cx - w, cy - curve);
    p.quadraticCurveTo(cx, cy - h * 1.2, cx + w, cy - curve);
    p.quadraticCurveTo(cx, cy + h * 1.4, cx - w, cy - curve);
  }
  p.closePath();
  x.save();
  x.fillStyle = '#3b1514';
  x.fill(p);
  x.clip(p);
  if (m.kind === 'grimace') {
    x.fillStyle = '#f2ece4';
    x.fillRect(cx - w, cy - h - 4, w * 2, h * 2 + 6);
    x.strokeStyle = 'rgba(150,135,125,0.9)';
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(cx - w, cy);
    x.lineTo(cx + w, cy);
    for (let i = -2; i <= 2; i++) {
      x.moveTo(cx + i * w * 0.3, cy - h - 2);
      x.lineTo(cx + i * w * 0.3, cy + h + 2);
    }
    x.stroke();
  } else if (m.kind === 'open') {
    x.fillStyle = '#f2ece4';
    x.fillRect(cx - w, cy - h * 1.2, w * 2, h * 0.75);
    x.fillStyle = '#b4505a';
    x.beginPath();
    x.ellipse(cx, cy + h * 0.95, w * 0.6, h * 0.45, 0, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
  x.strokeStyle = outline;
  x.lineWidth = fem ? 2.6 : 2.2;
  x.stroke(p);
}

/** Đĩa con ngươi (1.19): mống mắt chuyển sắc, viền tối, đồng tử, chấm sáng. */
export function irisTexture(eye: number, lease?: AssetLease): THREE.CanvasTexture {
  return acquireTex(`iris-${eye}`, lease, () => {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d')!;
    const r = S / 2;
    const g = x.createRadialGradient(r, r * 1.1, 0, r, r, r);
    g.addColorStop(0, shade(eye, 1.6));
    g.addColorStop(0.45, hex(eye));
    g.addColorStop(0.85, shade(eye, 0.6));
    g.addColorStop(1, shade(eye, 0.25));
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    // Sợi mống mắt
    x.strokeStyle = shade(eye, 0.55);
    x.globalAlpha = 0.35;
    x.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      x.beginPath();
      x.moveTo(r + Math.cos(a) * r * 0.3, r + Math.sin(a) * r * 0.3);
      x.lineTo(r + Math.cos(a) * r * 0.85, r + Math.sin(a) * r * 0.85);
      x.stroke();
    }
    x.globalAlpha = 1;
    const glaze=x.createLinearGradient(0,0,0,S);
    glaze.addColorStop(0,'rgba(6,8,26,.84)');
    glaze.addColorStop(.54,'rgba(6,8,26,.1)');
    glaze.addColorStop(.78,'rgba(255,228,164,.32)');
    glaze.addColorStop(1,'rgba(0,0,0,.44)');
    x.fillStyle=glaze;
    x.fillRect(0,0,S,S);
    x.fillStyle = '#0a0707';
    x.beginPath();
    x.arc(r, r, r * 0.36, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.95)';
    x.beginPath();
    x.ellipse(r - r * 0.32, r - r * 0.34, r * 0.17, r * 0.14, -0.5, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.6)';
    x.beginPath();
    x.arc(r + r * 0.35, r + r * 0.3, r * 0.07, 0, Math.PI * 2);
    x.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

/** Giấy quạt / phướn: tranh sơn thủy hoặc ký hiệu xoắn. */
export function paintingTexture(kind: 'landscape' | 'glyph', color: number, lease?: AssetLease): THREE.CanvasTexture {
  const key = `paint-${kind}-${color}`;
  return acquireTex(key, lease, () => drawPainting(kind, color));
}

function drawPainting(kind: 'landscape' | 'glyph', color: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  if (kind === 'landscape') {
    x.fillStyle = '#f3ead6';
    x.fillRect(0, 0, S, S);
    for (let L = 0; L < 3; L++) {
      x.fillStyle = `rgba(40,60,70,${0.25 + L * 0.2})`;
      x.beginPath();
      x.moveTo(0, S);
      for (let i = 0; i <= 12; i++) x.lineTo((i / 12) * S, S * (0.55 + L * 0.12) - Math.abs(Math.sin(i * 1.7 + L * 2)) * S * 0.25);
      x.lineTo(S, S);
      x.fill();
    }
    x.fillStyle = hex(color);
    x.beginPath();
    x.arc(S * 0.75, S * 0.25, 14, 0, Math.PI * 2);
    x.fill();
  } else {
    x.fillStyle = shade(color, 0.35);
    x.fillRect(0, 0, S, S);
    x.strokeStyle = hex(color);
    x.lineWidth = 6;
    x.beginPath();
    for (let t = 0; t < 6 * Math.PI; t += 0.1) {
      const r = t * 6;
      x.lineTo(S / 2 + Math.cos(t) * r, S / 2 + Math.sin(t) * r);
    }
    x.stroke();
    x.strokeRect(10, 10, S - 20, S - 20);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
