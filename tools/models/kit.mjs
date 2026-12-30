// Bộ đồ nghề dựng người trên bộ xương 65 khớp của "Old Wizard" (vinish.dev, CC BY 4.0): nắn mảnh theo xương, vẽ vải, vẽ mặt, tóc, ghi file.
// Dùng chung cho dân làng (`villagers.mjs`) và người chơi (`heroes.mjs`).
import { statSync } from 'node:fs';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as P from './people.mjs';
import { brightEyes } from './maiden.mjs';
import { salon, scalp } from './hair.mjs';
const { clamp, smooth, mix3 } = L, TAU = Math.PI * 2;

/** Mở file gốc trong `SRC` và trả các hàm dựng cho người `ID`; `FEMALE` dùng tỉ lệ xương của model nữ. */
export async function kit(SRC, ID, FEMALE) {
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const open = async (n) => (await L.io.read(`${SRC}/${n}.glb`)).getRoot();
const doc = await L.io.read(`${SRC}/old-wizard.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], skinDef = root.listSkins()[0];
const wizard = root, man = FEMALE ? null : await open('man-casual'), woman = FEMALE ? await open('woman-casual') : null;
const jointNodes = skinDef.listJoints(), joints = jointNodes.map((j) => j.getName()), headJ = joints.indexOf('Head');
const restOf = (r) => r.listSkins()[0].listJoints().map((j) => j.getWorldTranslation());

// ---- Bộ xương: nữ dùng tỉ lệ của model nữ, phóng để hông cao bằng clip dùng chung
const K = FEMALE ? restOf(wizard)[0][1] / restOf(woman)[0][1] : 1, wizardRest = restOf(wizard);
const REST = (FEMALE ? restOf(woman) : wizardRest).map((v) => v.map((x) => x * K));
if (FEMALE && ID !== 'ba_to') for (let j = headJ; j < joints.length && (j === headJ || /^Head/.test(joints[j])); j++) REST[j][1] -= 0.018; // cổ ngắn lại cho cân với cằm đã rút
/** Nắn mảnh của `src` sang bộ xương này theo trọng số từng đỉnh, phóng `k` quanh khớp. */
const refit = (p, from, k) => {
  for (let i = 0; i < p.pos.length / 3; i++) for (let a = 0, q = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]; a < 3; a++) {
    let s = 0, w = 0; for (let j = 0; j < 4; j++) { const W = p.weights[i * 4 + j], J = p.joints[i * 4 + j]; if (W) { s += W * (REST[J][a] + (q[a] - from[J][a]) * k); w += W; } }
    p.pos[i * 3 + a] = s / w;
  }
  for (const m of ['m0', 'm1', 'm2']) if (p[m]) p[m] = p[m].map((v) => v * k);
  return p;
};
const node = (r, n) => r.listNodes().find((x) => x.getName() === n && x.getMesh());
const take = (r, n, morph) => { const p = L.readPart(node(r, n).getMesh().listPrimitives()[0]); if (morph) L.addMorphs(p, node(r, n).getMesh()); return refit(p, r === wizard ? wizardRest : restOf(r), r === woman ? K : 1); };
const robe0 = take(wizard, 'Robe'), cape0 = take(wizard, 'Cape');
{ // đặt lại khớp trong file
  const world = new Map(jointNodes.map((j, i) => [j, REST[i]]));
  for (const [j, v] of world) { const up = world.get(j.getParentNode()) ?? [0, 0, 0]; j.setTranslation(v.map((x, k) => x - up[k])); }
  const m = new Float32Array(jointNodes.length * 16); REST.forEach((v, i) => m.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -v[0], -v[1], -v[2], 1], i * 16));
  skinDef.setInverseBindMatrices(doc.createAccessor().setArray(m).setType('MAT4').setBuffer(buf));
}

// ---- Vật liệu
const matOf = (r, n) => r.listMaterials().find((m) => m.getName() === n);
const texture = (name, img) => doc.createTexture(name).setImage(img).setMimeType('image/webp');
/** Chép vật liệu của model khác, thu ảnh về `size`. */
const bring = async (r, n, size, name = n) => {
  const s = matOf(r, n), t = doc.createMaterial(name).setBaseColorFactor(s.getBaseColorFactor()).setRoughnessFactor(s.getRoughnessFactor()).setMetallicFactor(s.getMetallicFactor()).setAlphaMode(s.getAlphaMode()).setDoubleSided(s.getDoubleSided());
  for (const k of ['BaseColor', 'Normal', 'MetallicRoughness']) { const a = s[`get${k}Texture`](); if (a) t[`set${k}Texture`](texture(name + k, await L.reWebp(a.getImage(), size))); }
  return t;
};
const plain = (n, c, rough = 0.7, metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(true);
const brocade = await L.loadImage('client/public/brocade.png'), orig = await L.loadImage(matOf(wizard, 'Outfit').getBaseColorTexture().getImage(), 2048);
/** Hoa văn thêu xám 0..1: `s` ngang, `h` cao; `col` là dải trong ảnh gấm. */
const pattern = (col, s, h) => { const m = Math.abs((((s % 2) + 2) % 2) - 1), c = brocade.at((col + 0.012 + m * 0.976) / 5, clamp(1 - h, 0.002, 0.998)); return { gold: smooth(14, 60, c[0] - c[2]), l: lum(c) }; };
const flatNormal = async () => { // bỏ hàng cúc và viền kiểu Tây còn hằn trong ảnh gồ ghề của thân áo
  const nm = matOf(wizard, 'Outfit').getNormalTexture(), keep = new Uint8Array(512 * 512);
  L.paint(512, [['Cape', cape0]], (p, n, u, v) => { keep[Math.floor(v * 512) * 512 + Math.floor(u * 512)] = 1; return null; });
  return (await L.recolor(nm.getImage(), (c, a, u, v) => { const o = orig.at(u, v); return !keep[Math.floor(v * 512) * 512 + Math.floor(u * 512)] && o[0] > 70 && o[0] > o[2] * 1.25 ? [128, 128, 255] : c; }, 1024)).webp({ quality: 88 }).toBuffer();
};
const outfitN = texture('Cloth_n', await flatNormal());
/** Vải dùng UV của áo gốc, vẽ màu theo vị trí 3D; nếp vải lấy từ độ sáng ảnh gốc. */
const cloth = async (name, parts, size, shade, rough = 0.85) => {
  const grain = (u, v) => { const o = orig.at(u, v); return o[0] > 110 && o[0] - o[2] > 40 ? 0.94 : clamp(0.86 + (lum(o) - 0.24) * 0.9, 0.8, 1.12); };
  const t = L.paint(size, parts.map((p, i) => [String(i), p]), (p, n, u, v) => shade(p, +n).map((c) => c * grain(u, v)));
  return doc.createMaterial(name).setBaseColorTexture(texture(name + '_c', await L.webp(t, size, size, 88))).setNormalTexture(outfitN).setRoughnessFactor(rough).setMetallicFactor(0).setDoubleSided(true);
};
const clip = (p, ...f) => f.reduce((a, g) => L.clipPart(a, g), p), renew = (p) => { p.nor = L.weldedNormals(p); return p; };
const wrap = L.wrap;
const pixels = async (name, W, H, f) => { const px = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set([...f(x, y), 255], (y * W + x) * 4); return texture(name, await L.sharp(Buffer.from(px.buffer), { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 90 }).toBuffer()); };
const soft = (x, y) => 0.5 + 0.25 * Math.sin(x * 1.3 + Math.sin(y * 0.9) * 1.7) + 0.25 * Math.sin(y * 1.7 + Math.sin(x * 1.1 + 2) * 1.4);
const noise = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
/** Da thuộc: phiến so le có đinh tán và đường chỉ. */
const hide = async (name, base, stud) => doc.createMaterial(name).setBaseColorTexture(await pixels(name + '_c', 256, 256, (x, y) => {
  const row = Math.floor(y / 64), X = (x + (row % 2) * 32) % 64, Y = y % 64, edge = Math.min(X, 63 - X, 63 - Y), curve = Y > 40 ? (X - 32) ** 2 / 60 - (63 - Y) : -9;
  let c = base.map((k) => k * (0.78 + 0.3 * (1 - Y / 64)) * (0.9 + noise(x, y) * 0.16)); if (edge < 2 || curve >= 0) c = base.map((k) => k * 0.35); else if (edge > 5 && edge < 7 && x % 5 < 3) c = base.map((k) => k * 1.7); if (Math.hypot(X - 32, Y - 12) < 4.5) c = stud;
  return c;
})).setRoughnessFactor(0.55).setMetallicFactor(0.1).setDoubleSided(true);
/** Đai: bóc một vòng từ thân áo rồi đẩy ra. */
const sash = (body, y0, y1, up) => wrap(L.inflate(clip(L.filterPart(body, (m) => Math.abs(m[0]) < 0.26 && m[1] > y0 - 0.05 && m[1] < y1 + 0.05), (p) => p[1] - y0, (p) => y1 - p[1]), up), [1, 1 / (y1 - y0)]);
const stick = (p, bone) => { const j = joints.indexOf(bone), n = p.pos.length / 3; p.joints = new Float32Array(n * 4); p.weights = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p.joints[i * 4] = j; p.weights[i * 4] = 1; } p.m0 = null; return p; };

// ---- Mặt: vẽ theo hệ tọa độ đầu nam (mắt ở y = 1.671)
const EY = 1.575 - REST[headJ][1], up = ([x, y, z]) => [x, y + EY, z];
const line = (x, y, pts, w) => { let m = 9; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); m = Math.min(m, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) / (0.35 + 0.65 * Math.sin(Math.PI * clamp((i - 1 + t) / (pts.length - 1), 0.04, 0.96)))); } return smooth(w, w * 0.25, m); };
async function face(r, d) {
  const s = matOf(r, 'Skin'), src = await L.loadImage(s.getBaseColorTexture().getImage(), 2048), skin = await bring(r, 'Skin', 1024);
  const head = take(r, 'Head', true), eyes = L.joinParts([take(r, 'Eye_L'), take(r, 'Eye_R')]), mouth = take(r, 'Mouth', true), arms = [take(r, 'Arm_L'), take(r, 'Arm_R')];
  const tex = L.paint(2048, [['Head', head], ['Arm', arms[0]], ['Arm', arms[1]]], (p, name, u, v) => {
    const [x, y, z] = up(p), ax = Math.abs(x), c = src.at(u, v).slice(0, 3), T = d.tone; let out = c;
    if (name !== 'Head') return mix3(c, T, d.paint ? 0.85 : 0.55);
    if (d.paint) return d.paint(c, x, y, z);
    const front = smooth(0.03, 0.06, z), dx = ax - 0.031, dy = y - 1.671, lip = smooth(1.2, 0.8, Math.hypot(ax / 0.023, (y - d.lipY) / 0.0085)) * smooth(0.05, 0.07, z), lid = smooth(1.75, 1.15, Math.hypot(dx / 0.0135, dy / 0.0075)), dark = lum(c) < 0.3 && y > 1.64 && !(z > 0.07 && y < 1.715);
    if (dark && d.scalp) out = d.scalp(c, [x, y, z]); else {
      const under = Math.max(smooth(1.62, 1.6, y) * (1 - front), smooth(1.56, 1.54, y)); // nền vẽ xám dưới cổ
      out = mix3(c, T, Math.max(d.even, under, d.shave ? 0.92 * smooth(1.662, 1.63, y) * (1 - lip) : 0, 0.85 * smooth(1.752, 1.735, y) * smooth(1.672, 1.68, y) * front * (1 - lid)) * (1 - lid * 0.85) * (1 - lip));
      if (d.scalp && y > 1.725 && !dark) out = mix3(out, d.scalp(c, [x, y, z]), smooth(1.74, 1.752, y) * d.fringe);
    }
    if (lip > 0) out = mix3(out, d.lip, lip * d.lipK);
    out = mix3(out, d.blush, d.blushK * front * smooth(1.6, 0.3, Math.hypot((ax - 0.044) / 0.021, (y - 1.641) / 0.015)));
    const t = clamp((ax - 0.0125) / d.brow.len), by = d.brow.y + d.brow.arch * smooth(0, 0.7, t) - d.brow.drop * smooth(0.65, 1, t), half = d.brow.w * smooth(-0.08, 0.2, t) * (1 - 0.8 * smooth(0.45, 1, t)) + 0.0003;
    if (ax > 0.0115 && ax < 0.0135 + d.brow.len) out = mix3(out, d.brow.c, front * (0.8 + 0.2 * Math.sin(ax * 5200 + y * 3800)) * d.brow.k * smooth(half * 1.5, half * 0.6, Math.abs(y - by)));
    const lash = 1.671 + d.lashY * (1 - (dx / 0.0155) ** 2) + dx * 0.12; if (dx > -0.014 && dx < 0.0185) out = mix3(out, [30, 20, 20], front * d.lash * smooth(d.lashW * 1.4, d.lashW * 0.5, Math.abs(y - lash)));
    return d.extra ? d.extra(out, x, y, z, front) : out;
  }, src.data);
  skin.setBaseColorTexture(texture('Skin_c', await L.webp(tex, 2048, d.paint ? 1536 : 1024, 90))).setNormalScale(d.bump ?? 0.5);
  for (const q of [head, eyes, mouth]) L.mapPos(q, (p) => { const [x, y, z] = up(p), n = (q === eyes && d.eyeShape ? d.eyeShape : d.shape)(x, y, z); return [n[0], n[1] - EY, n[2]]; });
  const shine = d.big ? brightEyes(eyes, d.big) : null, eyeMat = await bring(r, 'Eye', 256); eyeMat.setBaseColorTexture(texture('Eye_c', await (await L.recolor((d.paint ? matOf(r, 'Eye') : eyeMat).getBaseColorTexture().getImage(), (c, a, u, v) => { const M = Math.max(...c), m = Math.min(...c), k = c[0] < M ? smooth(8, 26, M - m) : 0, l = M / 255; const o = mix3(c, d.iris.map((q) => q * (0.35 + l * 1.1)), k); return shine ? shine(o, u, v) : o; }, d.paint ? 512 : undefined)).webp({ quality: 90 }).toBuffer()));
  return { head, eyes, mouth, arms, skin, eyeMat, mouthMat: await bring(r, 'Mouth', 256) };
}
/** Nắn chung: cằm, miệng, gờ mày, mũi, mắt. */
const carve = (d) => (x, y, z) => {
  const s = Math.sign(x) || 1, low = smooth(1.655, 1.57, y) * smooth(1.47, 1.53, y); x *= 1 - d.jaw * low; z -= 0.004 * low * smooth(0.05, 0.1, z);
  z -= d.ridge * smooth(1.675, 1.688, y) * smooth(1.71, 1.698, y) * smooth(0.07, 0.09, z);
  const m = smooth(d.lipY - 0.025, d.lipY - 0.012, y) * smooth(d.lipY + 0.022, d.lipY + 0.008, y) * smooth(0.05, 0.08, z); y += d.smile * m * smooth(0.008, 0.024, Math.abs(x)); x *= 1 - d.mouth * m;
  const nose = smooth(0.026, 0.006, Math.abs(x)) * smooth(0.093, 0.108, z) * smooth(1.605, 1.625, y) * smooth(1.7, 1.67, y); x *= 1 - d.nose * nose; z -= d.noseZ * nose;
  const dx = x - 0.031 * s, dy = y - 1.671, k = smooth(0.03, 0.008, Math.hypot(dx, dy * 1.3)) * smooth(0.03, 0.06, z); x += dx * k * d.eye[0]; y += dy * k * d.eye[1] + dx * s * k * d.eye[2];
  if (d.sag) { const g = smooth(0.02, 0.006, Math.hypot(Math.abs(x) - 0.042, y - 1.612)) * front3(z); y -= 0.004 * g; z += 0.003 * g; }
  return [x, y, z];
}, front3 = (z) => smooth(0.02, 0.05, z);

// ---- Tóc
const strands = L.islands(take(wizard, 'Hair')), isBeard = (b) => b.mid[2] > 0.02 && b.mid[1] + EY < 1.655;
const scalpHair = strands.filter((s) => !isBeard(L.bounds(s))), back = strands.filter((s) => { const b = L.bounds(s); return b.mid[2] < -0.02 && b.max[1] - b.min[1] > 0.16; });
const lower = (c) => c.map(([x, y, z]) => [x, y - EY, z]), bundle = (c, n, high) => P.bundle(back, lower(c), n, high);
const onHead = (list) => { const h = L.joinParts(list); if (!list[0].own) h.nor = P.headNormals(L.mapPos(L.clonePart(h), up)); return stick(h, 'Head'); };
const slick = (head) => { const moved = L.mapPos(L.clonePart(head), up); return P.slick(scalpHair.map((s) => L.mapPos(L.clonePart(s), up)), moved).map((s) => L.mapPos(s, ([x, y, z]) => [x, y - EY, z])); };
const grayHair = async (r, name, size = 512) => { const m = await bring(r, 'Hair', 1024, 'Hair'), img = matOf(r, 'Hair').getBaseColorTexture().getImage(), { channels: ch } = await L.sharp(img).stats(), mean = (ch[0].mean + ch[1].mean + ch[2].mean) / 3; return m.setBaseColorTexture(texture(name, await (await L.recolor(img, (c) => Array(3).fill(95 + 60 * Math.min(2.6, (lum(c) * 255) / mean)))).webp({ quality: 84, alphaQuality: 88 }).toBuffer())).setDoubleSided(true).setAlphaCutoff(0.35); };

/** Búi tóc của "Average Woman": tách theo vị trí rồi đặt vào `at`, phóng `s` (ngang, cao, sâu). */
const bunOf = async (at, s, color, tilt = 0) => {
  const r = await open('woman-average'), m = r.listMaterials().find((x) => x.getName() === 'Hair_Auburn'), h = L.readPart(r.listMeshes().flatMap((x) => x.listPrimitives()).find((x) => x.getMaterial() === m)), isl = L.islands(h).filter((x) => { const b = L.bounds(x); return b.mid[2] < -0.085 && b.min[2] < -0.105; });
  const p = L.joinParts(isl), b = L.bounds(p), [c, n] = [Math.cos(tilt), Math.sin(tilt)]; p.col = null; p.m0 = null;
  L.mapPos(p, ([x, y, z]) => { const Y = (y - b.mid[1]) * s[1], Z = (z - b.mid[2]) * s[2]; return [at[0] + (x - b.mid[0]) * s[0], at[1] - EY + Y * c - Z * n, at[2] + Y * n + Z * c]; }); p.nor = L.weldedNormals(p);
  const t = await bring(r, 'Hair_Auburn', 256, 'Hair'), img = matOf(r, 'Hair_Auburn').getBaseColorTexture().getImage(); t.setBaseColorTexture(texture('Bun_c', await (await L.recolor(img, (q) => Array(3).fill(40 + 190 * lum(q)))).webp({ quality: 88 }).toBuffer())).setBaseColorFactor([...color, 1]); console.log('búi', isl.length, p.idx.length / 3, b.min.map((v) => v.toFixed(3)).join(), b.max.map((v) => v.toFixed(3)).join()); return ['Hair_Bun', stick(p, 'Head'), t, 0.6];
};
/** Chân tóc theo `hair.mjs`. */
const hairCap = async (head, color) => { const [p, m] = await scalp(doc, head, EY, FEMALE, color); return ['Hair_Cap', stick(p, 'Head'), m, 0.5]; };
/** Hạ các lọn từ hệ đầu nam về bộ xương này. */
const seat = (list) => list.map((s) => L.mapPos(s, ([x, y, z]) => [x, y - EY, z]));
const hairdresser = (head) => salon(back[0], L.mapPos(L.clonePart(head), up), FEMALE);
const items = [];
const skinItems = (f, armFrom, headKeep = 1.44) => { items.push(['Head', L.filterPart(f.head, (m) => m[1] + EY > headKeep), f.skin, 0.55], ['Eyes', f.eyes, f.eyeMat, 0.5], ['Mouth', f.mouth, f.mouthMat, 0.35]); if (armFrom) items.push(['Hands', L.filterPart(L.joinParts(f.arms), (m) => Math.abs(m[0]) > armFrom), f.skin, 0.55]); };
const GOLD = [190, 146, 72];
const side = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.hypot(dx, dy); };
/** Cổ áo bắt chéo: trả về màu nếu điểm nằm ở cổ, ngược lại null. */
const collar = (p, { top, waist, w, trim, body, inner }) => {
  const [x, y, z] = p; if (y < waist || z < -0.02) return null;
  const edge = (d) => (d < 0.0055 || d > w - 0.0055 ? trim : body), outer = side([0.128, top], [-0.15, waist], p), under = side([-0.128, top], [0.15, waist], p);
  if (outer > 0 && outer < w) return edge(outer);
  if (outer < w) return null;
  if (-under >= w) return inner.map((c) => c * (Math.abs(outer - w - 0.02) < 0.0016 || Math.abs(-under - w - 0.02) < 0.0016 ? 0.72 : 1));
  return -under > 0 ? edge(-under) : null;
};
const drape = P.draper(joints), armY = REST[joints.indexOf('LeftArm')][1], armZ = -0.03;

// ---- Ghi hai mức chi tiết, chung một bộ xương
const write = async (TITLE, OUT, small) => {
const scene = root.listScenes()[0], tris = [0, 0];
for (const n of root.listNodes()) if (n.getMesh()) n.dispose(); for (const a of root.listAnimations()) a.dispose();
const jaws = new Set(['Beard']);
for (const [name, part, material, ratio] of items) for (const lod of [0, 1]) {
  if (lod && small.test(name)) continue;
  const hair = Array.isArray(part), src = hair ? onHead(lod ? part.filter((_, i) => i % (part[0].own ? 2 : 3) === 0) : part) : part; if (hair && jaws.has(name)) src.nor = L.weldedNormals(src);
  // `low`: mảnh dựng theo lưới có sẵn bản thưa, không giảm tự động để mép không bị rách.
  const p = lod && src.low ? src.low : src.low ? src : L.simplifyPart(src, lod ? (hair ? 0.6 : ratio * 0.28) : ratio, lod ? 0.06 : 0.012); tris[lod] += p.idx.length / 3; if (lod) p.m0 = null; p.col = null;
  const mesh = doc.createMesh(name).addPrimitive(L.writePrim(doc, buf, p, material)); if (p.m0) mesh.setWeights(L.morphNames(p).map(() => 0)).setExtras({ targetNames: L.morphNames(p) });
  scene.addChild(doc.createNode(lod ? `${name}_LOD1` : name).setMesh(mesh).setSkin(skinDef));
}
scene.setName(ID); root.getAsset().copyright = `${TITLE} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.map(Math.round).join(' / '), Math.round(statSync(OUT).size / 1024) + ' KB');
};
return { lum, restOf, open, doc, root, buf, skinDef, wizard, man, woman, joints, headJ, K, REST, wizardRest, refit, node, take, robe0, cape0, matOf, texture, bring, plain, brocade, orig, pattern, cloth, clip, renew, wrap, pixels, soft, noise, hide, sash, stick, EY, up, line, face, carve, front3, strands, scalpHair, back, lower, bundle, onHead, slick, grayHair, bunOf, hairCap, seat, hairdresser, items, skinItems, GOLD, side, collar, drape, armY, armZ, write };
}
