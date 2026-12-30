// Khách qua đường trong kỳ ngộ, hành thương và cốt truyện riêng, dựng từ model của vinish.dev (CC BY 4.0) như dân làng (`villagers.mjs`):
//  lao_an_xin: lão ăn xin gậy trúc.   ho_phuc: thương nhân Hồ Phúc.   dan_lang: dân làng bị thương.   ngoc_thao: nữ hành thương Ngọc Thảo.
// Dùng: node tools/models/wayfarers.mjs <thư mục file gốc> <tên người>
import * as L from './lib.mjs';
import { kit } from './kit.mjs';
import { maidenShape, maidenEye, maidenPaint, framing } from './maiden.mjs';
import { hairMaterial } from './hair.mjs';
const { clamp, smooth, mix3 } = L, TAU = Math.PI * 2;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`, FEMALE = ID === 'ngoc_thao';
const { lum, open, doc, wizard, man, woman, joints, REST, wizardRest, node, take, robe0, cape0, matOf, texture, bring, plain, pattern, cloth, clip, renew, soft, noise, hide, sash, stick, EY, line, face, carve, back, strands, grayHair, bunOf, hairCap, seat, hairdresser, items, skinItems, collar, drape, armY, armZ, write } = await kit(SRC, ID, FEMALE);
let TITLE = '';
const around = (p) => Math.atan2(p[0], p[2]);
/** Mép rách: độ sâu răng cưa không đều theo vị trí quanh thân. */
const torn = (a) => 0.045 * Math.abs(Math.sin(a * 5.3 + 1)) + 0.03 * Math.abs(Math.sin(a * 13.7)) + 0.018 * noise(Math.round(a * 26), 3);
/** Vải thô: sợi ngang dọc, ngả màu không đều. */
const hemp = (c, p, k = 1) => c.map((v) => v * k * (0.82 + 0.2 * soft(p[0] * 26, p[1] * 19) + 0.05 * Math.sin(p[1] * 1500) + 0.05 * Math.sin((p[0] + p[2]) * 1500)));
const bareEdge = L.bounds(robe0).max[0];
/** Khăn, mũ ôm đầu: bóc phần đỉnh đầu rồi phồng ra. */
const headwear = (head, low, high, up, tuck = 0) => { const r = L.inflate(clip(L.clonePart(head), (p) => p[1] + EY - low(p), (p) => high - p[1] - EY), (p) => up - tuck * smooth(0.03, 0, p[1] + EY - low(p))); r.m0 = null; r.uv = null; return stick(renew(r), 'Head'); };
const dyedRanger = async (r, name, tint) => {
  const m = await bring(r, 'Outfit', 512, name), img = matOf(r, 'Outfit').getBaseColorTexture().getImage();
  return m.setBaseColorTexture(texture(name + '_c', await (await L.recolor(img, (c) => tint.map((v) => v * (0.45 + lum(c) * 1.9)), 512)).webp({ quality: 86 }).toBuffer())).setDoubleSided(true);
};
/** Tóc chải ngược của người chơi nam, có chân tóc. */
const manHair = async (head, tint) => { items.push(await hairCap(head, tint), ['Hair', seat(hairdresser(head).swept()), await hairMaterial(doc, tint), 0.8]); };

if (ID === 'lao_an_xin') {
  TITLE = '"Bamboo Staff" by SunsetScorpion (https://sketchfab.com/3d-models/666e3cecdbc445a39e0852c0c2482df5, CC BY 4.0); "Old Wizard" and "Casual Man"';
  const tan = [176, 126, 96];
  const f = await face(wizard, { tone: tan, bump: 0.9, iris: [84, 58, 38], shape: (x, y, z) => [x, y, z], paint: (c, x, y, z) => mix3(c, tan, 0.3).map((v) => v * (0.9 + 0.12 * soft(x * 60, y * 50)) * (1 - 0.12 * smooth(1.6, 1.55, y))) });
  const PATCH = [[-0.09, 1.24, 0.05, 0.06, [104, 92, 112]], [0.1, 0.86, 0.06, 0.075, [128, 88, 58]], [-0.12, 0.62, 0.055, 0.06, [82, 96, 84]], [0.16, 0.55, 0.05, 0.05, [140, 122, 88]]];
  const sleeve = (p) => (Math.abs(p[0]) > 0.24 && p[1] > 1.1 ? 0.6 - 1.1 * torn(Math.atan2(p[1] - armY, p[2] - armZ)) - Math.abs(p[0]) : 9), hem = (p) => p[1] - 0.36 - 1.5 * torn(around(p) + 0.6);
  const slit = (p) => (p[2] > 0 && p[1] < 0.98 ? Math.abs(p[0] + 0.03) - 0.09 * (0.98 - p[1]) : 9);
  const coat = renew(clip(drape(L.clonePart(robe0)), sleeve, hem, slit));
  const coatMat = await cloth('Outfit', [coat], 2048, (p) => {
    const [x, y, z] = p, e = Math.min(sleeve(p), hem(p), slit(p)), c = collar(p, { top: 1.5, waist: 1.02, w: 0.04, trim: [70, 60, 48], body: [84, 72, 58], inner: [150, 138, 116] }); if (c) return hemp(c, p);
    for (const [px, py, w, h, col] of PATCH) for (const s of [1, -1]) if (z * s > 0) { const d = Math.max(Math.abs(x * s - px) - w * 0.9, Math.abs(y - py + 0.12 * (x * s - px)) - h * 0.8); if (d < 0) return d > -0.007 ? hemp(Math.sin((x + y) * 520) > 0 ? [208, 196, 168] : col, p, 0.9) : hemp(col, p, 1.05); }
    return hemp([118, 108, 88], p, (0.72 + 0.34 * smooth(0.3, 1.0, y)) * (e < 0.02 ? 0.72 : 1));
  }, 0.95);
  const rags = await cloth('Outfit_2', [cape0], 512, (p) => hemp([92, 82, 72], p, 0.95)), shawl = renew(clip(L.inflate(L.clonePart(cape0), 0.012), (p) => p[1] - 1.27 - 0.8 * torn(around(p)) - 0.1 * smooth(0.1, 0.26, p[0])));
  const legs = L.inflate(L.filterPart(take(man, 'Jeans'), (m) => m[1] < 0.8), 0.004), trousers = clip(legs, (p) => p[1] - 0.2 - 0.9 * torn(around([p[0] - Math.sign(p[0]) * 0.09, 0, p[2]]))); trousers.uv = null;
  const shoe = await bring(wizard, 'Leather', 256, 'Leather_Shoe'); shoe.setBaseColorFactor([0.75, 0.66, 0.5, 1]);
  const boots = L.joinParts([take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), wraps = renew(L.inflate(clip(L.clonePart(boots), (p) => p[1] - 0.1), 0.004)); wraps.uv = null;
  items.push(['Robe', coat, coatMat, 0.75], ['Shawl', shawl, rags, 0.6], ['Belt', sash(coat, 1.0, 1.05, 0.016), await hide('Leather_Belt', [92, 74, 52], [120, 100, 70]), 0.8], ['Trousers', trousers, plain('Rags', [0.075, 0.062, 0.045], 0.95), 0.3], ['Shoes', clip(boots, (p) => 0.13 - p[1]), shoe, 0.5], ['Wraps', wraps, plain('Wraps', [0.13, 0.105, 0.075], 0.95), 0.4], ['Pouch', L.mapPos(take(wizard, 'Pouch'), ([x, y, z]) => [x, y, z + 0.012]), await bring(wizard, 'Leather', 512), 1]);
  skinItems(f, 0);
  const arms = await face(man, { tone: tan, even: 0.6, lip: tan, lipK: 0, lipY: 1.6, blush: tan, blushK: 0, brow: { len: 0.01, y: 1.68, arch: 0, drop: 0, w: 0.001, c: tan, k: 0 }, lash: 0, lashY: 0, lashW: 0.001, iris: [84, 58, 38], fringe: 0, bump: 0.7, shape: (x, y, z) => [x, y, z] });
  items.push(['Hands', L.filterPart(L.joinParts(arms.arms), (m) => Math.abs(m[0]) > 0.42), arms.skin, 0.55]);
  // Râu tóc rối: lay từng lọn lệch nhau, tóc xõa hai bên
  const hm = (await grayHair(wizard, 'Hair_c')).setBaseColorFactor([0.42, 0.4, 0.37, 1]);
  items.push(['Hair', strands.map((s, i) => { const b = L.bounds(s), k = 1 + 0.12 * Math.sin(i * 2.1); return L.mapPos(L.clonePart(s), ([x, y, z]) => { const l = clamp((b.max[1] - y) / 0.16); return [x + 0.013 * l * Math.sin(i * 1.7 + y * 40), b.max[1] - (b.max[1] - y) * k, z + 0.01 * l * Math.cos(i * 2.9 + y * 34)]; }); }), hm, 1], await bunOf([0.015, 1.8, -0.06], [1.0, 1.05, 1.0], [0.34, 0.32, 0.3], -0.9));
  items.push(['Band', headwear(f.head, (p) => 1.722 + 0.012 * smooth(0, 0.1, p[2]), 1.748, 0.021), plain('Band', [0.12, 0.085, 0.06], 0.95), 0.7]);
  // Gậy trúc giắt chéo sau lưng
  const bamboo = (await L.io.read('client/public/models/truong.glb')).getRoot(), sn = node(bamboo, 'Staff_T1'), M = sn.getWorldMatrix(), spine = REST[joints.indexOf('Spine2')];
  for (const [i, pr] of sn.getMesh().listPrimitives().entries()) {
    const p = L.readPart(pr), n = pr.getMaterial().getName(); L.mapPos(p, (q) => { const w = [0, 1, 2].map((k) => M[k] * q[0] + M[4 + k] * q[1] + M[8 + k] * q[2] + M[12 + k]), t = w[0] - 0.05; return [spine[0] + 0.03 - 0.44 * t + 0.9 * w[1], spine[1] - 0.12 + 0.9 * t + 0.44 * w[1], spine[2] - 0.235 + w[2]]; });
    p.nor = L.weldedNormals(p); items.push([`Gay_${i}`, stick(p, 'Spine2'), await bring(bamboo, n, 256, n), 0.6]);
  }
}

if (ID === 'ho_phuc') {
  TITLE = '"Casual Man", "Forest Ranger", "Average Woman" and "Old Wizard"'; const ranger = await open('forest-ranger');
  const D = { tone: [214, 160, 130], even: 0.4, shave: true, lipY: 1.6, lip: [176, 98, 88], lipK: 0.5, blush: [214, 118, 96], blushK: 0.34, brow: { len: 0.036, y: 1.688, arch: 0.007, drop: 0.004, w: 0.0036, c: [34, 26, 24], k: 0.95 }, lash: 0.75, lashY: 0.0062, lashW: 0.0013, iris: [70, 44, 26], fringe: 0, bump: 0.4,
    scalp: () => [36, 30, 28], shape: carve({ jaw: -0.17, ridge: -0.001, lipY: 1.6, smile: 0.0034, mouth: -0.04, nose: -0.06, noseZ: 0, eye: [0.02, -0.08, 0] }) };
  D.extra = (c, x, y, z, front) => { const a = Math.abs(x), hair = Math.max(line(a, y, [[0.002, 1.6135], [0.015, 1.611], [0.028, 1.6035], [0.034, 1.606]], 0.0036), smooth(1.25, 0.5, Math.hypot(a / 0.0085, (y - 1.576) / 0.0125))), laugh = line(a, y, [[0.02, 1.632], [0.032, 1.617], [0.036, 1.6]], 0.0026) * 0.35; return mix3(mix3(c, [150, 92, 72], laugh * front), [30, 23, 21], front * hair * (0.82 + 0.18 * Math.sin(x * 4600 + y * 2400))); };
  const f = await face(man, D);
  const plump = ([x, y, z]) => { const m = smooth(0.35, 0.95, y) * smooth(1.48, 1.26, y), a = Math.abs(x); if (a > 0.24 && y > 1.1) return [x, y, z]; return [x * (1 + 0.24 * m), y, z * (1 + 0.24 * m) + (z > 0 ? 0.08 * Math.exp(-(((y - 1.07) / 0.17) ** 2)) * smooth(0.21, 0.04, a) : 0)]; };
  const cuff = (p) => (Math.abs(p[0]) > 0.5 && p[1] > 1.1 ? bareEdge - Math.abs(p[0]) : 9), base = renew(L.mapPos(drape(L.clonePart(robe0)), plump));
  const brown = (p, k = 1) => { const o = pattern(0, (around(p) / TAU) * 6 + 0.5, p[1] - 0.03); return mix3([92, 56, 34].map((v) => v * (0.6 + o.l * 0.9) * k), [206, 158, 84], o.gold * 0.5); };
  const robeMat = await cloth('Outfit', [base], 2048, (p) => { const c = collar(p, { top: 1.5, waist: 1.04, w: 0.042, trim: [214, 166, 78], body: [74, 40, 26], inner: [236, 226, 204] }); if (c) return c; const e = Math.min(cuff(p), p[1] - 0.03); return e < 0.008 || (e > 0.05 && e < 0.055) ? [214, 166, 78] : e < 0.05 ? [74, 40, 26] : brown(p, 1.05); });
  // Áo khoác gấm cộc tay, xẻ trước, viền chỉ vàng
  const arm = (p) => (p[1] > 1.12 ? 0.3 - Math.abs(p[0]) : 9), open2 = (p) => (p[2] > 0 ? Math.abs(p[0]) - 0.035 - 0.05 * smooth(1.45, 0.9, p[1]) : 9), hem = (p) => p[1] - 0.56;
  const vest = renew(L.inflate(clip(base, arm, open2, hem), ([x, y]) => 0.014 + 0.014 * smooth(0.12, 0.2, Math.abs(x)) * smooth(1.15, 1.3, y)));
  const vestMat = await cloth('Outfit_2', [vest], 2048, (p) => { const e = Math.min(arm(p), open2(p), hem(p)), o = pattern(1, (around(p) / TAU) * 6 + 0.5, p[1] - 0.35); return e < 0.007 || (e > 0.03 && e < 0.034) ? [226, 178, 92] : e < 0.03 ? [58, 30, 24] : mix3([96, 26, 28].map((v) => v * (0.62 + o.l * 0.9)), [218, 168, 88], o.gold * 0.6); });
  const lm = await bring(wizard, 'Leather', 512), rg = await bring(ranger, 'Leather', 512, 'Leather_Ranger');
  items.push(['Robe', base, robeMat, 0.75], ['Vest', vest, vestMat, 0.8], ['Belt', sash(base, 1.0, 1.065, 0.02), await hide('Leather_Belt', [78, 44, 28], [222, 172, 88]), 0.8], ['Shoes', L.joinParts([take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), await bring(wizard, 'Leather', 256, 'Leather_Shoe'), 0.5],
    ['Book', L.mapPos(take(wizard, 'Book'), ([x, y, z]) => [x * 1.22, y, z * 1.2 + 0.02]), lm, 1], ['Pouch', L.mapPos(take(wizard, 'Pouch'), ([x, y, z]) => [x * 1.24, y, z * 1.22 + 0.03]), lm, 1], ['Clasp', L.mapPos(take(wizard, 'Clasp'), ([x, y, z]) => [x, y, z * 1.02 + 0.028]), lm, 1], ['Pouches', L.mapPos(take(ranger, 'Pouches'), ([x, y, z]) => [x * 1.3, y, z * 1.2 + 0.02]), rg, 0.8]);
  skinItems(f, 0.6);
  await manHair(f.head, [0.0095, 0.0075, 0.009, 1]); items.push(await bunOf([0, 1.655, -0.125], [1.15, 1.2, 1.0], [0.016, 0.012, 0.012], 0.2));
  // Mũ chỏm thương nhân: vành thêu vàng, hạt ngọc trước trán
  const low = (p) => 1.728 + 0.01 * smooth(0, 0.1, p[2]);
  items.push(['Cap', headwear(f.head, low, 9, 0.026, 0.006), plain('Cap', [0.09, 0.02, 0.018], 0.75), 0.8], ['Cap_Rim', headwear(f.head, (p) => low(p) - 0.004, 1.752, 0.0285, 0.007), plain('Cap_Rim', [0.6, 0.36, 0.1], 0.45, 0.4), 0.8]);
  const cl = take(wizard, 'Clasp'), cb = L.bounds(cl); items.push(['Crown', stick(L.mapPos(cl, (p) => [(p[0] - cb.mid[0]) * 0.6, 1.76 - EY + (p[1] - cb.mid[1]) * 0.6, 0.128 + (p[2] - cb.mid[2]) * 0.6]), 'Head'), lm, 1]);
}

if (ID === 'dan_lang') {
  TITLE = '"Casual Man", "Forest Ranger" and "Old Wizard"'; const ranger = await open('forest-ranger');
  const D = { tone: [192, 138, 106], even: 0.35, shave: true, lipY: 1.6, lip: [164, 98, 88], lipK: 0.45, blush: [190, 112, 86], blushK: 0.2, brow: { len: 0.04, y: 1.686, arch: 0.005, drop: 0.005, w: 0.0042, c: [34, 26, 24], k: 1 }, lash: 0.8, lashY: 0.0064, lashW: 0.0013, iris: [66, 42, 26], fringe: 0, bump: 0.4,
    scalp: () => [36, 30, 28], shape: carve({ jaw: 0.02, ridge: 0.001, lipY: 1.6, smile: -0.0012, mouth: 0.03, nose: 0.06, noseZ: 0.002, eye: [0.08, 0.02, -0.03] }) };
  D.extra = (c, x, y, z, front) => mix3(mix3(c, [120, 84, 62], 0.35 * front * smooth(0.55, 0.8, soft(x * 90 + 4, y * 70))), [150, 44, 38], front * line(x, y, [[0.036, 1.652], [0.052, 1.638]], 0.0022) * 0.8);
  const f = await face(man, D), sleeve = (p) => (Math.abs(p[0]) > 0.24 && p[1] > 1.1 ? 0.56 - Math.abs(p[0]) : 9), hem = (p) => p[1] - 0.66 - 0.4 * torn(around(p)), slit = (p) => (p[2] > 0 && p[1] < 0.98 ? Math.abs(p[0]) - 0.12 * (0.98 - p[1]) : 9);
  const narrow = ([x, y, z]) => { const a = Math.abs(x), k = a > 0.26 && y > 1.1 ? 1 - 0.36 * smooth(0.3, 0.56, a) : 1; return k === 1 ? [x, y, z] : [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; };
  const tunic = renew(clip(L.mapPos(drape(L.clonePart(robe0)), narrow), sleeve, hem, slit));
  const tunicMat = await cloth('Outfit', [tunic], 2048, (p) => {
    const c = collar(p, { top: 1.5, waist: 1.02, w: 0.038, trim: [96, 80, 54], body: [74, 88, 92], inner: [196, 184, 156] }), e = Math.min(sleeve(p), hem(p), slit(p)); if (c) return hemp(c, p);
    const blood = p[0] > 0.24 ? 0 : 0.75 * smooth(0.085, 0.03, Math.hypot(p[0] - 0.1, p[1] - 1.17 + 0.01 * Math.sin(p[0] * 160))) * smooth(-0.02, 0.05, p[2]);
    return mix3(hemp(e < 0.022 ? [74, 88, 92] : [168, 146, 106], p, 0.98), [112, 26, 22], blood);
  }, 0.95);
  // Băng vải: cẳng tay trái và một vòng chéo ngực
  const wrapMat = async (name, parts) => cloth(name, parts, 512, (p) => { const s = Math.sin((Math.abs(p[0]) > 0.3 ? p[0] : p[1] + p[0] * 0.8) * 260), stain = smooth(0.05, 0.015, Math.min(Math.hypot(p[0] - 0.5, p[1] - armY - 0.02), Math.hypot(p[0] - 0.09, p[1] - 1.18))); return mix3(hemp([226, 216, 194], p, s > 0.86 ? 0.66 : 1), [146, 40, 34], 0.8 * stain); }, 0.95);
  const across = (p) => (p[1] - 1.2 + 0.62 * p[0] * smooth(-0.06, 0.06, p[2]) - 0.62 * p[0] * smooth(0.06, -0.06, p[2])) * 0.85;
  const band = L.inflate(clip(L.clonePart(tunic), (p) => p[0] - 0.42, (p) => 0.552 - p[0]), 0.008), chest = L.inflate(clip(L.clonePart(tunic), (p) => 0.2 - Math.abs(p[0]), (p) => 0.036 - across(p), (p) => 0.036 + across(p), (p) => p[1] - 1.055), 0.012);
  const pants = await dyedRanger(ranger, 'Ranger_Cloth', [150, 128, 98]), shoe = await bring(wizard, 'Leather', 256, 'Leather_Shoe'); shoe.setBaseColorFactor([0.8, 0.7, 0.55, 1]);
  const shoes = L.joinParts([take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), shins = renew(L.inflate(clip(L.clonePart(shoes), (p) => p[1] - 0.11), 0.004)); shins.uv = null;
  items.push(['Tunic', tunic, tunicMat, 0.75], ['Bandage', L.joinParts([band, chest]), await wrapMat('Bandage', [band, chest]), 0.8], ['Belt', sash(tunic, 1.0, 1.045, 0.016), await hide('Leather_Belt', [96, 74, 48], [130, 104, 66]), 0.8], ['Trousers', take(ranger, 'Trousers'), pants, 0.7], ['Shoes', clip(shoes, (p) => 0.13 - p[1]), shoe, 0.5], ['Shins', shins, plain('Shins', [0.17, 0.13, 0.085], 0.95), 0.4]);
  skinItems(f, 0.48);
  await manHair(f.head, [0.012, 0.009, 0.0085, 1]); items.push(await bunOf([0, 1.8, -0.07], [1.0, 1.05, 1.0], [0.02, 0.015, 0.014], -1.1));
  items.push(['Band', headwear(f.head, (p) => 1.716 + 0.018 * smooth(-0.02, 0.1, p[2]), 1.765, 0.0225, 0.008), plain('Band', [0.1, 0.17, 0.19], 0.95), 0.8]);
}

if (FEMALE) {
  TITLE = '"Casual Woman", "Average Woman" and "Old Wizard"'; const yw = 1.0 + (REST[3][1] - wizardRest[3][1]), hemY = 0.03, tone = [240, 200, 180];
  const Y = { eyeW: 0.25, eyeH: 0.5, tilt: 0.12, jaw: 0.13, chin: 0.25, short: 0.18, mouth: 0.12, smile: 0.0032, brow: { x: 0.013, len: 0.033, y: 1.6824, arch: 0.0018, drop: 0.0016, w: 0.0023, c: [64, 44, 40], k: 0.85 }, lip: [206, 72, 78], shadow: [206, 130, 118] };
  const f = await face(woman, { tone, iris: [74, 50, 34], bump: 0.12, big: 1.18, ...Y, shape: maidenShape(Y), eyeShape: maidenEye(Y), paint: maidenPaint({ ...Y, tone, extra: (c, x, y, z, front) => mix3(c, [58, 34, 32], front * smooth(0.0016, 0.0009, Math.hypot(x - 0.026, y - 1.627))) }) });
  for (let i = 1; i < f.head.m0.length; i += 3) f.head.m0[i] *= 1 + Y.eyeH;
  const gown = (p) => { const [x, y, z] = p, a = Math.abs(x); if (a > 0.24 && y > 1.1) { const k = 1 + 0.3 * smooth(0.36, 0.72, a); return [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; }
    const k = 1 - 0.2 * Math.exp(-(((y - yw - 0.07) / 0.1) ** 2)) + 0.16 * smooth(0.95, 0.15, y), bust = z > 0 ? 0.03 * Math.exp(-(((y - yw - 0.25) / 0.06) ** 2)) * Math.exp(-(((a - 0.065) / 0.05) ** 2)) : 0; return [x * k, y, z * k + bust]; };
  const base = renew(L.mapPos(drape(L.clonePart(robe0)), gown)), trim = [224, 180, 96], deep = [22, 74, 72];
  const slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.02 - 0.16 * (yw + 0.1 - p[1]) : 9), arm = (p) => (Math.abs(p[0]) > 0.5 && p[1] > 1.1 ? bareEdge - Math.abs(p[0]) : 9), armhole = (p) => (p[1] > yw + 0.12 ? 0.215 - Math.abs(p[0]) : 9);
  const jade = (p, k = 1) => { const o = pattern(4, (around(p) / TAU) * 6 + 0.5, p[1] - 0.03); return mix3([88, 172, 156].map((v) => v * (0.68 + o.l * 0.7) * k), trim, o.gold * 0.6); };
  const skirt = clip(L.inflate(L.clonePart(base), -0.004), (p) => yw + 0.12 - p[1], (p) => 0.4 - Math.abs(p[0])), hemC = (p) => p[1] - 0.34 - 0.12 * smooth(0.1, -0.1, p[2]), coat = renew(L.inflate(clip(base, hemC, slit), ([x, y]) => 0.006 + 0.012 * smooth(yw, 0.5, y)));
  // Áo cộc gấm khoác ngoài, ngắn ngang hông cho tiện đi đường
  const hemJ = (p) => p[1] - yw + 0.16 + 0.03 * Math.cos(around(p) * 4), front = (p) => (p[2] > 0 ? Math.abs(p[0]) - 0.05 : 9), jacket = renew(L.inflate(clip(base, armhole, hemJ, front), ([x, y]) => 0.014 + 0.012 * smooth(0.1, 0.19, Math.abs(x)) * smooth(yw + 0.12, yw + 0.25, y)));
  const skirtMat = await cloth('Outfit_2', [skirt], 1024, (p) => { const h = p[1] - hemY, o = pattern(3, (around(p) / TAU) * 10 + 0.5, h * 1.2); return h < 0.012 || (h > 0.06 && h < 0.066) ? trim : mix3(mix3([236, 196, 128], [252, 242, 220], smooth(0.04, 0.55, h)).map((v) => v * (0.86 + o.l * 0.3)), trim, o.gold * 0.6 * smooth(0.45, 0.1, h)); });
  const look = { top: 1.475, waist: yw + 0.02, w: 0.036, trim, body: deep, inner: [252, 246, 236] };
  const coatMat = await cloth('Outfit', [coat], 2048, (p) => { const c = collar(p, look); if (c) return c; const e = Math.min(slit(p), hemC(p), arm(p)); return e < 0.007 || (e > 0.034 && e < 0.038) ? trim : e < 0.034 ? deep : jade(p); });
  const jackMat = await cloth('Outfit_3', [jacket], 2048, (p) => { const e = Math.min(armhole(p), hemJ(p), front(p)), o = pattern(1, (around(p) / TAU) * 8 + 0.5, p[1] - 0.4); return e < 0.006 || (e > 0.022 && e < 0.026) ? trim : e < 0.022 ? [198, 92, 62] : mix3([30, 96, 92].map((v) => v * (0.7 + o.l * 0.8)), trim, o.gold * 0.7); });
  const rope = L.mapPos(take(wizard, 'Rope'), (p) => { const q = gown(p); return [q[0], q[1] + 0.03, q[2] + 0.03]; }); rope.uv = null;
  const lm = await bring(wizard, 'Leather', 512), shoe = await bring(wizard, 'Leather', 256, 'Leather_Shoe'); shoe.setBaseColorFactor([0.5, 0.9, 0.85, 1]);
  items.push(['Skirt', skirt, skirtMat, 0.75], ['Robe', coat, coatMat, 0.7], ['Jacket', jacket, jackMat, 0.8], ['Sash', sash(base, yw + 0.015, yw + 0.085, 0.03), await hide('Sash', [186, 82, 52], trim), 0.9], ['Rope', rope, plain('Rope', [0.62, 0.36, 0.1], 0.55), 0.45], ['Shoes', clip(L.joinParts([take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), (p) => 0.15 - p[1]), shoe, 0.6]);
  for (const [n, s] of [['Pouch', [1.0, 1.04]], ['Book', [0.95, 1.05]]]) items.push([n, L.mapPos(take(wizard, n), ([x, y, z]) => [x * s[0], y, z * s[1] + 0.012]), lm, 1]);
  skinItems(f, 0.58);
  // Tóc búi cao lệch, tóc dài sau lưng, trâm vàng
  const color = [0.02, 0.014, 0.014], tint = [...color.map((v) => v * 0.55), 1], hm = await hairMaterial(doc, tint), cut = hairdresser(f.head), fr = { end: 1.5, fringe: 5 };
  items.push(await hairCap(f.head, tint), ['Hair', seat(cut.swept()), hm, 0.8], ['Hair_Long', seat(cut.falling(1.24)), hm, 0.8], ['Hair_Front', seat([...cut.wrapLocks(framing(back, { ...fr, fringe: 0, n: 7 }), { w: 0.024, fat: 0.003, tip: 0.35 }), ...cut.wrapLocks(framing(back, { ...fr, n: 0 }), { w: 0.0125, fat: 0.0012, tip: 0.18, root: 0.45, wisp: true })]), hm, 0.8]);
  const bun = await bunOf([0.045, 1.795, -0.055], [1.2, 1.3, 1.15], color.map((v) => v * 0.7), -1.1), bun2 = await bunOf([-0.05, 1.79, -0.06], [0.95, 1.0, 0.95], color.map((v) => v * 0.7), -1.1); bun[1] = L.joinParts([bun[1], bun2[1]]); items.push(bun);
  const steel = (await L.io.read('client/public/models/kiem.glb')).getRoot(), sn = node(steel, 'Sword'), M = sn.getWorldMatrix(), pins = [];
  for (const at of [[[0.13, 1.83, -0.04], [-0.04, 1.8, -0.1]], [[0.125, 1.8, -0.03], [-0.03, 1.77, -0.1]]]) for (const pr of sn.getMesh().listPrimitives().filter((p) => p.getMaterial().getName() === 'Blade')) { const p = L.readPart(pr); p.uv = null; L.mapPos(p, (q) => { const w = [0, 1, 2].map((k) => M[k] * q[0] + M[4 + k] * q[1] + M[8 + k] * q[2] + M[12 + k]), t = (w[0] + 0.1) / 1.15; return [0, 1, 2].map((k) => at[0][k] + (at[1][k] - at[0][k]) * t + (k === 1 ? w[2] * 0.22 - EY : k === 2 ? w[1] * 0.3 : 0)); }); p.nor = L.weldedNormals(p); pins.push(stick(p, 'Head')); }
  items.push(['Pin', L.joinParts(pins), plain('Pin', [0.72, 0.46, 0.14], 0.3, 0.7), 1]);
  const cl = take(wizard, 'Clasp'), cb = L.bounds(cl), jw = await bring(wizard, 'Leather', 256, 'Jewel'); items.push(['Crown', stick(L.mapPos(cl, (p) => [(p[0] - cb.mid[0]) * 0.9, 1.806 - EY + (p[1] - cb.mid[1]) * 0.9, -0.012 + (p[2] - cb.mid[2]) * 0.7]), 'Head'), jw, 1]);
  TITLE = '"Knight Longsword", ' + TITLE;
}

await write(TITLE, OUT, /^(Eyes|Mouth|Pin|Crown|Clasp|Pouch|Book|Band$|Hair_Bun|Hair_Cap|Cap_Rim|Bandage|Gay_[1-9])/);
