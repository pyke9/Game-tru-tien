// Thú cưỡi và linh thú từ model của vinish.dev (CC BY 4.0):
//  van_ma "Arabian Horse": ngựa trắng ngà, bờm đuôi như mây, yên gấm.   ngoc_loc: đầu, cổ, sừng "Red Deer Stag" ghép thân "Arabian Horse" thu thon.
//  tu_lan "Friesian Horse": kỳ lân tím, sừng, bờm và râu của "Eastern Dragon", vảy cắt từ mặt thân.
//  tuyet_tho "Wild Rabbit": thỏ trắng hồng, trăng khuyết trên trán.   linh_ho "Red Fox": cáo ba đuôi.   thanh_dieu "Macaw": chim xanh ngọc, mào và đuôi dài.
// Dùng: node tools/models/beasts.mjs <thư mục file gốc> <tên thú>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
import { farPart } from './paint.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`;
const [FILE, TITLE] = { van_ma: ['arabian-horse', '"Arabian Horse"'], ngoc_loc: ['arabian-horse', '"Red Deer Stag" and "Arabian Horse"'], tuyet_tho: ['wild-rabbit', '"Wild Rabbit"'], linh_ho: ['red-fox', '"Red Fox"'], thanh_dieu: ['macaw', '"Macaw"'], tu_lan: ['friesian-horse', '"Friesian Horse", "Eastern Dragon"'] }[ID] ?? []; if (!FILE) throw new Error('Không có loài ' + ID);
const doc = await L.io.read(`${SRC}/${FILE}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName()), bones = new Map(skin.listJoints().map((j) => [j.getName(), j]));
const nodes = root.listNodes().filter((n) => n.getMesh()), all = nodes.flatMap((n) => n.getMesh().listPrimitives());
const part = (n) => { const l = all.filter((p) => p.getMaterial().getName() === n).map(L.readPart); return l.length > 1 ? L.joinParts(l) : l[0]; }, mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const noise = (x, y, z) => Math.sin(x * 11 + z * 8) * 0.4 + Math.sin(y * 9 - z * 10 + 1.7) * 0.35 + Math.sin((x + y) * 21 + z * 15) * 0.25;
const each = (p, f) => { if (!p.col) p.col = new Float32Array(p.pos.length).fill(1); for (let i = 0; i < p.pos.length; i += 3) p.col.set(f([p.pos[i], p.pos[i + 1], p.pos[i + 2]], [p.col[i], p.col[i + 1], p.col[i + 2]], i / 3).map((v) => clamp(v)), i); return p; };
const lum = (c) => (c[0] + c[1] + c[2]) / 3, tint = (c, k) => c.map((v) => v * k), big = (a, b) => b.idx.length - a.idx.length;
const plain = (n, c, rough = 0.6, e = [0, 0, 0], metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(e);
const bare = (p, up = 0) => { const q = up ? L.inflate(p, up) : p; q.uv = null; q.col = null; return q; };
const rigid = (p, bone) => { const n = p.pos.length / 3, j = joints.indexOf(bone); p.joints = new Float32Array(n * 4); p.weights = new Float32Array(n * 4); for (let i = 0; i < n; i++) { p.joints[i * 4] = j; p.weights[i * 4] = 1; } return p; };
/** Bám xương theo đỉnh gần nhất của `ref`. */
const follow = (p, ref) => { const n = p.pos.length / 3; p.joints = new Float32Array(n * 4); p.weights = new Float32Array(n * 4); for (let i = 0; i < n; i++) { let b = 0, m = 9; for (let k = 0; k < ref.pos.length; k += 3) { const d = (ref.pos[k] - p.pos[i * 3]) ** 2 + (ref.pos[k + 1] - p.pos[i * 3 + 1]) ** 2 + (ref.pos[k + 2] - p.pos[i * 3 + 2]) ** 2; if (d < m) { m = d; b = k / 3; } } p.joints.set(ref.joints.subarray(b * 4, b * 4 + 4), i * 4); p.weights.set(ref.weights.subarray(b * 4, b * 4 + 4), i * 4); } return p; };
/** Tô một lọn lông theo độ gần ngọn. */
const lock = (t, f) => { const e = F.ends(t); return each(t, (q, c) => f(Math.hypot(...q.map((v, k) => v - e.root[k])) / e.len, q, c)); };
const neutral = async (m) => { const t = m.getBaseColorTexture(), { channels: ch } = await L.sharp(t.getImage()).stats(), mean = ((ch[0].mean + ch[1].mean + ch[2].mean) / 3 / 255) * 1.12; t.setImage(await (await L.recolor(t.getImage(), (c) => { const l = clamp(lum(c) / 255 / mean); return [l * 252, l * 252, l * 252]; })).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'); };
/** Chăn gấm: nền thêu mắt lưới, viền sáng ở mép. */
const brocade = (dark, light, edge) => (q, f) => { const g = Math.abs(Math.sin(q[2] * 38) * Math.sin(q[1] * 38 + q[0] * 20)); return f < 0.5 ? edge : mix3(dark, light, g > 0.72 ? 1 : 0.15 * g); };
let list, clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run' };

/** Thân ngựa: mảnh thân, đầu, bốn chân, hai tai. */
const horse = () => { const isl = L.islands(part('Coat')).sort(big); return { body: isl[0], head: isl[1], legs: isl.slice(2, 6), ears: isl.slice(6) }; };
/** Yên: chăn phủ hai bên sườn, đệm yên cong lên ở hai đầu. */
const saddle = (body, cloth, seat) => {
  const fine = P.refine(L.clipPart(body, ([, y, z]) => Math.min(y - 0.9, 0.5 - Math.abs(z)))), Z = -0.04;
  const f1 = ([x, y, z]) => Math.min(0.31 - Math.abs(z - Z), y - 1.06 - 0.025 * Math.abs(Math.sin(z * 20))), f2 = ([x, y, z]) => Math.min(0.2 - Math.abs(z - Z), y - 1.27);
  const rug = P.plate(fine, f1, { lift: 0.012, dome: 0.012, soft: 0.05, paint: cloth }), pad = P.plate(fine, f2, { lift: 0.028, dome: 0.03, soft: 0.06, paint: seat }); L.mapPos(pad, ([x, y, z]) => [x, y + 0.11 * smooth(0.1, 0.2, Math.abs(z - Z)) * smooth(1.32, 1.46, y), z]); pad.nor = L.weldedNormals(pad); return [rug, pad];
};

if (ID === 'van_ma') {
  const { body, head, legs, ears } = horse(), rest = L.joinParts([head, ...legs, ...ears]);
  const coat = (q, c) => { const n = 0.5 + 0.5 * noise(...q), low = smooth(0.75, 0.2, q[1]); return tint(mix3(mix3([0.8, 0.76, 0.68], [0.62, 0.68, 0.78], n * 0.55 * smooth(0.9, 1.4, q[1])), [0.36, 0.5, 0.74], low * 0.75), clamp(lum(c) / 0.47, 0.55, 1.12)); };
  const [rug, pad] = saddle(body, brocade([0.02, 0.06, 0.22], [0.2, 0.42, 0.72], [0.72, 0.75, 0.8]), (q, f) => (f < 0.35 ? [0.7, 0.72, 0.76] : [0.2, 0.07, 0.035]));
  each(body, coat); each(rest, coat);
  const hair = L.islands(part('Hair')), cloud = (id) => (t) => tint(mix3([0.34, 0.45, 0.66], hash(id) > 0.6 ? [0.95, 0.97, 1] : [0.72, 0.82, 0.96], smooth(0.05, 0.8, t)), 0.85 + 0.25 * hash(id + 3));
  const mane = hair.map((t, i) => { const tail = L.bounds(t).mid[2] < -0.5, s = tail ? F.stretch(t, 1.12 + hash(i) * 0.15, 0, 0.22) : F.stretch(t, 1.35 + hash(i) * 0.6, 0.3, 0.1); if (!tail) L.mapPos(s, ([x, y, z]) => { const k = smooth(0, 0.35, 1.9 - y) * 0.03; return [x + Math.sign(x || 1) * k, y + Math.sin(z * 30) * 0.008, z]; }); return lock(s, cloud(i)); });
  // Mây dưới cổ chân, nhân từ chính lọn bờm
  const puffs = (await F.wolfTufts(SRC)).map((t) => ({ ...t, uv: null }));
  const feet = F.scatter(L.joinParts(legs), joints, puffs, ([x, y, z], n) => (y > 0.13 && y < 0.36 ? { gap: 0.017, size: 0.11, width: 0.65, dir: [n[0] * 0.25, -1, n[2] * 0.2 - 0.25], sag: -0.15, jitter: 0.2, lift: 0.3, paint: (t, id) => mix3([0.4, 0.55, 0.82], [0.92, 0.96, 1], t) } : null));
  const band = (p, f, up) => bare(L.clipPart(P.refine(p), f), up), straps = L.joinParts([band(body, ([x, y, z]) => (z > 0.2 ? 0.02 - Math.abs(y - 1.24 + (z - 0.3) * 0.35) : -1), 0.012), band(head, ([, y, z]) => 0.012 - Math.abs(z - 1.22 + (y - 1.62) * 0.35), 0.008), band(head, ([, y, z]) => 0.012 - Math.abs(z - 1.07 + (y - 1.8) * 0.9), 0.008)]);
  await neutral(mat('Coat')); await neutral(mat('Hair')); mat('Coat').setRoughnessFactor(0.6); mat('Hair').setDoubleSided(true);
  mat('Hoof').setBaseColorFactor([0.42, 0.5, 0.62, 1]); await F.iris(mat('Eye_Brown'), [0.35, 0.6, 1]);
  list = [['Coat', L.joinParts([body, rest]), mat('Coat'), 0.2, 0.05, true], ['Hair', L.joinParts(mane), mat('Hair'), 0.3, 0.07, true], ['Puff', L.joinParts(feet), plain('Puff', [1, 1, 1], 0.8).setDoubleSided(true), 0.6, 0.2, true], ['Rug', rug, plain('Rug', [1, 1, 1], 0.6), 0.35, 0.08, true], ['Pad', pad, plain('Pad', [1, 1, 1], 0.45), 0.4, 0.12, true], ['Strap', straps, plain('Strap', [0.62, 0.65, 0.72], 0.35, [0, 0, 0], 0.6), 0.2, 0.06], ['Hoof', part('Hoof'), mat('Hoof'), 0.25, 0.08], ['Eye_Brown', part('Eye_Brown'), mat('Eye_Brown'), 0.3, 0.1]];
  clips = { Idle: 'Idle', Walk: 'Walk', Gallop: 'Run' };
}

if (ID === 'ngoc_loc') {
  const { body, head, legs } = horse(), whole = L.joinParts([body, head]), deer = (await L.io.read(`${SRC}/red-deer-stag.glb`)).getRoot(), K = 1.24;
  const take = (node, ...names) => L.joinParts(deer.listNodes().filter((n) => n.getName() === node).flatMap((n) => n.getMesh().listPrimitives().filter((p) => names.includes(p.getMaterial().getName())).map((p) => { const t = L.readPart(p), m = n.getWorldMatrix(); L.mapPos(t, ([x, y, z]) => [0, 1, 2].map((k) => (m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]) * K + (k === 2 ? 0.03 : 0))); return { ...t, m0: null }; })));
  const jade = (q, k = 1) => { const n = 0.5 + 0.5 * noise(...q), up = smooth(0.95, 1.45, q[1]); return tint(mix3(mix3([0.42, 0.7, 0.6], [0.03, 0.27, 0.25], up), [0.05, 0.4, 0.35], n * 0.4), k); };
  // Cổ và đầu hươu bám theo xương cổ ngựa; thân ngựa thu thon, bỏ cổ và đuôi
  const neck = follow(take('Red_Deer_Stag', 'Fur_RedDark'), whole), face = rigid(take('Head', 'Fur_Red', 'Fur_RedLight', 'Fur_RedDark', 'Inner_Ear'), 'Head'), nose = rigid(bare(take('Head', 'Nose')), 'Head'), eye = rigid(bare(take('Head', 'Eye')), 'Head'), antler = rigid(bare(take('Head', 'Antler')), 'Head');
  L.mapPos(antler, ([x, y, z]) => { const d = Math.max(0, y - 2.05); return [x * (1 + d * 0.28), y + d * 0.12, z - d * d * 0.18]; }); antler.nor = L.weldedNormals(antler);
  const slim = ([x, y, z]) => { const belly = smooth(1.25, 0.8, y) * smooth(-0.55, -0.1, z) * smooth(0.5, 0.2, z); return [x * (y > 0.7 ? 0.8 : 1), y + belly * 0.09, z]; }, trunk = L.mapPos(L.clipPart(body, ([, y, z]) => 0.03 - (z - 0.62) * 0.8 - (y - 1.38) * 0.75), slim);
  for (const l of legs) { const s = Math.sign(L.bounds(l).mid[0]); L.mapPos(l, ([x, y, z]) => { const k = 0.8 + 0.2 * smooth(0.55, 0.68, y), c = s * 0.15, cz = z > 0 ? 0.36 : -0.62 + 0.05 * smooth(0.3, 0.6, y); return [(c + (x - c) * k) * (y > 0.6 ? 1 - 0.2 * smooth(0.6, 0.7, y) : 1), y, cz + (z - cz) * k]; }); l.nor = L.weldedNormals(l); }
  trunk.nor = L.weldedNormals(trunk);
  const [rug, pad] = saddle(trunk, brocade([0.3, 0.05, 0.08], [0.75, 0.5, 0.2], [0.75, 0.6, 0.28]), (q, f) => (f < 0.35 ? [0.75, 0.6, 0.28] : [0.16, 0.05, 0.05]));
  const hide = L.joinParts([trunk, ...legs]); each(hide, (q, c) => tint(q[1] < 0.6 ? mix3([0.62, 0.86, 0.8], jade(q), smooth(0.25, 0.65, q[1])) : jade(q), clamp(lum(c) / 0.47, 0.6, 1.15)));
  each(face, (q) => jade(q, 1.2)); each(neck, (q) => mix3([0.02, 0.2, 0.19], [0.5, 0.78, 0.7], smooth(1.75, 1.15, q[1] - (q[2] - 0.5) * 0.4)));
  // Lông cổ dày che chỗ ghép, đuôi hươu, vòng cổ bạc, đốm sáng dọc lưng
  const wolf = (await F.wolfTufts(SRC)).map((t) => ({ ...t, uv: null })), base = L.joinParts([neck, trunk].map((t) => ({ ...t, uv: null }))), ruffPaint = (t, id) => tint(mix3([0.05, 0.27, 0.24], hash(id) > 0.7 ? [0.6, 0.86, 0.76] : [0.3, 0.64, 0.55], t), 0.9 + 0.2 * hash(id + 2));
  const ruff = F.scatter(base, joints, wolf, ([x, y, z], n) => (z > 0.3 && z < 0.86 && y > 1.02 && y < 1.72 && n[2] - n[1] * 0.2 > -0.75 ? { gap: 0.026, size: 0.15, width: 0.8, dir: [n[0] * 0.2, -1, -0.12], sag: 0.05, jitter: 0.16, lift: 0.2, paint: ruffPaint } : null));
  const tail = rigid(L.mapPos(take('Tail', 'Fur_Red', 'Fur_RedLight'), (q) => q), 'Tail1'), tb = L.bounds(tail); L.mapPos(tail, ([x, y, z]) => [(x - tb.mid[0]) * 1.3, (y - tb.mid[1]) * 1.7 + 1.34, (z - tb.max[2]) * 1.4 - 0.76]); tail.nor = L.weldedNormals(tail); each(tail, () => [0.75, 0.92, 0.85]);
  const seeds = P.seedsOn(trunk, 0.085, ([x, y, z]) => y > 1.22 && z < 0.4 && Math.abs(x) > 0.03 && Math.abs(z + 0.04) > 0.33), dots = bare(L.clipPart(P.refine(P.refine(trunk)), (q) => Math.max(-1, ...seeds.map((s, i) => 0.011 + 0.013 * hash(i) - Math.hypot(...q.map((v, k) => v - s[k]))))), 0.003);
  const ring = bare(L.clipPart(P.refine(neck), ([, y, z]) => 0.022 - Math.abs(y - 1.68 + (z - 0.75) * 0.75)), 0.035);
  await neutral(mat('Coat')); mat('Coat').setRoughnessFactor(0.6);
  const bareUv = (p) => ({ ...p, uv: null }), fur = plain('Fur', [1, 1, 1], 0.75).setDoubleSided(true);
  list = [['Coat', hide, mat('Coat'), 0.3, 0.07, true], ['Fur', bareUv(L.joinParts([bareUv(neck), bareUv(face), bareUv(tail), ...ruff])), fur, 0.75, 0.2, true], ['Antler', antler, plain('Antler', [0.3, 0.75, 0.62], 0.18, [0.03, 0.2, 0.15]), 1, 0.4], ['Dot', dots, plain('Dot', [0.4, 0.6, 0.55], 0.5, [0.45, 0.95, 0.8]), 0.3, 0.08], ['Ring', ring, plain('Ring_Silver', [0.75, 0.78, 0.84], 0.3, [0, 0, 0], 0.6), 0.8, 0.3], ['Rug', rug, plain('Rug', [1, 1, 1], 0.6), 0.35, 0.08, true], ['Pad', pad, plain('Pad', [1, 1, 1], 0.45), 0.4, 0.12, true], ['Hoof', part('Hoof'), mat('Hoof').setBaseColorFactor([0.05, 0.16, 0.15, 1]), 0.25, 0.08], ['Eye', eye, plain('Eye', [0.02, 0.05, 0.04], 0.08), 1, 0.4], ['Nose', nose, plain('Nose', [0.02, 0.05, 0.05], 0.35), 1, 0.3]];
  clips = { Idle: 'Idle', Walk: 'Walk', Gallop: 'Run' };
}

if (ID === 'tu_lan') {
  const isl = L.islands(part('Coat')).sort(big), coat = L.joinParts(isl), body = isl[0];
  const dragon = (await L.io.read(`${SRC}/eastern-dragon.glb`)).getRoot(), dp = dragon.listMeshes().flatMap((m) => m.listPrimitives()), from = (n) => L.readPart(dp.find((p) => p.getMaterial().getName() === n));
  const violet = (q) => { const n = 0.5 + 0.5 * noise(...q), up = smooth(1.0, 1.6, q[1]), foot = smooth(0.55, 0.15, q[1]); return mix3(mix3(mix3([0.13, 0.07, 0.24], [0.035, 0.014, 0.085], up), [0.085, 0.03, 0.17], n * 0.45), [0.02, 0.012, 0.05], foot * 0.8); };
  each(coat, (q, c) => tint(violet(q), clamp(0.55 + lum(c) * 1.1, 0.7, 1.25)));
  // Vảy: ô lục giác lệch nhau, cắt từ mặt vai, lưng, cổ, hông rồi phồng lên từng phiến
  const zone = ([x, y, z]) => { const spine = smooth(1.28, 1.42, y) * smooth(-0.95, -0.8, z) * smooth(0.95, 0.8, z), shoulder = smooth(0.34, 0.22, Math.hypot(y - 1.22, z - 0.42)), rump = smooth(0.36, 0.24, Math.hypot(y - 1.3, z + 0.6)), neck = smooth(0.55, 0.7, z) * smooth(1.45, 1.6, y) * smooth(2.0, 1.9, y); const chest = smooth(0.28, 0.42, z) * smooth(0.95, 1.08, y); return Math.max(spine, shoulder, rump, neck, chest); };
  const cover = L.filterPart(body, (m) => zone(m) > 0.15 && !(Math.abs(m[2] + 0.04) < 0.33 && m[1] > 1.02)), seeds = P.seedsOn(cover, 0.052, (q) => zone(q) > 0.3), near = P.cells(seeds, [1, 1, 0.8]);
  const scale = P.plate(P.refine(cover), (q) => Math.min(near(q) - 0.0022, (zone(q) - 0.35) * 0.1), { lift: 0.003, dome: 0.012, soft: 0.018, paint: (q, f) => mix3([0.03, 0.01, 0.07], mix3([0.14, 0.05, 0.3], [0.62, 0.4, 0.13], smooth(1.35, 1.6, q[1] + noise(...q) * 0.12) * 0.6), f) });
  const [rug, pad] = saddle(body, brocade([0.1, 0.02, 0.05], [0.6, 0.36, 0.12], [0.75, 0.58, 0.24]), (q, f) => (f < 0.35 ? [0.75, 0.58, 0.24] : [0.08, 0.03, 0.12]));
  // Sừng rồng: thu nhỏ, đặt lên trán, cong ra sau
  const headBone = bones.get('Head').getWorldTranslation(), horn = from('Horn_Bone'), hb = L.bounds(horn); horn.uv = null;
  L.mapPos(horn, ([x, y, z]) => [x * 0.85 + Math.sign(x) * 0.012, 2.17 + (y - hb.min[1]) * 1.25, 1.04 + (z - hb.max[2]) * 0.9]); horn.nor = L.weldedNormals(horn); rigid(horn, 'Head'); each(horn, (q) => mix3([0.16, 0.06, 0.2], [0.8, 0.52, 0.18], smooth(2.2, 2.55, q[1])));
  // Bờm, đuôi, lông chân như khói: lọn gốc kéo dài và ngả về sau, ngọn sáng tím
  const hair = L.islands(part('Hair')), smoke = (id) => (t) => tint(mix3([0.03, 0.012, 0.08], hash(id) > 0.72 ? [0.6, 0.42, 0.85] : [0.2, 0.08, 0.42], smooth(0.2, 1, t)), 0.8 + 0.4 * hash(id + 3));
  const mane = hair.map((t, i) => { const b = L.bounds(t).mid, tail = b[2] < -0.62 && b[1] > 0.4, foot = b[1] < 0.45, s = tail ? F.stretch(t, 1.1 + hash(i) * 0.15, -0.1, 0.3) : foot ? F.stretch(t, 1.1, 0, 0.1) : F.stretch(t, 1.15 + hash(i) * 0.35, -0.08, 0.32); return lock(s, smoke(i)); });
  // Lông bờm rồng mọc dọc gáy, sau khuỷu chân
  const tufts = (await F.wolfTufts(SRC)).map((t) => ({ ...t, uv: null })), flare = F.scatter({ ...coat, uv: null }, joints, tufts, ([x, y, z], n) => (Math.abs(x) < 0.075 && y > 1.55 && z > 0.45 && z < 1.02 && n[1] > 0.05 ? { gap: 0.03, size: 0.24, width: 0.7, dir: [n[0] * 0.7, 0.85, -0.7], sag: -0.12, jitter: 0.3, lift: 0.7, paint: (t, id) => smoke(id)(t) } : y > 0.52 && y < 0.72 && n[2] < -0.35 ? { gap: 0.034, size: 0.17, width: 0.6, dir: [n[0] * 0.3, 0.45, -1], sag: -0.1, jitter: 0.25, lift: 0.7, paint: (t, id) => smoke(id)(t) } : null));
  const beard = F.scatter({ ...coat, uv: null }, joints, tufts, ([x, y, z], n) => (z > 1.05 && n[1] < -0.45 && y < 1.92 && Math.abs(x) < 0.06 ? { gap: 0.02, size: 0.13, width: 0.6, dir: [n[0] * 0.2, -1, -0.35], sag: 0.05, jitter: 0.2, lift: 0.5, paint: (t, id) => smoke(id)(t) } : null));
  await neutral(mat('Coat')); await neutral(mat('Hair')); mat('Coat').setRoughnessFactor(0.45); mat('Hair').setDoubleSided(true).setEmissiveFactor([0.035, 0.012, 0.07]); mat('Hoof').setBaseColorFactor([0.62, 0.42, 0.14, 1]).setMetallicFactor(0.5); await F.iris(mat('Eye_Brown'), [1, 0.72, 0.2]);
  list = [['Coat', coat, mat('Coat'), 0.16, 0.045, true], ['Scale', scale, plain('Scale', [1, 1, 1], 0.42, [0.01, 0.003, 0.025], 0.1), 0.19, 0.035, true], ['Hair', L.joinParts(mane), mat('Hair'), 0.17, 0.045, true], ['Flare', L.joinParts([...flare, ...beard]), plain('Flare', [1, 1, 1], 0.7, [0.05, 0.02, 0.1]).setDoubleSided(true), 0.7, 0.2, true], ['Horn', horn, plain('Horn', [1, 1, 1], 0.3, [0.03, 0.01, 0.05]), 0.7, 0.25, true], ['Rug', rug, plain('Rug', [1, 1, 1], 0.6), 0.3, 0.07, true], ['Pad', pad, plain('Pad', [1, 1, 1], 0.45), 0.35, 0.1, true], ['Hoof', part('Hoof'), mat('Hoof'), 0.25, 0.08], ['Eye_Brown', part('Eye_Brown'), mat('Eye_Brown'), 0.3, 0.1]];
  clips = { Idle: 'Idle', Walk: 'Walk', Gallop: 'Run' };
}

if (ID === 'tuyet_tho') {
  const [body, head, ...ears] = L.islands(part('Fur')).sort(big); for (const e of ears) { L.mapPos(e, ([x, y, z]) => { const d = Math.max(0, y - 0.17); return [x * (1 + d * 1.5), y + d * 0.35, z - d * d * 1.6]; }); e.nor = L.weldedNormals(e); }
  const snow = (q, c) => { const n = 0.5 + 0.5 * noise(q[0] * 9, q[1] * 9, q[2] * 9), pink = clamp(smooth(0.17, 0.3, q[1]) * 0.7 + smooth(0.03, 0, q[1]) * 0.5 + 0.18 * n); return tint(mix3([0.86, 0.82, 0.83], [0.9, 0.5, 0.58], pink), clamp(0.75 + lum(c) * 0.75, 0.72, 1.1)); };
  const moon = bare(L.clipPart(P.refine(P.refine(P.refine(L.clipPart(head, ([x, y, z]) => Math.min(y - 0.128, 0.02 - Math.abs(x)))))), ([x, y, z]) => (z < 0.11 ? -1 : Math.min(0.0085 - Math.hypot(x, z - 0.1525), Math.hypot(x, z - 0.1565) - 0.0072))), 0.0012);
  for (const p of [body, head, ...ears]) each(p, snow);
  const wolf = (await F.wolfTufts(SRC)).map((t) => ({ ...t, uv: null })), whole = L.joinParts([body, head]), fluff = (t, id) => tint(mix3([0.72, 0.6, 0.63], hash(id) > 0.75 ? [1, 0.78, 0.82] : [0.97, 0.95, 0.96], t), 0.92 + 0.12 * hash(id));
  const ruff = F.scatter(whole, joints, wolf, ([x, y, z], n) => (z > 0.045 && z < 0.108 && y > 0.055 && y < 0.15 ? { gap: 0.006, size: 0.03, width: 0.2, dir: [n[0] * 0.3, -0.6, -0.4], sag: 0.05, jitter: 0.25, lift: 0.3, paint: fluff } : z < -0.115 && y > 0.12 ? { gap: 0.0045, size: 0.024, width: 0.2, dir: [n[0], 0.5, -0.9], sag: 0, jitter: 0.6, lift: 0.8, paint: fluff } : null));
  await neutral(mat('Fur')); await F.iris(mat('Eye_Dark'), [1, 0.16, 0.3]); mat('Eye_Dark').setBaseColorTexture(mat('Eye_Dark').getBaseColorTexture().setImage(await (await L.recolor(mat('Eye_Dark').getBaseColorTexture().getImage(), (c) => { const l = lum(c) / 255; return [70 + l * 230, 18 + l * 190, 36 + l * 190]; })).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp')).setEmissiveFactor([0, 0, 0]).setEmissiveTexture(null);
  list = [['Fur', L.joinParts([body, head, ...ears]), mat('Fur'), 0.26, 0.07, true], ['Ruff', L.joinParts(ruff), plain('Ruff', [1, 1, 1], 0.85).setDoubleSided(true), 0.6, 0.2, true], ['Moon', moon, plain('Moon', [0.5, 0.3, 0.12], 0.5, [1, 0.72, 0.4]), 0.25, 0.08], ['Eye_Dark', part('Eye_Dark'), mat('Eye_Dark'), 0.25, 0.1], ['Whisker', part('Whisker'), mat('Whisker'), 0.5, 0], ['Pad_Pink', part('Pad_Pink'), mat('Pad_Pink'), 0.1, 0], ['Nose_Rose', part('Nose_Rose'), mat('Nose_Rose'), 0.3, 0.08]];
}

if (ID === 'linh_ho') {
  const isl = L.islands(part('Fur')).sort(big), [body, head] = isl, solid = isl.slice(2, 8), tufts = isl.slice(8), T0 = [0, 0.345, -0.27], isTail = (t) => L.bounds(t).mid[2] < -0.31 && L.bounds(t).mid[1] > 0.1 && Math.abs(L.bounds(t).mid[0]) < 0.1 && (L.bounds(t).mid[2] < -0.36 || L.bounds(t).mid[1] > 0.27);
  const fire = (q, t = 0, id = 0) => { const [x, y, z] = q, n = 0.5 + 0.5 * noise(x * 3, y * 3, z * 3); let c = mix3([0.62, 0.17, 0.02], [0.82, 0.34, 0.05], n); const under = smooth(0.34, 0.27, y) * smooth(0.07, 0.03, Math.abs(x)) * smooth(-0.24, -0.15, z), chest = smooth(0.18, 0.24, z) * smooth(0.43, 0.36, y); c = mix3(c, [0.95, 0.8, 0.58], clamp(under + chest)); if (z > 0.24) c = mix3(c, [0.96, 0.85, 0.68], smooth(0.435, 0.405, y)); if (z > -0.33 && y < 0.2) c = mix3(c, mix3([0.95, 0.5, 0.06], [0.3, 0.02, 0.01], smooth(0.02, 0.12, y)), smooth(0.2, 0.13, y)); return tint(c, (0.75 + 0.35 * t) * (0.88 + 0.24 * hash(id))); };
  const flame = (q, d) => { const k = clamp(d / 0.34); return k < 0.5 ? mix3([0.68, 0.2, 0.02], [0.75, 0.1, 0.02], k * 2) : k < 0.78 ? mix3([0.75, 0.1, 0.02], [1, 0.5, 0.06], (k - 0.5) / 0.28) : mix3([1, 0.5, 0.06], [1, 0.93, 0.62], (k - 0.78) / 0.22); }, away = (q) => Math.hypot(...q.map((v, k) => v - T0[k]));
  const core = L.clipPart(body, ([, y, z]) => -0.285 - z + Math.min(0, (y - 0.24) * 4)), trunk = L.clipPart(body, ([, y, z]) => (y < 0.24 ? 1 : z + 0.3)); // tách đuôi khỏi thân
  const plume = L.joinParts([core, ...tufts.filter(isTail).map((t) => F.stretch(t, 1.5))]); each(plume, (q, c) => tint(flame(q, away(q)), clamp(0.7 + lum(c) * 0.8, 0.8, 1.15)));
  // Ba đuôi xòe quạt: xoay quanh gốc đuôi, hai bên hất cao hơn
  const turn = (p, yaw, pitch, s) => { const t = L.clonePart(p), [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]; const r = ([x, y, z]) => { const y1 = y * cp - z * sp, z1 = y * sp + z * cp; return [x * cy + z1 * sy, y1, z1 * cy - x * sy]; }; L.mapPos(t, (q) => r(q.map((v, k) => (v - T0[k]) * s)).map((v, k) => v + T0[k])); for (let i = 0; i < t.nor.length; i += 3) t.nor.set(r([t.nor[i], t.nor[i + 1], t.nor[i + 2]]), i); return t; };
  const tails = L.joinParts([turn(plume, 0, 0.55, 1.22), turn(plume, 0.62, 0.3, 1.12), turn(plume, -0.62, 0.3, 1.12)]);
  const rest = tufts.filter((t) => !isTail(t)).map((t, i) => { const s = F.stretch(t, L.bounds(t).mid[2] > 0.05 ? 1.35 : 1.1), e = F.ends(s); return each(s, (q) => fire(q, Math.hypot(...q.map((v, k) => v - e.root[k])) / e.len, i)); });
  const mark = bare(L.clipPart(P.refine(P.refine(P.refine(L.clipPart(head, ([x, y, z]) => Math.min(y - 0.43, 0.025 - Math.abs(x)))))), ([x, y, z]) => { if (z < 0.275 || z > 0.355) return -1; const v = (z - 0.284) / 0.055, w = v < 0 || v > 1 ? 0 : 0.0085 * Math.sin(Math.PI * v ** 0.6), side = 0.0042 * Math.max(0, 1 - Math.abs(v - 0.45) * 4) - Math.abs(Math.abs(x) - 0.0125 - (0.5 - v) * 0.006); return Math.max(w - Math.abs(x), side); }), 0.0015);
  for (const p of [trunk, head, ...solid]) each(p, (q, c) => tint(fire(q), clamp(0.72 + lum(c) * 0.75, 0.75, 1.15)));
  // Tai viền đen đỏ, lửa quanh cổ chân
  for (const e of solid.filter((t) => L.bounds(t).mid[1] > 0.45)) each(e, (q, c) => mix3(c, [0.22, 0.015, 0.01], smooth(0.5, 0.54, q[1])));
  const wolf = (await F.wolfTufts(SRC)).map((t) => ({ ...t, uv: null })), blaze = F.scatter({ ...trunk, uv: null }, joints, wolf, ([x, y, z], n) => (y > 0.045 && y < 0.115 && z > -0.33 ? { gap: 0.014, size: 0.055, width: 0.42, dir: [n[0] * 0.4, 0.7, -0.6], sag: 0, jitter: 0.3, lift: 0.5, paint: (t) => mix3([0.8, 0.12, 0.02], [1, 0.75, 0.25], t) } : null));
  await neutral(mat('Fur')); await F.iris(mat('Eye_Amber'), [1, 0.62, 0.1]); mat('Fur').setDoubleSided(true).setRoughnessFactor(0.72); const tailMat = mat('Fur').clone().setName('Tail').setEmissiveFactor([0.1, 0.03, 0.004]);
  list = [['Fur', L.joinParts([trunk, head, ...solid, ...rest]), mat('Fur'), 0.18, 0.05, true], ['Tail', tails, tailMat, 0.17, 0.05, true], ['Blaze', L.joinParts(blaze), plain('Blaze', [1, 1, 1], 0.7, [0.3, 0.08, 0.01]).setDoubleSided(true), 0.6, 0.2, true], ['Mark', mark, plain('Mark', [0.4, 0.01, 0.01], 0.5, [0.75, 0.04, 0.02]), 0.15, 0.05], ['Eye_Amber', part('Eye_Amber'), mat('Eye_Amber'), 0.25, 0.1], ['Nose', part('Nose'), mat('Nose'), 0.2, 0.06], ['Claw', part('Claw'), mat('Claw'), 0.4, 0], ['Teeth', part('Teeth'), mat('Teeth'), 0.2, 0]];
}

if (ID === 'thanh_dieu') {
  // Đổi màu theo sắc của ảnh gốc: đỏ thành xanh ngọc, lam thành lam sẫm, vàng giữ làm viền vàng, mỏ trắng thành vàng nhạt
  const hue = (c) => { const M = Math.max(...c), m = Math.min(...c), s = (M - m) / (M || 1), l = M / 255; if (s < 0.2) return tint([255, 214, 140], l * (l > 0.6 ? 1 : 0.8)); const [r, g, b] = c; if (r === M && g < r * 0.55) return mix3([10, 60, 70], [70, 226, 205], l); if (r === M) return mix3([110, 60, 10], [255, 208, 96], l); if (b === M) return mix3([10, 30, 80], [60, 150, 235], l); return mix3([8, 70, 60], [90, 235, 180], l); };
  for (const [n, size] of [['Body', 1024], ['Head', 1024], ['Feathers', 1024], ['TailFeathers', 512]]) { const m = mat(n), t = m.getBaseColorTexture(); t.setImage(await (await L.recolor(t.getImage(), hue, size)).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'); m.setMetallicRoughnessTexture(null).setRoughnessFactor(0.55).setMetallicFactor(0); const nt = m.getNormalTexture(); nt.setImage(await L.reWebp(nt.getImage(), 512)).setMimeType('image/webp'); }
  mat('Feathers').setDoubleSided(true); mat('TailFeathers').setDoubleSided(true).setEmissiveFactor([0.01, 0.05, 0.05]);
  const tail = part('TailFeathers'), quills = L.islands(tail).map((t) => F.normalTuft(t, 1)), long = L.islands(tail).map((t, i) => { const s = L.mapPos(L.clonePart(t), ([x, y, z]) => { const d = Math.max(0, -0.14 - z), k = 1.9 + 0.5 * hash(i); return [x * (1 + d * 2.2) + Math.sign(x) * d * d * 0.35, y + d * d * 0.7, -0.14 - d * k + Math.min(0, -0.14 - z) * -1]; }); s.nor = L.weldedNormals(s); return s; });
  const plume = (base, dir, len, wide, side, bone, id) => { const t = L.clonePart(quills[id % quills.length]), d = F.unit(dir), s = F.unit(F.cross(d, side)), u = F.cross(d, s); L.mapPos(t, (q) => { const y = q[1], bend = y * y * len * 0.35; return base.map((v, k) => v + d[k] * y * len + s[k] * q[0] * wide + u[k] * q[2] * wide * 0.6 + (k === 1 ? -bend : k === 2 ? -bend * 0.4 : 0)); }); t.nor = L.weldedNormals(t); return rigid(t, bone); };
  const crest = [-2, -1, 0, 1, 2].map((i) => plume([i * 0.006, 0.522 - Math.abs(i) * 0.002, 0.075 - Math.abs(i) * 0.006], [i * 0.16, 0.95, -0.55 - Math.abs(i) * 0.12], 0.15 - Math.abs(i) * 0.018, 0.75, [0, 1, 0.8], 'Head', i + 2)), streamers = [-1, 1].map((s) => plume([s * 0.012, 0.18, -0.12], [s * 0.16, -0.12, -1], 0.8, 1, [0, 1, 0], 'Tail1', 1 + (s > 0)));
  const body = part('Body'), head = part('Head'), src = await Promise.all(['Body', 'Head'].map((n) => L.loadImage(mat(n).getBaseColorTexture().getImage()))), same = (c) => [c], far = L.joinParts([farPart(body, src[0], same), farPart(head, src[1], same)]);
  list = [['Body', body, mat('Body'), 0.4, 0], ['Head', head, mat('Head'), 0.35, 0], ['Feathers', part('Feathers'), mat('Feathers'), 0.3, 0.12], ['TailFeathers', L.joinParts([...long, ...streamers, ...crest]), mat('TailFeathers'), 0.8, 0.3], ['Eye', part('Eye'), mat('Eye'), 0.6, 0.2], ['Far', far, plain('Far', [1, 1, 1], 0.6), 0, 0.09, true]];
  clips = { Idle: 'Idle', Fly: 'Run' };
}

const parent = nodes[0].getParentNode() ?? scene, lods = [0, 1].map((lod) => list.filter((e) => e[3 + lod] > 0).map(([n, p, m, a, b, keep]) => { const r = lod ? b : a; return [n, r < 1 ? L.simplifyPart(p, r, lod ? 0.12 : 0.02) : p, m, keep]; }));
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods); F.retime(doc, buf, clips, {});
root.getAsset().copyright = `${TITLE} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
