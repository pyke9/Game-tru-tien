// Nén file GLB đã dựng: bỏ dữ liệu mồ côi, gộp bộ xương, lượng tử hóa lưới, thu ảnh phụ.
// Ảnh giống hệt nhau ở nhiều file (da, giày, vải, lông) tách ra `anh/<mã>` để chỉ tải một lần.
// Dùng: node tools/models/pack.mjs <tên file|all> [thư mục ra]. Chạy sau mỗi lần dựng model; file đã nén thì bỏ qua.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { Logger } from '@gltf-transform/core';
import { compactPrimitive, prune, dedup, weld, meshopt, listTextureSlots } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';

const DIR = 'client/public/models', KEEP = process.argv.includes('--ghi-lai'), [want = 'all', OUT = DIR] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
/** `--ghi-lai`: file từng nén, vừa thêm động tác: chỉ dồn khít lại, giữ nguyên lưới và ảnh. */
/** Cạnh dài nhất và chất lượng theo việc của ảnh. Ảnh màu giữ nguyên cỡ và dùng AVIF: viền thêu sắc nét không bị lem như webp ở cùng dung lượng. */
const TEXTURE = { color: [4096, 57], normal: [512, 80], rough: [256, 78], ao: [512, 70], emissive: [512, 80] };
const kindOf = (slots) => (slots.some((s) => /baseColor/.test(s)) ? 'color' : slots.includes('normalTexture') ? 'normal' : slots.some((s) => /emissive/.test(s)) ? 'emissive' : slots.includes('metallicRoughnessTexture') ? 'rough' : 'ao');

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
/** Nghịch đảo ma trận gồm phóng đều hoặc không đều theo trục, xoay và dời. */
const invert = (m) => {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const r = [(e * i - f * h) / D, (c * h - b * i) / D, (b * f - c * e) / D, (f * g - d * i) / D, (a * i - c * g) / D, (c * d - a * f) / D, (d * h - e * g) / D, (b * g - a * h) / D, (a * e - b * d) / D], t = [m[12], m[13], m[14]];
  return [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, ...[0, 1, 2].map((k) => -(r[k * 3] * t[0] + r[k * 3 + 1] * t[1] + r[k * 3 + 2] * t[2])), 1];
};

/** Lượng tử hóa cũ để lại mỗi mảnh một bộ xương: đưa mọi mảnh về hệ tọa độ của khớp gốc rồi dùng chung một bộ. */
function oneSkin(doc) {
  const root = doc.getRoot(), skins = root.listSkins(); if (!skins.length) return;
  const same = skins.filter((s) => s.listJoints().length === skins[0].listJoints().length && s.listJoints().every((j, i) => j === skins[0].listJoints()[i])); if (same.length !== skins.length) return;
  const ibm = (s, i) => s.getInverseBindMatrices().getElement(i, []), main = skins[0], base = ibm(main, 0), n = main.listJoints().length;
  const world = invert(base).map((v, k) => (k > 11 && k < 15 ? v : k % 5 ? 0 : 1)); // hệ mới: mét, gốc đặt sao cho khớp 0 không xoay, không phóng
  const to0 = mul(invert(world), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const toNew = (s) => mul(invert(to0), ibm(s, 0)), done = new Map();
  const back = invert(toNew(main)), next = new Float32Array(n * 16); for (let i = 0; i < n; i++) next.set(mul(ibm(main, i), back), i * 16);
  for (const s of skins) { const t = toNew(s); for (let i = 0; i < n; i++) if (mul(next.slice(i * 16, i * 16 + 16), t).some((v, k) => Math.abs(v - ibm(s, i)[k]) > 2e-3)) return console.warn('  không gộp được bộ xương', s.getName()); }
  const floats = (a, m, w) => { const o = new Float32Array(a.getCount() * 3), e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let k = 0; k < 3; k++) o[i * 3 + k] = m[k] * e[0] + m[4 + k] * e[1] + m[8 + k] * e[2] + w * m[12 + k]; } return o; };
  const buffer = root.listBuffers()[0], acc = (arr) => doc.createAccessor().setArray(arr).setType('VEC3').setBuffer(buffer);
  for (const node of root.listNodes()) {
    const s = node.getSkin(), mesh = node.getMesh(); if (!s || !mesh) continue;
    if (done.has(mesh) && done.get(mesh) !== s) throw Error('một lưới dùng hai bộ xương');
    if (!done.has(mesh)) { const t = toNew(s); for (const p of mesh.listPrimitives()) { p.setAttribute('POSITION', acc(floats(p.getAttribute('POSITION'), t, 1))); for (const g of p.listTargets()) if (g.getAttribute('POSITION')) g.setAttribute('POSITION', acc(floats(g.getAttribute('POSITION'), t, 0))); } done.set(mesh, s); }
    node.setSkin(main);
  }
  main.setInverseBindMatrices(doc.createAccessor().setArray(next).setType('MAT4').setBuffer(buffer));
  for (const s of skins) if (s !== main) s.dispose();
}

async function shrinkTextures(doc) {
  for (const t of doc.getRoot().listTextures()) {
    const slots = listTextureSlots(t); if (!slots.length) continue;
    const kind = kindOf(slots), [size, quality] = TEXTURE[kind], old = t.getImage(), meta = await L.sharp(old).metadata();
    const s = L.sharp(old).resize(size, size, { fit: 'inside', withoutEnlargement: true });
    const img = await (kind === 'color' ? s.avif({ quality, effort: 5, chromaSubsampling: '4:4:4' }) : s.webp({ quality, alphaQuality: 80, effort: 6, smartSubsample: true })).toBuffer();
    if (img.length < old.length * 0.95 || Math.max(meta.width, meta.height) > size) t.setImage(img).setMimeType(kind === 'color' ? 'image/avif' : 'image/webp');
  }
}

/** Làm tròn pháp tuyến, UV, màu về đúng độ mịn lúc lưu, để các đỉnh thực ra giống nhau gộp được. UV lặp ngoài [0,1] không lượng tử hóa được nên bước này cũng giúp nén. */
function roundOff(doc) {
  const step = { NORMAL: 127, TEXCOORD_0: 4096, COLOR_0: 255 };
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const [name, k] of Object.entries(step)) {
    const a = p.getAttribute(name); if (!a) continue;
    const w = a.getElementSize(), out = new Float32Array(a.getCount() * w), e = [];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let c = 0; c < w; c++) out[i * w + c] = Math.round(e[c] * k) / k; }
    p.setAttribute(name, doc.createAccessor().setType(a.getType()).setArray(out).setBuffer(a.getBuffer()));
  }
}

/** Bỏ kênh động tác đứng yên đúng tư thế gốc: thiếu kênh thì khớp vẫn ở tư thế đó. File chỉ có động tác thì giữ, vì gốc của người dùng nó có thể khác. */
function dropStill(doc) {
  if (!doc.getRoot().listMeshes().length) return;
  const rest = { translation: (n) => n.getTranslation(), rotation: (n) => n.getRotation(), scale: (n) => n.getScale() };
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const r = rest[c.getTargetPath()]?.(c.getTargetNode()), o = c.getSampler()?.getOutput(); if (!r || !o) continue;
    const e = []; let same = true;
    for (let i = 0; i < o.getCount() && same; i++) { o.getElement(i, e); const s = r.length === 4 && e[0] * r[0] + e[1] * r[1] + e[2] * r[2] + e[3] * r[3] < 0 ? -1 : 1; same = r.every((x, k) => Math.abs(x - e[k] * s) < 2e-4); }
    if (same && a.listChannels().length > 1) c.dispose();
  }
}

/** Đỉnh thuộc mảnh rời nhỏ (chùm lông, lọn tóc): khóa lại, vì lược là mất cả chùm. Bản nhìn xa thả một phần tư số chùm. */
function smallBits(pos, idx, far) {
  const par = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, seen = new Map(), size = new Map();
  for (let i = 0; i < par.length; i++) { const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`; if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < idx.length; i += 3) { par[find(idx[i])] = find(idx[i + 1]); par[find(idx[i + 1])] = find(idx[i + 2]); }
  for (let i = 0; i < idx.length; i += 3) { const r = find(idx[i]); size.set(r, (size.get(r) ?? 0) + 1); }
  const roots = [...size].filter(([, n]) => n <= 40).map(([r]) => r), lock = new Set(roots.filter((_, i) => !far || i % 4));
  return Uint8Array.from(par, (_, i) => (lock.has(find(i)) ? 1 : 0));
}

/** Lược tam giác thừa: giữ `keep` phần lưới, dừng sớm khi lệch quá `error` cỡ mảnh; bản nhìn xa lược mạnh hơn. Mặt (có biểu cảm) và mảnh nhỏ giữ nguyên. */
const THIN = { near: [0.6, 0.006], far: [0.33, 0.03] };
/** Thân tròn dài lược theo sai số chung sẽ thành khúc gãy góc: giữ gần nguyên lưới. */
const ROUND = { near: [0.9, 0.0008], far: [0.8, 0.002] };
function thin(doc, T = THIN) {
  const far = new Set(doc.getRoot().listNodes().filter((n) => /_LOD1$/.test(n.getName())).map((n) => n.getMesh()));
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const [keep, error] = far.has(m) ? T.far : T.near, ix = p.getIndices(), P = p.getAttribute('POSITION'); if (!ix || p.listTargets().length || ix.getCount() < 1500) continue;
    const n = P.getCount(), pos = new Float32Array(n * 3), at = new Float32Array(n * 8), e = [], N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), C = p.getAttribute('COLOR_0');
    for (let i = 0; i < n; i++) { P.getElement(i, e); pos.set(e.slice(0, 3), i * 3); if (N) { N.getElement(i, e); at.set(e.slice(0, 3), i * 8); } if (U) { U.getElement(i, e); at.set(e.slice(0, 2), i * 8 + 3); } if (C) { C.getElement(i, e); at.set(e.slice(0, 3), i * 8 + 5); } }
    const [idx] = L.MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(ix.getArray()), pos, 3, at, 8, [0.5, 0.5, 0.5, 4, 4, 0.4, 0.4, 0.4], far.has(m) && !C ? null : smallBits(pos, ix.getArray(), far.has(m)), Math.floor((ix.getCount() * keep) / 3) * 3, error, []);
    if (idx.length < 3 || idx.length >= ix.getCount()) continue;
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(n < 65536 ? Uint16Array.from(idx) : idx).setBuffer(ix.getBuffer())); compactPrimitive(p);
  }
}

const digest = (b) => createHash('sha1').update(b).digest('hex').slice(0, 12), pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
const split = (glb) => { const n = glb.readUInt32LE(12); return [JSON.parse(glb.subarray(20, 20 + n).toString()), glb.subarray(28 + n)]; };
const fileOf = (b) => `${digest(b)}.${b.subarray(4, 8).toString() === 'ftyp' ? 'avif' : 'webp'}`;
const imageOf = (json, bin, im) => { const v = json.bufferViews[im.bufferView], o = v.byteOffset ?? 0; return bin.subarray(o, o + v.byteLength); };

/** Gộp các khúc dữ liệu đỉnh cùng khuôn vào một khúc (không đổi giá trị nào): bớt hàng trăm mục mô tả mỗi file. */
function joinViews(json, bin) {
  const groups = new Map(), extra = [];
  json.bufferViews.forEach((v, i) => { const c = v.extensions?.EXT_meshopt_compression; if (c?.mode === 'ATTRIBUTES' && v.target === 34962) { const k = `${c.byteStride} ${c.filter ?? ''}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(i); } });
  const drop = new Set(), moved = new Map();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const first = json.bufferViews[list[0]], c0 = first.extensions.EXT_meshopt_compression, stride = c0.byteStride, raw = []; let count = 0;
    for (const i of list) { const c = json.bufferViews[i].extensions.EXT_meshopt_compression, o = c.byteOffset ?? 0, out = new Uint8Array(c.count * stride); MeshoptDecoder.decodeVertexBuffer(out, c.count, stride, bin.subarray(o, o + c.byteLength)); moved.set(i, [list[0], count * stride]); count += c.count; raw.push(out); if (i !== list[0]) drop.add(i); }
    const enc = Buffer.from(MeshoptEncoder.encodeVertexBuffer(Buffer.concat(raw), count, stride));
    first.byteOffset = 0; first.byteLength = count * stride; Object.assign(c0, { count, byteLength: enc.length }); extra.push([list[0], enc]);
  }
  for (const a of json.accessors ?? []) if (moved.has(a.bufferView)) { const [to, at] = moved.get(a.bufferView); a.byteOffset = (a.byteOffset ?? 0) + at; a.bufferView = to; }
  // Bộ đệm giải nén (buffer 1) chỉ là khung địa chỉ: xếp lại cho khít.
  let at = 0; json.bufferViews.forEach((v, i) => { if (v.buffer === 1 && !drop.has(i)) { v.byteOffset = at; at += Math.ceil(v.byteLength / 4) * 4; } }); if (json.buffers[1]) json.buffers[1].byteLength = at;
  return { drop, data: new Map(extra) };
}

/** Ghi lại GLB: ảnh chung trỏ ra ngoài, phần nhị phân dồn khít, JSON bỏ giá trị mặc định. */
function rewrite(glb, shared) {
  const [json, bin] = split(glb), { drop, data } = joinViews(json, bin);
  for (const im of json.images ?? []) { const h = fileOf(imageOf(json, bin, im)); delete im.name; if (shared.has(h)) { drop.add(im.bufferView); delete im.bufferView; delete im.mimeType; im.uri = `anh/${h}`; } }
  const map = new Map(), views = [], parts = []; let at = 0;
  json.bufferViews.forEach((v, i) => {
    if (drop.has(i)) return;
    map.set(i, views.length); views.push(v);
    const c = v.extensions?.EXT_meshopt_compression, src = c ?? v; if (src.buffer !== 0) return;
    const o = src.byteOffset ?? 0, b = pad(data.get(i) ?? bin.subarray(o, o + src.byteLength), 0); src.byteOffset = at; parts.push(b); at += b.length;
  });
  json.bufferViews = views; json.buffers[0].byteLength = at;
  for (const a of json.accessors ?? []) { if (a.bufferView !== undefined) a.bufferView = map.get(a.bufferView); if (!a.normalized) delete a.normalized; if (!a.byteOffset) delete a.byteOffset; if (a.min && a.componentType === 5126) for (const k of ['min', 'max']) a[k] = a[k].map((x) => Number(x.toPrecision(7))); delete a.name; }
  for (const im of json.images ?? []) if (im.bufferView !== undefined) im.bufferView = map.get(im.bufferView);
  for (const n of json.nodes ?? []) for (const k of ['translation', 'rotation', 'scale']) if (n[k]) n[k] = n[k].map((x) => Number(x.toFixed(6)));
  for (const x of json.textures ?? []) delete x.name;
  for (const m of json.meshes ?? []) for (const p of m.primitives) if (p.mode === 4) delete p.mode;
  for (const a of json.animations ?? []) for (const s of a.samplers) if (s.interpolation === 'LINEAR') delete s.interpolation;
  json.asset.generator = 'glTF-Transform; packed';
  const J = pad(Buffer.from(JSON.stringify(json)), 32), B = Buffer.concat(parts), head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + J.length + B.length, 8); head.writeUInt32LE(J.length, 12); head.write('JSON', 16); mid.writeUInt32LE(B.length, 0); mid.write('BIN\0', 4);
  return Buffer.concat([head, J, mid, B]);
}

const jobs = [];
for (const f of want === 'all' ? readdirSync(DIR).filter((x) => x.endsWith('.glb')) : want.split(',').map((x) => x.replace(/(\.glb)?$/, '.glb'))) {
  if (/; packed$/.test(split(readFileSync(`${DIR}/${f}`))[0].asset.generator ?? '')) { console.log(f, 'đã nén'); continue; }
  const doc = (await L.io.read(`${DIR}/${f}`)).setLogger(new Logger(Logger.Verbosity.ERROR)), root = doc.getRoot();
  if (KEEP) { jobs.push({ f, before: statSync(`${DIR}/${f}`).size, glb: Buffer.from(await L.io.writeBinary(doc)), skins: root.listSkins().length }); continue; }
  roundOff(doc); await doc.transform(prune({ keepLeaves: true }), weld()); oneSkin(doc); await shrinkTextures(doc); thin(doc, ['loi_xa.glb', 'xa_vuong.glb'].includes(f) ? ROUND : THIN); dropStill(doc);
  await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, quantizationVolume: root.listSkins().length ? 'scene' : 'mesh' }));
  jobs.push({ f, before: statSync(`${DIR}/${f}`).size, glb: Buffer.from(await L.io.writeBinary(doc)), skins: root.listSkins().length });
}
const count = new Map(), bytes = new Map();
for (const { glb } of jobs) { const [json, bin] = split(glb); for (const h of new Set((json.images ?? []).map((im) => { const b = imageOf(json, bin, im), k = fileOf(b); bytes.set(k, b); return k; }))) count.set(h, (count.get(h) ?? 0) + 1); }
mkdirSync(`${OUT}/anh`, { recursive: true });
const shared = new Set([...count].filter(([h, n]) => n > 1 || existsSync(`${OUT}/anh/${h}`)).map(([h]) => h));
for (const h of shared) writeFileSync(`${OUT}/anh/${h}`, bytes.get(h));
let [a, b] = [0, 0];
for (const { f, before, glb, skins } of jobs) {
  const out = rewrite(glb, shared); writeFileSync(`${OUT}/${f}`, out); a += before; b += out.length;
  console.log(f.padEnd(24), (before / 1048576).toFixed(2), '→', (out.length / 1048576).toFixed(2), 'MB', skins > 1 ? `bộ xương ${skins}` : '');
}
const img = [...shared].reduce((n, h) => n + bytes.get(h).length, 0);
console.log('Tổng', (a / 1048576).toFixed(1), '→', ((b + img) / 1048576).toFixed(1), `MB (ảnh chung ${shared.size} file, ${(img / 1048576).toFixed(1)} MB)`);
