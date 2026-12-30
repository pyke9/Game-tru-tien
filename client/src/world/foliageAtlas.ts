import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';

/**
 * Ảnh lá, hoa và cỏ bông tự vẽ bằng canvas, gộp 16 ô vào một ảnh để cả thảm cây chỉ tốn một texture.
 * Bậc thu nhỏ tự tính theo từng ô: màu không lem sang ô bên và độ phủ của lá giữ nguyên, nhờ vậy cây xa không bị trụi.
 */

export const ATLAS_GRID = 4;
const CELL = 256;
const SIZE = CELL * ATLAS_GRID;
/** Ngưỡng cắt viền lá; bậc thu nhỏ giữ độ phủ theo đúng ngưỡng này. */
export const LEAF_CUT = 0.42;

export const CELLS = {
  broad: 0, broadThin: 1, maple: 2, blossom: 3,
  pine: 4, pineThin: 5, twig: 6, fern: 7,
  lily: 8, umbel: 9, spike: 10, daisy: 11,
  plume: 12, reed: 13, rosette: 14, tuft: 15,
} as const;
export type CellId = keyof typeof CELLS;

/** Góc ô trong ảnh theo toạ độ uv, đã chừa lề nửa điểm ảnh của bậc nhỏ nhất. */
export function cellUv(id: CellId): { u: number; v: number; size: number } {
  const i = CELLS[id];
  const pad = 1.5 / SIZE;
  return { u: (i % ATLAS_GRID) / ATLAS_GRID + pad, v: Math.floor(i / ATLAS_GRID) / ATLAS_GRID + pad, size: 1 / ATLAS_GRID - pad * 2 };
}

type Ctx = CanvasRenderingContext2D;
type Rnd = () => number;
type Rgb = readonly [number, number, number];

const css = (c: Rgb, k = 1) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v * k)))).join(',')})`;
const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Một phiến lá có gân: nửa sáng, nửa tối. `bend` làm đầu lá cong sang bên. */
function leaf(x: Ctx, px: number, py: number, len: number, wid: number, ang: number, c: Rgb, bend = 0): void {
  x.save();
  x.translate(px, py);
  x.rotate(ang);
  for (const [side, k] of [[-1, 1.12], [1, 0.8]] as const) {
    x.beginPath();
    x.moveTo(0, 0);
    x.bezierCurveTo(side * wid, -len * 0.25, side * wid * 0.85 + bend, -len * 0.7, bend, -len);
    x.quadraticCurveTo(bend * 0.3, -len * 0.5, 0, 0);
    x.fillStyle = css(c, k);
    x.fill();
  }
  x.restore();
}

function stroke(x: Ctx, pts: readonly number[], w: number, c: string): void {
  x.beginPath();
  x.moveTo(pts[0], pts[1]);
  if (pts.length === 6) x.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
  x.lineWidth = w;
  x.lineCap = 'round';
  x.strokeStyle = c;
  x.stroke();
}

/** Chùm lá quanh một cành: lá sau tối, lá trước sáng, chừa khe để ánh trời lọt qua. */
function cluster(x: Ctx, r: Rnd, n: number, dark: Rgb, light: Rgb, len: number, wid: number, twig: Rgb, spread = 104): void {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + r() * 0.6;
    const d = spread * (0.6 + r() * 0.35);
    stroke(x, [128, 132, 128 + Math.cos(a + 0.4) * d * 0.5, 132 + Math.sin(a + 0.4) * d * 0.5, 128 + Math.cos(a) * d, 132 + Math.sin(a) * d], 3.2 - r(), css(twig));
  }
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * spread;
    const px = 128 + Math.cos(a) * d;
    const py = 130 + Math.sin(a) * d * 0.94;
    // Phần trên của chùm hứng sáng nhiều hơn.
    const lit = t * 0.65 + (1 - py / 256) * 0.45;
    leaf(x, px, py, len * (0.75 + r() * 0.5), wid * (0.8 + r() * 0.4), a + Math.PI / 2 + (r() - 0.5) * 1.5, lerp(dark, light, Math.min(1, lit)), (r() - 0.5) * 6);
  }
}

function needles(x: Ctx, r: Rnd, twigs: number, dark: Rgb, light: Rgb): void {
  const spray = (bx: number, by: number, ang: number, len: number, lit: number) => {
    const [tx, ty] = [bx + Math.sin(ang) * len, by - Math.cos(ang) * len];
    stroke(x, [bx, by, tx, ty], 2.6, 'rgb(74,56,42)');
    for (let i = 0; i < len / 1.35; i++) {
      const t = i / (len / 1.35);
      const side = i % 2 ? 1 : -1;
      const a = ang + side * (0.55 + r() * 0.5) * (1.1 - t * 0.55);
      const l = 17 + r() * 13;
      const [sx, sy] = [bx + (tx - bx) * t, by + (ty - by) * t];
      stroke(x, [sx, sy, sx + Math.sin(a) * l, sy - Math.cos(a) * l], 1.9, css(lerp(dark, light, Math.min(1, lit * 0.6 + t * 0.35 + r() * 0.25))));
    }
  };
  stroke(x, [128, 250, 130, 150, 128, 60], 5, 'rgb(74,56,42)');
  for (let i = 0; i < twigs; i++) {
    const t = i / (twigs - 1);
    const side = i % 2 ? 1 : -1;
    spray(128, 222 - t * 160, side * (1.15 - t * 0.7), 88 - t * 34, t);
  }
  spray(128, 90, 0, 62, 1);
}

function petalFlower(x: Ctx, px: number, py: number, rad: number, n: number, wid: number, c: Rgb, core: Rgb, squash = 0.75, turn = 0): void {
  x.save();
  x.translate(px, py);
  x.scale(1, squash);
  for (let i = 0; i < n; i++) leaf(x, 0, 0, rad, wid, (i / n) * 6.283 + turn, lerp(c, [255, 255, 255], (i % 3) * 0.08));
  x.beginPath();
  x.arc(0, 0, rad * 0.24, 0, 6.3);
  x.fillStyle = css(core);
  x.fill();
  x.restore();
}

const STEM: Rgb = [88, 118, 56];

const PAINT: Record<CellId, (x: Ctx, r: Rnd) => void> = {
  broad: (x, r) => cluster(x, r, 150, [38, 68, 36], [136, 170, 84], 34, 11, [70, 54, 40]),
  broadThin: (x, r) => cluster(x, r, 92, [44, 76, 40], [150, 180, 92], 36, 11, [76, 58, 42], 108),
  maple: (x, r) => {
    cluster(x, r, 40, [112, 34, 24], [176, 60, 34], 30, 9, [66, 46, 36]);
    // Lá phong năm thùy.
    for (let i = 0; i < 62; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * 104;
      const c = lerp([170, 52, 30], [240, 156, 66], r() * 0.8 + 0.1);
      const s = 17 + r() * 8;
      const [px, py, turn] = [128 + Math.cos(a) * d, 130 + Math.sin(a) * d, r() * 6.3];
      for (const [da, k] of [[0, 1], [0.75, 0.85], [-0.75, 0.85], [1.6, 0.6], [-1.6, 0.6]]) leaf(x, px, py, s * k, s * 0.27, turn + da, c);
    }
  },
  blossom: (x, r) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + r();
      stroke(x, [128, 134, 128 + Math.cos(a + 0.5) * 50, 134 + Math.sin(a + 0.5) * 50, 128 + Math.cos(a) * 104, 134 + Math.sin(a) * 100], 3.4, 'rgb(74,48,44)');
    }
    for (let i = 0; i < 128; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * 108;
      const py = 130 + Math.sin(a) * d * 0.94;
      const lit = (i / 128) * 0.6 + (1 - py / 256) * 0.5;
      petalFlower(x, 128 + Math.cos(a) * d, py, 11 + r() * 5, 5, 6.5, lerp([206, 116, 142], [255, 226, 232], Math.min(1, lit)), [214, 96, 110], 0.7 + r() * 0.3, r() * 6);
    }
    for (let i = 0; i < 12; i++) leaf(x, 40 + r() * 176, 40 + r() * 176, 20, 6, r() * 6.3, [142, 128, 72]);
  },
  pine: (x, r) => needles(x, r, 13, [26, 54, 42], [112, 146, 88]),
  pineThin: (x, r) => needles(x, r, 9, [30, 60, 46], [124, 156, 96]),
  twig: (x, r) => {
    // Bụi phân nhánh từ một gốc.
    const grow = (px: number, py: number, ang: number, len: number, w: number, depth: number) => {
      const [tx, ty] = [px + Math.sin(ang) * len, py - Math.cos(ang) * len];
      stroke(x, [px, py, tx, ty], w, 'rgb(82,62,44)');
      for (let i = 0; i < 5; i++) {
        const t = 0.35 + (i / 5) * 0.65;
        leaf(x, px + (tx - px) * t, py + (ty - py) * t, 21 + r() * 8, 7.5, ang + (i % 2 ? 1 : -1) * (0.6 + r() * 0.6), lerp([42, 72, 38], [140, 168, 80], Math.min(1, (1 - ty / 256) * 0.8 + r() * 0.35)));
      }
      if (depth > 0) for (const s of [-1, 0.15, 1]) grow(tx, ty, ang + s * (0.42 + r() * 0.3), len * (0.66 + r() * 0.14), w * 0.65, depth - 1);
    };
    for (const a of [-0.75, -0.25, 0.2, 0.7]) grow(128, 252, a, 70, 5, 2);
  },
  fern: (x, r) => {
    for (const [turn, len, k] of [[-1.0, 170, 0.75], [1.05, 165, 0.78], [-0.5, 205, 0.92], [0.55, 200, 0.95], [0.02, 226, 1.05]]) {
      for (let i = 3; i < 30; i++) {
        const t = i / 30;
        const a = turn * (0.5 + t * 0.95);
        const px = 128 + Math.sin(turn * (0.5 + t * 0.4)) * len * t;
        const py = 252 - Math.cos(turn * (0.4 + t * 0.45)) * len * t;
        const l = 34 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.12)) + 4;
        for (const s of [-1, 1]) leaf(x, px, py, l, l * 0.17 + 1.6, a + s * 1.2, lerp([44, 88, 40], [148, 186, 82], t * 0.8 + r() * 0.15).map((v) => v * k) as unknown as Rgb);
      }
    }
  },
  lily: (x, r) => {
    for (let i = 0; i < 11; i++) leaf(x, 128 + (r() - 0.5) * 26, 253, 100 + r() * 50, 8, (r() - 0.5) * 1.7, lerp([52, 92, 40], [120, 156, 66], r()), (r() - 0.5) * 50);
    for (const [tx, ty, s] of [[86, 74, 34], [152, 44, 38], [188, 100, 30], [124, 104, 28]]) {
      stroke(x, [128, 250, 128 + (tx - 128) * 0.35, 150, tx, ty], 3.4, css(STEM));
      petalFlower(x, tx, ty, s, 6, s * 0.27, [246, 186, 52], [190, 84, 28], 0.82, r());
    }
    leaf(x, 60, 118, 30, 6, -0.4, [230, 170, 60]);
  },
  umbel: (x, r) => {
    for (let i = 0; i < 12; i++) leaf(x, 128 + (r() - 0.5) * 30, 253, 56 + r() * 34, 12, (r() - 0.5) * 2.4, lerp([56, 96, 48], [128, 160, 78], r()), (r() - 0.5) * 20);
    for (const [tx, ty] of [[62, 92], [104, 50], [150, 78], [196, 58], [176, 124], [92, 132]]) {
      stroke(x, [128, 250, 128 + (tx - 128) * 0.3, 160, tx, ty], 2.8, css(STEM));
      for (let i = 0; i < 26; i++) {
        const a = r() * 6.3;
        const d = Math.sqrt(r()) * 20;
        petalFlower(x, tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.7, 7, 5, 3.4, lerp([176, 82, 138], [246, 190, 216], (i / 26) * 0.8), [252, 236, 190]);
      }
    }
  },
  spike: (x, r) => {
    for (let i = 0; i < 14; i++) leaf(x, 128 + (r() - 0.5) * 60, 253, 70 + r() * 46, 7, (r() - 0.5) * 1.3, lerp([58, 96, 62], [132, 164, 96], r()), (r() - 0.5) * 30);
    for (const [tx, ty] of [[70, 74], [112, 22], [150, 48], [194, 84]]) {
      const bx = 128 + (tx - 128) * 0.35;
      stroke(x, [bx, 250, (bx + tx) / 2, 150, tx, ty], 3, css(STEM));
      for (let i = 0; i < 44; i++) {
        const t = i / 44;
        const w = 11 * (1 - t * 0.75);
        petalFlower(x, tx + (bx - tx) * (1 - t) * 0.16 + (r() - 0.5) * w * 2, ty + (1 - t) * 100, 7.5 - t * 3, 4, 3.6, lerp([92, 76, 168], [196, 180, 246], r() * 0.8), [240, 224, 255], 0.9, r() * 6);
      }
    }
  },
  daisy: (x, r) => {
    for (const [tx, ty, s] of [[126, 34, 21], [66, 84, 18], [192, 72, 20], [98, 124, 14], [168, 130, 16]]) {
      stroke(x, [128, 252, 128 + (tx - 128) * 0.25, 170, tx, ty], 2.8, css(STEM));
      for (let i = 0; i < 3; i++) {
        const t = 0.25 + i * 0.2;
        leaf(x, 128 + (tx - 128) * t * 0.6, 252 - (252 - ty) * t, 32, 7.5, (i % 2 ? 1 : -1) * (0.9 + r() * 0.4), lerp([62, 100, 46], [126, 158, 70], r()));
      }
      petalFlower(x, tx, ty, s, 11, s * 0.2, [252, 250, 240], [236, 176, 48], 0.78, r());
    }
  },
  plume: (x, r) => {
    // Cỏ bông: lá thấp cong, thân mảnh vượt lên mang bông vàng.
    for (let i = 0; i < 44; i++) leaf(x, 128 + (r() - 0.5) * 150, 254, 74 + r() * 74, 4.6, (r() - 0.5) * 0.75, lerp([104, 116, 52], [206, 186, 96], r()), (r() - 0.5) * 46);
    for (let i = 0; i < 13; i++) {
      const bx = 66 + (i / 12) * 124 + (r() - 0.5) * 12;
      const lean = (bx - 128) * 0.45 + (r() - 0.5) * 34;
      const ty = 14 + r() * 62;
      const tx = Math.max(16, Math.min(240, bx + lean));
      stroke(x, [bx, 254, bx + lean * 0.25, 150, tx, ty], 2.3, 'rgb(176,160,88)');
      for (let k = 0; k < 30; k++) {
        const t = k / 30;
        const s = k % 2 ? 1 : -1;
        leaf(x, tx - lean * 0.2 * (1 - t), ty + (1 - t) * 54, 12 - t * 5, 2.7, lean * 0.006 + s * (0.42 + r() * 0.35), lerp([188, 140, 66], [250, 226, 156], r() * 0.7 + t * 0.3));
      }
    }
  },
  reed: (x, r) => {
    for (let i = 0; i < 26; i++) leaf(x, 128 + (r() - 0.5) * 130, 254, 120 + r() * 112, 5, (r() - 0.5) * 0.42, lerp([74, 104, 54], [160, 172, 92], r()), (r() - 0.5) * 50);
    for (let i = 0; i < 7; i++) {
      const bx = 74 + i * 18;
      const tx = bx + (r() - 0.5) * 36;
      const ty = 18 + r() * 60;
      stroke(x, [bx, 254, bx, 140, tx, ty], 3, 'rgb(136,142,78)');
      stroke(x, [tx, ty + 6, tx, ty + 42], 9.5, 'rgb(112,74,44)');
      stroke(x, [tx - 2, ty + 8, tx - 2, ty + 38], 3, 'rgb(164,116,72)');
    }
  },
  rosette: (x, r) => {
    // Cụm lá rộng sát đất.
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      const a = (i % 2 ? 1 : -1) * (1.45 - t * 1.2) + (r() - 0.5) * 0.25;
      leaf(x, 128, 252, 132 + t * 74 + r() * 14, 34 - t * 6, a, lerp([36, 80, 48], [134, 178, 92], t * 0.8 + r() * 0.2), a * 16);
    }
    for (let i = 0; i < 16; i++) petalFlower(x, 96 + r() * 64, 62 + r() * 56, 9, 5, 4.6, [240, 232, 170], [214, 176, 70]);
  },
  tuft: (x, r) => {
    for (let i = 0; i < 74; i++) leaf(x, 128 + (r() - 0.5) * 170, 254, 84 + r() * 128, 5.4, (r() - 0.5) * 0.7, lerp([48, 86, 40], [146, 172, 78], r()), (r() - 0.5) * 60);
  },
};

/** Trải màu lá ra vùng trong suốt để lọc ảnh không kéo viền đen vào mép lá. */
function bleed(d: Uint8ClampedArray): void {
  const idx = (x: number, y: number) => (y * SIZE + x) * 4;
  for (let cy = 0; cy < ATLAS_GRID; cy++) for (let cx = 0; cx < ATLAS_GRID; cx++) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const k = idx(cx * CELL + x, cy * CELL + y);
      if (d[k + 3] < 128) continue;
      n++;
      for (let c = 0; c < 3; c++) sum[c] += d[k + c];
    }
    const avg = sum.map((v) => v / Math.max(1, n));
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const k = idx(cx * CELL + x, cy * CELL + y);
      if (d[k + 3] === 0) for (let c = 0; c < 3; c++) d[k + c] = avg[c];
    }
  }
}

/** Một bậc thu nhỏ nửa cạnh; alpha nhân thêm để số điểm vượt ngưỡng cắt trong từng ô bằng ảnh gốc. */
export function shrink(src: Uint8Array | Uint8ClampedArray, size: number, grid: number, cover: readonly number[], cut = LEAF_CUT): Uint8Array {
  const half = size / 2;
  const out = new Uint8Array(half * half * 4);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    let [r, g, b, a] = [0, 0, 0, 0];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = ((y * 2 + dy) * size + x * 2 + dx) * 4;
      const w = src[k + 3] + 1;
      r += src[k] * w;
      g += src[k + 1] * w;
      b += src[k + 2] * w;
      a += w;
    }
    const k = (y * half + x) * 4;
    out[k] = r / a;
    out[k + 1] = g / a;
    out[k + 2] = b / a;
    out[k + 3] = (a - 4) / 4;
  }
  const cell = half / grid;
  for (let i = 0; i < grid * grid; i++) {
    const at: number[] = [];
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) at.push(((Math.floor(i / grid) * cell + y) * half + (i % grid) * cell + x) * 4 + 3);
    const sorted = at.map((k) => out[k]).sort((a, b) => b - a);
    const want = Math.round(cover[i] * at.length);
    if (want <= 0) continue;
    const edge = sorted[Math.min(at.length, want) - 1];
    const gain = edge > 0 ? Math.min(8, (cut * 255 + 1) / edge) : 1;
    for (const k of at) out[k] = Math.min(255, out[k] * gain);
  }
  return out;
}

/** Tỉ lệ điểm ảnh còn lại sau khi cắt viền, theo từng ô. */
export function coverage(d: Uint8Array | Uint8ClampedArray, size: number, grid: number, cut = LEAF_CUT): number[] {
  const cell = size / grid;
  return Array.from({ length: grid * grid }, (_, i) => {
    let n = 0;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (d[((Math.floor(i / grid) * cell + y) * size + (i % grid) * cell + x) * 4 + 3] > cut * 255) n++;
    return n / (cell * cell);
  });
}

let atlas: THREE.DataTexture | null = null;
export function foliageAtlas(): THREE.DataTexture {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const x = canvas.getContext('2d', { willReadFrequently: true })!;
  for (const [id, i] of Object.entries(CELLS) as [CellId, number][]) {
    x.save();
    x.beginPath();
    x.rect((i % ATLAS_GRID) * CELL + 2, Math.floor(i / ATLAS_GRID) * CELL + 2, CELL - 4, CELL - 4);
    x.clip();
    x.translate((i % ATLAS_GRID) * CELL, Math.floor(i / ATLAS_GRID) * CELL);
    PAINT[id](x, mulberry32(700 + i * 31));
    x.restore();
  }
  const base = x.getImageData(0, 0, SIZE, SIZE).data;
  bleed(base);
  const cover = coverage(base, SIZE, ATLAS_GRID);
  const mips: { data: Uint8Array; width: number; height: number }[] = [{ data: new Uint8Array(base.buffer), width: SIZE, height: SIZE }];
  // Dừng khi mỗi ô còn 4 điểm ảnh: nhỏ hơn nữa thì các ô nhoè vào nhau.
  for (let s = SIZE; s / ATLAS_GRID > 4; s /= 2) mips.push({ data: shrink(mips[mips.length - 1].data, s, ATLAS_GRID, cover), width: s / 2, height: s / 2 });
  atlas = new THREE.DataTexture(mips[0].data, SIZE, SIZE, THREE.RGBAFormat);
  atlas.mipmaps = mips as never;
  atlas.generateMipmaps = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.magFilter = THREE.LinearFilter;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
  return atlas;
}

let bark: THREE.CanvasTexture | null = null;
/** Vỏ cây: rãnh dọc nứt so le, ghép kín hai chiều. Màu xám sáng để nhân với màu từng loài. */
export function barkTexture(): THREE.CanvasTexture {
  if (bark) return bark;
  const [W, H] = [128, 256];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const r = mulberry32(0xba2c);
  x.fillStyle = 'rgb(176,170,162)';
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) {
    const px = r() * W;
    const py = r() * H;
    const len = 34 + r() * 70;
    const w = 2 + r() * 5;
    // Vẽ lặp ở các ô bên để mép ảnh khớp nhau.
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
      const [a, b] = [px + ox, py + oy];
      stroke(x, [a, b, a + (r() - 0.5) * 2 + 3, b + len * 0.5, a, b + len], w, `rgba(70,60,52,${i % 3 ? 0.42 : 0.7})`);
      stroke(x, [a + w * 0.8, b + 3, a + w * 0.8 + 3, b + len * 0.5, a + w * 0.8, b + len - 3], 1.5, 'rgba(232,226,214,0.5)');
    }
  }
  bark = new THREE.CanvasTexture(c);
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  bark.colorSpace = THREE.SRGBColorSpace;
  bark.anisotropy = 4;
  return bark;
}
