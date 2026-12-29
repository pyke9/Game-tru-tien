// Năm boss từ năm model của vinish.dev (CC BY 4.0):
//  tinh_quan "Gargoyle": tượng đá xanh đen có cánh, chòm sao vàng.   quy_khu_chu "Kraken": da xanh vực sâu, giác hút sáng, vân xoáy nước.
//  ngan_ha "Eastern Dragon": rồng dài, dải ngân hà dọc lưng, tự làm clip Death.
//  vo_cuc_vuong "Stone Golem" bản boss: trụ đá gãy trên vai, lõi vô cực.   tran_thien "Lava Giant": đá nâu vân vàng, giáp vai mái điện, ấn trên trán.
// Dùng: node tools/models/bosses.mjs <thư mục file gốc> <tên loài>  (bản boss của "Stone Golem" lưu thành stone-golem-boss.glb)
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
import { farPart, repaint, widen } from './paint.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`;
const FILE = { tinh_quan: 'gargoyle', quy_khu_chu: 'kraken', ngan_ha: 'eastern-dragon', vo_cuc_vuong: 'stone-golem-boss', tran_thien: 'lava-giant' }[ID]; if (!FILE) throw new Error('Không có loài ' + ID);
const TITLE = { tinh_quan: 'Gargoyle', quy_khu_chu: 'Kraken', ngan_ha: 'Eastern Dragon', vo_cuc_vuong: 'Stone Golem', tran_thien: 'Lava Giant' }[ID];
const doc = await L.io.read(`${SRC}/${FILE}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const nodes = root.listNodes().filter((n) => n.getMesh()), prims = new Map(); for (const n of nodes) for (const p of n.getMesh().listPrimitives()) prims.set(n.getName().startsWith('Eye_') && n.getName().length === 5 ? n.getName() : p.getMaterial().getName(), p);
const part = (n) => L.readPart(prims.get(n)), mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const noise = (x, y, z) => Math.sin(x * 11 + z * 8) * 0.4 + Math.sin(y * 9 - z * 10 + 1.7) * 0.35 + Math.sin((x + y) * 21 + z * 15) * 0.25;
const each = (p, f) => { if (!p.col) p.col = new Float32Array(p.pos.length).fill(1); for (let i = 0; i < p.pos.length; i += 3) p.col.set(f([p.pos[i], p.pos[i + 1], p.pos[i + 2]], [p.col[i], p.col[i + 1], p.col[i + 2]], i / 3).map((v) => clamp(v)), i); return p; };
const lum = (c) => (c[0] + c[1] + c[2]) / 3, tint = (c, k) => c.map((v) => v * k);
const plain = (n, c, rough = 0.6, e = [0, 0, 0], metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(e);
const bare = (p, up = 0) => { const q = up ? L.inflate(p, up) : p; q.uv = null; q.col = null; return q; };
let list, clips, opt, scales = {}, credit = '', after = () => {};

if (ID === 'tinh_quan') {
  const stone = part('Stone_Skin'), [body, head] = L.islands(stone).sort((a, b) => b.idx.length - a.idx.length), wing = ([x, , z]) => smooth(0.12, 0.3, -z) * smooth(0.12, 0.25, Math.abs(x));
  each(stone, (q, c) => { const l = clamp(lum(c) / 0.147, 0.35, 1.7), n = 0.5 + 0.5 * noise(...q); return tint(mix3(mix3([0.05, 0.075, 0.21], [0.13, 0.19, 0.4], n), [0.42, 0.47, 0.6], wing(q)), l); });
  const web = each(part('Membrane'), (q, c) => { const e = smooth(1.5, 1.05, q[1]) + smooth(0.95, 1.3, Math.abs(q[0])) * 0.5; return tint(mix3([0.03, 0.035, 0.14], [0.16, 0.14, 0.42], clamp(e + 0.3 * noise(...q))), clamp(lum(c) / 0.155, 0.6, 1.3)); });
  // Chòm sao: hạt sao trên thân và cánh, nối bằng nét vàng mảnh giữa hai sao gần nhau
  const zone = ([x, y, z]) => y > 0.75 && (z > 0.02 || Math.abs(x) > 0.2), sky = (p, gap, where, w) => {
    const s = P.seedsOn(p, gap, where), links = []; s.forEach((a, i) => { s.map((b, j) => [Math.hypot(...a.map((v, k) => v - b[k])), j]).filter(([, j]) => j > i).sort((x, y) => x[0] - y[0]).slice(0, 2).forEach(([d, j]) => d < gap * 1.9 && links.push([i, j])); });
    const nor = s.map((a) => { let m = 9, n = [0, 0, 1]; for (let i = 0; i < p.pos.length; i += 3) { const d = Math.hypot(p.pos[i] - a[0], p.pos[i + 1] - a[1], p.pos[i + 2] - a[2]); if (d < m) { m = d; n = [p.nor[i], p.nor[i + 1], p.nor[i + 2]]; } } return n; });
    links.forEach((l, i) => (links[i] = [s[l[0]], s[l[1]], F.unit(nor[l[0]].map((v, k) => v + nor[l[1]][k]))]));
    // Đo theo mặt da: bỏ phần lệch theo pháp tuyến để nét nối không đứt ở chỗ cong
    const near = (q, [a, b, n]) => { const d = b.map((v, k) => v - a[k]), t = clamp(q.reduce((m, v, k) => m + (v - a[k]) * d[k], 0) / d.reduce((m, v) => m + v * v, 1e-9)), o = q.map((v, k) => v - a[k] - d[k] * t), h = o.reduce((m, v, k) => m + v * n[k], 0); return Math.abs(h) > 0.07 ? 1 : Math.hypot(...o.map((v, k) => v - n[k] * h)); };
    const f = (q) => Math.max(-1, ...links.map((l) => w - near(q, l)), ...s.map((a, i) => { const r = 0.016 + 0.016 * hash(i + 0.3), d = q.map((v, k) => Math.abs(v - a[k])); return r - (Math.sqrt(d[0]) + Math.sqrt(d[1]) + Math.sqrt(d[2])) ** 2 * 0.62; }));
    return bare(L.clipPart(P.refine(P.refine(p)), f), 0.0035);
  };
  const lines = L.joinParts([sky(body, 0.15, zone, 0.0036), sky(web, 0.24, () => true, 0.005), P.stars(head, 0.07, ([, y, z]) => z > 0.16 && y > 1.7, 1.2)]); lines.uv = null; lines.col = null;
  // Sừng kéo cao thành vương miện sao
  const horns = L.joinParts(L.islands(part('Horn_Stone')).map((t) => { const { mid, min } = L.bounds(t); return mid[1] > 1.74 && mid[2] > 0.05 ? L.mapPos(t, ([x, y, z]) => { const d = y - min[1]; return [x * (1 + d * 2.6), y + d * 1.1, z - d * 0.5]; }) : F.stretch(t, 1.25); })); horns.nor = L.weldedNormals(horns);
  await F.iris(mat('Eye_Glow'), [1, 0.8, 0.3]); mat('Membrane').setDoubleSided(true); mat('Stone_Skin').setRoughnessFactor(0.5);
  mat('Horn_Stone').setBaseColorFactor([0.62, 0.45, 0.16, 1]).setRoughnessFactor(0.35).setMetallicFactor(0.5); mat('Claw_Stone').setBaseColorFactor([0.5, 0.38, 0.16, 1]).setRoughnessFactor(0.35).setMetallicFactor(0.5);
  list = [['Stone_Skin', stone, mat('Stone_Skin'), 0.36, 0.11, true], ['Membrane', web, mat('Membrane'), 1, 0.5, true], ['Star', lines, plain('Star', [0.4, 0.28, 0.08], 0.5, [1, 0.72, 0.26]), 0.5, 0.15], ['Horn_Stone', horns, mat('Horn_Stone'), 0.45, 0.12], ['Claw_Stone', part('Claw_Stone'), mat('Claw_Stone'), 0.35, 0.08], ['Eye_Glow', part('Eye_Glow'), mat('Eye_Glow'), 0.3, 0.1]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Roar: 'Charge', Die: 'Death' }; opt = { hit: 0.6, chargeEnd: 2 }; scales = { Wing_Arm_L: 1.3, Wing_Arm_R: 1.3, Head: 1.1 };
}

if (ID === 'quy_khu_chu') {
  const raw = part('Body'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]), img = await L.loadImage(mat('Body').getBaseColorTexture().getImage());
  // Ảnh gốc cắt vụn nên chuyển sang màu đỉnh; phần nhạt màu dưới xúc tu là giác hút, tách ra cho phát sáng
  const skinCol = (o, [x, y, z]) => {
    const l = lum(o), under = smooth(150, 200, l) * smooth(1.05, 0.8, y / (1 + 0.25 * Math.hypot(x, z))), deep = smooth(0.4, 3.6, y), out = smooth(0.8, 3, Math.hypot(x, z)), n = 0.5 + 0.5 * noise(x * 0.35, y * 0.35, z * 0.35);
    const hide = mix3(mix3([10, 42, 74], [16, 92, 116], n), mix3([34, 28, 92], [58, 44, 132], n), clamp(deep * 0.75 + out * 0.45));
    return [mix3(tint(hide, clamp(0.55 + l / 220, 0.7, 1.35)), [120, 226, 214], under)];
  };
  const body = farPart(raw, img, skinCol);
  // Vây đầu xòe rộng, đỉnh áo cong về sau như sóng
  L.mapPos(body, ([x, y, z]) => { const t = smooth(2.4, 3.9, y), f = smooth(0.42, 0.7, Math.abs(x)) * smooth(2.6, 3.2, y); return y > 2.2 && Math.abs(z) < 2 ? [x * (1 + 0.95 * f), y + 0.35 * f * Math.abs(x), z - t * t * 0.75] : null; }); body.nor = L.weldedNormals(body);
  const pale = (i) => body.col[i * 3 + 1] > 0.42 && body.pos[i * 3 + 1] < 2.2, cupIdx = [], skinIdx = []; for (let t = 0; t < body.idx.length; t += 3) (body.idx.slice(t, t + 3).filter(pale).length > 1 ? cupIdx : skinIdx).push(...body.idx.slice(t, t + 3));
  const cups = L.compact({ ...body, idx: Uint32Array.from(cupIdx) }), hide = L.compact({ ...body, idx: Uint32Array.from(skinIdx) });
  // Vân xoáy nước quấn quanh áo, dày dần lên đỉnh
  const mantle = P.refine(L.clipPart(hide, ([x, y, z]) => Math.min(y - 1.5, 0.95 - Math.hypot(x, z + (y - 1) * 0.35)))), whirl = bare(L.clipPart(mantle, ([x, y, z]) => { const a = Math.atan2(z + (y - 1) * 0.35, x) / (Math.PI * 2), u = y * 1.55 + a * 2, d = Math.abs(u - Math.round(u)) / 1.6; return 0.03 * smooth(1.5, 1.9, y) * smooth(3.9, 3.2, y) * (0.65 + 0.35 * Math.sin(a * 25)) - d; }), 0.006);
  const spots = P.stars(hide, 0.24, ([x, y, z]) => Math.hypot(x, z) > 0.8 || y > 1.5, 2.6); spots.uv = null; spots.col = null;
  await F.iris(mat('Eye'), [0.5, 1, 0.9], 1, 256);
  list = [['Hide', hide, plain('Hide', [1, 1, 1], 0.32), 0.46, 0.13, true], ['Cup', cups, plain('Cup', [0.8, 0.8, 0.8], 0.4, [0.03, 0.26, 0.24]), 0.4, 0.1, true], ['Whirl', whirl, plain('Whirl', [0.05, 0.3, 0.3], 0.5, [0.12, 0.85, 0.75]), 1, 0.12], ['Spots', spots, plain('Spots', [0.1, 0.3, 0.35], 0.5, [0.25, 0.8, 0.9]), 0.4, 0.12], ['Eye', eyes, mat('Eye'), 0.8, 0.25]];
  clips = { Idle: 'Idle', Crawl: 'Walk', Swim: 'Run', 'Slam Arms': 'Attack', Threaten: 'Charge', Death: 'Death' }; opt = { hit: 1.4, chargeEnd: 2.6 };
}

if (ID === 'ngan_ha') {
  const scale = part('Scales'), up = (i) => scale.nor[i * 3 + 1];
  const band = (q, i) => smooth(0.15, 0.85, up(i) + 0.35 * noise(q[0] * 0.6, q[1] * 0.6, q[2] * 0.5));
  each(scale, (q, c, i) => { const l = clamp(lum(c) / 0.115, 0.4, 1.7), belly = smooth(0.02, 0.1, c[0] - c[2]) * smooth(0.12, 0.25, c[0]), n = 0.5 + 0.5 * noise(q[0] * 0.5, q[1] * 0.5, q[2] * 0.5); const night = mix3([0.018, 0.03, 0.15], [0.06, 0.03, 0.2], n), milky = mix3([0.3, 0.16, 0.6], [0.22, 0.5, 0.8], n); return tint(mix3(mix3(night, milky, band(q, i) * 0.75), [0.36, 0.42, 0.62], belly), l); });
  const mane = L.joinParts(L.islands(part('Mane')).map((t, i) => { const e = F.ends(t), k = hash(i * 5 + 1), tip = k > 0.7 ? [0.62, 0.9, 1] : k > 0.35 ? [0.42, 0.34, 0.9] : [0.75, 0.78, 0.95], s = t.idx.length > 1500 ? t : F.stretch(t, 1.12); return each(s, (q) => tint(mix3([0.07, 0.05, 0.28], tip, smooth(0.1, 0.95, Math.hypot(...q.map((v, j) => v - e.root[j])) / e.len)), 0.8 + hash(i) * 0.3)); }));
  const plates = each(part('Plates'), (q, c) => tint(mix3([0.42, 0.5, 0.72], [0.6, 0.62, 0.85], 0.5 + 0.5 * Math.sin(q[2] * 3)), clamp(lum(c) / 0.38, 0.5, 1.3)));
  const [torso, skull] = L.islands(scale).sort((a, b) => b.idx.length - a.idx.length), high = new Map(); for (let i = 0; i < torso.pos.length / 3; i++) if (torso.nor[i * 3 + 1] > 0.45) high.set([0, 1, 2].map((k) => torso.pos[i * 3 + k].toFixed(4)).join(), 1);
  const back = (q) => high.has(q.map((v) => v.toFixed(4)).join()), dots = L.joinParts([P.stars(torso, 0.115, back, 2.8), P.stars(torso, 0.27, (q) => !back(q) && Math.abs(q[0]) > 0.02, 1.5), P.stars(skull, 0.11, ([, y]) => y > 2.62, 1.2)]); dots.uv = null; dots.col = null;
  // Sừng dài hơn, ngả sau
  const horn = L.mapPos(part('Horn_Bone'), ([x, y, z]) => { const d = Math.max(0, y - 2.78); return [x * (1 + d * 0.9), y + d * 0.55, z - d * 0.5]; }); horn.nor = L.weldedNormals(horn);
  await F.iris(mat('Eye_Gold'), [0.6, 0.95, 1], 1);
  mat('Scales').setRoughnessFactor(0.32); mat('Horn_Bone').setBaseColorFactor([0.66, 0.74, 0.95, 1]).setEmissiveFactor([0.05, 0.08, 0.16]); mat('Horn_Gold').setBaseColorFactor([0.55, 0.62, 0.8, 1]).setRoughnessFactor(0.3).setMetallicFactor(0.6); mat('Mane').setDoubleSided(true).setEmissiveFactor([0.015, 0.02, 0.06]);
  list = [['Scales', scale, mat('Scales'), 0.36, 0.13, true], ['Mane', mane, mat('Mane'), 0.27, 0.09, true], ['Plates', plates, mat('Plates'), 0.35, 0.1, true], ['Star', dots, plain('Star', [0.3, 0.35, 0.45], 0.5, [0.7, 0.85, 1]), 0.6, 0.05], ['Horn_Bone', horn, mat('Horn_Bone'), 0.5, 0.15], ['Horn_Gold', part('Horn_Gold'), mat('Horn_Gold'), 0.25, 0.06], ['Tooth', part('Tooth'), mat('Tooth'), 0.25, 0.06], ['Tongue', part('Tongue'), mat('Tongue'), 0.5, 0], ['Eye_Gold', part('Eye_Gold'), mat('Eye_Gold'), 0.35, 0.1]];
  clips = { Idle: 'Idle', Walk: 'Walk', Fly: 'Run', Roar: 'Charge', Attack: 'Attack' }; opt = { hit: 0.7, chargeEnd: 2 }; scales = { Head: 1.15 };
  // Clip Death: khuỵu xuống, ngả nghiêng cả thân, cổ và đuôi rủ dần
  after = () => {
    const a = doc.createAnimation('Death'), N = 44, END = 2.2, times = Float32Array.from({ length: N + 1 }, (_, i) => (i / N) * END), fall = (t) => { const x = clamp((t - 0.35) / 0.95); return x * x * (3 - 2 * x) + 0.035 * Math.sin(clamp((t - 1.3) / 0.5) * Math.PI); }, buck = (t) => smooth(0, 0.4, t), limp = (t) => smooth(0.5, 1.7, t);
    const pose = (j, t) => { const s = /_L$/.test(j) ? 1 : -1; if (j === 'Hips') return [0, 0, 1.42 * fall(t)]; if (/Thigh/.test(j)) return [(/Fore/.test(j) ? 0.35 : -0.3) * limp(t), 0, s * 0.15 * limp(t)]; if (/Shin/.test(j)) return [-0.4 * buck(t), 0, 0]; if (/^Neck/.test(j)) return [-0.16 * Math.sin(clamp(t / 0.7) * Math.PI) + 0.05 * limp(t), 0.1 * limp(t), 0]; if (j === 'Head') return [0.18 * limp(t), 0, 0]; if (j === 'Jaw') return [0.3 * smooth(0.1, 0.5, t) - 0.12 * limp(t), 0, 0]; if (/^Tail/.test(j)) return [0, 0.07 * limp(t), 0]; return null; };
    const add = (bone, path, arr, type) => { const s = doc.createAnimationSampler().setInput(doc.createAccessor().setArray(times).setType('SCALAR').setBuffer(buf)).setOutput(doc.createAccessor().setArray(arr).setType(type).setBuffer(buf)); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)).setTargetPath(path).setSampler(s)); };
    for (const j of joints) { const q = bones.get(j).getRotation(), out = new Float32Array((N + 1) * 4); times.forEach((t, i) => { const e = pose(j, t); out.set(e ? F.quatMul(F.euler(...e), q) : q, i * 4); }); add(j, 'rotation', out, 'VEC4'); }
    const h = bones.get('Hips').getTranslation(), out = new Float32Array((N + 1) * 3); times.forEach((t, i) => out.set([h[0] + 0.4 * fall(t), h[1] - 0.12 * buck(t) - 0.42 * fall(t), h[2]], i * 3)); add('Hips', 'translation', out, 'VEC3');
  };
}

if (ID === 'vo_cuc_vuong') {
  const body = part('Body'), head = part('Head'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]);
  const shade = ([r, g, b], [x, y, z]) => {
    const l = (r + g + b) / 3, moss = smooth(4, 20, g - Math.max(r, b)), n = 0.5 + 0.5 * noise(x * 0.5, y * 0.5, z * 0.5);
    const rock = tint(mix3([98, 94, 112], [152, 145, 158], n), clamp(l / 105, 0.25, 1.35)), crack = smooth(52, 30, l) * smooth(1.9, 0.5, Math.hypot(x, y - 2.95));
    return [mix3(rock, tint(mix3([82, 118, 48], [158, 172, 66], n), clamp(l / 95, 0.5, 1.4)), moss), tint([255, 176, 70], crack * 0.7 * (1 - moss))];
  };
  const src = [await repaint(doc, 'Body', body, 2048, shade, 0.95, 0, 512), await repaint(doc, 'Head', head, 512, shade, 0.95, 0, 256)], far = L.joinParts([farPart(body, src[0], shade), farPart(head, src[1], shade)]);
  // Dấu vô cực trên ngực: nét số tám nằm và vòng ngoài
  const C = [0, 2.95], eight = Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2, d = 1 + Math.sin(t) ** 2; return [(0.4 * Math.cos(t)) / d, (0.44 * Math.sin(t) * Math.cos(t)) / d]; });
  const mark = ([x, y, z]) => { if (z < 0.05) return -0.05; const u = x, v = y - C[1], d8 = Math.min(...eight.map(([a, b]) => Math.hypot(u - a, v - b))), r = Math.hypot(u, v); return Math.max(0.036 - d8, 0.013 - Math.abs(r - 0.52)); };
  const glyph = bare(L.clipPart(P.refine(P.refine(L.clipPart(body, ([x, y, z]) => Math.min(z - 0.02, 0.62 - Math.hypot(x, y - C[1]))))), mark), 0.03);
  // Trụ đá gãy trên vai và lưng
  const drums = (await P.shards(SRC, true)).map((t) => P.refine(L.mapPos(L.clipPart(t, ([, y]) => y - 0.3), ([x, y, z]) => [x, (y - 0.3) / 0.7, z]))), pillars = P.facet(L.joinParts(F.scatter(body, joints, drums, ([x, y, z], n) => { const s = Math.sign(x), paint = (t, id) => (t > 0.9 && hash(id + 1) > 0.35 ? [0.1, 0.17, 0.04] : tint(mix3([0.08, 0.07, 0.11], [0.3, 0.28, 0.34], smooth(0, 1, t)), 0.65 + hash(id) * 0.6)); return y > 3.15 && n[1] > 0.35 && Math.abs(x) > 0.55 && z < 0.35 ? { gap: 0.27, size: 0.85, width: 1.05, dir: [s * 0.32, 1, -0.22], sag: 0, jitter: 0.22, lift: 0.1, paint } : y > 2.5 && n[2] < -0.5 && Math.abs(x) < 0.6 ? { gap: 0.36, size: 0.6, width: 0.95, dir: [x * 0.5, 0.9, -0.6], sag: 0, jitter: 0.25, lift: 0.2, paint } : null; })));
  await F.iris(mat('Eye'), [1, 0.72, 0.3], 1, 256);
  list = [['Body', body, mat('Body'), 0.72, 0], ['Head', head, mat('Head'), 1, 0], ['Eye', eyes, mat('Eye'), 0.5, 0.2], ['Glyph', glyph, plain('Glyph', [0.4, 0.2, 0.05], 0.5, [1, 0.66, 0.2]), 0.4, 0.12], ['Pillar', pillars, plain('Pillar', [1, 1, 1], 0.95), 1, 1, true], ['Far', far, plain('Far', [1, 1, 1], 0.95), 0, 0.22, true]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', 'Ground Slam': 'Attack', 'Beat Chest': 'Charge', Death: 'Death' }; opt = { hit: 1.46, chargeEnd: 2.8 }; widen(root, 'Walk', ['LeftThigh', 'RightThigh'], 1.45); credit = ' and "Lava Giant"';
  // Bản gốc không có clip chạy: mượn Run của "Lava Giant" (cùng bộ xương, chân dài hơn nên hạ quãng nhún của hông theo tỉ lệ)
  const run = doc.createAnimation('Run'), giant = (await L.io.read(`${SRC}/lava-giant.glb`)).getRoot(), k = bones.get('Hips').getTranslation()[1] / giant.listNodes().find((n) => n.getName() === 'Hips').getTranslation()[1];
  for (const c of giant.listAnimations().find((a) => a.getName() === 'Run').listChannels()) {
    const bone = skin.listJoints().find((j) => j.getName() === c.getTargetNode().getName()), path = c.getTargetPath(), s = c.getSampler(), copy = (a, f) => doc.createAccessor().setArray(Float32Array.from({ length: a.getCount() * a.getElementSize() }, (_, i) => { const e = a.getElement((i / a.getElementSize()) | 0, []); return e[i % a.getElementSize()] * f; })).setType(a.getType()).setBuffer(buf); if (!bone) continue;
    const t = doc.createAnimationSampler().setInput(copy(s.getInput(), 1)).setOutput(copy(s.getOutput(), path === 'translation' ? k : 1)).setInterpolation(s.getInterpolation()); run.addSampler(t).addChannel(doc.createAnimationChannel().setTargetNode(bone).setTargetPath(path).setSampler(t));
  }
credit = ' (boss and regular versions)';
}

if (ID === 'tran_thien') {
  const body = part('Body'), head = part('Head'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]);
  const shade = ([r, g, b], [x, y, z]) => { const hot = smooth(95, 180, r - b), l = (r + g + b) / 3, n = 0.5 + 0.5 * noise(x * 0.45, y * 0.45, z * 0.45); const rock = tint(mix3([84, 60, 42], [128, 98, 68], n), clamp(l / 34, 0.45, 1.35)), gold = mix3([150, 92, 22], [255, 214, 110], smooth(90, 200, l)); return [mix3(rock, gold, hot), tint(mix3([90, 48, 6], [255, 188, 70], smooth(90, 200, l)), hot * 0.75)]; };
  const src = [await repaint(doc, 'Body', body, 2048, shade, 0.85, 0, 512), await repaint(doc, 'Head', head, 1024, shade, 0.85, 0, 512)], far = L.joinParts([farPart(body, src[0], shade), farPart(head, src[1], shade)]);
  // Giáp vai ba tầng như mái điện: nắn từ tảng đá vai của bản "Stone Golem" thường, dốc thoải, góc mái cong lên, mép viền vàng
  const golem = (await L.io.read(`${SRC}/stone-golem.glb`)).getRoot(), slab = L.islands(L.readPart(golem.listMeshes().flatMap((m) => m.listPrimitives()).find((p) => p.getMaterial().getName() === 'Rock'))).sort((a, b) => L.bounds(b).max[0] - L.bounds(b).min[0] - L.bounds(a).max[0] + L.bounds(a).min[0])[0], { min, max, mid } = L.bounds(slab), roofs = [];
  for (const side of ['Left', 'Right']) for (const [y0, w, h] of [[3.78, 0.57, 0.36], [4.03, 0.45, 0.34], [4.27, 0.32, 0.42]]) {
    const s = side === 'Left' ? 1 : -1, t = { ...L.clonePart(slab), uv: null, m0: null }, arm = joints.indexOf(side + 'Arm'), chest = joints.indexOf('Chest'), n = t.pos.length / 3, rim = new Float32Array(n);
    L.mapPos(t, (q, k) => { let [u, v, d] = q.map((x, c) => ((x - mid[c]) * 2) / (max[c] - min[c])); const r = Math.hypot(u, d), up = v > 0 ? 1 : 0, sq = r / Math.max(Math.abs(u), Math.abs(d), 1e-3), e = clamp(r); u *= L.mix(1, sq, e); d *= L.mix(1, sq, e); const m = clamp(Math.max(Math.abs(u), Math.abs(d))); rim[k] = m; const top = h * (1 - m) ** 0.8 + 0.2 * Math.abs(u * d) ** 1.8; return [s * 0.99 + u * w, y0 + (up ? top : top * 0.55 - 0.05) + u * s * -0.05, 0.08 + d * w * 0.92]; });
    t.nor = L.weldedNormals(t); each(t, (q, _, k) => (rim[k] > 0.93 ? [0.6, 0.36, 0.09] : tint(mix3([0.015, 0.06, 0.05], [0.05, 0.19, 0.145], 0.5 + 0.5 * Math.cos(Math.atan2(q[2] - 0.08, q[0] - s * 0.99) * 28)), 1.1 - 0.4 * rim[k])));
    for (let k = 0; k < n; k++) { t.joints.set([arm, chest, 0, 0], k * 4); t.weights.set([0.45, 0.55, 0, 0], k * 4); } roofs.push(t);
  }
  // Ấn vuông trên trán
  const F0 = [0, 4.68], sealF = ([x, y, z]) => { if (z < 0.1) return -0.03; const u = Math.abs(x), v = y - F0[1], box = Math.max(u, Math.abs(v)); return Math.max(0.011 - Math.abs(box - 0.12), Math.min(0.075 - Math.abs(v), 0.01 - u), Math.min(0.07 - u, 0.01 - Math.abs(v - 0.055)), Math.min(0.05 - u, 0.01 - Math.abs(v)), Math.min(0.07 - u, 0.01 - Math.abs(v + 0.055))); };
  const seal = bare(L.clipPart(P.refine(P.refine(P.refine(L.clipPart(head, ([x, y, z]) => Math.min(z - 0.08, 0.17 - Math.max(Math.abs(x), Math.abs(y - F0[1]))))))), sealF), 0.012);
  await F.iris(mat('Eye'), [1, 0.85, 0.4], 1, 256);
  list = [['Body', body, mat('Body'), 0.72, 0], ['Head', head, mat('Head'), 0.8, 0], ['Eye', eyes, mat('Eye'), 0.25, 0.2], ['Tile', L.joinParts(roofs), plain('Tile', [1, 1, 1], 0.4).setDoubleSided(true), 0.45, 0.15, true], ['Seal', seal, plain('Seal', [0.5, 0.3, 0.05], 0.5, [1, 0.78, 0.3]), 0.3, 0.15], ['Far', far, plain('Far', [1, 1, 1], 0.85, [0.03, 0.018, 0.004]), 0, 0.22, true]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Punch: 'Attack', 'Ground Slam': 'Charge', Death: 'Death' }; opt = { hit: 0.52, chargeEnd: 1.1 }; widen(root, 'Walk', ['LeftThigh', 'RightThigh'], 1.25); credit = ' and "Stone Golem"';
}

const parent = nodes[0].getParentNode() ?? scene, lods = [0, 1].map((lod) => list.filter((e) => e[3 + lod] > 0).map(([n, p, m, a, b, keep]) => { const r = lod ? b : a; return [n, r < 1 ? L.simplifyPart(p, r, lod ? 0.06 : 0.008) : p, m, keep]; }));
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);
F.retime(doc, buf, clips, opt); after();
for (const [n, s] of Object.entries(scales)) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = `"${TITLE}"${credit} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
