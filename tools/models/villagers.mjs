// Dân làng từ model của vinish.dev (CC BY 4.0), chung bộ xương người:
//  ly_tuan_son: áo, ủng, hộ uyển, áo choàng "Forest Ranger", đầu "Casual Man".   han_thiet: thân trần "Heavy Man", râu "Forest Ranger", tạp dề cắt từ áo "Old Wizard".
//  ba_to, thanh_y: đầu, tay "Casual Woman", áo nhiều lớp cắt từ áo "Old Wizard".
// Dùng: node tools/models/villagers.mjs <thư mục file gốc> <tên người>
import * as L from './lib.mjs';
import * as P from './people.mjs';
import { kit } from './kit.mjs';
import { maidenShape, maidenEye, maidenPaint, framing } from './maiden.mjs';
import { hairMaterial } from './hair.mjs';
const { clamp, smooth, mix3 } = L, TAU = Math.PI * 2;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`;
const FEMALE = ID === 'ba_to' || ID === 'thanh_y';
const { lum, restOf, open, doc, wizard, man, woman, joints, REST, wizardRest, refit, node, take, robe0, cape0, matOf, texture, bring, plain, pattern, cloth, clip, renew, wrap, pixels, soft, noise, hide, sash, stick, EY, up, line, face, carve, back, slick, grayHair, bunOf, hairCap, seat, hairdresser, items, skinItems, GOLD, side, collar, drape, armY, armZ, write } = await kit(SRC, ID, FEMALE);
let TITLE = '';

if (ID === 'ly_tuan_son') {
  const ranger = await open('forest-ranger'); TITLE = '"Forest Ranger", "Casual Man", "Average Woman" and "Old Wizard"';
  const D = { tone: [196, 146, 120], even: 0.25, lipY: 1.6, lip: [160, 98, 88], lipK: 0.45, blush: [190, 120, 98], blushK: 0.12, brow: { len: 0.043, y: 1.6865, arch: 0.006, drop: 0.004, w: 0.0045, c: [34, 26, 24], k: 1 }, lash: 0.85, lashY: 0.0066, lashW: 0.0014, iris: [70, 44, 26], fringe: 0,
    scalp: () => [36, 30, 28], shape: carve({ jaw: 0.07, ridge: 0.0025, lipY: 1.6, smile: 0, mouth: 0.05, nose: 0.18, noseZ: 0.004, eye: [0.14, 0.05, 0.1] }) };
  // Giữ râu lún phún của ảnh gốc, tỉa gọn quanh cằm và mép
  D.extra = (c, x, y, z, front) => { const a = Math.abs(x), chin = smooth(1.597, 1.585, y) * smooth(1.548, 1.562, y) * smooth(0.03, 0.02, a), lipUp = line(a, y, [[0.002, 1.6125], [0.014, 1.611], [0.024, 1.602]], 0.0032); return mix3(c, [58, 42, 36], front * 0.72 * Math.max(chin, lipUp) * (0.7 + 0.3 * Math.sin(x * 4100 + y * 2900))); };
  const f = await face(man, D);
  const moss = (p, k = 1) => { const a = pattern(3, p[0] * 5 + 0.5, 0.45 + (p[1] - 1.02) * 0.9); return mix3([50, 68, 40].map((v) => v * (0.62 + a.l * 1.1) * k), [150, 128, 74], a.gold * 0.55); };
  // Áo dài ngang gối xẻ trước, tay áo chẽn vào hộ uyển
  const body = L.mapPos(drape(L.clonePart(robe0)), ([x, y, z]) => { const a = Math.abs(x), k = a > 0.26 && y > 1.1 ? 1 - 0.42 * smooth(0.3, 0.56, a) : 1; return [x, armY + (y - armY) * k, armZ + (z - armZ) * k].map((v, i) => (k === 1 ? [x, y, z][i] : v)); });
  const coat = renew(clip(body, (p) => 0.6 - Math.abs(p[0]), (p) => p[1] - 0.46 - 0.03 * smooth(0.02, 0.12, Math.abs(p[0])), (p) => (p[2] > 0 && p[1] < 0.9 ? Math.abs(p[0]) - 0.1 * (0.9 - p[1]) : 1)));
  const coatMat = await cloth('Outfit', [coat], 2048, (p) => {
    const [x, y, z] = p, c = collar(p, { top: 1.5, waist: 1.02, w: 0.042, trim: [176, 148, 88], body: [40, 50, 32], inner: [206, 196, 172] }); if (c) return c;
    const hem = 0.46 + 0.03 * smooth(0.02, 0.12, Math.abs(x)), slit = z > 0 && y < 0.9 ? Math.abs(x) - 0.1 * (0.9 - y) : 9, e = Math.min(y - hem, slit);
    return e < 0.008 || (e > 0.034 && e < 0.038) ? [176, 148, 88] : e < 0.034 ? [40, 50, 32] : moss(p);
  });
  const rg = await bring(ranger, 'Leather', 1024, 'Leather_Ranger'), green = await bring(ranger, 'Outfit', 1024, 'Ranger_Cloth');
  const cloak = L.mapPos(take(ranger, 'Cloak'), ([x, y, z]) => [x * 1.02, y, z - 0.03 * smooth(1.44, 1.3, y)]), greenTex = await L.recolor(matOf(ranger, 'Outfit').getBaseColorTexture().getImage(), (c) => (c[1] > c[0] ? [c[1] * 0.62, c[1] * 0.78, c[1] * 0.52] : c.map((v, k) => v * [0.62, 0.6, 0.58][k])), 1024);
  green.setBaseColorTexture(texture('Ranger_c', await greenTex.webp({ quality: 86 }).toBuffer())).setDoubleSided(true);
  const plates = await hide('Leather_Plate', [92, 58, 36], [176, 140, 78]);
  const cap = L.inflate(clip(L.clonePart(robe0), (p) => Math.abs(p[0]) - 0.15, (p) => 0.31 - Math.abs(p[0]), (p) => p[1] - 1.335), ([x]) => 0.026 - 0.04 * Math.abs(Math.abs(x) - 0.23));
  const strap = L.inflate(clip(L.clonePart(robe0), (p) => 0.02 - Math.abs(side([-0.13, 1.46], [0.13, 1.06], p)), (p) => 0.19 - Math.abs(p[0]), (p) => p[1] - 1.04), 0.014);
  items.push(['Coat', coat, coatMat, 0.75], ['Cloak', cloak, green, 0.45], ['Trousers', take(ranger, 'Trousers'), green, 0.7], ['Boots_R', L.joinParts([take(ranger, 'Boot_L'), take(ranger, 'Boot_R')]), rg, 0.5], ['Gear', L.joinParts(['Bracer_L', 'Bracer_R', 'Pouches'].map((n) => L.mapPos(take(ranger, n), ([x, y, z]) => (n === 'Pouches' ? [x * 1.08, y, z + 0.02] : [x, armY + (y - armY) * 1.12, armZ + (z - armZ) * 1.12])))), rg, 0.45], ['Belt', L.inflate(L.mapPos(take(ranger, 'Belt'), ([x, y, z]) => [x * 1.05, y, z * 1.08]), 0.012), rg, 0.6], ['Armor_Cap', wrap(cap, [5, 10], 0.23), plates, 0.9], ['Strap', wrap(strap, [3, 9]), plates, 0.9]);
  // Đao đeo hông: vỏ và chuôi trường kiếm uốn cong, nở bản về phía mũi
  const steel = (await L.io.read('client/public/models/kiem.glb')).getRoot(), sabre = new Map();
  const X = [0.12, -0.5, -0.86], n1 = Math.hypot(...X), ex = X.map((v) => v / n1), ez0 = [0, 0.86, -0.5], ey = [ez0[1] * ex[2] - ez0[2] * ex[1], ez0[2] * ex[0] - ez0[0] * ex[2], ez0[0] * ex[1] - ez0[1] * ex[0]], ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]], hip = REST[0];
  for (const [n, shift] of [['Scabbard', 0], ['Sword', -0.11]]) for (const pr of node(steel, n).getMesh().listPrimitives()) {
    let p = L.readPart(pr); const m = node(steel, n).getWorldMatrix(); L.mapPos(p, ([x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]));
    if (n === 'Sword') p = L.clipPart(p, (q) => 0.13 - q[0]);
    if (!p.idx.length) continue;
    L.mapPos(p, ([x, y, z]) => { const s = (x + shift) * 0.86, w = 1 + 0.45 * smooth(0.1, 0.8, s); const q = [s, y * 1.15, z * w + s * s * 0.17]; return [0, 1, 2].map((k) => ex[k] * q[0] + ey[k] * q[1] + ez[k] * q[2] + [0.215, 0.055, 0.12][k] + hip[k]); });
    p.nor = L.weldedNormals(p); stick(p, 'Hips'); const k = pr.getMaterial(); if (!sabre.has(k)) sabre.set(k, []); sabre.get(k).push(p);
  }
  for (const [m, l] of sabre) { const t = await bring(steel, m.getName(), 256, 'Dao_' + m.getName()); if (/Leather/.test(m.getName())) t.setBaseColorFactor([1.0, 0.5, 0.28, 1]); items.push(['Dao_' + m.getName(), L.joinParts(l), t, 1]); }
  skinItems(f, 0.6);
  const hm = (await grayHair(wizard, 'Hair_c')).setBaseColorFactor([0.012, 0.009, 0.009, 1]);
  items.push(['Hair', [...slick(f.head)], hm, 1], await bunOf([0, 1.805, -0.055], [1.1, 1.25, 1.1], [0.02, 0.015, 0.015], -1.2));
  const ring = L.inflate(clip(L.clonePart(f.head), (p) => p[1] - 1.722 - 0.012 * smooth(0, 0.1, p[2]), (p) => 1.742 + 0.012 * smooth(0, 0.1, p[2]) - p[1]), 0.019); ring.m0 = null; ring.uv = null; items.push(['Band', ring, plain('Band', [0.05, 0.075, 0.03], 0.8), 0.7]);
}

if (ID === 'han_thiet') {
  const heavy = await open('man-heavy'), ranger = await open('forest-ranger'); TITLE = '"Heavy Man", "Casual Man", "Forest Ranger" and "Old Wizard"';
  const tone = [186, 128, 100];
  const D = { tone, even: 0.45, shave: true, lipY: 1.6, lip: [150, 88, 78], lipK: 0.5, blush: [186, 100, 76], blushK: 0.28, brow: { len: 0.042, y: 1.6845, arch: 0.0045, drop: 0.001, w: 0.0058, c: [38, 28, 24], k: 1 }, lash: 0.7, lashY: 0.0062, lashW: 0.0013, iris: [66, 40, 24], fringe: 0, bump: 0.8,
    scalp: (c, [x, y, z]) => mix3(tone, [96, 76, 66], 0.42 + 0.12 * noise(Math.round(x * 900), Math.round((y + z) * 900))), shape: carve({ jaw: -0.1, ridge: -0.001, lipY: 1.6, smile: 0, mouth: 0, nose: -0.14, noseZ: 0, eye: [0.02, -0.12, 0] }) };
  D.extra = (c, x, y, z, front) => { const a = Math.abs(x), w = front * Math.max(line(a, y, [[0.02, 1.632], [0.031, 1.617], [0.034, 1.6]], 0.0028) * 0.5, line(a, y, [[0, 1.722], [0.03, 1.721], [0.046, 1.715]], 0.0022) * 0.35, line(a, y, [[0.006, 1.692], [0.007, 1.68]], 0.002) * 0.6, line(a, y, [[0.05, 1.671], [0.062, 1.676]], 0.0017) * 0.45), beard = smooth(1.625, 1.6, y) * smooth(1.53, 1.555, y) * smooth(-0.01, 0.02, z); return mix3(mix3(c, [112, 62, 46], w), [50, 38, 33], Math.max(beard, line(a, y, [[0.001, 1.6125], [0.014, 1.611], [0.026, 1.6]], 0.006) * front) * 0.9 * (1 - smooth(1.2, 0.8, Math.hypot(a / 0.023, (y - 1.6) / 0.0085)))); };
  const f = await face(man, D); L.mapPos(f.head, ([x, y, z]) => { const k = 1 + 0.12 * smooth(1.55, 1.49, y); return [x * k, y, (z + 0.02) * k - 0.02]; });
  // Tay trần, ngực của thân vạm vỡ
  const HB = heavy.listMeshes()[0].listPrimitives(), flesh = refit(L.readPart(HB.find((p) => p.getMaterial().getName() === 'Skin_T5')), restOf(heavy), 1); flesh.col = null;
  const burly = ([x, y, z]) => { const a = Math.abs(x); if (a < 0.17) return [x, y, z]; const k = 1 + 0.17 * smooth(0.19, 0.27, a) * (1 - 0.45 * smooth(0.45, 0.62, a)) * smooth(0.74, 0.68, a); return [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; }; L.mapPos(flesh, burly); renew(flesh);
  const arms = clip(L.filterPart(flesh, (m) => m[1] > 1.2 || Math.abs(m[0]) > 0.3), (p) => Math.abs(p[0]) - 0.185), fleshMat = await bring(heavy, 'Skin_T5', 512, 'Skin'); fleshMat.setBaseColorFactor([...tone.map((v, k) => (v / 255) ** 2.2 * [0.98, 1.06, 1.12][k]), 1]).setRoughnessFactor(0.55);
  // Áo cộc tay, bụng dày, vạt ngang gối
  const thick = ([x, y, z]) => { const m = smooth(0.62, 0.95, y) * smooth(1.46, 1.28, y); return [x * (1 + 0.17 * m), y, z * (1 + 0.16 * m) + (z > 0 ? 0.055 * Math.exp(-(((y - 1.08) / 0.15) ** 2)) * smooth(0.19, 0.05, Math.abs(x)) : 0)]; };
  const body = L.mapPos(drape(L.clonePart(robe0)), thick), vest = renew(clip(body, (p) => 0.236 - Math.abs(p[0]), (p) => p[1] - 0.52)); L.inflate(vest, ([x, y]) => 0.004 + 0.022 * smooth(0.12, 0.2, Math.abs(x)) * smooth(1.2, 1.3, y));
  const vestMat = await cloth('Outfit', [vest], 2048, (p) => { const c = collar(p, { top: 1.5, waist: 1.02, w: 0.04, trim: [172, 104, 46], body: [48, 36, 28], inner: [150, 132, 106] }); if (c) return c; const e = Math.min(p[1] - 0.524, p[1] > 1.15 ? 0.25 - Math.abs(p[0]) : 9); return e < 0.007 ? [150, 92, 42] : [104, 78, 58].map((v) => v * (0.88 + 0.16 * soft(p[0] * 40, p[1] * 34))); });
  // Tạp dề da cắt từ mặt trước áo, dây choàng vai, đường chỉ sáng ở mép
  const shape = ([x, y, z]) => { const a = Math.abs(x), w = y > 1.06 ? 0.105 + 0.03 * smooth(1.2, 1.06, y) : 0.165; return z < (y < 1.36 ? 0.01 : -0.035) ? -1 : Math.max(Math.min(w - a, y - 0.56, 1.33 - y), Math.min(0.013 - Math.abs(a - 0.088), y - 1.31, 1.462 - y)); };
  const apron = L.inflate(clip(body, shape), ([x, y]) => 0.019 + 0.012 * smooth(1.28, 1.36, y)), apronMat = await cloth('Leather_Apron', [apron], 1024, (p) => { const e = shape(p), scorch = 0.68 + 0.26 * soft(p[0] * 30, p[1] * 26) - 0.22 * smooth(0.95, 0.6, p[1]); return e < 0.0035 ? [52, 30, 18] : Math.abs(e - 0.0095) < 0.0016 && Math.sin((p[0] + p[1]) * 420) > -0.3 ? [214, 164, 96] : [148, 88, 50].map((v) => v * scorch * 1.15); }, 0.62);
  const beltMat = await hide('Leather_Belt', [70, 42, 26], [188, 132, 66]), rg = await bring(ranger, 'Leather', 1024, 'Leather_Ranger'), pants = await bring(ranger, 'Outfit', 512, 'Ranger_Cloth');
  pants.setBaseColorTexture(texture('Ranger_c', await (await L.recolor(matOf(ranger, 'Outfit').getBaseColorTexture().getImage(), (c) => c.map((v, k) => v * [0.55, 0.5, 0.46][k]), 512)).webp({ quality: 86 }).toBuffer()));
  const cuffs = L.joinParts(['Bracer_L', 'Bracer_R'].map((n) => L.mapPos(take(ranger, n), ([x, y, z]) => [x + Math.sign(x) * 0.02, armY + (y - armY) * 1.0, armZ + (z - armZ) * 1.0])));
  items.push(['Vest', vest, vestMat, 0.8], ['Apron', apron, apronMat, 0.8], ['Belt', sash(vest, 1.005, 1.05, 0.03), beltMat, 0.9], ['Arms', arms, fleshMat, 0.16], ['Trousers', L.mapPos(take(ranger, 'Trousers'), ([x, y, z]) => [x * 1.06, y, z * 1.08]), pants, 0.7], ['Boots_R', L.joinParts([take(ranger, 'Boot_L'), take(ranger, 'Boot_R')]), rg, 0.5], ['Cuffs', cuffs, rg, 0.6]);
  skinItems(f, 0, 1.462);
  const beard = L.islands(take(ranger, 'Hair')).filter((s) => { const b = L.bounds(s); return b.mid[1] < 1.655 && b.mid[1] > 1.548 && b.min[1] > 1.53; }), bm = await bring(ranger, 'Hair', 1024, 'Hair'), bi = matOf(ranger, 'Hair').getBaseColorTexture().getImage();
  bm.setBaseColorTexture(texture('Beard_c', await (await L.recolor(bi, (c) => Array(3).fill(60 + 120 * lum(c)))).webp({ quality: 84, alphaQuality: 88 }).toBuffer())).setBaseColorFactor([0.12, 0.075, 0.055, 1]).setDoubleSided(true).setAlphaCutoff(0.35);
  const jaw = D.shape; items.push(['Beard', [...beard, ...beard.map((s, i) => L.mapPos(L.clonePart(s), ([x, y, z]) => [x + 0.004 * Math.sin(i * 2.4), y - 0.004 * Math.cos(i * 2.4), z - 0.0008]))].map((s) => L.mapPos(s, ([x, y, z]) => { const q = jaw(x, y, z), l = 1.6 - y; return [q[0] * 1.02, q[1] - Math.max(0, l) * 0.35, q[2] + 0.002]; })), bm, 1]);
  // Búa rèn: chuôi là chuôi kiếm kéo dài, đầu búa cắt từ vỏ kiếm phóng dày
  const steel = (await L.io.read('client/public/models/kiem.glb')).getRoot(), world = (n, name) => { const nd = node(steel, n), m = nd.getWorldMatrix(); return L.mapPos(L.readPart(nd.getMesh().listPrimitives().find((p) => p.getMaterial().getName() === name)), ([x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k])); };
  const hand = REST[joints.indexOf('RightHand')], seat = (p) => { const q = [hand[0] - 0.09 + p[1], hand[1] - 0.03 + p[2], hand[2] + p[0]]; return q; };
  const grip = world('Sword', 'Leather_Black'), gb = L.bounds(grip); L.mapPos(grip, ([x, y, z]) => seat([-0.1 + ((x - gb.min[0]) / (gb.max[0] - gb.min[0])) * 0.36, (y - gb.mid[1]) * 0.95, (z - gb.mid[2]) * 0.85]));
  const scab = world('Scabbard', 'Leather_Oxblood'), sb = L.bounds(scab), hd = L.mapPos(clip(scab, (p) => p[0] - 0.35, (p) => 0.6 - p[0]), ([x, y, z]) => { const t = (x - 0.475) / 0.125, a = Math.atan2((y - sb.mid[1]) * 2, z - 0), r = 0.034 * (1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) ** 0.8 * (1 + 0.16 * smooth(0.55, 0.9, Math.abs(t)) - 0.12 * smooth(0.95, 1, Math.abs(t))); return seat([0.255 + Math.sin(a) * r, Math.cos(a) * r, t * 0.085]); });
  const capEnds = P.capHoles(hd); for (const p of [grip, capEnds]) { p.nor = L.weldedNormals(p); p.uv = null; stick(p, 'RightHand'); }
  items.push(['Bua_can', grip, plain('Bua_Can', [0.16, 0.07, 0.03], 0.7), 1], ['Bua_dau', capEnds, plain('Bua_Dau', [0.2, 0.2, 0.22], 0.42, 0.75), 1]);
}

if (FEMALE) {
  TITLE = '"Casual Woman", "Average Woman" and "Old Wizard"'; const old = ID === 'ba_to', yw = 1.0 + (REST[3][1] - wizardRest[3][1]);
  const wrinkle = (c, x, y, z, front) => { const a = Math.abs(x), w = Math.max(line(a, y, [[0.017, 1.631], [0.027, 1.616], [0.03, 1.598]], 0.0026) * 0.75, line(a, y, [[0, 1.718], [0.028, 1.7175], [0.042, 1.711]], 0.0017) * 0.42, line(a, y, [[0, 1.727], [0.026, 1.7265], [0.038, 1.721]], 0.0016) * 0.38, line(a, y, [[0.05, 1.672], [0.06, 1.678]], 0.0014) * 0.55, line(a, y, [[0.05, 1.668], [0.061, 1.668]], 0.0014) * 0.5, line(a, y, [[0.018, 1.6605], [0.031, 1.656], [0.044, 1.6605]], 0.0018) * 0.5, line(a, y, [[0.024, 1.592], [0.027, 1.578]], 0.0018) * 0.22, line(a, y, [[0.0055, 1.69], [0.006, 1.68]], 0.0015) * 0.4); return mix3(c, [142, 88, 70], w * smooth(0.0, 0.05, z)); };
  const flower = (c, x, y, z, front) => { const v = (y - 1.7035) / 0.017, w = v < 0 || v > 1 ? 0 : 0.0031 * Math.sin(Math.PI * v ** 0.65); return mix3(c, [190, 44, 52], front * smooth(1.25, 0.8, Math.abs(x) / (w + 1e-5)) * 0.9); };
  const YOUNG = { eyeW: 0.24, eyeH: 0.52, tilt: 0.09, jaw: 0.12, chin: 0.24, short: 0.18, mouth: 0.13, smile: 0.0026, brow: { x: 0.013, len: 0.033, y: 1.6822, arch: 0.0014, drop: 0.0018, w: 0.0024, c: [78, 54, 48], k: 0.82 }, lip: [212, 86, 88], shadow: [214, 136, 126] };
  const D = old ? { tone: [214, 166, 140], even: 0.4, lipY: 1.595, lip: [168, 100, 92], lipK: 0.6, blush: [214, 132, 110], blushK: 0.25, brow: { len: 0.037, y: 1.6885, arch: 0.004, drop: 0.007, w: 0.0026, c: [150, 142, 138], k: 0.85 }, lash: 0.55, lashY: 0.0058, lashW: 0.0012, iris: [80, 54, 36], fringe: 0.55, bump: 0.8, extra: wrinkle, scalp: () => [150, 146, 146], shape: carve({ jaw: -0.03, ridge: 0.001, lipY: 1.595, smile: 0.0022, mouth: 0.04, nose: 0, noseZ: 0, eye: [0.04, -0.12, -0.06], sag: true }) }
    : { tone: [232, 188, 166], iris: [92, 56, 36], bump: 0.12, big: 1.18, ...YOUNG, shape: maidenShape(YOUNG), eyeShape: maidenEye(YOUNG), paint: maidenPaint({ ...YOUNG, tone: [232, 188, 166], extra: flower }) };
  const f = await face(woman, D); if (!old) for (let i = 1; i < f.head.m0.length; i += 3) f.head.m0[i] *= 1 + YOUNG.eyeH;
  // Dáng áo: vai thon, eo thắt, ngực, chân váy xòe, tay áo rộng dần
  const gown = (p) => { const [x, y, z] = p, a = Math.abs(x); if (a > 0.24 && y > 1.1) { const k = 1 + (old ? 0.12 : 0.55) * smooth(0.36, 0.72, a); return [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; }
    const waist = (old ? 0.04 : 0.2) * Math.exp(-(((y - yw - 0.07) / 0.1) ** 2)), flare = (old ? 0.06 : 0.2) * smooth(0.95, 0.15, y), k = 1 - waist + flare, bust = z > 0 ? (old ? 0.012 : 0.03) * Math.exp(-(((y - yw - 0.25) / 0.06) ** 2)) * Math.exp(-(((a - 0.065) / 0.05) ** 2)) : 0; return [x * k, y, z * k + bust]; };
  const armhole = (p) => (p[1] > yw + 0.12 ? 0.205 - Math.abs(p[0]) : 9), bulge = (y, x) => 0.012 * smooth(0.1, 0.19, Math.abs(x)) * smooth(yw + 0.12, yw + 0.25, y);
  const base = renew(L.mapPos(drape(L.clonePart(robe0)), gown)), hemY = 0.03;
  if (old) {
    const purple = (p, k = 1) => { const a = pattern(1, (Math.atan2(p[0], p[2]) / TAU) * 6 + 0.5, p[1] - 0.03); return mix3([112, 84, 130].map((v) => v * (0.6 + a.l * 1.1) * k), [204, 172, 104], a.gold * 0.5); };
    const inner = base, coat = renew(L.inflate(clip(base, armhole, (p) => p[1] - 0.3, (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.03 - 0.05 * (yw + 0.1 - p[1]) : 1)), ([x, y]) => 0.012 + bulge(y, x)));
    const innerMat = await cloth('Outfit', [inner], 2048, (p) => { const c = collar(p, { top: 1.475, waist: yw + 0.02, w: 0.04, trim: GOLD, body: [66, 46, 82], inner: [232, 222, 206] }); if (c) return c; const a = Math.abs(p[0]); if (a > 0.5 && p[1] > 1.1) { const e = L.bounds(robe0).max[0] - a; if (e < 0.05) return e < 0.008 || e > 0.044 ? GOLD : [66, 46, 82]; } return p[1] < hemY + 0.05 ? (p[1] > hemY + 0.042 || p[1] < hemY + 0.01 ? GOLD : [66, 46, 82]) : purple(p, 1.18); });
    const coatMat = await cloth('Outfit_2', [coat], 1024, (p) => { const slit = p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.03 - 0.05 * (yw + 0.1 - p[1]) : 9, c = collar(p, { top: 1.475, waist: yw + 0.02, w: 0.04, trim: GOLD, body: [66, 46, 82], inner: [232, 222, 206] }), e = Math.min(slit, p[1] - 0.3, armhole(p)); return c ?? (e < 0.007 || (e > 0.03 && e < 0.034) ? GOLD : e < 0.03 ? [58, 40, 74] : purple(p, 0.72)); });
    const shawl = await cloth('Outfit_3', [cape0], 1024, (p) => { const o = pattern(1, p[0] * 6 + 0.5, 0.4 + (p[1] - 1.27)); return mix3([150, 122, 160].map((v) => v * (0.62 + o.l)), GOLD, o.gold * 0.6); });
    items.push(['Robe', inner, innerMat, 0.75], ['Coat', coat, coatMat, 0.7], ['Shawl', L.inflate(L.clonePart(cape0), ([x]) => 0.022 + 0.012 * smooth(0.1, 0.2, Math.abs(x))), shawl, 0.55], ['Belt', sash(base, yw + 0.02, yw + 0.085, 0.024), await hide('Leather_Belt', [86, 58, 40], GOLD), 0.8]);
    const lm = await bring(wizard, 'Leather', 512); for (const [n, s] of [['Pouch', [1.02, 1.02]], ['Clasp', [1, 1.05]], ['Book', [0.95, 1.05]]]) items.push([n, L.mapPos(take(wizard, n), ([x, y, z]) => [x * s[0], y, z * s[1] + 0.012]), lm, 1]);
  } else {
    const rose = (p, k = 1) => { const a = pattern(4, (Math.atan2(p[0], p[2]) / TAU) * 6 + 0.5, p[1] - 0.03); return mix3([240, 176, 172].map((v) => v * (0.74 + a.l * 0.62) * k), [222, 172, 96], a.gold * 0.55); };
    const slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.015 - 0.2 * (yw + 0.1 - p[1]) : 9);
    const skirt = clip(L.inflate(L.clonePart(base), -0.004), (p) => yw + 0.12 - p[1], (p) => 0.4 - Math.abs(p[0])), coat = renew(L.inflate(clip(base, (p) => p[1] - 0.2 - 0.1 * smooth(0.1, -0.1, p[2]), slit), ([x, y]) => 0.006 + 0.012 * smooth(yw, 0.5, y)));
    const over = renew(L.inflate(clip(base, armhole, (p) => p[1] - 0.58 - 0.05 * Math.cos(Math.atan2(p[0], p[2]) * 6), (p) => (slit(p) === 9 ? 9 : slit(p) - 0.02)), ([x, y]) => 0.02 + 0.02 * smooth(yw, 0.6, y) + bulge(y, x)));
    const cuff = (p) => L.bounds(robe0).max[0] - Math.abs(p[0]);
    const skirtMat = await cloth('Outfit_2', [skirt], 1024, (p) => { const h = p[1] - hemY, a = pattern(4, (Math.atan2(p[0], p[2]) / TAU) * 10 + 0.5, h * 1.2); return h < 0.012 || (h > 0.06 && h < 0.066) ? GOLD.map((v) => v * 1.15) : mix3(mix3([238, 158, 156], [250, 236, 224], smooth(0.05, 0.6, h)).map((v) => v * (0.86 + a.l * 0.3)), GOLD, a.gold * 0.7 * smooth(0.45, 0.1, h)); });
    const coatMat = await cloth('Outfit', [coat], 2048, (p) => { const c = collar(p, { top: 1.475, waist: yw + 0.02, w: 0.036, trim: [214, 166, 84], body: [250, 232, 216], inner: [252, 244, 238] }); if (c) return c; const arm = Math.abs(p[0]) > 0.5 && p[1] > 1.1 ? cuff(p) : 9, e = Math.min(slit(p), p[1] - 0.2 - 0.1 * smooth(0.1, -0.1, p[2]), arm); return e < 0.007 || (e > 0.034 && e < 0.038) ? [214, 166, 84] : e < 0.034 ? [250, 232, 216] : rose(p); });
    const overMat = await cloth('Outfit_3', [over], 1024, (p) => { const e = Math.min(slit(p) - 0.02, p[1] - 0.58 - 0.05 * Math.cos(Math.atan2(p[0], p[2]) * 6), armhole(p)), c = collar(p, { top: 1.475, waist: yw + 0.02, w: 0.036, trim: [214, 166, 84], body: [250, 232, 216], inner: [252, 244, 238] }); return c ?? (e < 0.007 ? [220, 172, 90] : rose(p, 0.84).map((v, k) => v * [0.98, 0.86, 0.88][k])); });
    const silk = doc.createMaterial('Sash').setBaseColorTexture(await pixels('Sash_c', 1024, 128, (x, y) => { const v = y / 128, k = ((x / 1024) * 26) % 1, r = Math.hypot((k - 0.5) * 1.1, (v - 0.5) * 2.4); return v < 0.09 || v > 0.91 ? [214, 166, 84] : Math.abs(r - 0.4) < 0.05 || r < 0.13 ? [240, 204, 130] : [172, 62, 74].map((q) => q * (0.9 + 0.14 * Math.sin(y * 0.6))); })).setRoughnessFactor(0.55).setMetallicFactor(0).setDoubleSided(true);
    const rope = L.mapPos(take(wizard, 'Rope'), (p) => { const q = gown(p); return [q[0], q[1] + 0.03, q[2] + 0.03]; }); rope.uv = null;
    items.push(['Skirt', skirt, skirtMat, 0.8], ['Robe', coat, coatMat, 0.75], ['Over', over, overMat, 0.8], ['Sash', sash(base, yw + 0.015, yw + 0.115, 0.03), silk, 0.9], ['Rope', rope, plain('Rope', [0.62, 0.36, 0.1], 0.55), 0.45]);
  }
  const lm = await bring(wizard, 'Leather', 512, 'Leather_Shoe'); lm.setBaseColorFactor(old ? [0.5, 0.42, 0.5, 1] : [1.6, 1.0, 1.0, 1].map((v) => Math.min(1, v))); items.push(['Shoes', clip(L.joinParts([take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), (p) => 0.15 - p[1]), lm, 0.6]);
  skinItems(f, 0.58);
  // Tóc: phần chải sát của mẫu nữ, thêm búi hoặc tóc dài từ lọn của "Old Wizard"
  const own = L.islands(take(woman, 'Hair', false)).filter((s) => { const b = L.bounds(s); return !(b.min[1] + EY < 1.615 && b.mid[2] < -0.05); }), color = old ? [0.56, 0.54, 0.55] : [0.03, 0.019, 0.017], hw = (await grayHair(woman, 'Hair_w')).setBaseColorFactor([...color, 1]);
  if (old) items.push(['Hair', own, hw, 0.8]);
  else {
    const tint = [...color.map((v) => v * 0.55), 1], hm = await hairMaterial(doc, tint), S0 = hairdresser(f.head), fr = { end: 1.44, fringe: 6 };
    items.push(await hairCap(f.head, tint), ['Hair', seat(S0.swept()), hm, 0.8], ['Hair_Long', seat(S0.falling(1.1)), hm, 0.8], ['Hair_Front', seat([...S0.wrapLocks(framing(back, { ...fr, fringe: 0, n: 9 }), { w: 0.028, fat: 0.003, tip: 0.35 }), ...S0.wrapLocks(framing(back, { ...fr, n: 0 }), { w: 0.0125, fat: 0.0012, tip: 0.18, root: 0.45, wisp: true })]), hm, 0.8]);
  }
  items.push(await bunOf(old ? [0, 1.715, -0.125] : [0, 1.8, -0.06], old ? [1.35, 1.35, 1.25] : [1.45, 1.6, 1.3], color.map((v) => v * (old ? 0.8 : 0.7)), old ? 0 : -1.1));
  // Trâm: lưỡi kiếm thu nhỏ; hoa cài: khóa vàng của áo choàng
  const steel = (await L.io.read('client/public/models/kiem.glb')).getRoot(), sn = node(steel, 'Sword'), M = sn.getWorldMatrix(), pins = [], pinAt = old ? [[0.075, 1.735, -0.135], [-0.09, 1.7, -0.15]] : [[0.085, 1.83, -0.075], [-0.085, 1.85, -0.09]];
  for (const pr of sn.getMesh().listPrimitives().filter((p) => p.getMaterial().getName() === 'Blade')) { const p = L.readPart(pr); p.uv = null; L.mapPos(p, (q) => { const w = [0, 1, 2].map((k) => M[k] * q[0] + M[4 + k] * q[1] + M[8 + k] * q[2] + M[12 + k]), t = (w[0] + 0.1) / 1.15; return [0, 1, 2].map((k) => pinAt[0][k] + (pinAt[1][k] - pinAt[0][k]) * t + (k === 1 ? w[2] * 0.22 - EY : k === 2 ? w[1] * 0.3 : 0)); }); p.nor = L.weldedNormals(p); pins.push(stick(p, 'Head')); }
  items.push(['Pin', L.joinParts(pins), plain('Pin', old ? [0.2, 0.09, 0.035] : [0.72, 0.46, 0.14], old ? 0.6 : 0.3, old ? 0 : 0.7), 1]);
  if (!old) { const cl = take(wizard, 'Clasp'), cb = L.bounds(cl), jw = await bring(wizard, 'Leather', 256, 'Jewel'); const at = (x, y, z, s) => stick(L.mapPos(L.clonePart(cl), (p) => [x + (p[0] - cb.mid[0]) * s, y - EY + (p[1] - cb.mid[1]) * s, z + (p[2] - cb.mid[2]) * s * 0.8]), 'Head'); items.push(['Crown', L.joinParts([at(0, 1.812, -0.012, 1.15), at(0.05, 1.795, -0.03, 0.62), at(-0.05, 1.795, -0.03, 0.62)]), jw, 1]); }
}

await write(TITLE, OUT, /^(Eyes|Mouth|Pin|Crown|Clasp|Pouch|Book|Band|Hair_Bun|Hair_Cap|Bua|Dao)/);
