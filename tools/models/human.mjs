// Dựng model người từ file của vinish.dev (CC BY 4.0): ghép đầu, tóc, áo, đai rồi vẽ lại vải theo vị trí 3D.
// Dùng: node tools/models/human.mjs <thư mục file gốc> [hero|van_hac ...]
import { mkdirSync, statSync } from 'node:fs';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
const { clamp, smooth, mix, mix3 } = L;

const SRC = process.argv[2], OUT = 'client/public/models';
mkdirSync(OUT, { recursive: true });
const GOLD = [196, 150, 72], TAU = Math.PI * 2;
const LIP = 1.6;
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;

const DESIGNS = {
  hero: {
    file: 'nam_lang_tieu', title: 'Lang Tieu, nam', strip: 1, head: 'young', cape: 'shoulder', belt: true,
    base: [30, 40, 78], collar: [20, 27, 56], inner: [226, 229, 236],
    dye: (c) => { const gold = smooth(14, 60, c[0] - c[2]), l = lum(c); return mix3([30 * (0.35 + l * 3.3), 40 * (0.35 + l * 3.3), 78 * (0.42 + l * 2.7)], [c[0] * 1.06, c[1] * 0.98, c[2] * 0.82], gold); },
  },
  van_hac: {
    file: 'van_hac', title: 'Van Hac', strip: 2, head: 'old', cape: 'full', belt: false,
    base: [214, 201, 172], collar: [122, 84, 40], inner: [238, 234, 224],
    dye: (c) => [c[0] * 0.94, c[1] * 0.94, c[2] * 0.95],
  },
};

const brocade = await L.loadImage('client/public/brocade.png');
/** Dải thêu: `s` ngang 0..1, `h` độ cao từ gấu áo 0..1. */
const strip = (d, s, h) => { const m = Math.abs((((s % 2) + 2) % 2) - 1); return d.dye(brocade.at((d.strip + 0.012 + m * 0.976) / 5, clamp(1 - h, 0.002, 0.998))); };

async function build(id) {
  const d = DESIGNS[id];
  const doc = await L.io.read(`${SRC}/old-wizard.glb`), man = await L.io.read(`${SRC}/man-casual.glb`);
  const root = doc.getRoot(), get = (D, n) => L.readPart(D.getRoot().listNodes().find((x) => x.getName() === n && x.getMesh()).getMesh().listPrimitives()[0]);
  const mat = (D, n) => D.getRoot().listMaterials().find((m) => m.getName() === n);
  const young = d.head === 'young', H = young ? man : doc;
  const joints = root.listSkins()[0].listJoints().map((j) => j.getName()), headJ = joints.indexOf('Head');

  // ---- Tà áo: trộn trọng số trái, phải và hông cho mềm để không rách giữa hai chân khi chạy
  const J = (n) => joints.indexOf(n);
  const drape = (p) => {
    for (let i = 0; i < p.pos.length / 3; i++) {
      const [x, y] = [p.pos[i * 3], p.pos[i * 3 + 1]]; if (y > 1.0 || Math.abs(x) > 0.4) continue;
      const k = smooth(1.0, 0.86, y), side = smooth(-0.12, 0.12, x), leg = smooth(1.0, 0.82, y) * (0.97 - 0.2 * Math.exp(-((x / 0.05) ** 2))), low = smooth(0.66, 0.36, y) * 0.8;
      const w = new Map([[J('Hips'), 1 - leg], [J('LeftUpLeg'), leg * side * (1 - low)], [J('RightUpLeg'), leg * (1 - side) * (1 - low)], [J('LeftLeg'), leg * side * low], [J('RightLeg'), leg * (1 - side) * low]]);
      for (const m of w.keys()) w.set(m, w.get(m) * k);
      for (let q = 0; q < 4; q++) { const j = p.joints[i * 4 + q]; w.set(j, (w.get(j) ?? 0) + p.weights[i * 4 + q] * (1 - k)); }
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0);
      top.forEach(([j, v], q) => { p.joints[i * 4 + q] = j; p.weights[i * 4 + q] = v / s; });
    }
    return p;
  };

  // ---- Vải
  const robe = drape(get(doc, 'Robe')); let cape = get(doc, 'Cape');
  if (d.cape === 'shoulder') cape = L.clipPart(cape, (p) => Math.abs(p[0]) - 0.115);
  const orig = await L.loadImage(mat(doc, 'Outfit').getBaseColorTexture().getImage(), 2048);
  const isTrim = (u, v) => { const c = orig.at(u, v); return c[0] > 110 && c[0] - c[2] > 40; };
  const side = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.hypot(dx, dy); };
  const band = (x, w, body, edge = 0.0055) => (x < edge || x > w - edge ? GOLD : body);
  const cloth = (p, name, u, v) => {
    const o = orig.at(u, v), deco = isTrim(u, v) || (o[0] > 80 && o[0] > o[1] * 1.5), grain = deco ? 0.92 : clamp(0.86 + (lum(o) - 0.24) * 0.9, 0.8, 1.12), done = (c, g = grain) => c.map((x) => x * g);
    const [x, y, z] = p, ax = Math.abs(x);
    if (name === 'Cape') {
      if (isTrim(u, v)) return d.belt ? mix3(d.collar, GOLD, smooth(0.52, 0.3, lum(o)) * 0.9) : GOLD.map((c) => c * (0.7 + lum(o) * 0.6)); // nền chàm, nét vàng mảnh
      return done(strip(d, x * 5 + 0.5, 0.42 + (y - 1.29) * 0.9));
    }
    if (ax > 0.27 && y > 1.05) { // tay áo: thêu quanh cổ tay
      const a = Math.atan2(y - 1.39, z) / TAU;
      return done(strip(d, a * 4 + 0.5, clamp((0.757 - ax) * 1.45, 0, 1)));
    }
    if (d.belt && y > 1.02 && z > -0.02) { // vạt chéo: vạt trái của người mặc đè lên vạt phải
      const outer = side([0.128, 1.5], [-0.15, 1.02], p), under = side([-0.128, 1.5], [0.15, 1.02], [x, y]);
      const w = 0.046;
      if (outer > 0 && outer < w) return done(band(outer, w, strip(d, y * 6, 0.86)), 1);
      if (outer >= w) { // phía trong cổ
        if (-under >= w) return done(d.inner.map((c) => c * (Math.abs(outer - w - 0.02) < 0.0016 || Math.abs(-under - w - 0.02) < 0.0016 ? 0.72 : 1)), 1); // cổ áo lót bắt chéo
        if (-under > 0) return done(band(-under, w, strip(d, y * 6, 0.86)), 1);
      }
    }
    if (y > 1.02) return done(strip(d, x * 5 + 0.5, 0.45 + (y - 1.02) * 0.95));
    // Tà áo: dải giữa buông thẳng, hai bên thêu đối xứng
    if (z > 0 && ax < 0.082) return done(ax > 0.0755 && d.belt ? GOLD : strip(d, x / 0.151 + 0.5, (y - 0.03) * 0.92), y > 0.78 ? 0.95 : grain); // bỏ bóng của túi, sách cũ
    return done(strip(d, (Math.atan2(x, z) / TAU) * 6 + 0.5, (y - 0.03) * 1.0), y > 0.78 ? 0.95 : grain);
  };
  const rope = get(doc, 'Rope');
  const clothTex = L.paint(2048, [['Robe', robe], ['Cape', cape]], cloth, orig.data);
  mat(doc, 'Outfit').getBaseColorTexture().setImage(await L.webp(clothTex, 2048, 2048, 86)).setMimeType('image/webp');

  // ---- Đai lưng: bóc một vòng từ chính thân áo, đẩy ra ngoài, trải texture da
  const buffer = root.listBuffers()[0], items = [];
  const M = (n) => mat(doc, n);
  if (d.belt) {
    const belt = L.inflate(L.clipPart(L.clipPart(L.filterPart(robe, (m) => Math.abs(m[0]) < 0.24 && m[1] > 0.9 && m[1] < 1.14), (p) => p[1] - 0.965), (p) => 1.075 - p[1]), 0.012);
    const b = L.bounds(belt), h = b.max[1] - b.min[1];
    // Cắt UV ở lưng: đỉnh nằm hai bên đường nối được nhân đôi
    const flat = { ...belt, idx: Uint32Array.from(belt.idx.keys()) };
    for (const k of ['pos', 'nor', 'joints', 'weights']) { const s = k === 'pos' || k === 'nor' ? 3 : 4; flat[k] = new Float32Array(belt.idx.length * s); belt.idx.forEach((v, i) => { for (let j = 0; j < s; j++) flat[k][i * s + j] = belt[k][v * s + j]; }); }
    flat.uv = new Float32Array(belt.idx.length * 2);
    for (let t = 0; t < flat.idx.length; t += 3) { const a = [0, 1, 2].map((k) => Math.atan2(flat.pos[(t + k) * 3], flat.pos[(t + k) * 3 + 2]) / TAU + 0.5); if (Math.max(...a) - Math.min(...a) > 0.5) a.forEach((x, k) => { if (x < 0.5) a[k] += 1; }); a.forEach((x, k) => { flat.uv[(t + k) * 2] = x; flat.uv[(t + k) * 2 + 1] = 1 - (flat.pos[(t + k) * 3 + 1] - b.min[1]) / h; }); }
    const W = 1024, HH = 128, px = new Uint8ClampedArray(W * HH * 4);
    for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
      const v = y / HH, u = x / W, n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, grain = 0.9 + (n - Math.floor(n)) * 0.16;
      let c = [74, 46, 32];
      if (v < 0.1 || v > 0.9 || Math.abs(v - 0.27) < 0.022 || Math.abs(v - 0.73) < 0.022) c = GOLD;
      else if (v > 0.27 && v < 0.73) { // hồi văn dập nổi
        const k = (u * 34) % 1, r = Math.hypot((k - 0.5) * 1.1, (v - 0.5) * 2.1);
        c = Math.abs(r - 0.36) < 0.055 || r < 0.12 ? [168, 124, 60] : [52, 32, 24];
      }
      px.set([c[0] * grain, c[1] * grain, c[2] * grain, 255], (y * W + x) * 4);
    }
    const tex = doc.createTexture('Belt').setImage(await L.sharp(Buffer.from(px.buffer), { raw: { width: W, height: HH, channels: 4 } }).removeAlpha().webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
    const beltMat = doc.createMaterial('Leather_Belt').setBaseColorTexture(tex).setRoughnessFactor(0.5).setMetallicFactor(0.25).setDoubleSided(true);
    items.push(['Belt', flat, beltMat, 1]);
    // Mặt đai: khóa cài của áo choàng, phóng lớn
    const clasp = get(doc, 'Clasp'), cb = L.bounds(clasp);
    L.mapPos(clasp, (p) => [(p[0] - cb.mid[0]) * 1.9, 1.02 + (p[1] - cb.mid[1]) * 1.75, 0.128 + (p[2] - cb.mid[2]) * 1.0]);
    const near = nearestWeights(belt); clasp.joints.fill(0); clasp.weights.fill(0);
    for (let i = 0; i < clasp.pos.length / 3; i++) { clasp.joints.set(near.j, i * 4); clasp.weights.set(near.w, i * 4); }
    items.push(['Buckle', clasp, M('Leather'), 1]);
  } else items.push(['Rope', rope, M('Outfit'), 0.45], ['Gourd', get(doc, 'Pouch'), M('Leather'), 1], ['Clasp', get(doc, 'Clasp'), M('Leather'), 1]);
  items.push(['Robe', robe, M('Outfit'), 0.8], ['Cape', cape, M('Outfit'), 0.6], ['Shoes', L.joinParts([get(doc, 'Shoe_L'), get(doc, 'Shoe_R')]), M('Leather').clone().setName('Boots').setBaseColorFactor(d.belt ? [0.35, 0.36, 0.45, 1] : [0.75, 0.7, 0.65, 1]), 0.55]);

  // Quần vải sẫm bên trong, chỉ lộ khi chạy
  const pants = L.inflate(L.filterPart(get(man, 'Jeans'), (m) => m[1] < 0.72), d.belt ? -0.014 : -0.004); pants.uv = null;
  items.push(['Pants', pants, doc.createMaterial('Pants').setBaseColorFactor(d.belt ? [0.012, 0.015, 0.035, 1] : [0.3, 0.25, 0.18, 1]).setRoughnessFactor(0.92).setMetallicFactor(0), 0.2]);

  // ---- Đầu và tay
  const meshOf = (n) => H.getRoot().listNodes().find((x) => x.getName() === n && x.getMesh()).getMesh();
  const head = L.addMorphs(get(H, 'Head'), meshOf('Head')), eyes = L.joinParts([get(H, 'Eye_L'), get(H, 'Eye_R')]), mouth = L.addMorphs(get(H, 'Mouth'), meshOf('Mouth'));
  const copyMat = async (n) => {
    if (!young) return M(n);
    const s = mat(man, n), t = M(n); // chép texture của đầu trẻ vào vật liệu cùng tên
    for (const k of ['BaseColor', 'Normal', 'MetallicRoughness']) { const a = s[`get${k}Texture`](); if (a) { const img = await L.sharp(a.getImage()).webp({ quality: 88 }).toBuffer(); (t[`get${k}Texture`]() ?? t[`set${k}Texture`](doc.createTexture(n + k))[`get${k}Texture`]()).setImage(img).setMimeType('image/webp'); } }
    return t;
  };
  const skin = await copyMat('Skin'), eyeMat = await copyMat('Eye'), mouthMat = await copyMat('Mouth');
  if (young) {
    const src = await L.loadImage(mat(man, 'Skin').getBaseColorTexture().getImage());
    const tone = [208, 160, 138]; // tông da giữa hai gò má của ảnh gốc
    const tex = L.paint(2048, [['Head', head], ['Arm_L', get(man, 'Arm_L')], ['Arm_R', get(man, 'Arm_R')]], (p, name, u, v) => {
      const c = src.at(u, v), [x, y, z] = p, ax = Math.abs(x);
      let out = [c[0], c[1], c[2]];
      if (name === 'Head') {
        const hair = lum(c) < 0.25 && y > (z < 0 ? 1.655 : 1.64) && !(z > 0.07 && y < 1.7);
        if (hair) return [40, 34, 33];
        // Cạo sạch râu: thay vùng cằm, má dưới, cổ bằng tông da, chừa môi và lỗ mũi
        const lip = smooth(1.15, 0.8, Math.hypot(ax / 0.024, (y - LIP + 0.001) / 0.0085)) * smooth(0.05, 0.07, z);
        const dx = ax - 0.031, dy = y - 1.671, front = smooth(0.04, 0.06, z);
        const lid = smooth(1.75, 1.15, Math.hypot(dx / 0.0135, dy / 0.0075)); // vùng mí giữ bóng gốc
        const shave = Math.max(smooth(z < 0 ? 1.662 : 1.66, z < 0 ? 1.655 : 1.625, y), 0.85 * smooth(1.752, 1.735, y) * front * (1 - lid)) * (1 - lip);
        const near = smooth(0.0, 0.05, z), warm = tone.map((t, k) => t * (1 - 0.05 * (1 - near)) + (k === 0 ? 3 * smooth(1.6, 1.64, y) : 0));
        out = mix3(out, warm, shave);
        if (lip > 0) out = mix3(out, [186, 112, 104], lip * 0.55);
        // Má hồng nhẹ, mày kiếm xếch, viền mi trên kéo dài về đuôi mắt
        out = mix3(out, [214, 142, 124], 0.16 * front * smooth(1.6, 0.4, Math.hypot((ax - 0.045) / 0.02, (y - 1.64) / 0.014)));
        const t = clamp((ax - 0.0125) / 0.041), by = 1.6875 + 0.0072 * smooth(0, 0.72, t) - 0.0038 * smooth(0.7, 1, t), half = 0.0036 * smooth(-0.08, 0.2, t) * (1 - 0.8 * smooth(0.45, 1, t)) + 0.0004;
        const hairs = 0.82 + 0.18 * Math.sin(ax * 5200 + y * 3800);
        if (ax > 0.0115 && ax < 0.0545) out = mix3(out, [44, 34, 32], front * hairs * smooth(half * 1.5, half * 0.6, Math.abs(y - by)));
        const lash = 1.671 + 0.0068 * (1 - (dx / 0.0155) ** 2) + dx * 0.12;
        if (dx > -0.014 && dx < 0.0175) out = mix3(out, [30, 22, 22], front * 0.92 * smooth(0.0021, 0.0009, Math.abs(y - lash)));
        out = out.map((q, k) => q * [1.03, 1.05, 1.07][k]);
      } else out = mix3(out, tone, 0.35).map((q, k) => q * [1.03, 1.05, 1.07][k]);
      return out;
    }, src.data);
    skin.getBaseColorTexture().setImage(await L.webp(tex, 2048, 1024, 90)).setMimeType('image/webp');
    // Gương mặt trẻ, thanh hơn: cằm thon, mũi nhỏ lại, mắt mở hơn một chút
    const shape = (p) => {
      let [x, y, z] = p;
      const low = smooth(1.655, 1.57, y) * smooth(1.47, 1.53, y);
      x *= 1 - 0.15 * low - 0.03 * smooth(1.69, 1.63, y) * smooth(1.5, 1.56, y); z -= 0.004 * low * smooth(0.05, 0.1, z);
      z -= 0.0035 * smooth(1.675, 1.688, y) * smooth(1.71, 1.698, y) * smooth(0.07, 0.09, z); // gờ mày bớt nhô
      { const m = smooth(1.575, 1.588, y) * smooth(1.622, 1.608, y) * smooth(0.05, 0.08, z); x *= 1 - 0.1 * m; } // miệng gọn
      const nose = smooth(0.026, 0.006, Math.abs(x)) * smooth(0.093, 0.108, z) * smooth(1.605, 1.625, y) * smooth(1.7, 1.67, y);
      x *= 1 - 0.3 * nose; z -= 0.008 * nose;
      const s = Math.sign(x), ex = 0.031 * s, dx = x - ex, dy = y - 1.671, r = Math.hypot(dx, dy * 1.3), k = smooth(0.03, 0.008, r) * smooth(0.03, 0.06, z);
      return [x + dx * k * 0.2, y + dy * k * 0.12 + dx * s * k * 0.13, z]; // mắt dài, đuôi hơi xếch
    };
    for (const q of [head, eyes, mouth]) L.mapPos(q, shape);
    // Bốn dáng mặt để game trộn theo khuôn mặt người chơi chọn
    const SH = [
      ([x, y, z]) => { const k = smooth(1.665, 1.6, y) * smooth(1.48, 1.54, y); return [x * 0.16 * k, -0.003 * k * smooth(0.04, 0.08, z), 0]; },
      ([x, y, z]) => { const s = Math.sign(x), dx = x - 0.031 * s, dy = y - 1.671, k = smooth(0.026, 0.008, Math.hypot(dx, dy)) * smooth(0.03, 0.06, z); return [dx * 0.06 * k, -dy * 0.3 * k + dx * s * 0.14 * k, 0]; },
      ([x, y, z]) => { const k = smooth(1.676, 1.688, y) * smooth(1.715, 1.7, y) * smooth(0.06, 0.08, z); return [0, -0.0045 * k * smooth(0.05, 0.012, Math.abs(x)), 0.003 * k]; },
      ([x, y, z]) => { const k = smooth(0.03, 0.008, Math.abs(x)) * smooth(0.09, 0.104, z) * smooth(1.605, 1.625, y) * smooth(1.69, 1.66, y); return [x * 0.3 * k, 0, 0.005 * k]; },
    ];
    for (const q of [head, eyes, mouth]) SH.forEach((f, j) => { const m = (q['m' + (j + 3)] = new Float32Array(q.pos.length)); for (let i = 0; i < m.length; i += 3) m.set(f([q.pos[i], q.pos[i + 1], q.pos[i + 2]]), i); });
    skin.setNormalScale(0.45);
  } else for (const t of ['BaseColor', 'Normal', 'MetallicRoughness']) { const x = skin[`get${t}Texture`](); x.setImage(await L.reWebp(x.getImage(), 1024)).setMimeType('image/webp'); }
  items.push(['Head', L.filterPart(head, (m) => m[1] > 1.44), skin, 0.5], ['Eyes', eyes, eyeMat, 0.5], ['Mouth', mouth, mouthMat, 0.35]);
  const hands = L.joinParts([get(H, 'Arm_L'), get(H, 'Arm_R')]);
  items.push(['Hands', L.filterPart(hands, (m) => Math.abs(m[0]) > 0.64), skin, 0.55]);

  // ---- Mảnh trang bị: cắt từ chính áo, giày, đầu rồi phồng ra; game bật theo món đang mặc
  if (young) {
    const px = new Uint8ClampedArray(256 * 256 * 4);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { // phiến giáp so le, viền vàng, đinh tán
      const row = Math.floor(y / 64), X = (x + (row % 2) * 32) % 64, Y = y % 64, edge = Math.min(X, 63 - X, 63 - Y), curve = Y > 40 ? (X - 32) ** 2 / 60 - (63 - Y) : -9;
      const shade = 0.72 + 0.28 * (1 - Y / 64) - 0.1 * Math.abs(X - 32) / 32;
      let c = [118, 124, 134].map((k) => k * shade); if (edge < 3 || (curve > -4 && curve < 0)) c = GOLD.map((k) => k * 0.85); if (edge < 1 || curve >= 0) c = [26, 28, 34]; if (Math.hypot(X - 32, Y - 12) < 4) c = GOLD;
      px.set([...c, 255], (y * 256 + x) * 4);
    }
    const plate = doc.createMaterial('Armor').setBaseColorTexture(doc.createTexture('Plate').setImage(await L.webp(px, 256, 256, 90)).setMimeType('image/webp')).setRoughnessFactor(0.42).setMetallicFactor(0.3).setDoubleSided(true);
    const wrap = (p, k, off) => { // trải trụ quanh trục đứng qua `off`, mật độ k ô/m
      const f = { ...p, idx: Uint32Array.from(p.idx.keys()), m0: null }; const n = p.idx.length;
      p.nor = L.weldedNormals(p);
      for (const q of ['pos', 'nor', 'joints', 'weights']) { const w = q === 'pos' || q === 'nor' ? 3 : 4; f[q] = new Float32Array(n * w); p.idx.forEach((v, i) => { for (let j = 0; j < w; j++) f[q][i * w + j] = p[q][v * w + j]; }); }
      f.uv = new Float32Array(n * 2);
      for (let t = 0; t < n; t += 3) { const a = [0, 1, 2].map((q) => { const x = f.pos[(t + q) * 3]; return Math.atan2(x - Math.sign(x) * off, f.pos[(t + q) * 3 + 2]) / TAU + 0.5; }); if (Math.max(...a) - Math.min(...a) > 0.5) a.forEach((x, q) => { if (x < 0.5) a[q] += 1; }); a.forEach((x, q) => f.uv.set([x * k[0], -f.pos[(t + q) * 3 + 1] * k[1]], (t + q) * 2)); }
      return f;
    };
    const base = L.clonePart(robe), torso = [(p) => p[1] - 1.075, (p) => 1.37 - p[1] - 0.09 * smooth(0.09, 0, Math.abs(p[0])) * (p[2] > 0 ? 1 : 0), (p) => 0.19 - Math.abs(p[0])].reduce((a, f) => L.clipPart(a, f), base);
    items.push(['Armor_Chest', wrap(L.inflate(torso, 0.013), [6, 9], 0), plate, 0.9]);
    const cap = [(p) => Math.abs(p[0]) - 0.165, (p) => 0.335 - Math.abs(p[0]), (p) => p[1] - 1.345].reduce((a, f) => L.clipPart(a, f), base);
    items.push(['Armor_Shoulder', wrap(L.inflate(cap, ([x]) => 0.03 - 0.05 * Math.abs(Math.abs(x) - 0.25)), [5, 11], 0.25), plate, 0.9]);
    const shin = L.clipPart(L.joinParts([get(doc, 'Shoe_L'), get(doc, 'Shoe_R')]), (p) => p[1] - 0.17);
    items.push(['Armor_Shin', wrap(L.inflate(shin, 0.009), [3, 9], 0.1), plate, 0.6]);
    const ring = L.inflate(L.clipPart(L.clipPart(get(H, 'Head'), (p) => p[1] - 1.722 - 0.012 * smooth(0, 0.1, p[2])), (p) => 1.741 + 0.012 * smooth(0, 0.1, p[2]) - p[1]), 0.013); ring.m0 = null;
    const cloth2 = doc.createMaterial('Headband').setBaseColorFactor([0.02, 0.03, 0.08, 1]).setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true);
    ring.uv = null; items.push(['Headband', ring, cloth2, 0.6]);
  }

  // ---- Tóc: các lọn tóc dài của mẫu gốc
  const strands = L.islands(get(doc, 'Hair'));
  const isBeard = (b) => b.mid[2] > 0.02 && b.mid[1] < 1.655;
  let hair = strands.filter((s) => !(young && isBeard(L.bounds(s))));
  const back = strands.filter((s) => { const b = L.bounds(s); return b.mid[2] < -0.02 && b.max[1] - b.min[1] > 0.16; });
  /** Bó `want` lọn dọc theo đường cong; `high` là đuôi ngựa xòe, còn lại là búi hoặc đuôi thấp gọn. */
  const bundle = (curve, want, high) => {
    const out = [];
    const at = (t) => { const n = curve.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, P = (k) => curve[clamp(k, 0, n)], [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * f ** 3)); };
    for (let i = 0; i < want; i++) {
      const s = L.clonePart(back[Math.floor((i * back.length) / want)]), b = L.bounds(s), a = i * 2.39996, r = Math.sqrt((i + 0.5) / want), len = 0.82 + 0.18 * ((i * 7) % 11) / 10;
      // Trục của lọn gốc theo độ cao, để uốn lọn theo đường cong mới mà giữ bề ngang
      const bins = Array.from({ length: 9 }, () => [0, 0, 0]);
      for (let q = 0; q < s.pos.length; q += 3) { const k = Math.round(((b.max[1] - s.pos[q + 1]) / (b.max[1] - b.min[1])) * 8); bins[k][0] += s.pos[q]; bins[k][1] += s.pos[q + 2]; bins[k][2]++; }
      L.mapPos(s, (p) => {
        const t0 = (b.max[1] - p[1]) / (b.max[1] - b.min[1]), k = axis(bins, t0 * 8), t = high && i % 5 > 2 ? 0.42 + 0.58 * t0 : t0, c = at(t * len), rad = high ? 0.016 + 0.05 * smooth(0.12, 0.6, t) * (1 - 0.45 * smooth(0.75, 1, t)) : 0.012 + 0.024 * Math.sin(Math.PI * t);
        const w = (p[0] - k[0]) * mix(0.3, 1.2, smooth(0, 0.35, t)), q = p[2] - k[1];
        return [c[0] + Math.cos(a) * r * rad * 1.15 - Math.sin(a) * w, c[1] + q * 0.6 + (t < 0.4 ? Math.sin(a) * r * rad * 0.8 : 0), c[2] + Math.sin(a) * r * rad * 0.8 + Math.cos(a) * w];
      });
      out.push(s);
    }
    return out;
  };
  const BUN = [[0, 1.775, -0.045], [0, 1.832, -0.07], [0, 1.815, -0.125], [0, 1.74, -0.145], [0, 1.64, -0.14]];
  /** Kiểu tóc: tên mảnh → [các lọn, tỉ lệ giữ lưới]. */
  const styles = young ? {
    Hair_Slick: slick(hair, head), Hair_Loose: hair.map(loosen), Hair_Crop: L.islands(get(man, 'Hair')),
    Hair_Tail: bundle([[0, 1.768, -0.055], [0, 1.852, -0.09], [0, 1.808, -0.165], [0, 1.6, -0.205], [0, 1.2, -0.215]], 104, true),
    Hair_Low: bundle([[0, 1.66, -0.1], [0, 1.625, -0.15], [0, 1.52, -0.18], [0, 1.36, -0.2], [0, 1.12, -0.215]], 60, false),
    Hair_Bun: bundle(BUN, 40, false),
  } : { Hair: [...hair, ...bundle(BUN, 40, false)] };
  const onHead = (list, name) => {
    const h = L.joinParts(list); h.m0 = null;
    h.nor = headNormals(h); h.joints.fill(0); h.weights.fill(0);
    for (let i = 0; i < h.pos.length / 3; i++) { h.joints[i * 4] = headJ; h.weights[i * 4] = 1; }
    return h;
  };
  M('Hair').getBaseColorTexture().setImage(await (await L.recolor(M('Hair').getBaseColorTexture().getImage(), (c) => (young ? Array(3).fill(95 + 160 * lum(c)) : c.map((x) => x * 0.93)))).webp({ quality: 86, alphaQuality: 90 }).toBuffer()).setMimeType('image/webp');
  if (!young) eyeMat.getBaseColorTexture().setImage(await (await L.recolor(eyeMat.getBaseColorTexture().getImage(), (c) => (c[2] > c[0] + 12 ? [c[2] * 0.62, c[2] * 0.42, c[2] * 0.26] : c))).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
  M('Outfit').setOcclusionTexture(null); // bóng của túi, sách cũ
  M('Hair').setDoubleSided(true).setAlphaCutoff(0.35);
  for (const [n, list] of Object.entries(styles)) items.push([n, onHead(list), M('Hair'), 1]);
  // Quan vàng cài búi tóc: khóa cài đặt trước gốc đuôi tóc
  const crown = get(doc, 'Clasp'), cc = L.bounds(crown);
  L.mapPos(crown, (p) => [(p[0] - cc.mid[0]) * 1.25, (young ? 1.803 : 1.815) + (p[1] - cc.mid[1]) * 1.15, (young ? -0.04 : -0.028) + (p[2] - cc.mid[2]) * 0.8]);
  crown.joints.fill(0); crown.weights.fill(0); for (let i = 0; i < crown.pos.length / 3; i++) { crown.joints[i * 4] = headJ; crown.weights[i * 4] = 1; }
  items.push(['Crown', crown, M('Leather'), 1]);

  // ---- Ghi lại tài liệu: LOD0 và LOD1, chung một bộ xương
  // Bỏ hàng cúc và viền kiểu Tây còn hằn trong normal map của thân áo
  const nm = M('Outfit').getNormalTexture(), capeUv = new Uint8Array(512 * 512);
  L.paint(512, [['Cape', get(doc, 'Cape')], ['Rope', rope]], (p, n, u, v) => { capeUv[Math.floor(v * 512) * 512 + Math.floor(u * 512)] = 1; return null; });
  nm.setImage(await (await L.recolor(nm.getImage(), (c, a, u, v) => { const o = orig.at(u, v); return !capeUv[Math.floor(v * 512) * 512 + Math.floor(u * 512)] && o[0] > 70 && o[0] > o[2] * 1.25 ? [128, 128, 255] : c; }, 2048)).png().toBuffer());
  for (const t of ['Normal', 'MetallicRoughness']) { const x = M('Outfit')[`get${t}Texture`](); x.setImage(await L.reWebp(x.getImage(), 1024)).setMimeType('image/webp'); }
  if (young) for (const t of ['Normal', 'MetallicRoughness']) { const x = skin[`get${t}Texture`](); x.setImage(await L.reWebp(x.getImage(), 1024)).setMimeType('image/webp'); }
  for (const t of ['BaseColor', 'Normal', 'MetallicRoughness']) { const x = M('Leather')[`get${t}Texture`](); x.setImage(await L.reWebp(x.getImage(), 512)).setMimeType('image/webp'); }
  const scene = root.listScenes()[0], skinDef = root.listSkins()[0];
  for (const n of root.listNodes()) if (n.getMesh()) n.dispose();
  for (const a of root.listAnimations()) a.dispose();
  let tris = [0, 0];
  for (const [name, part, material, ratio] of items) for (const lod of [0, 1]) {
    if (lod && ['Mouth', 'Crown', 'Buckle', 'Gourd', 'Clasp', 'Eyes', 'Hair_Low', 'Hair_Bun', 'Headband'].includes(name)) continue;
    const src = lod && styles[name] ? onHead(styles[name].filter((_, i) => i % 3 === 0)) : part;
    const p = L.simplifyPart(src, lod ? (styles[name] ? 0.6 : ratio * 0.28) : ratio, lod ? 0.06 : 0.012);
    tris[lod] += p.idx.length / 3;
    if (lod) p.m0 = null;
    const mesh = doc.createMesh(name).addPrimitive(L.writePrim(doc, buffer, p, material));
    if (p.m0) mesh.setWeights(L.morphNames(p).map(() => 0)).setExtras({ targetNames: L.morphNames(p) });
    scene.addChild(doc.createNode(lod ? `${name}_LOD1` : name).setMesh(mesh).setSkin(skinDef));
  }
  // Màu tóc nằm ở vật liệu để game đổi theo lựa chọn của người chơi
  if (young) M('Hair').setBaseColorFactor([0.0095, 0.0075, 0.009, 1]);
  scene.setName(d.title);
  root.getAsset().copyright = '"Old Wizard" and "Casual Man" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
  await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const f = `${OUT}/${d.file}.glb`; await L.io.write(f, doc);
  console.log(f, 'tam giác', tris.map(Math.round), Math.round(statSync(f).size / 1024) + ' KB');
}
/** Vuốt tóc ôm sát sọ và lượn ra sau gáy để buộc cao, thay vì rủ xuống hai bên. */
function slick(list, head) {
  const C = [0, 1.69, -0.008], NU = 48, NV = 24, grid = new Float32Array(NU * NV);
  const dir = (p) => { const v = p.map((x, k) => x - C[k]), r = Math.hypot(...v) || 1; return [(Math.atan2(v[0], v[2]) / TAU + 0.5) * NU, (Math.acos(clamp(v[1] / r, -1, 1)) / Math.PI) * NV, r]; };
  for (let i = 0; i < head.pos.length; i += 3) { const p = [...head.pos.slice(i, i + 3)]; if (p[1] < 1.56 || Math.abs(p[0]) > 0.082) continue; const [u, v, r] = dir(p), k = (Math.floor(v) % NV) * NU + (Math.floor(u) % NU); grid[k] = Math.max(grid[k], r); }
  let g = grid; for (let n = 0; n < 4; n++) { const o = new Float32Array(g.length); for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { let a = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const V = v + y; if (V < 0 || V >= NV) continue; const q = g[V * NU + ((u + x + NU) % NU)]; if (q) { a += q; w++; } } o[v * NU + u] = w ? a / w : 0; } g = o; }
  const skull = (u, v) => { const u0 = Math.floor(u - 0.5), v0 = clamp(Math.floor(v - 0.5), 0, NV - 2), fu = u - 0.5 - u0, fv = clamp(v - 0.5 - v0), G = (a, b) => g[b * NU + ((a + NU) % NU)]; return mix(mix(G(u0, v0), G(u0 + 1, v0), fu), mix(G(u0, v0 + 1), G(u0 + 1, v0 + 1), fu), fv); };
  return list.map((s0, n) => {
    const s = L.clonePart(s0);
    return L.mapPos(s, ([x, y, z]) => {
      const low = 0.23 * (1 - Math.exp(-Math.max(0, 1.755 - y) / 0.23)), Y = 1.755 - low * 0.62, Z = z - low * 0.62;
      const [u, v, r] = dir([x, Y, Z]), R = skull(u, v) || 0.1, want = Math.min(r, R + 0.01 + 0.006 * ((n * 5) % 7) / 7), over = Math.max(want, R + 0.007), k = over / r;
      return [x * k, C[1] + (Y - C[1]) * k, C[2] + (Z - C[2]) * k];
    });
  }).filter((s) => { for (let i = 0; i < s.pos.length; i += 3) if (s.pos[i + 2] > 0.055 && s.pos[i + 1] < 1.738) return false; return true; }) // bỏ sợi vướng trán
    .map((s) => L.clipPart(s, (p) => p[1] - 1.632)).filter((s) => s.idx.length);
}
/** Tóc xõa: kéo các lọn phía sau dài xuống lưng, hai bên ép gần mặt. */
function loosen(s) {
  return L.mapPos(L.clonePart(s), ([x, y, z]) => { const low = Math.max(0, 1.66 - y), back = smooth(0.03, -0.05, z); return [x * (1 - 0.16 * smooth(1.72, 1.6, y)), y - low * back * 1.5, z - low * back * 0.42]; });
}
/** Tâm lọn tóc ở ô `f`, nội suy giữa các ô có điểm để lọn không gấp khúc. */
function axis(bins, f) { const ok = bins.map((b, i) => [i, b[0] / b[2], b[1] / b[2], b[2]]).filter((b) => b[3]); let a = ok[0], c = ok[ok.length - 1]; for (const b of ok) { if (b[0] <= f) a = b; else { c = b; break; } } if (c[0] <= f) return [c[1], c[2]]; const t = clamp((f - a[0]) / (c[0] - a[0] || 1)); return [mix(a[1], c[1], t), mix(a[2], c[2], t)]; }
function nearestWeights(p) { let best = 0, z = -9; for (let i = 0; i < p.pos.length / 3; i++) if (Math.abs(p.pos[i * 3]) < 0.03 && p.pos[i * 3 + 2] > z) { z = p.pos[i * 3 + 2]; best = i; } return { j: [...p.joints.slice(best * 4, best * 4 + 4)], w: [...p.weights.slice(best * 4, best * 4 + 4)] }; }
/** Pháp tuyến tóc tỏa từ giữa đầu ra để mảng tóc sáng đều, không loang lổ theo từng lá. */
function headNormals(p) { const out = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const y = p.pos[i + 1], v = [p.pos[i], (y - 1.68) * (y > 1.68 ? 1 : 0.25), p.pos[i + 2] + 0.01], l = Math.hypot(...v) || 1; out.set(v.map((x) => x / l), i); } return out; }

for (const id of process.argv.length > 3 ? process.argv.slice(3) : Object.keys(DESIGNS)) await build(id);
