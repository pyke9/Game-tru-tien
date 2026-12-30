// Hàm dùng chung cho công cụ xử lý model: đọc, ghi GLB, vẽ texture theo vị trí 3D, tách mảnh, giảm lưới.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
export { MeshoptSimplifier, sharp };
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Mảnh lưới dạng mảng thường để dễ cắt ghép: pos, nor, uv, col, joints, weights, idx. */
export function readPart(prim) {
  const g = (s) => { const a = prim.getAttribute(s); if (!a) return null; const n = a.getElementSize(), out = new Float32Array(a.getCount() * n), e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); out.set(e.slice(0, n), i * n); } return out; };
  const pos = g('POSITION');
  let col = g('COLOR_0');
  if (col && prim.getAttribute('COLOR_0').getElementSize() === 4) col = Float32Array.from({ length: (pos.length / 3) * 3 }, (_, i) => col[Math.floor(i / 3) * 4 + (i % 3)]);
  const ix = prim.getIndices();
  return { pos, nor: g('NORMAL'), uv: g('TEXCOORD_0'), col, joints: g('JOINTS_0'), weights: g('WEIGHTS_0'), idx: ix ? Uint32Array.from(ix.getArray()) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) };
}
const SIZE = { pos: 3, nor: 3, uv: 2, col: 3, joints: 4, weights: 4, m0: 3, m1: 3, m2: 3, m3: 3, m4: 3, m5: 3, m6: 3 };
/** Dáng mặt của người chơi (m3..m6), nối sau ba biểu cảm. */
export const SHAPES = ['jaw', 'eye', 'brow', 'nose'];
export const morphNames = (p) => (p.m3 ? [...MORPHS, ...SHAPES] : MORPHS);
/** Biểu cảm giữ lại từ file gốc, theo thứ tự m0, m1, m2. */
export const MORPHS = ['blink', 'mouthOpen', 'smile'];
export function addMorphs(p, mesh) {
  const names = mesh.getExtras().targetNames, list = mesh.listPrimitives()[0].listTargets();
  MORPHS.forEach((n, k) => { p['m' + k] = Float32Array.from(list[names.indexOf(n)].getAttribute('POSITION').getArray()); });
  return p;
}

/** Giữ các tam giác thỏa `keep(tâm, a, b, c)`, bỏ đỉnh thừa. */
export function filterPart(p, keep) {
  const idx = [];
  for (let i = 0; i < p.idx.length; i += 3) {
    const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]];
    const m = [0, 1, 2].map((k) => (p.pos[a * 3 + k] + p.pos[b * 3 + k] + p.pos[c * 3 + k]) / 3);
    if (keep(m, a, b, c)) idx.push(a, b, c);
  }
  return compact({ ...p, idx: Uint32Array.from(idx) });
}
export function compact(p) {
  const map = new Map(), idx = new Uint32Array(p.idx.length);
  p.idx.forEach((v, i) => { if (!map.has(v)) map.set(v, map.size); idx[i] = map.get(v); });
  const out = { idx };
  for (const k in SIZE) {
    if (!p[k]) { out[k] = null; continue; }
    out[k] = new Float32Array(map.size * SIZE[k]);
    for (const [o, n] of map) for (let j = 0; j < SIZE[k]; j++) out[k][n * SIZE[k] + j] = p[k][o * SIZE[k] + j];
  }
  return out;
}
export function joinParts(list) {
  const out = {}; let base = 0; const idx = [];
  for (const p of list) { for (const v of p.idx) idx.push(v + base); base += p.pos.length / 3; }
  for (const k in SIZE) out[k] = list.every((p) => p[k]) ? Float32Array.from(list.flatMap((p) => Array.from(p[k]))) : null;
  out.idx = Uint32Array.from(idx);
  return out;
}
export const clonePart = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v?.slice ? v.slice() : v]));
export function mapPos(p, f) { for (let i = 0; i < p.pos.length; i += 3) { const r = f([p.pos[i], p.pos[i + 1], p.pos[i + 2]], i / 3); if (r) p.pos.set(r, i); } return p; }

/** Đẩy mảnh ra theo pháp tuyến (đã gộp ở các đỉnh trùng chỗ để không rách). */
export function inflate(p, amount) {
  const n = weldedNormals(p);
  for (let i = 0; i < p.pos.length / 3; i++) { const d = typeof amount === 'function' ? amount([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], i) : amount; for (let k = 0; k < 3; k++) p.pos[i * 3 + k] += n[i * 3 + k] * d; }
  return p;
}
const keyOf = (p, i) => `${Math.round(p.pos[i * 3] * 2e4)},${Math.round(p.pos[i * 3 + 1] * 2e4)},${Math.round(p.pos[i * 3 + 2] * 2e4)}`;
export function weldedNormals(p) {
  const acc = new Map(), N = p.pos.length / 3, keys = Array.from({ length: N }, (_, i) => keyOf(p, i));
  for (let i = 0; i < p.idx.length; i += 3) {
    const v = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], P = v.map((j) => [p.pos[j * 3], p.pos[j * 3 + 1], p.pos[j * 3 + 2]]);
    const u = P[1].map((x, k) => x - P[0][k]), w = P[2].map((x, k) => x - P[0][k]);
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const j of v) { const a = acc.get(keys[j]) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) a[k] += c[k]; acc.set(keys[j], a); }
  }
  const out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = acc.get(keys[i]) ?? [0, 1, 0], l = Math.hypot(...a) || 1; out.set(a.map((x) => x / l), i * 3); }
  return out;
}
/** Tách thành các đảo rời nhau (từng lọn tóc, từng chùm lông). */
export function islands(p) {
  const par = Array.from({ length: p.pos.length / 3 }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const seen = new Map();
  for (let i = 0; i < par.length; i++) { const k = keyOf(p, i); if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < p.idx.length; i += 3) { par[find(p.idx[i])] = find(p.idx[i + 1]); par[find(p.idx[i + 1])] = find(p.idx[i + 2]); }
  const g = new Map();
  for (let i = 0; i < p.idx.length; i += 3) { const r = find(p.idx[i]); if (!g.has(r)) g.set(r, []); g.get(r).push(p.idx[i], p.idx[i + 1], p.idx[i + 2]); }
  return [...g.values()].map((idx) => compact({ ...p, idx: Uint32Array.from(idx) }));
}
export function bounds(p) { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.pos.length; i++) { a[i % 3] = Math.min(a[i % 3], p.pos[i]); b[i % 3] = Math.max(b[i % 3], p.pos[i]); } return { min: a, max: b, mid: a.map((x, k) => (x + b[k]) / 2) }; }

/** Giảm lưới xuống khoảng `ratio`, giữ mép; dữ liệu đỉnh không đổi. */
export function simplifyPart(p, ratio, error = 0.02) {
  if (ratio >= 1) return p;
  const attr = new Float32Array((p.pos.length / 3) * 5);
  for (let i = 0; i < p.pos.length / 3; i++) { for (let k = 0; k < 3; k++) attr[i * 5 + k] = p.nor ? p.nor[i * 3 + k] : 0; if (p.uv) { attr[i * 5 + 3] = p.uv[i * 2]; attr[i * 5 + 4] = p.uv[i * 2 + 1]; } }
  const target = Math.floor((p.idx.length * ratio) / 3) * 3;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(p.idx, p.pos, 3, attr, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, target, error, []);
  return compact({ ...p, idx });
}

export async function loadImage(src, size) {
  let s = sharp(src).ensureAlpha(); if (size) s = s.resize(size, size, { fit: 'fill' });
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  const at = (u, v) => { const x = clamp(Math.floor(u * info.width), 0, info.width - 1), y = clamp(Math.floor(v * info.height), 0, info.height - 1), i = (y * info.width + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  return { data, w: info.width, h: info.height, at };
}
/**
 * Vẽ texture theo vị trí 3D: mỗi điểm ảnh thuộc một mảnh gọi `shade(p, tên, u, v)` để lấy màu 0..255.
 * Viền ngoài mảnh được loang thêm để không lộ đường nối.
 */
export function paint(size, parts, shade, init) {
  const out = new Uint8ClampedArray(size * size * 4), hit = new Uint8Array(size * size);
  if (init) out.set(init); for (let i = 3; i < out.length; i += 4) out[i] = 255;
  for (const [name, p] of parts) for (let t = 0; t < p.idx.length; t += 3) {
    const v = [p.idx[t], p.idx[t + 1], p.idx[t + 2]], U = v.map((j) => [p.uv[j * 2] * size, p.uv[j * 2 + 1] * size]);
    const [a, b, c] = U, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]) - 1), x1 = Math.ceil(Math.max(a[0], b[0], c[0]) + 1), y0 = Math.floor(Math.min(a[1], b[1], c[1]) - 1), y1 = Math.ceil(Math.max(a[1], b[1], c[1]) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, w1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area, w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area, w0 = 1 - w1 - w2;
      const slack = -0.02; if (w0 < slack || w1 < slack || w2 < slack) continue;
      const X = ((x % size) + size) % size, Y = ((y % size) + size) % size, P = [0, 1, 2].map((k) => p.pos[v[0] * 3 + k] * w0 + p.pos[v[1] * 3 + k] * w1 + p.pos[v[2] * 3 + k] * w2);
      const r = shade(P, name, (X + 0.5) / size, (Y + 0.5) / size); if (!r) continue;
      const o = (Y * size + X) * 4; out[o] = r[0]; out[o + 1] = r[1]; out[o + 2] = r[2]; hit[Y * size + X] = 1;
    }
  }
  let edge = []; for (let i = 0; i < hit.length; i++) if (hit[i]) edge.push(i);
  for (let pass = 0; pass < 10; pass++) { const next = []; for (const i of edge) { const x = i % size, y = (i / size) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= size || Y >= size) continue; const j = Y * size + X; if (hit[j]) continue; hit[j] = 1; for (let k = 0; k < 3; k++) out[j * 4 + k] = out[i * 4 + k]; next.push(j); } } edge = next; }
  return out;
}
export const webp = (raw, size, out = size, quality = 88) => sharp(Buffer.from(raw.buffer, raw.byteOffset, raw.length), { raw: { width: size, height: size, channels: 4 } }).resize(out, out).removeAlpha().webp({ quality }).toBuffer();
export const reWebp = (img, out, opt = {}) => sharp(img).resize(out, out, { fit: 'inside' }).webp({ quality: 86, ...opt }).toBuffer();

/** Ghi mảnh vào tài liệu dưới dạng primitive có xương. */
export function writePrim(doc, buffer, p, material) {
  const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buffer);
  const n = p.pos.length / 3, prim = doc.createPrimitive().setMaterial(material);
  prim.setAttribute('POSITION', acc(p.pos, 'VEC3')).setAttribute('NORMAL', acc(p.nor ?? weldedNormals(p), 'VEC3'));
  if (p.uv) prim.setAttribute('TEXCOORD_0', acc(p.uv, 'VEC2'));
  if (p.col) prim.setAttribute('COLOR_0', acc(Uint16Array.from(p.col, (v) => clamp(v) * 65535), 'VEC3').setNormalized(true));
  if (p.joints) {
    prim.setAttribute('JOINTS_0', acc(Uint8Array.from(p.joints), 'VEC4'));
    const w = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const e = [0, 1, 2, 3].map((k) => p.weights[i * 4 + k]), s = e.reduce((a, b) => a + b, 0) || 1, q = e.map((x) => Math.round((x / s) * 255)); q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b, 0); w.set(q, i * 4); }
    prim.setAttribute('WEIGHTS_0', acc(w, 'VEC4').setNormalized(true));
  }
  if (p.m0) morphNames(p).forEach((n, k) => prim.addTarget(doc.createPrimitiveTarget(n).setAttribute('POSITION', acc(p['m' + k], 'VEC3'))));
  return prim.setIndices(acc(n < 65536 ? Uint16Array.from(p.idx) : p.idx, 'SCALAR'));
}

/** Cắt lưới đúng theo đường `f(p) >= 0`: tam giác vắt ngang được chia ở chỗ cắt nên mép thẳng, không răng cưa. */
export function clipPart(p, f) {
  const out = {}; for (const k in SIZE) if (p[k]) out[k] = Array.from(p[k]);
  const idx = [], cut = new Map(), val = (i) => f([out.pos[i * 3], out.pos[i * 3 + 1], out.pos[i * 3 + 2]]);
  const split = (a, b, va, vb) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`; if (cut.has(key)) return cut.get(key);
    const t = va / (va - vb), n = out.pos.length / 3;
    for (const k of ['pos', 'nor', 'uv', 'col', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']) if (out[k]) for (let j = 0; j < SIZE[k]; j++) out[k].push(mix(out[k][a * SIZE[k] + j], out[k][b * SIZE[k] + j], t));
    if (out.joints) {
      const w = new Map(); for (const [v, s] of [[a, 1 - t], [b, t]]) for (let j = 0; j < 4; j++) { const J = out.joints[v * 4 + j]; w.set(J, (w.get(J) ?? 0) + out.weights[v * 4 + j] * s); }
      const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4); while (top.length < 4) top.push([0, 0]);
      const s = top.reduce((x, y) => x + y[1], 0) || 1; for (const [J, x] of top) { out.joints.push(J); out.weights.push(x / s); }
    }
    cut.set(key, n); return n;
  };
  for (let i = 0; i < p.idx.length; i += 3) {
    const v = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], s = v.map(val), poly = [];
    for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; if (s[k] >= 0) poly.push(v[k]); if (s[k] >= 0 !== s[n] >= 0) poly.push(split(v[k], v[n], s[k], s[n])); }
    for (let k = 2; k < poly.length; k++) idx.push(poly[0], poly[k - 1], poly[k]);
  }
  const r = { idx: Uint32Array.from(idx) }; for (const k in SIZE) r[k] = out[k] ? Float32Array.from(out[k]) : null;
  return compact(r);
}
/** Đổi màu từng điểm ảnh của một texture. */
export async function recolor(img, f, size) {
  const m = await loadImage(img, size), o = Buffer.from(m.data);
  for (let i = 0; i < o.length; i += 4) { const c = f([o[i], o[i + 1], o[i + 2]], o[i + 3], i / 4 % m.w / m.w, Math.floor(i / 4 / m.w) / m.h); o[i] = clamp(c[0], 0, 255); o[i + 1] = clamp(c[1], 0, 255); o[i + 2] = clamp(c[2], 0, 255); }
  return sharp(o, { raw: { width: m.w, height: m.h, channels: 4 } });
}
/** Trải UV trụ quanh trục đứng, tách đỉnh ở đường nối sau lưng. */
export const wrap = (p, k, off = 0) => {
  const f = { ...p, idx: Uint32Array.from(p.idx.keys()), m0: null, uv: new Float32Array(p.idx.length * 2) }, n = p.idx.length;
  p.nor = weldedNormals(p);
  for (const q of ['pos', 'nor', 'joints', 'weights']) { const w = q === 'pos' || q === 'nor' ? 3 : 4; f[q] = new Float32Array(n * w); p.idx.forEach((v, i) => { for (let j = 0; j < w; j++) f[q][i * w + j] = p[q][v * w + j]; }); }
  for (let t = 0; t < n; t += 3) { const a = [0, 1, 2].map((q) => { const x = f.pos[(t + q) * 3]; return Math.atan2(x - Math.sign(x) * off, f.pos[(t + q) * 3 + 2]) / (Math.PI * 2) + 0.5; }); if (Math.max(...a) - Math.min(...a) > 0.5) a.forEach((x, q) => { if (x < 0.5) a[q] += 1; }); a.forEach((x, q) => f.uv.set([x * k[0], -f.pos[(t + q) * 3 + 1] * k[1]], (t + q) * 2)); }
  return f;
};
