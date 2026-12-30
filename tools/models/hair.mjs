// Tóc thành mảng: uốn tấm tóc gốc của "Old Wizard" thành lọn dày ôm hộp sọ, ảnh sợi vẽ mới có ánh bóng.
// Tọa độ theo hệ đầu nam (mắt ở y = 1.671); `EY` là độ dời của từng bộ xương.
import * as L from './lib.mjs';
const { clamp, smooth, mix } = L, TAU = Math.PI * 2, RAD = Math.PI / 180, C = [0, 1.69, -0.008];
const rnd = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Nhiễu mượt một chiều. */
const wave = (x, k) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return mix(rnd(i, k), rnd(i + 1, k), s); };

/** Ảnh sợi: bốn cột, ba lọn dày khác nhau và một lọn thưa. Chân tóc ở trên, ngọn thon và tách sợi ở dưới. */
export async function strandImage(W = 1024, H = 1024) {
  const px = Buffer.alloc(W * H * 4), N = W / 4;
  for (let x = 0; x < W; x++) {
    const k = Math.floor(x / N), thin = k === 3, u = (x % N) / N;
    for (let y = 0; y < H; y++) {
      const v = y / H, U = u + 0.014 * Math.sin(v * 5 + k * 2) * v, s = U * 58, id = Math.floor(s) + k * 97, c = Math.abs(s - Math.floor(s) - 0.5) * 2;
      const fine = wave(U * 120, k + 3), clump = wave(U * 13, k + 9), half = 0.485 * (1 - 0.72 * smooth(0.5, 1, v) ** 1.3), off = 0.05 * (rnd(k, 5) - 0.5) * smooth(0.5, 1, v);
      const end = 1 - 0.2 * rnd(id, 1) ** 1.5 - 0.1 * (1 - clump), start = 0.028 * rnd(id, 2), edge = half - Math.abs(U - 0.5 - off) - 0.03 * rnd(id, 4) * smooth(0.1, 0.9, v);
      let a = edge > 0 && v < end && v > start ? 1 : 0; if (thin && (rnd(id, 6) > 0.42 || c > 0.86)) a = 0; if (v > 0.72 && c > 1.25 - 0.9 * smooth(0.72, 1, v) * rnd(id, 7)) a = 0;
      const sheen = 0.5 * Math.exp(-(((v - 0.27 - 0.05 * clump) / 0.075) ** 2)) + 0.32 * Math.exp(-(((v - 0.62 - 0.05 * clump) / 0.09) ** 2));
      let l = 0.3 + 0.2 * fine + 0.17 * clump + 0.1 * rnd(id, 8) - 0.09 * c * c; l *= 0.62 + 0.38 * Math.cos((u - 0.5) * 2.5) ** 0.7; l *= 0.72 + 0.28 * smooth(0, 0.12, v); l += sheen * (0.35 + 0.65 * fine) * (0.45 + 0.55 * Math.cos((u - 0.5) * 2.8));
      const g = clamp(l * 300, 26, 255); px.set([g, g, g, a * 255], (y * W + x) * 4);
    }
  }
  return L.sharp(px, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
}

/** Bán kính hộp sọ theo hướng, đo từ lưới đầu (bỏ tai) rồi làm mượt. */
function skullOf(head) {
  const NU = 48, NV = 24; let g = new Float32Array(NU * NV);
  for (let i = 0; i < head.pos.length; i += 3) { const p = head.pos.slice(i, i + 3); if (p[1] < 1.57 || (Math.abs(p[0]) > 0.079 && p[1] < 1.715)) continue; const v = [0, 1, 2].map((k) => p[k] - C[k]), r = Math.hypot(...v), a = Math.floor((Math.atan2(v[0], v[2]) / TAU + 0.5) * NU) % NU, b = Math.min(NV - 1, Math.floor((Math.acos(clamp(v[1] / r, -1, 1)) / Math.PI) * NV)); g[b * NU + a] = Math.max(g[b * NU + a], r); }
  for (let n = 0; n < 5; n++) { const o = new Float32Array(g.length); for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { let a = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const V = v + y; if (V < 0 || V >= NV) continue; const q = g[V * NU + ((u + x + NU) % NU)]; if (q) { a += q; w++; } } o[v * NU + u] = w ? a / w : 0; } g = o; }
  return (d) => { const u = (Math.atan2(d[0], d[2]) / TAU + 0.5) * NU - 0.5, v = clamp((Math.acos(clamp(d[1], -1, 1)) / Math.PI) * NV - 0.5, 0, NV - 1.001), u0 = Math.floor(u), v0 = Math.floor(v), G = (a, b) => g[b * NU + ((a + NU) % NU)] || 0.09, fu = u - u0, fv = v - v0; return mix(mix(G(u0, v0), G(u0 + 1, v0), fu), mix(G(u0, v0 + 1), G(u0 + 1, v0 + 1), fu), fv); };
}
/** Đường chân tóc: dương là trong vùng tóc. */
export const hairline = (female) => ([x, y, z]) => y - 1.644 + 0.05 * smooth(-0.045, -0.085, z) - (female ? 0.08 + 0.008 * Math.exp(-((x / 0.024) ** 2)) : 0.093 - 0.007 * Math.exp(-((x / 0.016) ** 2)) + 0.004 * Math.exp(-(((Math.abs(x) - 0.042) / 0.014) ** 2))) * smooth(-0.035, 0.085, z) - 0.006 * smooth(0.02, 0.05, Math.abs(x)) * smooth(0.05, 0.08, z);

/** Bộ dựng tóc cho một đầu; `card` là một tấm tóc gốc (9 hàng, 2 cột). Mọi hàm trả về danh sách lọn ở hệ đầu nam. */
export function salon(source, head, female) {
  const skull = skullOf(head), line = hairline(female);
  const card = (() => { // tấm gốc: lấy (dọc, ngang) từ UV rồi chia đôi mỗi tam giác cho mượt
    let p = L.clonePart(source); const b = [9, -9, 9, -9]; for (let i = 0; i < p.uv.length; i += 2) { b[0] = Math.min(b[0], p.uv[i]); b[1] = Math.max(b[1], p.uv[i]); b[2] = Math.min(b[2], p.uv[i + 1]); b[3] = Math.max(b[3], p.uv[i + 1]); }
    let top = 0, low = 0; for (let i = 0; i < p.uv.length / 2; i++) { if (p.pos[i * 3 + 1] > p.pos[top * 3 + 1]) top = i; if (p.pos[i * 3 + 1] < p.pos[low * 3 + 1]) low = i; }
    const flip = p.uv[top * 2 + 1] > p.uv[low * 2 + 1], tw = []; for (let i = 0; i < p.uv.length / 2; i++) { const t = (p.uv[i * 2 + 1] - b[2]) / (b[3] - b[2]); tw.push([flip ? 1 - t : t, (p.uv[i * 2] - b[0]) / (b[1] - b[0]) - 0.5]); }
    const idx = [], seen = new Map(), half = (a, c) => { const k = a < c ? `${a}_${c}` : `${c}_${a}`; if (!seen.has(k)) { seen.set(k, tw.length); tw.push([(tw[a][0] + tw[c][0]) / 2, (tw[a][1] + tw[c][1]) / 2]); } return seen.get(k); };
    for (let i = 0; i < p.idx.length; i += 3) { const [a, c, d] = p.idx.slice(i, i + 3), x = half(a, c), y = half(c, d), z = half(d, a); idx.push(a, x, z, x, c, y, z, y, d, x, y, z); }
    return { tw, idx: Uint32Array.from(idx) };
  })();
  const dir = (az, el) => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)];
  const lift = (d, h) => { const u = unit(d), r = skull(u) + h; return u.map((v, k) => C[k] + v * r); };
  /** Uốn tấm tóc theo `path` (các điểm hoặc hàm của t), rộng `w`, dày `fat`, cột ảnh `col`. */
  const lock = (path, { w = 0.024, fat = 0.0035, col = 0, narrow = 0, tip = 0.55, out = null, root = 1 } = {}) => {
    const n = path.length - 1, at = typeof path === 'function' ? path : (t) => { const k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k, P = (j) => path[clamp(j, 0, n)], [p, q, r, e] = [P(k - 1), P(k), P(k + 1), P(k + 2)]; return [0, 1, 2].map((j) => 0.5 * (2 * q[j] + (r[j] - p[j]) * f + (2 * p[j] - 5 * q[j] + 4 * r[j] - e[j]) * f * f + (3 * q[j] - p[j] - 3 * r[j] + e[j]) * f ** 3)); };
    const m = card.tw.length, o = { pos: new Float32Array(m * 3), nor: new Float32Array(m * 3), uv: new Float32Array(m * 2), idx: card.idx.slice(), joints: new Float32Array(m * 4), weights: new Float32Array(m * 4), m0: null, own: true };
    card.tw.forEach(([t, s], i) => {
      const c = at(t), T = unit(at(Math.min(1, t + 0.02)).map((v, k) => v - at(Math.max(0, t - 0.02))[k])), O0 = out ? out(t, c) : [c[0], (c[1] - C[1]) * (c[1] > C[1] ? 1 : 0.1), c[2] - C[2]], O = unit(O0), S = unit(cross(T, O)), N = unit(cross(S, T));
      const W = w * (root + (1 - root) * smooth(0, 0.3, t)) * (1 - narrow * smooth(0.35, 1, t)) * (1 - (1 - tip) * smooth(0.6, 1, t)), h = fat * (1 - 4 * s * s) * Math.sin(Math.PI * clamp(0.08 + t * 0.9)) ** 0.5;
      o.pos.set([0, 1, 2].map((k) => c[k] + S[k] * s * W + N[k] * h), i * 3); o.nor.set(unit(N.map((v, k) => v + S[k] * s * 1.7)), i * 3); o.uv.set([(col + 0.02 + (s + 0.5) * 0.96) / 4, 0.004 + t * 0.992], i * 2);
    });
    return o;
  };
  const root = (az, up = 0) => { let el = -58; while (el < 80 && line(lift(dir(az, el), 0)) < -0.0015) el += 1; return Math.min(82, el + up); };
  const TIE = [0, 1.79, -0.062], knot = unit(TIE.map((v, k) => v - C[k]));
  /** Chải ngược về chỗ buộc: hai lớp so le cùng xuất phát ở chân tóc, phía trước phồng nhẹ. */
  const swept = (n = 44) => [0, 4].flatMap((up, k) => Array.from({ length: Math.round(n * [1, 0.7][k]) }, (_, i, a = Math.round(n * [1, 0.7][k])) => {
    const az = ((i + k * 0.5) / a) * 360 - 180, d0 = dir(az, root(az, up + 3 * rnd(i, k))), front = smooth(75, 20, Math.abs(az)), vol = (female ? 0.007 : 0.013) * front + 0.003;
    return lock((t) => { const q = smooth(0, 1, t) * 0.4 + t * 0.6, d = unit(d0.map((v, j) => v * (1 - q) + knot[j] * q)), side = 0.05 * Math.sin(Math.PI * q) * Math.sign(az) * (1 - front); return lift([d[0] + side, d[1], d[2] - 0.12 * Math.sin(Math.PI * q) * smooth(20, 90, Math.abs(az)) * smooth(175, 130, Math.abs(az))], 0.0025 + k * 0.0022 + 0.0016 * rnd(i, 3 + k) + vol * Math.sin(Math.PI * Math.min(1, q * 1.05)) ** 0.8); }, { w: (0.62 / a) * (2.1 - 0.1 * k), fat: 0.0028, col: (i + k) % 3, narrow: 0.55, tip: 0.8 });
  }));
  /** Đuôi tóc: bó lọn quanh đường cong. */
  const tail = (curve, n, { rad = 0.05, w = 0.027, base = 0.012, flow = 0.014 } = {}) => {
    const N = curve.length - 1, at = (t) => { const k = Math.min(N - 1, Math.floor(t * N)), f = t * N - k, P = (j) => curve[clamp(j, 0, N)], [p, q, r, e] = [P(k - 1), P(k), P(k + 1), P(k + 2)]; return [0, 1, 2].map((j) => 0.5 * (2 * q[j] + (r[j] - p[j]) * f + (2 * p[j] - 5 * q[j] + 4 * r[j] - e[j]) * f * f + (3 * q[j] - p[j] - 3 * r[j] + e[j]) * f ** 3)); };
    return Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n), len = 0.8 + 0.2 * rnd(i, 1), ph = rnd(i, 2) * 1.2, wide = (t) => base + rad * smooth(0.08, 0.42, t) * (1 - 0.6 * smooth(0.55, 1, t));
      const frame = (t) => { const T = unit(at(Math.min(1, t + 0.03)).map((v, k) => v - at(Math.max(0, t - 0.03))[k])); return unit(cross([1, 0, 0], T)); };
      const push = (t) => { const N2 = frame(t * len); return [Math.cos(a), Math.sin(a) * N2[1], Math.sin(a) * N2[2]]; };
      return lock((t) => { const s = t * len, c = at(s), o = push(t), q = r * wide(s); return [c[0] + o[0] * q * 1.1 + flow * Math.sin(s * 5.5 + ph) * s, c[1] + o[1] * q, c[2] + o[2] * q * 0.85 + 0.4 * flow * Math.cos(s * 4 + ph) * s]; }, { w: w * (0.85 + 0.4 * rnd(i, 4)), fat: 0.005, col: i % 7 === 6 ? 3 : i % 3, tip: 0.4, root: 0.55, out: push });
    });
  };
  /** Tóc xõa từ đỉnh đầu ôm sọ rồi rủ xuống lưng tới `end`; `end` cao là tóc ngang vai, ngọn cúp vào. */
  const falling = (end, n = 40, away = 0.015) => {
    const bob = end > 1.5; return [0, 1].flatMap((k) => Array.from({ length: Math.round(n * (k ? 0.6 : 1)) }, (_, i, a = Math.round(n * (k ? 0.6 : 1))) => {
      const f = (i + 0.5 * k + 0.25) / a, az = 64 + f * 232, s = Math.sin(az * RAD), b = -Math.cos(az * RAD), h = 0.009 + 0.004 * k + 0.003 * rnd(i, k), low = end + (bob ? 0.012 : 0.09) * rnd(i, 5 + k), p = [lift(dir(az * 0.72 + 50, 84), 0.006), lift(dir(az, 58), h + 0.002), lift(dir(az, 28), h + 0.003), lift(dir(az, 0), h + 0.002)], q = p[3];
      if (bob) p.push([q[0] * 1.08, 1.625, q[2] * 1.05 - 0.004], [q[0] * 1.05, 1.59, q[2] * 1.02 - 0.004], [q[0] * 0.92, low, q[2] * 0.9 - 0.002]);
      else p.push([s * 0.092, 1.6, Math.min(q[2], 0.0) - 0.012 - 0.02 * b - away * 0.3], [s * 0.104, 1.48, -0.098 - away - 0.034 * Math.max(0, b)], [s * 0.112 + 0.006 * Math.sin(i), 1.36, -0.128 - away - 0.03 * Math.max(0, b)], [s * 0.105 + 0.01 * Math.sin(i * 1.7), low, -0.14 - away - 0.03 * Math.max(0, b) + 0.01 * Math.cos(i)]);
      return lock(p, { w: bob ? 0.03 : 0.033, fat: 0.004, col: i % 9 === 8 && k ? 3 : (i + k) % 3, tip: bob ? 0.8 : 0.45, out: (t, c) => [c[0], (c[1] - C[1]) * (c[1] > C[1] ? 1 : 0), c[2] + 0.02] });
    }));
  };
  /** Tóc ngắn so le chải tới trước và xuống. */
  const cropped = (n = 96) => Array.from({ length: n }, (_, i) => { const g = (i + 0.5) / n, el = Math.asin(1 - g * 1.25) / RAD, az = ((i * 137.508) % 360) - 180, lo = root(az, 2), e0 = Math.max(lo + 4, el), e1 = Math.max(lo - (Math.abs(az) < 50 ? 5 : 1), e0 - 46); return e0 - e1 < 6 ? null : lock((t) => lift(dir(az * (1 - 0.12 * t) + 7 * Math.sin(i), mix(e0, e1, t)), 0.004 + 0.012 * Math.sin(Math.PI * Math.min(1, t + 0.25)) * (0.6 + 0.6 * rnd(i, 2))), { w: 0.032, fat: 0.004, col: i % 3, tip: 0.4 }); }).filter(Boolean);
  /** Tóc mái và mai của nam: lọn rẽ hai bên trán buông dọc má. */
  const bangs = ({ end = 1.55, n = 3, loose = 2 } = {}) => [-1, 1].flatMap((s) => [
    ...Array.from({ length: n }, (_, i) => { const j = i / Math.max(1, n - 1), low = end + 0.055 * i + (s > 0 ? 0.018 : 0); return lock([[s * (0.012 + 0.008 * i), 1.757, 0.066], [s * (0.034 + 0.01 * i), 1.765 - 0.004 * i, 0.081 - 0.006 * i], [s * (0.063 + 0.006 * i), 1.734, 0.079 - 0.012 * i], [s * (0.079 + 0.003 * i), 1.688, 0.062 - 0.012 * i], [s * (0.083 + 0.002 * i), 1.64, 0.052 - 0.01 * j], [s * 0.076, (1.64 + low) / 2, 0.053 - 0.01 * j], [s * (0.066 + 0.004 * i), low, 0.06 - 0.01 * j]], { w: 0.019 - 0.003 * i, fat: 0.004, col: i % 3, tip: 0.3, root: 0.6 }); }),
    ...Array.from({ length: loose }, (_, i) => lock([[s * 0.006, 1.758, 0.064], [s * (0.018 + 0.008 * i), 1.757, 0.083], [s * (0.034 + 0.01 * i), 1.73, 0.0945 - 0.006 * i], [s * (0.05 + 0.009 * i), 1.7 - 0.006 * i, 0.093 - 0.012 * i]], { w: 0.0105, fat: 0.0018, col: i ? 3 : 1, tip: 0.2, root: 0.5 })),
  ]);
  /** Dải lụa buộc tóc buông hai bên đuôi tóc. */
  const ribbons = () => [-1, 1].map((s) => { const q = lock([[s * 0.008, 1.806, -0.05], [s * 0.04, 1.822, -0.075], [s * 0.052, 1.76, -0.12], [s * 0.04, 1.62, -0.155], [s * 0.058, 1.47, -0.175], [s * 0.044, 1.33 + s * 0.02, -0.185]], { w: 0.02, fat: 0.001, tip: 0.95, out: () => [s * 0.5, 0, -1] }); q.uv = null; return q; });
  const wrapLocks = (curves, opt) => curves.map((c, i) => lock(c, { col: opt?.wisp && i % 2 ? 3 : i % 3, ...opt }));
  return { lock, swept, tail, falling, cropped, bangs, ribbons, wrapLocks };
}
/** Chân tóc: lớp mỏng cắt từ da đầu, mép tan thành sợi. `head` ở hệ của bộ xương, `EY` là độ dời. */
export async function scalp(doc, head, EY, female, color) {
  const f = hairline(female), line = ([x, y, z]) => f([x, y + EY, z]), c = L.wrap(L.inflate(L.clipPart(head, line), 0.0014), [40, 1]);
  for (const k of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']) c[k] = null; for (let i = 0; i < c.uv.length / 2; i++) c.uv[i * 2 + 1] = clamp(line([...c.pos.slice(i * 3, i * 3 + 3)]) / 0.04, 0.04, 0.96);
  const px = Buffer.alloc(512 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 512; x++) { const v = 58 + 70 * rnd(Math.floor(x / 2), 3); px.set([v, v, v, y > 4 && y / 64 > 0.62 * rnd(Math.floor(x / 2), 7) ? 255 : 0], (y * 512 + x) * 4); }
  const tex = doc.createTexture('Cap_c').setMimeType('image/webp').setImage(await L.sharp(px, { raw: { width: 512, height: 64, channels: 4 } }).webp({ quality: 90 }).toBuffer());
  return [c, doc.createMaterial('Hair').setBaseColorTexture(tex).setBaseColorFactor(color).setAlphaMode('MASK').setAlphaCutoff(0.4).setRoughnessFactor(0.85).setMetallicFactor(0).setDoubleSided(true)];
}
export const hairMaterial = async (doc, color) => doc.createMaterial('Hair').setBaseColorTexture(doc.createTexture('Strand_c').setImage(await strandImage()).setMimeType('image/webp')).setBaseColorFactor(color).setAlphaMode('MASK').setAlphaCutoff(0.4).setRoughnessFactor(0.5).setMetallicFactor(0).setDoubleSided(true);
export const TAIL = [[0, 1.785, -0.06], [0, 1.852, -0.09], [0, 1.812, -0.16], [0, 1.6, -0.2], [0, 1.36, -0.208], [0, 1.14, -0.2]], LOW = [[0, 1.665, -0.098], [0, 1.63, -0.14], [0, 1.52, -0.168], [0, 1.34, -0.185], [0, 1.08, -0.19]];
