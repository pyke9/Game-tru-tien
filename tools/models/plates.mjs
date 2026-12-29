// Phiến giáp, vỏ cây, cát kết: cắt từ chính mặt thân của model thật theo ô rồi nâng lên. Kèm clip cào móng dùng chung cho lợn và tê giác.
import * as L from './lib.mjs';
import * as F from './fur.mjs';
const { smooth, clamp } = L;
/** Chia mỗi tam giác làm bốn để đường cắt mịn hơn. */
export function refine(p) {
  const out = {}, n = p.pos.length / 3, mids = new Map(), pairs = [], idx = [];
  const mid = (a, b) => { const k = a < b ? a * n + b : b * n + a; if (!mids.has(k)) { mids.set(k, n + pairs.length); pairs.push([a, b]); } return mids.get(k); };
  for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = p.idx.slice(i, i + 3), x = mid(a, b), y = mid(b, c), z = mid(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  for (const [k, v] of Object.entries(p)) {
    if (!v?.length || k === 'idx') { out[k] = v; continue; }
    const w = v.length / n, r = new v.constructor(v.length + pairs.length * w); r.set(v);
    // Xương và trọng số lấy theo một đầu cạnh; hai đầu cách nhau vài xentimét nên không thấy khác
    pairs.forEach(([a, b], i) => { for (let j = 0; j < w; j++) r[(n + i) * w + j] = k === 'joints' || k === 'weights' ? v[a * w + j] : (v[a * w + j] + v[b * w + j]) / 2; });
    out[k] = r;
  }
  out.idx = p.idx.constructor.from(idx); return out;
}
/** Chi tiết đậm nhạt của màu đỉnh gốc (đường miệng, nếp da) so với trung bình quanh đó; trả về hàm theo vị trí gốc. */
export function detail(part, step = 0.04) {
  const n = part.pos.length / 3, lum = (i) => part.col[i * 3] + part.col[i * 3 + 1] + part.col[i * 3 + 2], bins = new Map(), key = (i) => Math.floor(part.pos[i * 3 + 2] / step), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const b = bins.get(key(i)) ?? [0, 0]; b[0] += lum(i); b[1]++; bins.set(key(i), b); }
  for (let i = 0; i < n; i++) { const b = bins.get(key(i)); out[i] = clamp((lum(i) * b[1]) / (b[0] + 1e-6), 0.18, 1.35); }
  return out;
}
/** Khoảng cách tới biên ô Voronoi quanh các hạt `seeds`; `m` là hệ số kéo dài từng trục. Dương ở trong ô. */
export function cells(seeds, m = [1, 1, 1]) {
  return (p) => { let a = 9, b = 9; for (const s of seeds) { const d = Math.hypot(...p.map((v, k) => (v - s[k]) * m[k])); if (d < a) [a, b] = [d, a]; else if (d < b) b = d; } return (b - a) / 2; };
}
/** Hạt nằm trên mặt thân, cách nhau ít nhất `gap`, chỉ ở nơi `where` cho phép. */
export function seedsOn(part, gap, where, m = [1, 1, 1]) {
  const out = [], n = part.pos.length / 3, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => F.hash(a + 0.5) - F.hash(b + 0.5));
  for (const i of order) { const p = [0, 1, 2].map((k) => part.pos[i * 3 + k]); if (where(p) && out.every((q) => Math.hypot(...q.map((v, k) => (v - p[k]) * m[k])) > gap)) out.push(p); }
  return out;
}
/** Cắt phần `f > 0`, nâng lên thành phiến phồng; `paint(p, f)` cho màu đỉnh. */
export function plate(part, f, { lift, dome, soft = 0.02, paint }) {
  const p = L.inflate(L.clipPart(part, f), (q) => lift + dome * Math.sqrt(clamp(f(q) / soft))); p.uv = null;
  if (paint) { p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; p.col.set(paint(q, clamp(f(q) / soft)).map((v) => clamp(v)), i); } }
  return p;
}
/** Vân sáng: dải hẹp dọc biên ô trên mặt thân. */
export const veins = (p, gap, width, zone, m = [1, 1, 1]) => { const near = cells(seedsOn(p, gap, (q) => zone(q) > -0.05, m), m), v = L.inflate(L.clipPart(refine(p), (q) => Math.min(width * smooth(-0.02, 0.25, zone(q)) - near([q[0] + 0.01 * Math.sin(q[1] * 50 + q[2] * 20), q[1], q[2] + 0.01 * Math.sin(q[1] * 40)]), zone(q) * 0.2)), 0.003); v.uv = null; return v; };
/** Tách đỉnh từng tam giác để mặt tinh thể phẳng, có cạnh. */
export function facet(p) {
  const n = p.pos.length / 3, out = { ...p, idx: Uint32Array.from(p.idx, (_, i) => i) };
  for (const k of ['pos', 'col', 'uv', 'joints', 'weights']) if (p[k]) { const w = p[k].length / n, r = new p[k].constructor(p.idx.length * w); p.idx.forEach((v, i) => r.set(p[k].subarray(v * w, v * w + w), i * w)); out[k] = r; }
  out.nor = new Float32Array(p.idx.length * 3);
  for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((j) => out.pos.slice((i + j) * 3, (i + j) * 3 + 3)), m = F.unit(F.cross([0, 1, 2].map((k) => b[k] - a[k]), [0, 1, 2].map((k) => c[k] - a[k]))); for (let j = 0; j < 3; j++) out.nor.set(m, (i + j) * 3); }
  return out;
}
/** Tinh thể của "Stone Golem", đã chuẩn hóa để cắm: gốc phẳng, ngọn nhọn; `blunt` thì để ngược, đầu ngoài phẳng như trụ đá gãy. */
export async function shards(src, blunt = false) {
  const r = (await L.io.read(`${src}/stone-golem.glb`)).getRoot(), p = r.listMeshes().flatMap((m) => m.listPrimitives()).find((q) => q.getMaterial().getName() === 'Crystal');
  return L.islands(L.readPart(p)).map((t) => { const n = F.normalTuft(t, 1); return blunt ? { ...n, uv: null } : { ...L.mapPos(n, ([x, y, z]) => { const k = 1.15 - 0.55 * (1 - y); return [x * k, 1 - y, z * k]; }), idx: t.idx.slice().reverse(), uv: null }; });
}
/** Đốm sao: mảnh nhỏ bốn cánh cắt từ mặt thân, vài đốm lớn; `size` là hệ số cỡ. */
export const stars = (p, gap, where, size = 1) => { const s = seedsOn(p, gap, where), f = (q) => { let m = -1; s.forEach((a, i) => { const r = size * (0.006 + 0.012 * F.hash(i + 0.7) ** 3), d = [q[0] - a[0], q[1] - a[1], q[2] - a[2]].map(Math.abs); m = Math.max(m, r - (Math.sqrt(d[0]) + Math.sqrt(d[1]) + Math.sqrt(d[2])) ** 2 * 0.62); }); return m; }; const v = L.inflate(L.clipPart(refine(refine(p)), f), 0.002); v.uv = null; return v; };
/** Clip Charge: hạ đầu, cào móng trước hai lần. */
export function pawing(doc, buf, bones, joints, back = 0.025, neck = 1) {
  const a = doc.createAnimation('Charge'), N = 36, END = 1.2, times = Float32Array.from({ length: N + 1 }, (_, i) => (i / N) * END), low = (t) => smooth(0, 0.25, t);
  const paw = (t) => (t > 0.25 && t < 1.05 ? ((t - 0.25) % 0.4) / 0.4 : 0), swing = (t) => { const f = paw(t); return f < 0.45 ? -smooth(0, 0.45, f) : -1 + 1.7 * smooth(0.45, 0.8, f) - 0.7 * smooth(0.8, 1, f); }, raise = (t) => Math.sin(Math.PI * clamp(paw(t) / 0.55));
  const pose = { Neck1: (t) => [0.16 * low(t) * neck], Neck2: (t) => [0.12 * low(t) * neck], Head: (t) => [-0.05 * low(t) + 0.03 * Math.sin(t * 24) * low(t), 0, 0.05 * Math.sin(t * 11) * low(t)], Jaw: (t) => [0.12 * low(t)], Front_Upper_R: (t) => [swing(t) * 0.42], Front_Lower_R: (t) => [raise(t) * 0.75], Front_Cannon_R: (t) => [raise(t) * 0.5], Tail1: (t) => [-0.5 * low(t)], Ear_L: (t) => [-0.3 * low(t)], Ear_R: (t) => [-0.3 * low(t)] };
  const add = (bone, path, arr, type) => { const s = doc.createAnimationSampler().setInput(doc.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf)).setOutput(doc.createAccessor().setArray(arr).setType(type).setBuffer(buf)); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)).setTargetPath(path).setSampler(s)); };
  for (const j of joints) { if (j === 'Root') continue; const q = bones.get(j).getRotation(), out = new Float32Array((N + 1) * 4); times.forEach((t, i) => out.set(pose[j] ? F.quatMul(F.euler(...pose[j](t)), q) : q, i * 4)); add(j, 'rotation', out, 'VEC4'); }
  const h = bones.get('Hips').getTranslation(), out = new Float32Array((N + 1) * 3); times.forEach((t, i) => out.set([h[0], h[1], h[2] - back * low(t)], i * 3)); add('Hips', 'translation', out, 'VEC3');
}
