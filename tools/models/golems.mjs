// Năm khôi lỗi từ ba model của vinish.dev (CC BY 4.0):
//  thach_khoi, loi_khoi, ngoc_khoi "Stone Golem": 58 tảng đá rời, mỗi loài đổi dáng từng tảng, chất đá và phần phát sáng.
//  bang_khoi "Frost Troll" (gai băng nhân từ tinh thể của "Stone Golem"); thuc_khoi "Lava Brute": đá đen, vành nhật thực trên ngực.
// Dùng: node tools/models/golems.mjs <thư mục file gốc> <tên loài>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
import { farPart, farWeld, repaint, widen } from './paint.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`;
const FILE = { thach_khoi: 'stone-golem', loi_khoi: 'stone-golem', ngoc_khoi: 'stone-golem', bang_khoi: 'frost-troll', thuc_khoi: 'lava-brute' }[ID]; if (!FILE) throw new Error('Không có loài ' + ID);
const TITLE = { 'stone-golem': 'Stone Golem', 'frost-troll': 'Frost Troll', 'lava-brute': 'Lava Brute' }[FILE];
const doc = await L.io.read(`${SRC}/${FILE}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const nodes = root.listNodes().filter((n) => n.getMesh()), prims = new Map(); for (const n of nodes) for (const p of n.getMesh().listPrimitives()) prims.set(n.getName().startsWith('Eye') ? n.getName() : p.getMaterial().getName(), p);
const part = (n) => L.readPart(prims.get(n)), mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const noise = (x, y, z) => Math.sin(x * 11 + z * 8) * 0.4 + Math.sin(y * 9 - z * 10 + 1.7) * 0.35 + Math.sin((x + y) * 21 + z * 15) * 0.25;
const each = (p, f) => { if (!p.col) p.col = new Float32Array(p.pos.length).fill(1); for (let i = 0; i < p.pos.length; i += 3) p.col.set(f([p.pos[i], p.pos[i + 1], p.pos[i + 2]], [p.col[i], p.col[i + 1], p.col[i + 2]], i / 3).map((v) => clamp(v)), i); return p; };
const lum = (c) => (c[0] + c[1] + c[2]) / 3, tint = (c, k) => c.map((v) => v * k);
const plain = (n, c, rough = 0.6, e = [0, 0, 0], metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(e);
const { facet } = P, shards = () => P.shards(SRC);
const plantAll = (body, tufts, rule) => facet(L.joinParts(F.scatter(body, joints, tufts, rule)));
let list, clips, opt, scales = {}, credit = '';

if (FILE === 'stone-golem') {
  const K = {
    thach_khoi: { dark: [0.1, 0.095, 0.085], light: [0.33, 0.32, 0.29], glow: [1, 0.5, 0.06], base: [0.3, 0.1, 0.01], size: () => 1, rough: 0.95 },
    loi_khoi: { dark: [0.045, 0.035, 0.1], light: [0.2, 0.16, 0.36], glow: [0.5, 0.36, 1], base: [0.06, 0.03, 0.2], size: () => [0.8, 1.02, 0.8], rough: 0.7 },
    ngoc_khoi: { dark: [0.012, 0.13, 0.09], light: [0.09, 0.42, 0.29], glow: [0.75, 1, 0.55], base: [0.15, 0.3, 0.1], size: ([x, y]) => (y > 1.05 && y < 1.6 && Math.abs(x) < 0.4 ? [1.15, 1, 1.35] : [1.12, 1.03, 1.12]), rough: 0.16 },
  }[ID];
  const rock = part('Rock'), stones = L.islands(rock), headY = 1.97;
  stones.forEach((t, i) => {
    const { mid } = L.bounds(t), s = [].concat(K.size(mid)), [a, b, c] = s.length < 3 ? [s[0], s[0], s[0]] : s, k0 = 0.85 + hash(i + 3) * 0.3, face = mid[1] > headY && Math.abs(mid[0]) < 0.25;
    if (!face) L.mapPos(t, (q) => [mid[0] + (q[0] - mid[0]) * a, mid[1] + (q[1] - mid[1]) * b, mid[2] + (q[2] - mid[2]) * c]);
    each(t, (q, col) => { const l = clamp(lum(col) / 0.14, 0.2, 2), v = 0.5 + 0.5 * noise(q[0] * 1.3, q[1] * 1.3, q[2] * 1.3); return tint(mix3(K.dark, K.light, clamp(v * 0.7 + (l - 0.6) * 0.35)), k0 * (0.6 + l * 0.4)); });
  });
  const body = L.joinParts(stones), glow = part('Glow_Core'), extra = [];
  mat('Rock').setRoughnessFactor(K.rough); const crystals = await shards();
  if (ID === 'thach_khoi') {
    // Ấn cổ trên ngực: hai vòng và tám vạch quẻ, cắt từ mặt đá
    const seal = (q) => { const x = q[0], y = q[1] - 1.68, r = Math.hypot(x, y), a = ((Math.atan2(y, x) / Math.PI) * 4 + 8.5) % 1; if (q[2] < 0.12 || r > 0.31) return -0.02; const ring = Math.max(0.011 - Math.abs(r - 0.275), 0.008 - Math.abs(r - 0.15)), off = Math.abs(a - 0.5) * r * 0.785, bars = Math.min(0.045 - off, Math.max(...[0.182, 0.212, 0.242].map((m) => 0.0075 - Math.abs(r - m)))); return Math.max(ring, bars); };
    const mark = L.inflate(L.clipPart(P.refine(P.refine(L.clipPart(body, (q) => Math.min(q[2] - 0.1, 0.36 - Math.hypot(q[0], q[1] - 1.68))))), seal), 0.004); mark.uv = null; mark.col = null;
    const moss = L.joinParts(L.islands(part('Fur')).map((t, i) => each(F.stretch(t, 1.5 + hash(i) * 0.7, 0.35), (_, c) => tint(hash(i + 2) > 0.8 ? [0.36, 0.34, 0.08] : [0.13, 0.22, 0.05], 0.6 + clamp(lum(c) / 0.2) * 0.6))));
    const spur = plantAll(body, crystals, (p, n) => (p[2] < -0.02 && p[1] > 1.55 && n[2] < 0.2 && n[1] > -0.2 ? { gap: 0.2, size: 0.36, width: 0.6, dir: [p[0] * 0.8, 0.8, -0.5], sag: 0, jitter: 0.5, lift: 0.4, paint: (t) => mix3([0.12, 0.115, 0.1], [0.36, 0.34, 0.3], t) } : null));
    extra.push(['Seal', mark, plain('Seal', K.base, 0.5, tint(K.glow, 0.9)), 0.5, 0.2], ['Fur', moss, mat('Fur'), 0.45, 0.1, true], ['Spur', spur, plain('Spur', [1, 1, 1], 0.95), 1, 1, true]);
  }
  if (ID === 'loi_khoi') {
    // Tinh thể sét mọc thành cụm ở vai, lưng, cẳng tay; vân sét gấp khúc chạy trên đá
    const spike = plantAll(body, crystals, (p, n, j) => {
      const paint = (t, id) => mix3([0.1, 0.05, 0.3], hash(id) > 0.6 ? [0.75, 0.7, 1] : [0.42, 0.28, 0.95], smooth(0.1, 1, t));
      if (p[1] > 1.62 && n[1] > 0.1 && p[2] < 0.12 && Math.abs(p[0]) > 0.14) return { gap: 0.13, size: 0.66, width: 0.42, dir: [Math.sign(p[0]) * (0.2 + Math.abs(p[0]) * 0.8), 1, -0.45], sag: 0, jitter: 0.6, lift: 0.3, paint };
      if (/^Forearm/.test(j) && Math.abs(p[0]) > 0.72 && p[2] < 0.05) return { gap: 0.14, size: 0.36, width: 0.36, dir: [Math.sign(p[0]), 0.7, -0.6], sag: 0, jitter: 0.5, lift: 0.4, paint };
      return null;
    });
    const zig = ([x, y, z]) => { const w = (v) => Math.abs((((v % 1) + 1) % 1) - 0.5) * 2, u = x * 3.1 + z * 2.2 + 0.32 * w(y * 5.5) + 0.12 * w(y * 17 + x * 6), d = Math.abs(u - Math.round(u)) / 3.4; return 0.013 * smooth(-0.45, 0.15, noise(x + 1, y, z)) - d - 0.001; };
    const bolt = L.inflate(L.clipPart(P.refine(body), zig), 0.003); bolt.uv = null; bolt.col = null;
    extra.push(['Bolt', bolt, plain('Bolt', [0.15, 0.1, 0.4], 0.5, [0.55, 0.45, 1]), 0.4, 0.15], ['Spike', spike, plain('Spike', [1, 1, 1], 0.22, [0.05, 0.03, 0.16]), 1, 1, true]);
  }
  if (ID === 'ngoc_khoi') {
    // Đai vàng ôm quanh các tảng lớn, vương miện vàng
    const gold = [], big = stones.filter((t) => { const { min, max } = L.bounds(t); return (max[0] - min[0]) * (max[1] - min[1]) > 0.035; });
    big.forEach((t, i) => { const { mid, min, max } = L.bounds(t), h = max[1] - min[1], tilt = (hash(i) - 0.5) * 0.25, arm = Math.abs(mid[0]) > 0.5; for (const o of arm ? [-0.3, 0.3] : [0.3]) { const p = P.plate(P.refine(t), (q) => h * 0.045 - Math.abs(q[1] - mid[1] - h * o - (q[0] - mid[0]) * tilt), { lift: 0.006, dome: 0.008, soft: 0.02 }); if (p.idx.length) gold.push(p); } });
    const crown = plantAll(body, crystals, (p, n) => (p[1] > 2.2 && n[1] > 0.5 ? { gap: 0.075, size: 0.26, width: 0.34, dir: [p[0] * 2.2, 1, (p[2] - 0.15) * 1.5], sag: 0, jitter: 0.1, lift: 0.1, paint: () => [1, 1, 1] } : null));
    const metal = plain('Gold', [0.8, 0.5, 0.13], 0.3, [0.05, 0.028, 0.004], 0.65); for (const g of gold) g.col = null; crown.col = null;
    extra.push(['Gold', L.joinParts([...gold, crown]), metal, 0.5, 0.15]);
  }
  mat('Glow_Core').setBaseColorFactor([...K.base, 1]).setEmissiveFactor(tint(K.glow, 0.85));
  list = [['Rock', body, mat('Rock'), ID === 'thach_khoi' ? 0.42 : 0.36, 0, true], ['Rock_Far', farWeld(body), plain('Rock_Far', [0.85, 0.85, 0.85], K.rough), 0, 0.12, true], ['Glow_Core', glow, mat('Glow_Core'), 0.4, 0.12], ...extra];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Roar: 'Charge', Die: 'Death' }; opt = { hit: 0.75, chargeEnd: 2 };
  if (ID === 'loi_khoi') scales = { Head: 0.92 }; if (ID === 'ngoc_khoi') scales = { Head: 1.12 };
  widen(root, 'Run', ['Thigh_L', 'Thigh_R'], 1.35);
}

if (ID === 'thuc_khoi') {
  const skinPart = part('Lava_Skin'), [body, head] = L.islands(skinPart).sort((a, b) => b.idx.length - a.idx.length), C = [0, 1.5];
  // Da thành đá đen dùng ảnh đá của chính model, bỏ vân lưới đều cũ
  const stone = (q) => { const v = 0.5 + 0.5 * noise(q[0], q[1], q[2]); return tint(mix3([0.05, 0.04, 0.045], [0.16, 0.13, 0.13], v), 0.9); };
  each(skinPart, stone); const face = each(part('Basalt'), (q, c) => tint([0.13, 0.1, 0.1], clamp(lum(c) / 0.055, 0.35, 1.8)));
  const near = ([x, y, z]) => (z > 0 ? Math.hypot(x - C[0], (y - C[1]) * 0.9) : 0.9), scales0 = P.cells(P.seedsOn(body, 0.12, () => true));
  const slab = P.plate(P.refine(body), (q) => (near(q) < 0.27 ? -0.01 : Math.min(scales0(q) - 0.011, 0.06)), { lift: 0.006, dome: 0.014, soft: 0.022, paint: (q, f) => tint(mix3([0.03, 0.024, 0.026], [0.105, 0.085, 0.085], f), 0.75 + 0.35 * noise(q[0] * 2, q[1] * 2, q[2] * 2)) });
  // Khe giữa các phiến nung đỏ dần về phía ngực
  const hot = (q) => clamp(smooth(1.15, 0.2, Math.hypot(q[0], q[1] - C[1], q[2] - 0.15)) + 0.25 * noise(q[0], q[1], q[2])), seam = L.inflate(L.clipPart(P.refine(body), (q) => (near(q) < 0.27 ? -0.01 : 0.013 * hot(q) - scales0(q))), 0.002); seam.uv = null; seam.col = null;
  // Nhật thực: đĩa đen, vành lửa trắng vàng và tia
  const chest = P.refine(P.refine(L.clipPart(body, (q) => Math.min(q[2] - 0.02, 0.36 - near(q))))), cut = (f, up) => { const p = L.inflate(L.clipPart(chest, f), up); p.uv = null; p.col = null; return p; }, R = 0.165;
  const ray = (q) => { const a = Math.atan2(q[1] - C[1], q[0]), s = Math.abs(((((a / Math.PI) * 8) % 1) + 1) % 1 - 0.5) * 2; return R + 0.035 + 0.075 * s ** 3 + 0.02 * Math.sin(a * 5 + 1); };
  const corona = cut((q) => Math.min(near(q) - R + 0.004, ray(q) - near(q)), 0.012), ring = cut((q) => 0.013 - Math.abs(near(q) - R), 0.02), disc = cut((q) => R - near(q), 0.016);
  // Sừng cong vút lên như vành mặt trời, gai lưng dài hơn
  const horns = L.joinParts(L.islands(part('Obsidian')).map((t) => { const { mid } = L.bounds(t); if (mid[1] > 1.97 && mid[2] > 0.25) { const sx = Math.sign(mid[0]); return L.mapPos(t, ([x, y, z]) => { const d = Math.max(0, Math.abs(x) - 0.04); return [sx * (0.05 + d * 1.75 - d * d * 4.2), y + d * 1.5 + d * d * 2, z - d * 0.35]; }); } return F.stretch(t, 1.45); })); horns.nor = L.weldedNormals(horns);
  mat('Lava_Skin').setBaseColorTexture(mat('Basalt').getBaseColorTexture()).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]).setRoughnessFactor(0.85);
  mat('Obsidian').setBaseColorFactor([0.035, 0.028, 0.03, 1]).setRoughnessFactor(0.25); mat('Glow_Lava').setEmissiveFactor([1, 0.72, 0.25]);
  list = [['Lava_Skin', skinPart, mat('Lava_Skin'), 0.18, 0.08, true], ['Basalt', face, mat('Basalt'), 0.5, 0.15, true], ['Slab', slab, plain('Slab', [1, 1, 1], 0.8), 0.1, 0.03, true], ['Seam', seam, plain('Seam', [0.2, 0.03, 0.005], 0.6, [1, 0.24, 0.02]), 0.2, 0.07], ['Corona', corona, plain('Corona', [0.3, 0.08, 0.01], 0.6, [1, 0.42, 0.05]), 0.42, 0.2], ['Ring', ring, plain('Ring', [0.5, 0.4, 0.2], 0.6, [1, 0.86, 0.5]), 1, 0.25], ['Disc', disc, plain('Disc', [0.004, 0.003, 0.004], 0.9), 0.15, 0.1], ['Obsidian', horns, mat('Obsidian'), 0.6, 0.2], ['Claw', part('Claw'), mat('Claw'), 0.5, 0.15], ['Glow_Lava', part('Glow_Lava'), mat('Glow_Lava'), 0.3, 0.1]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Roar: 'Charge', Die: 'Death' }; opt = { hit: 0.6, chargeEnd: 2 }; scales = { Head: 1.1 };
}

if (ID === 'bang_khoi') {
  const body = part('Body'), head = part('Head'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]);
  const shade = ([r, g, b], [x, y, z]) => {
    const l = (r + g + b) / 3, sat = b - r;
    if (r > g + 25) return [tint([70, 40, 84], clamp(l / 70, 0.5, 1.3)), [0, 0, 0]]; // trong miệng
    if (r > 185 && b < r - 25) return [tint([214, 232, 240], clamp(l / 205, 0.7, 1.05)), [10, 22, 32]]; // nanh thành băng
    if (b > 205 && sat > 60) return [[120, 200, 240], [30, 90, 130]]; // gai cũ
    const fur = smooth(52, 24, sat), frost = smooth(-0.6, 0.9, noise(x * 1.8, y * 1.2, z * 1.8));
    const hide = tint(mix3([64, 92, 124], [104, 138, 166], frost), clamp(0.45 + l / 260, 0.7, 1.2)), coat = tint(mix3([150, 186, 214], [232, 244, 250], clamp((l - 150) / 85)), 1 - 0.28 * smooth(1.2, 0.3, y));
    return [mix3(hide, coat, fur), mix3([4, 12, 24], [8, 16, 24], fur)];
  };
  const src = [await repaint(doc, 'Body', body, 2048, shade, 0.5, 0, 256), await repaint(doc, 'Head', head, 1024, shade, 0.42, 0, 256)], far = L.joinParts([farPart(body, src[0], shade), farPart(head, src[1], shade)]);
  await F.iris(mat('Eye'), [0.55, 0.9, 1], 1, 256);
  const tufts = await shards(), paint = (t, id) => mix3([0.16, 0.42, 0.7], hash(id) > 0.65 ? [0.95, 1, 1] : [0.6, 0.86, 0.98], smooth(0.05, 0.9, t));
  const spikes = F.scatter(body, joints, tufts, (p, n, j) => {
    const [x, y, z] = p, s = Math.sign(x) || 1;
    if (y > 1.75 && y < 2.75 && z < -0.02 && Math.abs(x) < 0.45 && n[2] < -0.35) return { gap: 0.17, size: 0.34 + 0.42 * smooth(1.75, 2.5, y), width: 0.62, dir: [x * 0.7, 0.95, -0.75], sag: 0, jitter: 0.35, lift: 0.3, paint };
    if (/Arm$/.test(j) && !/Fore/.test(j) && y > 2.2 && n[1] > 0.25) return { gap: 0.16, size: 0.46, width: 0.6, dir: [s * 0.75, 0.9, -0.15], sag: 0, jitter: 0.5, lift: 0.3, paint };
    if (/ForeArm$/.test(j) && y < 1.7 && Math.abs(x) > 0.82 && n[0] * s > 0.4) return { gap: 0.15, size: 0.3, width: 0.5, dir: [s, 0.55, -0.2], sag: 0, jitter: 0.4, lift: 0.3, paint };
    return null;
  });
  const beard = F.scatter(head, joints, tufts, ([x, y, z], n, j) => (y < 2.66 && y > 2.44 && z > 0.3 && n[1] < 0.35 && Math.abs(x) < 0.2 ? { gap: 0.042, size: 0.3 - Math.abs(x) * 0.7, width: 0.34, dir: [x * 0.8, -1, 0.12], sag: 0, jitter: 0.12, lift: 0.12, paint } : null));
  list = [['Body', body, mat('Body'), 0.62, 0], ['Head', head, mat('Head'), 0.9, 0], ['Eye', eyes, mat('Eye'), 0.5, 0.2], ['Ice', facet(L.joinParts([...spikes, ...beard])), plain('Ice', [1, 1, 1], 0.12, [0.03, 0.1, 0.17]), 1, 1, true], ['Far', far, plain('Far', [1, 1, 1], 0.6, [0.02, 0.04, 0.07]), 0, 0.2, true]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', 'Ground Slam': 'Attack', 'Beat Chest': 'Charge', Death: 'Death' }; opt = { hit: 1.21, chargeEnd: 2.4 }; scales = { LeftHand: 1.22, RightHand: 1.22 }; credit = ' and "Stone Golem"';
}

const parent = nodes[0].getParentNode() ?? scene, lods = [0, 1].map((lod) => list.filter((e) => e[3 + lod] > 0).map(([n, p, m, a, b, keep]) => { const r = lod ? b : a; return [n, r < 1 ? L.simplifyPart(p, r, lod ? 0.06 : 0.008) : p, m, keep]; }));
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);
F.retime(doc, buf, clips, opt);
for (const [n, s] of Object.entries(scales)) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = `"${TITLE}"${credit} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
