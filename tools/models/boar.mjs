// Bốn loài lợn rừng từ "Wild Boar" của vinish.dev (CC BY 4.0), lông sườn lấy từ "Black Wolf": gù vai, bờm cứng dựng, nanh cong lớn;
// thêm clip Charge cào đất. Dùng: node tools/models/boar.mjs <thư mục file gốc> <da_tru|hong_tru|kim_tru|co_tru>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const ID = process.argv[3] ?? 'da_tru', OUT = `client/public/models/${ID}.glb`, SRC = process.argv[2];
/** Màu: lưng, sống lưng, bụng, mặt, mõm, chân, đất bám; `tusk` là [độ dài, cong lên]; `root` kéo dáng cả con. */
const KINDS = {
  da_tru: { back: [0.15, 0.082, 0.042], ridge: [0.05, 0.027, 0.016], belly: [0.18, 0.11, 0.065], face: [0.19, 0.13, 0.085], snout: [0.13, 0.075, 0.06], leg: [0.055, 0.035, 0.024], dust: [0.17, 0.115, 0.07], crest: [[0.022, 0.013, 0.01], [0.13, 0.066, 0.032]], crestSize: 1.35, shag: [[0.055, 0.03, 0.017], [0.14, 0.075, 0.038], [0.2, 0.12, 0.065]], shagSize: 1, horn: [0.86, 0.77, 0.58], tusk: [2.3, 1.1], eye: [1, 0.34, 0.1] },
  // Thân thấp dài, đỏ cát, lưng đóng mảng cát kết
  hong_tru: { back: [0.3, 0.085, 0.036], ridge: [0.15, 0.036, 0.02], belly: [0.36, 0.17, 0.085], face: [0.33, 0.13, 0.066], snout: [0.2, 0.075, 0.055], leg: [0.11, 0.032, 0.02], dust: [0.42, 0.21, 0.1], crest: [[0.06, 0.014, 0.01], [0.3, 0.085, 0.03]], crestSize: 0.85, shag: [[0.15, 0.04, 0.02], [0.33, 0.1, 0.042], [0.46, 0.2, 0.09]], shagSize: 0.7, horn: [0.8, 0.62, 0.42], tusk: [1.9, 2.6], eye: [1, 0.55, 0.1], root: [1.06, 0.88, 1.12] },
  // Bờm vàng dài phủ hai vai, nanh ánh kim, ấn vàng trên trán
  kim_tru: { back: [0.09, 0.05, 0.028], ridge: [0.04, 0.022, 0.014], belly: [0.13, 0.08, 0.045], face: [0.11, 0.066, 0.038], snout: [0.09, 0.05, 0.04], leg: [0.035, 0.022, 0.016], dust: [0.2, 0.13, 0.05], crest: [[0.2, 0.09, 0.012], [0.85, 0.52, 0.1]], crestSize: 1.7, shag: [[0.05, 0.028, 0.015], [0.13, 0.074, 0.034], [0.42, 0.24, 0.05]], shagSize: 1, horn: [0.95, 0.68, 0.24], metal: 0.7, tusk: [2.5, 1.2], eye: [1, 0.78, 0.2], mane: [[0.17, 0.075, 0.012], [0.66, 0.38, 0.06], [0.95, 0.68, 0.2]] },
  // Lưng phủ vỏ cây nứt và rêu, bờm lẫn lá, nanh như gỗ già
  co_tru: { back: [0.095, 0.082, 0.042], ridge: [0.04, 0.036, 0.02], belly: [0.13, 0.12, 0.062], face: [0.12, 0.1, 0.058], snout: [0.085, 0.066, 0.046], leg: [0.05, 0.036, 0.022], dust: [0.085, 0.088, 0.036], crest: [[0.03, 0.03, 0.012], [0.12, 0.2, 0.045]], crestSize: 1.3, shag: [[0.025, 0.045, 0.014], [0.08, 0.16, 0.035], [0.17, 0.27, 0.06]], shagSize: 1.05, horn: [0.33, 0.2, 0.1], tusk: [2.7, 0.9], eye: [0.5, 1, 0.3], root: [1.14, 1.05, 1.02] },
};
const K = KINDS[ID]; if (!K) throw new Error('Không có loài ' + ID);
const doc = await L.io.read(`${SRC}/wild-boar.glb`), root = doc.getRoot(), buf = root.listBuffers()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const node = root.listNodes().find((n) => n.getMesh()), prims = new Map(node.getMesh().listPrimitives().map((p) => [p.getMaterial().getName(), p]));
const part = (n) => L.readPart(prims.get(n)), mat = (n) => prims.get(n).getMaterial();

// ---- Khối thân: vai u cao, mông thấp, bụng sệ
const hump = ([x, y, z]) => { const s = Math.exp(-(((z - 0.17) / 0.2) ** 2)) * smooth(0.55, 0.85, y), b = Math.exp(-(((z + 0.02) / 0.2) ** 2)) * smooth(0.5, 0.36, y) * (y > 0.27 ? 1 : 0) * smooth(0.13, 0.07, Math.abs(x)); return [x * (1 + 0.14 * Math.exp(-(((z - 0.2) / 0.18) ** 2)) * smooth(0.45, 0.6, y)), y + 0.075 * s - 0.03 * b, z]; };
const coat = L.islands(part('Coat')).sort((a, b) => b.idx.length - a.idx.length), body = L.mapPos(coat[0], hump), rest = coat.slice(1).map((t) => L.mapPos(t, hump));
for (const t of rest) { const d = P.detail(t); t.col = Float32Array.from(t.pos, (_, i) => { const v = Math.floor(i / 3); return t === rest[0] ? L.mix(1, d[v], smooth(0.5, 0.6, t.pos[v * 3 + 2])) : 1; }); } // giữ nếp da, đường miệng của bản gốc
// File gốc hỏng tọa độ ảnh ở mõm (NaN, vẽ ra đen kịt): trải lại theo mặt trước
for (const t of coat) for (let i = 0; i < t.uv.length; i += 2) if (!(Number.isFinite(t.uv[i]) && Number.isFinite(t.uv[i + 1]))) { const k = (i / 2) * 3; t.uv[i] = 0.5 + t.pos[k] * 3; t.uv[i + 1] = 0.5 + (t.pos[k + 1] - 0.35 + t.pos[k + 2]) * 1.5; }
const noise = (x, y, z) => Math.sin(x * 31 + z * 17) * 0.4 + Math.sin(y * 23 - z * 29 + 1.7) * 0.35 + Math.sin((x + y) * 53 + z * 41) * 0.25;
const tone = ([x, y, z], tip, id) => {
  const n = noise(x, y, z); let c = mix3(K.back, K.ridge, smooth(0.62, 0.86, y)); // sống lưng sẫm
  c = mix3(c, K.belly, smooth(0.5, 0.36, y) * (z > -0.45 && z < 0.4 ? 0.6 : 0)); c = mix3(c, K.face, smooth(0.55, 0.72, z) * 0.7);
  c = mix3(c, K.snout, smooth(0.7, 0.8, z) * 0.8);
  if (z < 0.45) c = mix3(mix3(c, K.leg, smooth(0.36, 0.2, y)), K.dust, smooth(0.27 + n * 0.05, 0.17 + n * 0.05, y) * 0.8); // đất bám ở chân
  return c.map((v) => clamp(v * (hash(id) * 0.35 + 0.82) * (0.7 + tip * 0.9) * (1 + n * 0.16) * 0.95));
};
const color = (p, id, e, keep) => { const d = keep && p.col; p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; p.col.set(tone(q, e ? Math.hypot(...q.map((v, k) => v - e.root[k])) / e.len : 0.35, id).map((v) => v * (d ? d[i] : 1)), i); } return p; };

// ---- Bờm cứng và lông sườn
const hair = L.islands(part('Hair')).map((t) => L.mapPos(t, hump)).map((t, i) => { const { mid } = L.bounds(t), back = mid[2] > -0.42; const s = F.stretch(t, (back ? K.crestSize : 1.15) * (0.8 + hash(i) * 0.5)); return F.faceOut(s, ([x]) => [x * 6, 0.5, back ? 0.1 : -0.3]); });
const hairs = hair.map((t, i) => { const e = F.ends(t); t = color(t, i + 1, e); for (let k = 0; k < t.col.length; k += 3) { const f = Math.hypot(...[0, 1, 2].map((j) => t.pos[k + j] - e.root[j])) / e.len, c = mix3(...K.crest, smooth(0.5, 1, f)); t.col.set(c.map((v) => v * (0.75 + hash(i) * 0.5)), k); } return t; });
const tufts = await F.wolfTufts(SRC), paint = F.twoTone(...K.shag, 0.25);
const hard = ID === 'hong_tru' || ID === 'co_tru', gild = K.mane && F.twoTone(...K.mane, 0.3);
const shag = F.scatter(body, joints, tufts, ([x, y, z], n, bone) => {
  if (z > 0.5 || y < 0.33 || !/Hips|Spine|Chest|Neck|Upper/.test(bone)) return null;
  if (K.mane && z > 0.02 && z < 0.5 && y > 0.52) return { gap: 0.03, size: 0.27, width: 0.75, dir: [Math.sign(x) * 0.25, -0.9, -0.45], sag: 0.12, lift: 0.3, paint: gild };
  if (hard && y > 0.7 && z < 0.34) return null;
  const low = y < 0.5, neck = z > 0.24;
  return { gap: neck ? 0.036 : 0.045, size: (neck ? 0.13 : low ? 0.12 : 0.1) * K.shagSize, width: 0.8, dir: [0, low ? -0.9 : -0.55, -0.8], sag: 0.05, lift: 0.22, paint };
});

// ---- Mảng cứng trên lưng và ấn trán
const extras = [], vivid = (n, c, e, rough = 0.9, metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setEmissiveFactor(e).setRoughnessFactor(rough).setMetallicFactor(metal);
if (hard) {
  const wood = ID === 'co_tru', m = wood ? [1.5, 1, 0.62] : [1, 1, 0.9], zone = ([x, y, z]) => Math.min(y - (wood ? 0.64 : 0.7) - 0.03 * noise(x, 0, z), 0.4 - z, z + 0.5), near = P.cells(P.seedsOn(body, wood ? 0.085 : 0.075, (p) => zone(p) > -0.04, m), m);
  const f = (p) => Math.min(near(p) - (wood ? 0.0045 : 0.0055), zone(p) * 0.5), grain = ([x, y, z]) => 0.5 + 0.5 * Math.sin(wood ? x * 190 + y * 120 + Math.sin(z * 24) * 2.2 : y * 170 + Math.sin(x * 40 + z * 22) * 1.5);
  const face = wood ? [[0.05, 0.03, 0.016], [0.2, 0.125, 0.065], [0.09, 0.16, 0.04]] : [[0.16, 0.05, 0.022], [0.44, 0.19, 0.08], [0.6, 0.33, 0.15]];
  const crust = P.plate(body, f, { lift: 0.008, dome: wood ? 0.022 : 0.026, soft: 0.018, paint: (p, t) => mix3(mix3(face[0], face[1], t * (0.55 + 0.45 * grain(p))), face[2], wood ? smooth(0.1, 0.6, noise(p[0] * 0.5, p[1] * 0.5, p[2] * 0.6)) * 0.8 : smooth(0.6, 1, grain(p)) * 0.5) });
  extras.push(['Crust', crust, vivid('Crust', [1, 1, 1], [0, 0, 0], 0.95)]);
}
if (ID === 'co_tru') {
  const leaf = F.twoTone([0.05, 0.12, 0.02], [0.2, 0.42, 0.07], [0.62, 0.42, 0.07], 0.25);
  extras.push(['Leaf', L.joinParts(F.scatter(body, joints, tufts, ([x, y, z], n) => (Math.abs(x) < 0.07 && n[1] > 0.5 && z > -0.3 && z < 0.5 ? { gap: 0.05, size: 0.15, width: 2.6, dir: [Math.sign(x) * 0.8, 0.8, -0.5], sag: 0.3, jitter: 1.1, paint: leaf } : null))), null]);
}
if (ID === 'kim_tru') {
  const r2 = ([x, y]) => Math.hypot(x, (y - 0.6) * 0.8), up = ([, y, z]) => (z < 0.55 || y < 0.545 ? -1 : 1), seal = (p) => (up(p) < 0 ? -1 : Math.max(0.0055 - Math.abs(r2(p) - 0.031), 0.017 - Math.abs(p[0]) * 1.5 - Math.abs(p[1] - 0.6) * 0.8));
  extras.push(['Seal', P.plate(rest[0], seal, { lift: 0.0035, dome: 0.002, soft: 0.004 }), vivid('Seal', [1, 0.72, 0.24], [0.75, 0.42, 0.06], 0.35, 0.5)]);
}

// ---- Lỗ mũi: hai mảnh cắt từ chính mặt đĩa mũi
const disc = [9, -9]; for (let i = 0; i < rest[0].pos.length; i += 3) if (rest[0].pos[i + 2] > 0.77) { disc[0] = Math.min(disc[0], rest[0].pos[i + 1]); disc[1] = Math.max(disc[1], rest[0].pos[i + 1]); }
const nose = L.inflate(L.clipPart(rest[0], ([x, y, z]) => (z < 0.76 ? -1 : 1 - Math.hypot((Math.abs(x) - 0.02) / 0.0105, (y - (disc[0] + disc[1]) / 2) / 0.015))), 0.0015);
const nostril = doc.createMaterial('Nostril').setBaseColorFactor([0.012, 0.007, 0.006, 1]).setRoughnessFactor(0.5).setMetallicFactor(0);
console.log('đĩa mũi', disc.map((v) => v.toFixed(3)).join('..'), nose.idx.length / 3);

// ---- Nanh, móng, mắt
const horn = L.islands(part('Horn')).map((t) => { const e = F.ends(t), big = t.idx.length / 3 > 100, s = big ? K.tusk[0] : 1.7; return L.mapPos(t, (q) => { const v = q.map((c, k) => (c - e.root[k]) * s), f = Math.hypot(...v); return [e.root[0] + v[0] * 1.15 + Math.sign(e.root[0]) * f * 0.12, e.root[1] + v[1] + f * f * K.tusk[1], e.root[2] + v[2] * 0.9]; }); });
mat('Horn').setBaseColorFactor([...K.horn, 1]).setRoughnessFactor(0.3).setMetallicFactor(K.metal ?? 0);
await F.iris(mat('Eye_Brown'), K.eye, 0.7);
mat('Coat').setRoughnessFactor(0.8); mat('Hair').setRoughnessFactor(0.7).setDoubleSided(true);
const plain = doc.createMaterial('Mane').setRoughnessFactor(0.75).setMetallicFactor(0).setDoubleSided(true);
const more = (r, e) => extras.filter(([, p]) => p.idx.length).map(([n, p, m]) => [n, L.simplifyPart(p, r, e), m ?? plain, !!p.col]);
const skinPart = (r, legs, e) => L.joinParts([L.simplifyPart(body, r, e), ...rest.map((t) => L.simplifyPart(t, t === rest[0] ? r * 1.3 : legs, e))].map((p, i) => color(p, 0, null, i > 0)));
const small = [['Eye_Brown', 0.25], ['Lash', 0.6], ['Hoof_Dark', 0.3], ['Sole', 0.4]];
const lods = [
  [['Coat', skinPart(0.32, 0.25, 0.006), mat('Coat'), true], ['Hair', L.joinParts(hairs.map((t) => L.simplifyPart(t, 0.22, 0.3))), mat('Hair'), true], ['Mane', L.joinParts(shag), plain, true], ['Horn', L.joinParts(horn), mat('Horn')], ['Nostril', nose, nostril], ...small.map(([n, r]) => [n, L.simplifyPart(part(n), r), mat(n)]), ...more(0.6, 0.02)],
  [['Coat', skinPart(0.12, 0.1, 0.03), mat('Coat'), true], ['Hair', L.joinParts(hairs.filter((_, i) => i % 2).map((t) => L.simplifyPart(t, 0.08, 0.6))), mat('Hair'), true], ['Mane', L.joinParts(shag.filter((_, i) => i % 5 < 3).map((t) => L.simplifyPart(t, 0.4, 0.6))), plain, true], ['Horn', L.joinParts(horn.map((t) => L.simplifyPart(t, 0.4, 0.05))), mat('Horn')], ['Eye_Brown', L.simplifyPart(part('Eye_Brown'), 0.08, 0.2), mat('Eye_Brown')], ['Hoof_Dark', L.simplifyPart(part('Hoof_Dark'), 0.1, 0.2), mat('Hoof_Dark')], ...more(0.25, 0.1)],
];
const parent = node.getParentNode() ?? root.listScenes()[0]; node.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);

// ---- Động tác: húc ngược lên ở giữa clip; tụ lực là hạ đầu, cào móng trước hai lần
F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Death: 'Death' }, { hit: 0.95 });
P.pawing(doc, buf, bones, joints);
if (K.root) bones.get('Root').setScale(K.root);
for (const [n, s] of Object.entries({ Head: 1.14, Ear_L: 1.15, Ear_R: 1.15 })) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = '"Wild Boar" and "Black Wolf" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
