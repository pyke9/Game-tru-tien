// Các loài sói bốn chân từ các model sói của vinish.dev (CC BY 4.0), chung cách làm: chọn và uốn chùm lông, tô lại màu,
// đổi dáng, thêm clip Attack, Charge, Death và bản nhẹ LOD1. Phần riêng của từng loài nằm ở `wolfKinds.mjs`.
// Dùng: node tools/models/wolf.mjs <thư mục file gốc> <loài>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import { faceOut } from './fur.mjs';
import { facet } from './plates.mjs';
import { KINDS, curve } from './wolfKinds.mjs';
const { smooth, mix3, clamp } = L;
const ID = process.argv[3] ?? 'tich_lang', K = KINDS[ID], OUT = `client/public/models/${ID}.glb`, doc = await L.io.read(`${process.argv[2]}/${K.src}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), joints = root.listSkins()[0].listJoints().map((j) => j.getName());
const meshNode = root.listNodes().find((n) => n.getMesh()), prims = new Map(meshNode.getMesh().listPrimitives().map((p) => [p.getMaterial().getName(), p]));
// Mọi phép chọn vùng dùng tọa độ của sói mẫu (Black Wolf); loài khác tầm vóc được quy đổi vào rồi trả lại lúc ghi.
const warp = (p, back) => { if (!K.frame) return p; L.mapPos(p, (q) => q.map((v, k) => curve(K.frame[k], v, back))); return p; };
const part = (n) => warp(L.readPart(prims.get(n))), mat = (n) => prims.get(n).getMaterial();
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---- Lông: thân và từng chùm
const all = L.islands(part('Fur')).sort((a, b) => b.idx.length - a.idx.length);
let body = all[0], skull = all[1]; const tufts = all.slice(2); // mảnh lớn nhất là thân, kế đó là đầu
/** Độ cao mặt lưng (và đỉnh đầu) theo z, lấy từ chính lưới thân. */
const TOP = new Array(90).fill(0); const bin = (z) => clamp(Math.round((z + 0.85) * 50), 0, 89);
for (const part of [body, skull]) for (let i = 0; i < part.pos.length; i += 3) if (Math.abs(part.pos[i]) < 0.03) { const b = bin(part.pos[i + 2]); TOP[b] = Math.max(TOP[b], part.pos[i + 1]); }
// Mày sói chếch vào trong cho dữ
L.mapPos(skull, ([x, y, z]) => { const ax = Math.abs(x), w = Math.exp(-(((ax - 0.04) / 0.022) ** 2) - ((y - 0.972) / 0.014) ** 2 - ((z - 0.61) / 0.03) ** 2); return [x, y + w * ((ax - 0.046) * 1.2 - 0.005), z]; });
const AXIS = [[-0.7, 0.4], [-0.55, 0.62], [-0.36, 0.64], [0.15, 0.66], [0.36, 0.73], [0.46, 0.94], [0.7, 0.9]];
const spine = (z) => { for (let i = 1; i < AXIS.length; i++) if (z <= AXIS[i][0]) { const [a, b] = [AXIS[i - 1], AXIS[i]], t = clamp((z - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * t; } return 0.9; };
/** Gốc chùm lông là đỉnh gần trục thân nhất. */
const rootOf = (p) => { let best = 9, r = null; for (let i = 0; i < p.pos.length; i += 3) { const d = Math.hypot(p.pos[i], p.pos[i + 1] - spine(p.pos[i + 2])); if (d < best) { best = d; r = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; } } return r; };
const grow = (p, s, push, droop = 0) => { const r = rootOf(p), d = [r[0], r[1] - spine(r[2])], l = Math.hypot(...d) || 1; return L.mapPos(L.clonePart(p), (q) => { const v = q.map((x, k) => (x - r[k]) * s); const far = Math.hypot(...v); return [r[0] + v[0] + (d[0] / l) * push, r[1] + v[1] + (d[1] / l) * push - far * droop, r[2] + v[2] - far * droop * 0.5]; }); };
const PLATES = [
  { hide: (x, y, z) => Math.hypot((z - 0.29) / 0.15, (y - 0.6) / 0.17) < 1 && Math.abs(x) > 0.05 },
  { hide: (x, y, z) => Math.hypot((z + 0.41) / 0.13, (y - 0.63) / 0.14) < 1 && Math.abs(x) > 0.05 },
];
/** Dựng một chùm đứng trên sống lưng: gốc là đầu rộng của chùm, ngọn hất lên và ra sau. */
function crest(t, z, id) {
  const b = L.bounds(t), n = t.pos.length / 3, P = Array.from({ length: n }, (_, i) => [0, 1, 2].map((k) => t.pos[i * 3 + k]));
  let e0 = P[0]; for (const _ of [0, 1]) e0 = P.reduce((m, q) => (Math.hypot(...q.map((v, k) => v - e0[k])) > Math.hypot(...m.map((v, k) => v - e0[k])) ? q : m), e0);
  let e1 = P.reduce((m, q) => (Math.hypot(...q.map((v, k) => v - e0[k])) > Math.hypot(...m.map((v, k) => v - e0[k])) ? q : m), e0);
  const len = Math.hypot(...e1.map((v, k) => v - e0[k])), near = (e) => P.filter((q) => Math.hypot(...q.map((v, k) => v - e[k])) < len * 0.3), spread = (e) => near(e).reduce((m, q) => Math.max(m, ...near(e).map((r) => Math.hypot(...q.map((v, k) => v - r[k])))), 0);
  if (spread(e1) > spread(e0)) [e0, e1] = [e1, e0];
  const a = e1.map((v, k) => (v - e0[k]) / len), s = [a[1], -a[0], 0], sl = Math.hypot(...s) || 1; s.forEach((v, k) => (s[k] = v / sl)); const u = [a[1] * s[2] - a[2] * s[1], a[2] * s[0] - a[0] * s[2], a[0] * s[1] - a[1] * s[0]];
  const F = K.fur, size = (F.crestSize ?? 0.085) * (0.75 + 0.5 * hash(id)), lift = (F.crestLift ?? 0.75) + (hash(id + 5) - 0.5) * 0.3, lean = (hash(id + 2) - 0.5) * 0.7 + (F.crestLean ?? 0), x0 = (hash(id + 8) - 0.5) * 0.05, y0 = TOP[bin(z)] - 0.012 - Math.abs(x0) * 0.25;
  const A = [lean * 0.6, Math.sin(lift), -Math.cos(lift)], S = [0, Math.cos(lift), Math.sin(lift)], U = [1, 0, 0];
  const c = L.mapPos(L.clonePart(t), (q) => { const d = q.map((v, k) => v - e0[k]), dot = (w) => d[0] * w[0] + d[1] * w[1] + d[2] * w[2], f = (dot(a) / len) * size, p1 = dot(s) * 1.1, p2 = dot(u) * 1.1; return [x0 + A[0] * f + U[0] * p2, y0 + A[1] * f + S[1] * p1 - (f * f / size) * 0.18, z + A[2] * f + S[2] * p1 - (f * f / size) * 0.3]; });
  c.nor = L.weldedNormals(c); for (let k = 0; k < n; k++) { const v = [c.nor[k * 3] * 0.6 + x0 * 8, c.nor[k * 3 + 1] * 0.45 + 1, c.nor[k * 3 + 2] * 0.45], l = Math.hypot(...v); c.nor.set(v.map((q) => q / l), k * 3); }
  return c;
}
const fur = [];
tufts.forEach((t, i) => {
  const { mid: [x, y, z] } = L.bounds(t);
  if (armour(t)) return;
  if (t.idx.length / 3 > 600) { fur.push(t); t.solid = true; return; } // bàn chân
  if (!K.armour && z > 0.44 && y > 0.955) { const e = K.ear && x > 0 ? L.clipPart(t, K.ear(L.bounds(t))) : t; fur.push(e); e.solid = t.solid = true; return; } // tai
  const mane = z > 0.02 && z < 0.52 && y > 0.42, tail = z < -0.5 && !(y < 0.42 && Math.abs(x) > 0.04);
  const F = K.fur;
  fur.push(tail ? grow(t, F.tail, 0.012) : mane ? grow(t, F.mane, 0.004) : grow(t, F.body ?? 1, 0));
  if (mane && i % F.every === 0) fur.push(grow(t, F.long, 0.02, F.droop));
  // Bờm chạy dọc sống lưng tới hông
  if (mane && y > 0.62 && z < 0.3) for (const dz of F.crest) {
    const r = rootOf(t), c = crest(t, r[2] - dz, i + dz * 100);
    for (let v = 0; v < c.pos.length / 3; v++) { const s = smooth(-0.3, 0.05, c.pos[v * 3 + 2]); c.joints.set([joints.indexOf('Hips'), joints.indexOf('Spine'), 0, 0], v * 4); c.weights.set([1 - s, s, 0, 0], v * 4); }
    c.crest = true; fur.push(c);
  }
  if (tail && F.tail2) fur.push(grow(t, F.tail2, 0.03 + 0.02 * hash(i)));
});
function armour(t) { if (!K.armour) return false; const { mid: [x, y, z] } = L.bounds(t); return PLATES.some((pl) => pl.hide(x, y, z)); }

// ---- Giáp: khoét từ mặt thân, phồng ở giữa, ép sát ở mép
function plate(cx, cz, cy, rz, ry, side, lift) {
  const f = (p) => (p[0] * side > 0.012 ? 1 - Math.hypot((p[2] - cz) / (rz * (1 - 0.5 * smooth(0.1, -1, (p[1] - cy) / ry))), (p[1] - cy) / ry) : -1);
  const p = L.clipPart(body, f);
  p.uv = new Float32Array((p.pos.length / 3) * 2);
  for (let i = 0; i < p.pos.length / 3; i++) { p.uv[i * 2] = 0.5 + ((p.pos[i * 3 + 2] - cz) / rz) * 0.49 * side; p.uv[i * 2 + 1] = 0.5 - ((p.pos[i * 3 + 1] - cy) / ry) * 0.49; }
  return L.inflate(p, (q) => 0.005 + lift * Math.sqrt(clamp(f(q) * 5)));
}

const plates = [];
if (K.armour) for (const s of [-1, 1]) {
  // Vai ba lớp xếp vảy, hông hai lớp
  plates.push(plate(0, 0.27, 0.545, 0.1, 0.13, s, 0.012), plate(0, 0.28, 0.61, 0.13, 0.12, s, 0.021), plate(0, 0.29, 0.69, 0.15, 0.1, s, 0.03));
  plates.push(plate(0, -0.4, 0.575, 0.1, 0.13, s, 0.013), plate(0, -0.41, 0.665, 0.125, 0.105, s, 0.024));
}
// Trán: tấm nhọn chạy từ đỉnh đầu xuống sống mũi
const browF = (p) => Math.min(1 - Math.abs(p[0]) / (0.036 * smooth(0.71, 0.55, p[2]) + 0.006), (p[2] - 0.5) * 20, (0.7 - p[2]) * 20, (p[1] - TOP[bin(p[2])] + 0.022) * 60);
const brow = L.clipPart(skull, browF); brow.uv = new Float32Array((brow.pos.length / 3) * 2);
for (let i = 0; i < brow.pos.length / 3; i++) { brow.uv[i * 2] = 0.5 + brow.pos[i * 3] * 9; brow.uv[i * 2 + 1] = clamp((0.7 - brow.pos[i * 3 + 2]) / 0.2) * 0.96 + 0.02; }
L.inflate(brow, (p) => 0.002 + 0.009 * Math.sqrt(clamp(browF(p) * 1.5)));
const engrave = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs><radialGradient id="g" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#eef2f6"/><stop offset=".6" stop-color="#a9b3bf"/><stop offset="1" stop-color="#66707e"/></radialGradient></defs><rect width="512" height="512" fill="url(#g)"/>
<g fill="none" stroke="#39434f" stroke-width="9" stroke-linecap="round">${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="rotate(${i * 60} 256 256)"><path d="M256 150c40-10 62 22 46 48s-52 12-42-10 34-6 24 6"/><path d="M256 96c52-22 104 6 108 52M226 112c-22-10-44 0-50 18"/></g>`).join('')}<circle cx="256" cy="256" r="46"/></g>
<g fill="none" stroke="#f6f9fc" stroke-width="3" opacity=".8">${[0, 1, 2, 3, 4, 5].map((i) => `<g transform="rotate(${i * 60} 256 256) translate(3 4)"><path d="M256 150c40-10 62 22 46 48s-52 12-42-10 34-6 24 6"/></g>`).join('')}</g>
<circle cx="256" cy="256" r="30" fill="#3f8fd0" stroke="#d9b063" stroke-width="10"/><circle cx="256" cy="256" r="236" fill="none" stroke="#c99a4c" stroke-width="22"/><circle cx="256" cy="256" r="214" fill="none" stroke="#4a4438" stroke-width="5"/></svg>`;
const silver = !K.armour ? null : doc.createMaterial('Silver_Armour').setBaseColorTexture(doc.createTexture('Armour').setImage(await L.sharp(Buffer.from(engrave)).resize(512, 512).removeAlpha().webp({ quality: 88 }).toBuffer()).setMimeType('image/webp')).setBaseColorFactor([0.5, 0.53, 0.6, 1]).setMetallicFactor(0.65).setRoughnessFactor(0.36).setDoubleSided(true);

// ---- Sẹo: khe hẹp theo mặt da, sáng đỏ
const slash = (x0, side, a, b, w) => { // a, b: [z, y]
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
  return (p) => { if (p[0] * side < x0) return -1; const u = ((p[2] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (l * l), v = ((p[2] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / l; return u < 0 || u > 1 ? -1 : w * Math.sin(Math.PI * u) ** 0.7 * (0.8 + 0.2 * Math.sin(u * 40)) - Math.abs(v); };
};
const scars = [];
if (K.armour) for (const s of [-1, 1]) for (const [a, b, w] of [[[0.12, 0.72], [-0.12, 0.52], 0.008], [[0.06, 0.74], [-0.18, 0.55], 0.0095], [[0.0, 0.75], [-0.23, 0.6], 0.007], [[0.66, 0.985], [0.57, 0.9], 0.0045], [[0.68, 0.965], [0.6, 0.885], 0.0035], [[0.2, 0.4], [0.27, 0.27], 0.006], [[-0.24, 0.45], [-0.4, 0.33], 0.007]]) {
  if (s === 1 && a[0] > 0.5) continue; // sẹo mặt chỉ một bên
  const c = L.clipPart(a[0] > 0.5 ? skull : body, slash(0.012, s, a, b, w)); if (c.idx.length) { c.uv = null; scars.push(L.inflate(c, 0.006)); }
}
const scarMat = !K.armour ? null : doc.createMaterial('Scar').setBaseColorFactor([0.32, 0.01, 0.012, 1]).setEmissiveFactor([0.3, 0.008, 0.006]).setRoughnessFactor(0.5).setMetallicFactor(0);

// ---- Phần riêng của loài: đổi khối thân, thêm lá, sương, than hồng lấy từ chính chùm lông và mặt thân
/** Cục đá tách từ model khác: đặt tâm `at`, cỡ `size` (m), nghiêng `tilt` (radian), thon ngọn `taper`, bám một xương. */
const stone = (src, { at, size, tilt = [0, 0, 0], taper = 0, bone, keep = 0.3, chip = 1 }) => {
  const b = L.bounds(src), c = L.clonePart(src), [cx, sx, cy, sy, cz, sz] = tilt.flatMap((a) => [Math.cos(a), Math.sin(a)]);
  // Đẽo phẳng theo nhiều mặt ngẫu nhiên: tròn thành phiến đá có cạnh
  const planes = !chip ? [] : Array.from({ length: 11 }, (_, i) => { const u = hash(chip * 13 + i) * 2 - 1, a = hash(chip * 29 + i * 3) * 6.283, r = Math.sqrt(1 - u * u); return [[r * Math.cos(a), u, r * Math.sin(a)], 0.3 + 0.11 * hash(chip * 7 + i * 5)]; });
  L.mapPos(c, (q) => {
    let p = q.map((v, k) => (v - b.mid[k]) / (b.max[k] - b.min[k]));
    for (const [d, h] of planes) { const o = p[0] * d[0] + p[1] * d[1] + p[2] * d[2] - h; if (o > 0) p = p.map((v, k) => v - d[k] * o); }
    let [x, y, z] = p.map((v, k) => v * 1.12 * size[k]);
    const k = 1 - taper * clamp(y / size[1] + 0.5); x *= k; z *= k;
    [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, z] = [x * cy + z * sy, z * cy - x * sy]; [x, y] = [x * cz - y * sz, x * sz + y * cz];
    return [at[0] + x, at[1] + y, at[2] + z];
  });
  const n = c.pos.length / 3; c.joints = new c.joints.constructor(n * 4); c.weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { c.joints[i * 4] = joints.indexOf(bone); c.weights[i * 4] = 1; }
  // Hàn đỉnh theo vị trí để đường nối ảnh không cản việc giảm lưới; sau đó trải lại ảnh đá theo hướng từng mặt
  const key = new Map(), map = [], pos = []; for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => Math.round(c.pos[i * 3 + a] * 5000)).join(); if (!key.has(k)) { key.set(k, pos.length / 3); pos.push(...c.pos.slice(i * 3, i * 3 + 3)); } map.push(key.get(k)); }
  const m = pos.length / 3, idx = []; for (let i = 0; i < c.idx.length; i += 3) { const t = [0, 1, 2].map((a) => map[c.idx[i + a]]); if (new Set(t).size === 3) idx.push(...t); }
  const w = { pos: new Float32Array(pos), idx: new Uint32Array(idx), joints: c.joints.slice(0, m * 4), weights: c.weights.slice(0, m * 4), nor: null, uv: null, col: null };
  // Sừng: giữ mặt trơn, không đẽo
  if (!chip) { const smoothOne = (ratio, err) => { const s = L.simplifyPart(L.clonePart(w), ratio, err); s.nor = L.weldedNormals(s); return s; }; const s = smoothOne(keep, 0.01); s.lite = smoothOne(keep * 0.35, 0.05); return s; }
  const cut = (ratio, err) => {
    const s = facet(L.simplifyPart(L.clonePart(w), ratio, err));
    // Các mặt gần cùng phẳng dùng chung một hướng sáng để đỉnh trùng nhau gộp được khi nén
    for (let i = 0; i < s.nor.length; i += 3) { const v = [0, 1, 2].map((a) => Math.round(s.nor[i + a] * 7) / 7), l = Math.hypot(...v) || 1; s.nor.set(v.map((q) => q / l), i); }
    s.uv = new Float32Array((s.pos.length / 3) * 2);
    for (let i = 0; i < s.pos.length / 3; i++) { const q = [0, 1, 2].map((a) => s.pos[i * 3 + a]), d = [0, 1, 2].map((a) => Math.abs(s.nor[i * 3 + a])), a = d.indexOf(Math.max(...d)); s.uv.set([q[(a + 1) % 3] * 2.6 + chip * 0.37, q[(a + 2) % 3] * 2.6 + chip * 0.61], i * 2); }
    return s;
  };
  const s = cut(keep, 0.012); s.lite = cut(keep * 0.3, 0.08); return s;
};
const where = (n) => bones.get(n).getWorldTranslation();
/** Mảnh và vật liệu từ một file nguồn khác, chép sang file này. */
const borrow = async (file, name) => {
  const d = await L.io.read(`${process.argv[2]}/${file}.glb`), p = d.getRoot().listNodes().filter((n) => n.getMesh()).flatMap((n) => n.getMesh().listPrimitives()).find((q) => q.getMaterial().getName() === name), m = p.getMaterial(), out = doc.createMaterial(name).setBaseColorFactor(m.getBaseColorFactor()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor());
  const tex = (t) => t && doc.createTexture(t.getName()).setImage(t.getImage()).setMimeType(t.getMimeType());
  if (m.getBaseColorTexture()) out.setBaseColorTexture(tex(m.getBaseColorTexture())); if (m.getNormalTexture()) out.setNormalTexture(tex(m.getNormalTexture()));
  return { part: L.readPart(p), material: out };
};
const kit = { L, doc, body, skull, tufts, grow, rootOf, TOP, bin, spine, hash, fur, warp, stone, where, borrow, joints, K };
const extras = (await K.extras?.(kit)) ?? [];
for (const t of [...fur, ...extras.map(([, p]) => p)]) if (!t.solid) L.mapPos(t, (q) => (q[1] < 0.03 ? [q[0], 0.03, q[2]] : null)); // lông không đâm xuống đất
for (const t of fur) if (!t.solid && !t.crest) faceOut(t, ([x, y, z]) => (z < -0.55 ? [x, Math.max(0.05, y - (0.45 - (z + 0.6) * 1.5)), -0.12] : y < 0.42 ? [x - Math.sign(x) * 0.07, 0.02, z < 0 ? -0.05 : 0.02] : [x, Math.max(0.05, y - spine(z) + 0.1), 0.14 * curve([[0.3, 0], [0.5, 1]], z)]));
if (K.shape) { const w = (p) => L.mapPos(p, K.shape); w(body); w(skull); fur.forEach(w); extras.forEach(([, p]) => { w(p); if (p.lite) w(p.lite); }); }
if (K.ear) mat('Fur').setDoubleSided(true);

// ---- Giảm lưới rồi tô màu lông
body = L.simplifyPart(body, 0.28, 0.015); skull = L.simplifyPart(skull, 0.4, 0.004);
const tone = (p, tip, id) => {
  if (K.tone) return K.tone(p, tip, id, { spine: spine(p[2]), top: TOP[bin(p[2])], hash });
  const [x, y, z] = p, ax = Math.abs(x), sp = spine(z), under = smooth(0.0, -0.13, y - sp), n = hash(id) * 0.5 + 0.75;
  let c = mix3([0.011, 0.016, 0.034], [0.026, 0.037, 0.068], smooth(0.1, -0.05, y - sp));
  const belly = z > -0.45 && z < 0.5 ? under * smooth(0.13, 0.05, ax) : 0, chest = smooth(0.36, 0.46, z) * smooth(0.86, 0.72, y) * smooth(0.36, 0.5, y);
  c = mix3(c, [0.36, 0.39, 0.45], clamp(Math.max(belly, chest * 0.95)));
  const head = smooth(0.5, 0.56, z); // má và mõm dưới bạc, sống mũi sẫm
  c = mix3(c, [0.2, 0.225, 0.27], head * smooth(0.94, 0.89, y) * 0.85); c = mix3(c, [0.01, 0.014, 0.028], head * smooth(0.94, 0.965, y));
  if (y < 0.4 && z > -0.62) c = mix3(c, [0.045, 0.055, 0.082], smooth(0.4, 0.1, y) * 0.8);
  if (z < -0.5) c = mix3(c, [0.48, 0.53, 0.6], smooth(0.42, 0.22, y) * 0.95); // chóp đuôi bạc
  return c.map((v) => clamp(v * n * (0.7 + tip * 1.3)));
};
const color = (p, id, tuft) => { const r = tuft ? rootOf(p) : null; let far = 1e-6; if (r) for (let i = 0; i < p.pos.length; i += 3) far = Math.max(far, Math.hypot(p.pos[i] - r[0], p.pos[i + 1] - r[1], p.pos[i + 2] - r[2])); p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; p.col.set(tone(q, r ? (Math.hypot(...q.map((v, k) => v - r[k])) / far) * 0.8 : 0.35, tuft ? id : 0.5), i); } return p; };
color(body, 0, false); color(skull, 0, false);
// Tô lông theo hình đã chọn vùng, nên phải tô trước khi giảm lưới của từng bản
const coat = L.joinParts([body, skull, ...fur.map((t, i) => color(L.simplifyPart(t, t.solid ? 0.3 : t.crest ? 0.3 : 0.2, t.solid ? 0.02 : 0.2), i + 1, !t.solid))]);
const farCoat = L.joinParts([L.simplifyPart(body, 0.4, 0.03), L.simplifyPart(skull, 0.4, 0.02), ...fur.flatMap((t, i) => (t.solid ? [color(L.simplifyPart(t, 0.1, 0.1), i + 1, false)] : i % 2 ? [] : [color(L.simplifyPart(grow(t, 1.12, 0), 0.06, 0.6), i + 1, true)]))]);
await furBase();
async function furBase() { const t = mat('Fur').getBaseColorTexture(); // vân lông trung tính, màu nằm ở đỉnh
  const { channels: ch } = await L.sharp(t.getImage()).stats(), mean = ((ch[0].mean + ch[1].mean + ch[2].mean) / 3 / 255) * 1.35;
  t.setImage(await (await L.recolor(t.getImage(), (c) => { const l = clamp((c[0] + c[1] + c[2]) / 3 / 255 / mean) ** 1.3; return [l * 250, l * 253, 255 * l]; })).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'); }
mat('Fur').setRoughnessFactor(0.72);
const eye = mat('Eye_Amber'); if (K.eye) { const t = eye.getBaseColorTexture(); t.setImage(await (await L.recolor(t.getImage(), (c) => { const s = clamp((Math.max(...c) - Math.min(...c)) / 90), l = Math.max(...c) / 255; return c.map((v, k) => v + (K.eye[k] * 255 * l * 1.15 - v) * s); })).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp'); }
eye.setEmissiveTexture(eye.getBaseColorTexture()).setEmissiveFactor(K.eye ? [0.95, 0.95, 0.95] : [0.9, 0.55, 0.15]);
mat('Claw').setBaseColorFactor([0.05, 0.055, 0.07, 1]).setRoughnessFactor(0.35);
mat('Teeth').setBaseColorFactor([0.86, 0.82, 0.72, 1]);

const claws = part('Claw'); // vuốt dài, cong ra trước
{ const list = L.islands(claws).map((c) => { const b = L.bounds(c); return L.mapPos(c, (q) => [b.mid[0] + (q[0] - b.mid[0]) * 1.25, Math.max(0.002, b.max[1] + (q[1] - b.max[1]) * 1.25), b.min[2] + (q[2] - b.min[2]) * 1.9]); }); Object.assign(claws, L.joinParts(list)); }
const teeth = part('Teeth'); L.mapPos(teeth, (q) => [q[0], q[1], q[2]]);
const items = [['Fur', coat, mat('Fur')], ['Nose', L.simplifyPart(part('Nose'), 0.2), mat('Nose')], ['Claw', L.simplifyPart(claws, 0.5), mat('Claw')], ['Teeth', L.simplifyPart(teeth, 0.4), mat('Teeth')], ['Tongue', L.simplifyPart(part('Tongue'), 0.4), mat('Tongue')], ['Eye', L.simplifyPart(part('Eye_Amber'), 0.25), eye], ['Pad', L.simplifyPart(part('Pad'), 0.12, 0.1), mat('Pad')],
  ...(K.armour ? [['Armour', L.joinParts([...plates, brow].map((p) => L.simplifyPart(p, 0.4, 0.004))), silver], ['Scar', L.joinParts(scars), scarMat]] : []), ...extras];
const skin = meshNode.getSkin(), parent = meshNode.getParentNode() ?? root.listScenes()[0]; meshNode.dispose();
// Bản nhẹ: mũi, vuốt, răng, lưỡi nhập vào lớp lông bằng màu đỉnh để bớt lượt vẽ, bỏ đệm chân
const tint = (p, c) => { const n = p.pos.length / 3; p.col = Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]); p.uv = new Float32Array(n * 2).fill(0.5); return p; };
const small = { Nose: [0.012, 0.012, 0.014], Claw: [0.05, 0.055, 0.07], Teeth: [0.8, 0.76, 0.66], Tongue: [0.5, 0.12, 0.14] };
const merged = items.filter(([n]) => small[n]).map(([n, p]) => tint(L.simplifyPart(L.clonePart(p), 0.3, 0.2), small[n]));
const far = [['Fur', L.joinParts([farCoat, ...merged].map((p) => ({ ...p, nor: p.nor ?? L.weldedNormals(p) }))), mat('Fur')], ...items.filter(([n]) => n !== 'Fur' && n !== 'Pad' && !small[n]).map(([n, p, m]) => [n, p.lite ?? L.simplifyPart(L.clonePart(p), n === 'Eye' ? 0.4 : 0.35, 0.05), m])];
const tris = [0, 0];
[items, far].forEach((list, lod) => {
  const mesh = doc.createMesh(ID + (lod ? '_LOD1' : ''));
  for (const [n, q, m] of list) {
    const p = warp(q, true);
    if (n !== 'Fur' && !p.keepCol && !K.keepCol?.includes(n)) p.col = null;
    if (!p.nor || ['Armour', 'Scar', 'Vein'].includes(n)) p.nor = L.weldedNormals(p);
    tris[lod] += p.idx.length / 3; mesh.addPrimitive(L.writePrim(doc, buf, p, m));
  }
  parent.addChild(doc.createNode(ID + (lod ? '_LOD1' : '_LOD0')).setMesh(mesh).setSkin(skin));
});

// ---- Dáng: đầu to và hạ thấp, bàn chân lớn, đuôi vươn ra sau
const euler = (x = 0, y = 0, z = 0) => { const [a, b, c] = [x / 2, y / 2, z / 2], [sx, sy, sz, cx, cy, cz] = [Math.sin(a), Math.sin(b), Math.sin(c), Math.cos(a), Math.cos(b), Math.cos(c)]; return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz]; };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const STANCE = { Neck1: [0.34], Neck2: [0.12], Head: [-0.3], Tail1: [0.75], Tail2: [0.2], Tail3: [-0.15], Tail4: [-0.2], Tail5: [-0.25], ...K.stance };
for (const [n, s] of Object.entries({ Head: 1.24, Ear_L: 0.8, Ear_R: 0.8, Front_Paw_L: 1.28, Front_Paw_R: 1.28, Hind_Paw_L: 1.22, Hind_Paw_R: 1.22, Tail2: 1.18, ...K.bones })) bones.get(n).setScale(n === 'Head' ? [s, s, s * 0.88] : [s, s, s]);
for (const a of root.listAnimations()) {
  if (!['Idle', 'Walk', 'Run'].includes(a.getName())) { a.dispose(); continue; }
  for (const c of a.listChannels()) {
    const n = c.getTargetNode().getName(), s = c.getSampler();
    if (c.getTargetPath() === 'scale') { c.dispose(); continue; }
    if (c.getTargetPath() !== 'rotation' || !STANCE[n]) continue;
    const v = s.getOutput(), q = euler(...STANCE[n]), e = [], out = new Float32Array(v.getCount() * 4);
    for (let i = 0; i < v.getCount(); i++) out.set(mul(q, v.getElement(i, e)), i * 4);
    s.setOutput(doc.createAccessor().setArray(out).setType('VEC4').setBuffer(buf));
  }
}
for (const [n, r] of Object.entries(STANCE)) bones.get(n).setRotation(euler(...r));

/** Tạo clip từ các tư thế khóa: [giây, { xương: [x, y, z] radian cộng vào dáng gốc, at: lệch hông (m) }]. */
function clip(name, keys) {
  const anim = doc.createAnimation(name), used = new Set(keys.flatMap(([, k]) => Object.keys(k)));
  const FPS = 30, end = keys[keys.length - 1][0], N = Math.round(end * FPS), times = Float32Array.from({ length: N + 1 }, (_, i) => i / FPS);
  const val = (b, t, k) => { // Catmull-Rom qua các khóa, nhịp không đều
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const g = (j) => keys[clamp(j, 0, keys.length - 1)], v = (j) => g(j)[1][b]?.[k] ?? 0, [t0, t1] = [g(i)[0], g(i + 1)[0]], f = clamp((t - t0) / (t1 - t0)), d = t1 - t0;
    const m = (j) => (j <= 0 || j >= keys.length - 1 ? 0 : (v(j + 1) - v(j - 1)) / (g(j + 1)[0] - g(j - 1)[0])) * d * 0.7;
    const f2 = f * f, f3 = f2 * f; return (2 * f3 - 3 * f2 + 1) * v(i) + (f3 - 2 * f2 + f) * m(i) + (-2 * f3 + 3 * f2) * v(i + 1) + (f3 - f2) * m(i + 1);
  };
  const add = (bone, path, arr) => { const s = doc.createAnimationSampler().setInput(doc.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf)).setOutput(doc.createAccessor().setArray(arr).setType(path === 'rotation' ? 'VEC4' : 'VEC3').setBuffer(buf)); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)).setTargetPath(path).setSampler(s)); };
  for (const j of joints) { // ghi mọi xương để đổi clip không sót tư thế cũ
    if (j === 'Root') continue; const out = new Float32Array((N + 1) * 4), base = euler(...(STANCE[j] ?? []));
    for (let i = 0; i <= N; i++) out.set(used.has(j) ? mul(euler(val(j, times[i], 0), val(j, times[i], 1), val(j, times[i], 2)), base) : base, i * 4);
    add(j, 'rotation', out);
  }
  const hip = bones.get('Hips').getTranslation(), out = new Float32Array((N + 1) * 3);
  for (let i = 0; i <= N; i++) out.set(hip.map((h, k) => h + val('at', times[i], k)), i * 3);
  add('Hips', 'translation', out);
}
/** Tính góc chân để bàn chân đứng yên tại chỗ khi hông dời `at` và thân ngả `pitch` (mặt phẳng dọc thân); `step` dời chỗ đặt của từng bàn chân, ví dụ { Front_R: [cao, tới] }. */
const rest = new Map([...bones].filter(([, n]) => !n.getMesh()).map(([n, b]) => [n, b.getWorldTranslation()]));
function plant(key, which) {
  const at = key.at ?? [0, 0, 0], pitch = key.Hips?.[0] ?? 0, hip = rest.get('Hips'), ang = (v) => Math.atan2(v[1], v[0]), rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  const { step, ...out } = key;
  for (const leg of which) for (const s of ['L', 'R']) {
    const [u, l, p] = ['Upper', 'Lower', 'Pastern'].map((n) => rest.get(`${leg}_${n}_${s}`).slice(1)), go = step?.[`${leg}_${s}`] ?? [0, 0];
    const top = rot([u[0] - hip[1], u[1] - hip[2]], pitch), T = rot([p[0] + go[0] - (top[0] + hip[1] + at[1]), p[1] + go[1] - (top[1] + hip[2] + at[2])], -pitch);
    const a1 = [l[0] - u[0], l[1] - u[1]], a2 = [p[0] - l[0], p[1] - l[1]], L1 = Math.hypot(...a1), L2 = Math.hypot(...a2), d = Math.hypot(...T);
    const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), f0 = wrap(ang(a2) - ang(a1)), f = Math.sign(f0) * Math.acos(clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1)), b = f - f0;
    const e = rot(a2, b), a = wrap(ang(T) - ang([a1[0] + e[0], a1[1] + e[1]]));
    out[`${leg}_Upper_${s}`] = [a]; out[`${leg}_Lower_${s}`] = [b]; out[`${leg}_Pastern_${s}`] = [-(a + b + pitch)];
  }
  return out;
}
const both = (n, r) => ({ [`${n}_L`]: r, [`${n}_R`]: r });
const crouch = { at: [0, -0.1, -0.1], Neck1: [-0.35], Neck2: [-0.1], Head: [0.35], Jaw: [0.28], ...both('Front_Upper', [-0.42]), ...both('Front_Lower', [0.75]), ...both('Front_Pastern', [-0.35]), ...both('Hind_Upper', [-0.5]), ...both('Hind_Lower', [0.85]), ...both('Hind_Pastern', [-0.4]), Tail1: [0.35], ...both('Ear', [-0.5]) };
clip('Attack', [[0, {}], [0.24, plant(crouch, ['Front', 'Hind'])],
  [0.4, { at: [0, 0.12, 0.2], Hips: [-0.16], Neck1: [0.1], Head: [-0.25], Jaw: [0.85], Front_Upper_L: [-0.95], Front_Upper_R: [-0.7], Front_Lower_L: [0.35], Front_Lower_R: [0.6], Front_Paw_L: [0.4], Front_Paw_R: [0.4], ...both('Hind_Upper', [0.5]), ...both('Hind_Lower', [-0.15]), Tail1: [0.5], ...both('Ear', [-0.6]) }],
  [0.5, { at: [0, 0.02, 0.32], Hips: [0.02], Neck1: [0.42], Neck2: [0.12], Head: [-0.12, 0, 0.18], Jaw: [0.06], Front_Upper_L: [-0.75], Front_Upper_R: [-0.35], Front_Lower_L: [0.2], ...both('Hind_Upper', [0.55]), ...both('Hind_Lower', [-0.1]), Tail1: [0.3], ...both('Ear', [-0.6]) }],
  [0.68, plant({ at: [0, -0.04, 0.14], Neck1: [0.2, 0.18], Head: [0, 0.2, -0.22], Jaw: [0.05], Tail1: [0.1] }, ['Front', 'Hind'])], [1, {}]]);
const low = { at: [0, -0.14, -0.06], Hips: [0.04], Neck1: [0.3], Neck2: [0.1], Head: [-0.34], Jaw: [0.42], ...both('Front_Upper', [-0.5]), ...both('Front_Lower', [0.95]), ...both('Front_Pastern', [-0.45]), ...both('Hind_Upper', [-0.55]), ...both('Hind_Lower', [0.95]), ...both('Hind_Pastern', [-0.42]), Tail1: [0.55], ...both('Ear', [-0.7]) };
if (K.clips?.Charge) clip('Charge', K.clips.Charge({ plant, both, low }));
else clip('Charge', [[0, {}], [0.3, plant(low, ['Front', 'Hind'])], ...[0.45, 0.6, 0.75, 0.9, 1.05].map((t, i) => [t, plant({ ...low, Head: [-0.34, i % 2 ? 0.05 : -0.05, i % 2 ? 0.04 : -0.04], Jaw: [i % 2 ? 0.5 : 0.36], at: [i % 2 ? 0.006 : -0.006, -0.145, -0.07 - i * 0.012] }, ['Front', 'Hind'])]), [1.2, plant({ ...low, at: [0, -0.17, -0.14], Neck1: [0.1] }, ['Front', 'Hind'])]]);
clip('Death', [[0, {}], [0.2, { at: [0.02, -0.06, -0.06], Neck1: [-0.4, 0.3], Head: [0.2], Jaw: [0.6], ...both('Front_Upper', [-0.3]), ...both('Front_Lower', [0.7]) }],
  [0.6, { at: [0.12, -0.3, -0.04], Hips: [0, 0, 0.85], Neck1: [0.1, 0, 0.1], Jaw: [0.4], ...both('Front_Upper', [-0.5]), ...both('Front_Lower', [0.8]), ...both('Hind_Upper', [-0.3]), ...both('Hind_Lower', [0.5]) }],
  [0.9, { at: [0.2, -0.45, 0], Hips: [0, 0, 1.52], Neck1: [0.1, 0, 0.12], Head: [0.05, 0, 0.05], Jaw: [0.25], Front_Upper_L: [-0.55], Front_Upper_R: [-0.25], Front_Lower_L: [0.5], Front_Lower_R: [0.35], Hind_Upper_L: [-0.3], Hind_Upper_R: [0.05], Hind_Lower_L: [0.4], Hind_Lower_R: [0.2], Tail1: [-0.4, 0, 0.1] }],
  [1.3, { at: [0.2, -0.445, 0], Hips: [0, 0, 1.55], Neck1: [0.05, 0, 0.14], Head: [0.1, 0, 0.05], Jaw: [0.18], Front_Upper_L: [-0.5], Front_Upper_R: [-0.2], Front_Lower_L: [0.55], Front_Lower_R: [0.4], Hind_Upper_L: [-0.28], Hind_Upper_R: [0.05], Hind_Lower_L: [0.45], Hind_Lower_R: [0.25], Tail1: [-0.5, 0, 0.1] }]]);

for (const [n, make] of Object.entries(K.clips ?? {})) if (n !== 'Charge') clip(n, make({ plant, both, low, crouch }));

root.getAsset().copyright = `"${K.title}"${K.also ? ` and "${K.also}"` : ''} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.map(Math.round).join(' / '), items.map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
