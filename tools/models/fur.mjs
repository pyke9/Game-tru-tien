// Hàm dùng chung cho quái có lông: chuẩn hóa và cắm chùm lông thật, đổi màu mắt, chỉnh nhịp clip, ghi hai mức chi tiết.
import * as L from './lib.mjs';
const { clamp, smooth, mix3 } = L;
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const points = (t) => Array.from({ length: t.pos.length / 3 }, (_, i) => [t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2]]);

/** Hai đầu của một chùm lông hay vuốt: gốc là đầu rộng, ngọn là đầu nhọn. */
export function ends(t) {
  const P = points(t), farthest = (e) => P.reduce((m, q) => (dist(q, e) > dist(m, e) ? q : m), P[0]);
  let a = farthest(farthest(P[0])), b = farthest(a); const len = dist(a, b), wide = (e) => { const n = P.filter((q) => dist(q, e) < len * 0.3); return Math.max(...n.map((q) => dist(q, n[0]))); };
  if (wide(b) > wide(a)) [a, b] = [b, a];
  return { root: a, tip: b, len };
}
/** Phóng chùm lông quanh gốc; ngọn rủ thêm `droop` theo độ dài. */
export function stretch(t, s, droop = 0, back = 0) {
  const { root: r } = ends(t);
  return L.mapPos(L.clonePart(t), (q) => { const v = q.map((x, k) => (x - r[k]) * s), f = Math.hypot(...v); return [r[0] + v[0], r[1] + v[1] - f * droop, r[2] + v[2] - f * back]; });
}
/** Đưa chùm về khung riêng: x ngang, y dọc từ gốc 0 đến ngọn 1, z dày. */
export function normalTuft(t, ratio = 0.22) {
  const { root: a, tip: b, len } = ends(t), d = b.map((v, k) => (v - a[k]) / len), s = unit([d[1], -d[0], 0]), u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
  const dot = (q, w) => q[0] * w[0] + q[1] * w[1] + q[2] * w[2];
  return L.simplifyPart(L.mapPos(L.clonePart(t), (q) => { const v = q.map((x, k) => x - a[k]); return [dot(v, s), dot(v, d) / len, dot(v, u)]; }), ratio, 0.3);
}
/** Chùm lông bờm của "Black Wolf", đã chuẩn hóa. */
export async function wolfTufts(src) {
  const wolf = (await L.io.read(`${src}/black-wolf.glb`)).getRoot(), prim = wolf.listMeshes()[0].listPrimitives().find((p) => p.getMaterial().getName() === 'Fur');
  return L.islands(L.readPart(prim)).filter((t) => { const { mid: [, y, z] } = L.bounds(t); return t.idx.length / 3 < 600 && z > 0.02 && z < 0.42 && y > 0.45; }).map((t) => normalTuft(t));
}
/** Cắm chùm vào đỉnh `i` của mặt thân, bám xương của đỉnh đó. `paint(tip, id)` cho màu theo độ gần ngọn. */
export function plant(body, i, tufts, { size, dir, sag, paint, id = i, width = 1, jitter = 0.35, lift = 0.55 }) {
  const at = (arr) => [0, 1, 2].map((k) => arr[i * 3 + k]), p = at(body.pos), n = unit(at(body.nor)), d = unit(dir.map((v, k) => v + n[k] * lift + (hash(id * 3 + k) - 0.5) * jitter)), s = unit(cross(d, n)), u = cross(d, s);
  const raw = tufts[Math.floor(hash(id) * tufts.length)], t = L.clonePart(raw), w = (2.5 + hash(id + 4) * 1.2) * width, l = size * (0.75 + hash(id + 7) * 0.5), c = t.pos.length / 3;
  L.mapPos(t, (q) => p.map((v, k) => v - n[k] * 0.012 + s[k] * q[0] * w + u[k] * q[2] * w + d[k] * q[1] * l - (k === 1 ? q[1] * q[1] * l * sag : 0)));
  t.nor = L.weldedNormals(t); t.col = new Float32Array(c * 3);
  for (let k = 0; k < c; k++) {
    t.nor.set(unit([0, 1, 2].map((j) => t.nor[k * 3 + j] * 0.3 + n[j])), k * 3); // hướng sáng theo mặt thân, chùm mỏng không bị mảng đen
    t.joints.set(body.joints.subarray(i * 4, i * 4 + 4), k * 4); t.weights.set(body.weights.subarray(i * 4, i * 4 + 4), k * 4);
    t.col.set(paint(clamp(raw.pos[k * 3 + 1]), id), k * 3);
  }
  return t;
}
/** Rải chùm lên mặt thân: `rule` trả về cách cắm (kèm `gap`) hoặc null để bỏ qua đỉnh. */
export function scatter(body, joints, tufts, rule) {
  const taken = [], out = [], order = Array.from({ length: body.pos.length / 3 }, (_, i) => i).sort((a, b) => hash(a) - hash(b));
  for (const i of order) {
    const p = [0, 1, 2].map((k) => body.pos[i * 3 + k]), n = [0, 1, 2].map((k) => body.nor[i * 3 + k]);
    let b = 0; for (let k = 1; k < 4; k++) if (body.weights[i * 4 + k] > body.weights[i * 4 + b]) b = k;
    const how = rule(p, n, joints[body.joints[i * 4 + b]], i); if (!how || taken.some((q) => dist(q, p) < how.gap)) continue;
    taken.push(p); out.push(plant(body, i, tufts, how));
  }
  return out;
}
/** Nghiêng pháp tuyến của chùm ra phía ngoài thân: chùm mỏng, chùm phóng dài không bị mảng tối. */
export function faceOut(t, outward) {
  const nor = t.nor ?? L.weldedNormals(t);
  for (let i = 0; i < nor.length; i += 3) { const o = unit(outward([t.pos[i], t.pos[i + 1], t.pos[i + 2]])); nor.set(unit([0, 1, 2].map((k) => nor[i + k] * 0.5 + o[k] * 0.85)), i); }
  t.nor = nor; return t;
}
/** Chùm lông mang tọa độ ảnh theo độ gần ngọn, dùng với ảnh dải màu `ramp` (lông lửa). */
export const flameUv = (tufts) => tufts.map((t) => { const u = L.clonePart(t); u.uv = new Float32Array((t.pos.length / 3) * 2); for (let i = 0; i < u.uv.length / 2; i++) u.uv.set([0.5, clamp(t.pos[i * 3 + 1])], i * 2); return u; });
/** Ảnh dải màu dọc: `stops` là [vị trí 0..1, [r, g, b] 0..255] từ gốc tới ngọn. */
export const ramp = (stops) => L.sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="128"><defs><linearGradient id="g" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="rgb(${c})"/>`).join('')}</linearGradient></defs><rect width="8" height="128" fill="url(#g)"/></svg>`)).removeAlpha().webp({ quality: 95 }).toBuffer();
export const twoTone = (dark, light, spark, chance = 0.18) => (tip, id) => mix3(dark, hash(id + 6) < chance ? spark : light, smooth(0.25, 1, tip)).map((v) => v * (0.7 + hash(id + 1) * 0.6));

/** Đổi màu tròng mắt và cho mắt sáng. */
export async function iris(material, color, glow = 1, size) {
  const t = material.getBaseColorTexture();
  t.setImage(await (await L.recolor(t.getImage(), (c) => { const s = clamp((Math.max(...c) - Math.min(...c)) / 90), l = Math.max(...c) / 255; return c.map((v, k) => v + (color[k] * 290 * l - v) * s); }, size)).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
  material.setEmissiveTexture(t).setEmissiveFactor([glow, glow, glow]);
}

/** Đổi tên clip, bỏ clip thừa; đưa lúc trúng đòn (`hit` giây) vào giữa clip Attack; cắt clip Charge ở `chargeEnd`. */
export function retime(doc, buf, rename, { hit, chargeEnd, lean = {} }) {
  for (const a of doc.getRoot().listAnimations()) {
    const to = rename[a.getName()]; if (!to) { a.dispose(); continue; }
    a.setName(to);
    for (const c of a.listChannels()) {
      if (c.getTargetPath() === 'scale') { c.dispose(); continue; }
      const q = to !== 'Death' && c.getTargetPath() === 'rotation' ? lean[c.getTargetNode().getName()] : null;
      if (!q && to !== 'Attack' && to !== 'Charge') continue;
      const s = c.getSampler(), t = Array.from(s.getInput().getArray()), v = s.getOutput(), n = v.getElementSize(), e = [], end = t[t.length - 1];
      const keep = to === 'Charge' && chargeEnd ? Math.max(1, t.filter((x) => x <= chargeEnd).length) : t.length, out = new Float32Array(keep * n);
      for (let i = 0; i < keep; i++) { v.getElement(i, e); out.set(q ? quatMul(euler(...q), e) : e.slice(0, n), i * n); }
      const time = to === 'Attack' && t.length > 1 ? t.map((x) => (x < hit ? (x / hit) * end * 0.5 : end * 0.5 + ((x - hit) / (end - hit)) * end * 0.5)) : t.slice(0, keep);
      const sampler = doc.createAnimationSampler().setInput(doc.createAccessor().setArray(Float32Array.from(time)).setType('SCALAR').setBuffer(buf)).setOutput(doc.createAccessor().setArray(out).setType(v.getType()).setBuffer(buf));
      a.addSampler(sampler); c.setSampler(sampler);
    }
  }
}
export const euler = (x = 0, y = 0, z = 0) => { const [a, b, c] = [x / 2, y / 2, z / 2], [sx, sy, sz, cx, cy, cz] = [Math.sin(a), Math.sin(b), Math.sin(c), Math.cos(a), Math.cos(b), Math.cos(c)]; return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz]; };
export const quatMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

/** Ghi hai mức chi tiết thành nút `<id>_LOD0`, `<id>_LOD1`; danh sách gồm [tên, mảnh, vật liệu, giữ màu đỉnh]. */
export function writeLods(doc, buf, id, skin, parent, lods) {
  return lods.map((list, lod) => {
    let tris = 0; const mesh = doc.createMesh(id + (lod ? '_LOD1' : ''));
    for (const [, q, m, keepCol] of list) { const p = { ...q }; if (!keepCol) p.col = null; if (!m.getBaseColorTexture()) p.uv = null; tris += p.idx.length / 3; mesh.addPrimitive(L.writePrim(doc, buf, p, m)); }
    parent.addChild(doc.createNode(id + (lod ? '_LOD1' : '_LOD0')).setMesh(mesh).setSkin(skin)); return Math.round(tris);
  });
}
