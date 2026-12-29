// Năm tinh linh từ năm model của vinish.dev (CC BY 4.0):
//  moc_linh "Treant": vỏ nứt lộ nhựa ngọc, lá xanh pha vàng.      diep_linh "Mushroom King": nấm tinh, mũ hồng dáng cánh bướm.
//  am_linh "Antler Wraith": áo rách tím tro, sừng cao, mắt lửa lam. tan_linh "Deep Lurker": vảy lam sẫm đốm sao, đèn mồi thành mảnh sao.
//  ngan_linh "Ghost Knight": giáp bạc khắc vân mây, ruột và áo choàng là khói sáng.
// Dùng: node tools/models/spirits.mjs <thư mục file gốc> <tên loài>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
import { farPart, repaint, widen } from './paint.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`;
const FILE = { moc_linh: 'treant', diep_linh: 'mushroom-king', am_linh: 'antler-wraith', tan_linh: 'deep-lurker', ngan_linh: 'ghost-knight' }[ID]; if (!FILE) throw new Error('Không có loài ' + ID);
const doc = await L.io.read(`${SRC}/${FILE}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const nodes = root.listNodes().filter((n) => n.getMesh()), prims = new Map(); for (const n of nodes) for (const p of n.getMesh().listPrimitives()) prims.set(n.getName().startsWith('Eye') ? n.getName() : p.getMaterial().getName(), p);
const part = (n) => L.readPart(prims.get(n)), mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const noise = (x, y, z) => Math.sin(x * 11 + z * 8) * 0.4 + Math.sin(y * 9 - z * 10 + 1.7) * 0.35 + Math.sin((x + y) * 21 + z * 15) * 0.25;
const each = (p, f) => { for (let i = 0; i < p.pos.length; i += 3) { const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]], c = p.col ? [p.col[i], p.col[i + 1], p.col[i + 2]] : [1, 1, 1]; if (!p.col) p.col = new Float32Array(p.pos.length); p.col.set(f(q, c).map((v) => clamp(v)), i); } return p; };
const lum = (c) => (c[0] + c[1] + c[2]) / 3, tint = (c, k) => c.map((v) => v * k);
const plain = (n, c, rough = 0.6, e = [0, 0, 0], metal = 0) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(e);
/** Danh sách [tên, mảnh, vật liệu, tỉ lệ LOD0, tỉ lệ LOD1, giữ màu đỉnh]; LOD1 bằng 0 thì bỏ ở xa. */
let list, clips, opt, scales = {}, credit = '';
const TITLE = { moc_linh: 'Treant', diep_linh: 'Mushroom King', am_linh: 'Antler Wraith', tan_linh: 'Deep Lurker', ngan_linh: 'Ghost Knight' }[ID];
const beast = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Roar: 'Charge', Die: 'Death' };

if (ID === 'moc_linh') {
  const bark = part('Bark_Skin'), body = L.islands(bark).sort((a, b) => b.idx.length - a.idx.length)[0];
  each(bark, ([x, y, z], c) => { const l = clamp(lum(c) / 0.055, 0.3, 2.2), moss = smooth(0.15, 0.6, noise(x * 0.6, y * 0.5, z * 0.6)) * smooth(0.1, -0.12, z) + smooth(0.2, 0.05, y) * 0.6; return tint(mix3([0.105, 0.07, 0.042], [0.075, 0.15, 0.045], clamp(moss)), l); });
  const zone = ([x, y, z]) => noise(x * 0.7 + 2, y * 0.6, z * 0.7) * 0.6 + 0.28 * Math.exp(-(((y - 1.62) / 0.28) ** 2)) * smooth(-0.02, 0.12, z) - 0.02;
  const sap = P.veins(body, 0.13, 0.0065, zone, [1, 0.5, 1]);
  const leaf = L.joinParts(L.islands(part('Leaf')).map((t, i) => { const { mid } = L.bounds(t), k = hash(i * 3 + Math.floor(mid[0] * 9)); L.mapPos(t, (q) => q.map((v, j) => mid[j] + (v - mid[j]) * 1.35)); return each(t, (_, c) => tint(k > 0.8 ? [0.75, 0.5, 0.08] : mix3([0.07, 0.22, 0.05], [0.3, 0.52, 0.08], hash(i + 0.3)), 0.6 + clamp(lum(c) / 0.12) * 0.5)); }));
  const vine = L.joinParts(L.islands(part('Fur')).map((t, i) => { const e = F.ends(t), brow = e.root[1] > 2.12 && e.root[2] > 0.12, s = brow ? F.stretch(t, 0.45, 0) : F.stretch(t, 1.35 + hash(i) * 0.35, 0.05); return each(s, (q) => tint(mix3([0.05, 0.1, 0.025], [0.24, 0.42, 0.08], smooth(0, 1, Math.hypot(...q.map((v, k) => v - e.root[k])) / e.len)), 0.75 + hash(i + 2) * 0.5)); }));
  await F.iris(mat('Eye_Wood'), [0.4, 1, 0.62]);
  mat('Root').setBaseColorFactor([0.2, 0.13, 0.075, 1]); mat('Leaf').setDoubleSided(true).setRoughnessFactor(0.6);
  list = [['Bark_Skin', bark, mat('Bark_Skin'), 0.3, 0.1, true], ['Sap', sap, plain('Sap', [0.02, 0.3, 0.13], 0.35, [0.03, 0.62, 0.27]), 0.45, 0.2], ['Root', part('Root'), mat('Root'), 0.35, 0.1], ['Fur', vine, mat('Fur'), 0.6, 0.2, true], ['Leaf', leaf, mat('Leaf'), 1, 0.75, true], ['Eye_Wood', part('Eye_Wood'), mat('Eye_Wood'), 0.3, 0.08]];
  clips = beast; opt = { hit: 0.6, chargeEnd: 2.2 };
}

if (ID === 'am_linh') {
  const hide = part('Skin'), skull = ([x, y, z]) => z > 0.23 && y > 1.66 && Math.abs(x) < 0.12;
  each(hide, (q, c) => { const l = lum(c); if (skull(q)) return tint(mix3([0.6, 0.56, 0.6], [0.5, 0.42, 0.58], smooth(0.3, 0.6, q[2])), clamp(l / 0.3, 0.12, 1.25)); const bone = smooth(0.09, 0.2, l) * smooth(1.25, 1.4, q[1]); return mix3(tint(mix3([0.13, 0.1, 0.17], [0.05, 0.036, 0.075], smooth(1.0, 0.3, q[1])), clamp(l / 0.05, 0.45, 1.7)), tint([0.5, 0.45, 0.55], clamp(l / 0.25, 0.3, 1.2)), bone); });
  const robe = L.joinParts(L.islands(part('Fur')).map((t, i) => {
    const { mid: [x, y, z] } = L.bounds(t), waist = y < 1.3, arm = Math.abs(x) > 0.33, e = F.ends(t), k = hash(i), s = F.stretch(t, waist ? 1.8 + k * 0.7 : arm ? 1.35 : 1.6 + k * 0.4, waist ? 0.55 : 0.3);
    if (waist) L.mapPos(s, (q) => { const [a, b, c] = q.map((v, j) => v - e.root[j]), h = Math.hypot(a, c); return [e.root[0] + a * 0.42, Math.max(0.12, e.root[1] + b * 1.05 - h * 0.7), e.root[2] + c * 0.42]; });
    F.faceOut(s, ([a, , c]) => [arm ? a - Math.sign(a) * 0.38 : a, 0.05, c + 0.05]);
    return each(s, (q) => { const f = clamp(Math.hypot(...q.map((v, j) => v - e.root[j])) / (e.len * 1.8)); return tint(mix3([0.055, 0.04, 0.08], k > 0.78 ? [0.34, 0.24, 0.46] : [0.2, 0.16, 0.26], smooth(0.1, 1, f)), 0.75 + hash(i + 5) * 0.5); });
  }));
  const tall = ([x, y, z]) => { const h = Math.max(0, y - 2.06); return [x * (1 + h * 0.35), y + h * 0.5 + h * h * 0.35, z - h * 0.12]; };
  const antler = each(L.mapPos(part('Antler'), tall), ([, y]) => mix3([0.42, 0.34, 0.42], [0.09, 0.07, 0.14], smooth(2.15, 2.75, y)));
  const tips = L.inflate(L.clipPart(antler, ([x, y, z]) => (y - 2.45) * 0.5 - 0.1 * Math.abs(Math.sin(y * 34 + x * 21 + z * 17)) + smooth(2.8, 2.95, y) * 0.1), 0.002); tips.uv = null;
  mat('Antler').setBaseColorFactor([1, 1, 1, 1]);
  // Lửa lam bốc từ hai hốc mắt
  const flames = F.flameUv(await F.wolfTufts(SRC)), eyes = part('Glow_White'), wisps = [];
  L.islands(eyes).forEach((t, s) => { for (let k = 0; k < 7; k++) wisps.push(F.plant(t, Math.floor(hash(k + s * 9) * (t.pos.length / 3)), flames, { size: 0.13 + hash(k) * 0.07, width: 0.5, dir: [(s ? -1 : 1) * 0.35, 0.95, -0.55], sag: -0.3, jitter: 0.5, lift: 0.15, id: k + s * 20, paint: () => [1, 1, 1] })); });
  const fire = doc.createMaterial('Soulfire').setBaseColorTexture(doc.createTexture('soul_c').setImage(await F.ramp([[0, [210, 240, 255]], [1, [40, 70, 200]]])).setMimeType('image/webp')).setEmissiveTexture(doc.createTexture('soul_e').setImage(await F.ramp([[0, [190, 235, 255]], [0.5, [60, 140, 255]], [1, [40, 40, 170]]])).setMimeType('image/webp')).setEmissiveFactor([1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0).setDoubleSided(true);
  mat('Glow_White').setEmissiveFactor([0.5, 0.8, 1]); mat('Tooth_Old').setBaseColorFactor([0.45, 0.38, 0.4, 1]); mat('Claw').setBaseColorFactor([0.03, 0.02, 0.045, 1]).setRoughnessFactor(0.3);
  list = [['Skin', hide, mat('Skin'), 0.3, 0.1, true], ['Fur', robe, mat('Fur').setDoubleSided(true), 0.42, 0.1, true], ['Antler', antler, mat('Antler'), 0.6, 0.25, true], ['Tips', tips, plain('Tips', [0.02, 0.05, 0.3], 0.5, [0.06, 0.2, 0.85]), 0.6, 0.3], ['Glow_White', eyes, mat('Glow_White'), 0.4, 0.2], ['Soulfire', L.joinParts(wisps), fire, 1, 0.5], ['Tooth_Old', part('Tooth_Old'), mat('Tooth_Old'), 0.35, 0], ['Claw', part('Claw'), mat('Claw'), 0.5, 0.2]];
  clips = beast; opt = { hit: 0.6, chargeEnd: 2 }; scales = { Head: 1.14 }; credit = ' and "Black Wolf"';
}

if (ID === 'tan_linh') {
  const scalesPart = part('Scales'), isl = L.islands(scalesPart).sort((a, b) => b.idx.length - a.idx.length), [body, head] = isl;
  each(scalesPart, ([x, y, z], c) => { const l = lum(c), pale = smooth(0.09, 0.2, l), n = noise(x, y, z); return mix3(tint(mix3([0.022, 0.05, 0.16], [0.05, 0.028, 0.13], smooth(-0.2, 0.5, n)), clamp(l / 0.05, 0.5, 2)), tint([0.13, 0.3, 0.42], clamp(l / 0.16, 0.6, 1.4)), pale); });
  const dots = L.joinParts([P.stars(body, 0.062, ([x, y, z]) => Math.abs(x) > 0.07 || z < 0), P.stars(head, 0.05, ([x, y, z]) => y > 1.72 && z < 0.3)]);
  const lure = part('Glow_Lure'), { mid } = L.bounds(lure); // đèn mồi: kéo mặt cầu thật thành mảnh sao nhọn
  L.mapPos(lure, (q) => { const d = q.map((v, k) => v - mid[k]), l = Math.hypot(...d) || 1, u = d.map((v) => Math.abs(v / l)), k = 0.75 + 2.4 * Math.max(...u) ** 14 * (u[1] > u[0] && u[1] > u[2] ? 1.5 : 1); return mid.map((m, j) => m + d[j] * k); }); lure.nor = L.weldedNormals(lure);
  const fin = each(part('Fin'), ([x, y, z], c) => tint(mix3([0.1, 0.12, 0.42], [0.2, 0.66, 0.75], smooth(0.1, 0.3, c[0])), 0.8 + 0.3 * noise(x, y, z)));
  await F.iris(mat('Eye_Deep'), [0.5, 0.95, 1], 0.9);
  mat('Scales').setRoughnessFactor(0.38); mat('Fin').setEmissiveFactor([0.02, 0.07, 0.12]).setDoubleSided(true); mat('Glow_Lure').setBaseColorFactor([0.04, 0.2, 0.3, 1]).setEmissiveFactor([0.12, 0.62, 0.85]); mat('Horn_Teal').setBaseColorFactor([0.03, 0.05, 0.16, 1]); mat('Claw').setBaseColorFactor([0.02, 0.03, 0.08, 1]);
  list = [['Scales', scalesPart, mat('Scales'), 0.36, 0.12, true], ['Star', dots, plain('Star', [0.1, 0.3, 0.4], 0.5, [0.3, 0.75, 0.95]), 0.3, 0.1], ['Fin', fin, mat('Fin'), 0.9, 0.4, true], ['Glow_Lure', lure, mat('Glow_Lure'), 1, 0.4], ['Horn_Teal', part('Horn_Teal'), mat('Horn_Teal'), 0.4, 0.12], ['Tooth_Glass', part('Tooth_Glass'), mat('Tooth_Glass'), 0.3, 0.06], ['Eye_Deep', part('Eye_Deep'), mat('Eye_Deep'), 0.35, 0.08], ['Tongue', part('Tongue'), mat('Tongue'), 0.4, 0], ['Claw', part('Claw'), mat('Claw'), 0.5, 0.15]];
  clips = beast; opt = { hit: 0.6, chargeEnd: 2 }; scales = { Head: 1.12 };
}

if (ID === 'diep_linh') {
  const body = part('Body'), head = part('Head'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]);
  // Mũ nấm uốn thành bốn cánh bướm: hai cánh trước lớn, hai cánh sau nhỏ, khía ở giữa, mép vểnh
  const wing = ([x, y, z]) => { const r = Math.hypot(x, z), a = Math.atan2(z, Math.abs(x)), t = smooth(0.34, 0.8, r) * smooth(2.05, 2.25, y), lobe = a > -0.12 ? 0.62 + 0.72 * Math.max(0, Math.cos((a - 0.5) * 1.35)) ** 0.8 : 0.58 + 0.5 * Math.max(0, Math.cos((a + 0.75) * 1.7)) ** 0.8, k = L.mix(1, lobe, t); return [x * k, y + t * (Math.abs(x) * k * 0.42 - 0.12), z * k]; };
  const before = body.pos.slice(); for (const p of [body, head]) L.mapPos(p, (q) => (q[1] > 2.05 ? wing(q) : null)); body.nor = L.weldedNormals(body);
  // Vẽ theo tọa độ trước khi uốn để đốm và gân cánh nằm đúng chỗ
  const flat = { ...body, pos: before }, capInk = (o, [x, y, z]) => { const r = Math.hypot(x, z), a = Math.atan2(z, Math.abs(x)), vein = smooth(0.05, 0.0, Math.abs(Math.sin(a * 5 + 0.4 * Math.sin(r * 7)))) * smooth(0.12, 0.35, r), rim = smooth(0.66, 0.8, r + 0.03 * Math.sin(a * 22)); let c = mix3([255, 190, 214], [226, 84, 150], smooth(0.05, 0.62, r)); c = mix3(c, [120, 26, 92], clamp(rim * 0.9 + vein * 0.55)); return [c, tint([90, 16, 48], 0.25 + 0.3 * smooth(0.5, 0.1, r))]; };
  const shade = (o, q) => {
    const [x, y, z] = q, [r, g, b] = o, l = lum(o);
    if (r > 90 && g < r * 0.45 && y > 2.3) return capInk(o, q);
    if (r > 150 && g > 90 && b < 90 && y > 1.4) return [[255, 214, 120], [150, 92, 30]]; // nấm con vàng phấn
    if (y > 2.52 && l > 150) return [[255, 246, 214], [235, 190, 150]]; // đốm phấn sáng
    if (r > 70 && g < r * 0.62) return [[92, 34, 66], [0, 0, 0]]; // trong miệng
    if (y > 2.32) { const rr = Math.hypot(x, z), rib = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 64); return [mix3([255, 214, 226], [214, 130, 172], rib * smooth(0.2, 0.4, rr)), tint([110, 40, 70], 0.5)]; }
    const s = clamp(l / 200, 0.45, 1.2); const spot = smooth(0.62, 0.78, Math.sin(x * 17 + 1) * Math.sin(y * 15 + z * 5) * Math.sin(z * 16 + 2)) * smooth(1.75, 1.5, y); let c = mix3([240, 214, 208], [226, 132, 164], clamp(smooth(0.5, 0.1, y) + 0.5 * smooth(0.55, 0.9, Math.abs(x)))); c = mix3(c, [244, 150, 180], smooth(0.09, 0, Math.hypot(Math.abs(x) - 0.2, (y - 1.88))) * smooth(0.3, 0.45, z) * 0.7);
    return [tint(mix3(c, [255, 226, 170], spot), s), tint([200, 130, 80], spot * 0.7)];
  };
  L.mapPos(head, ([x, y, z]) => [x, y, z > 0.48 ? 0.48 + (z - 0.48) * 0.45 : z]); head.nor = L.weldedNormals(head); // thu mũi và cằm cho hiền
  const src = [await repaint(doc, 'Body', flat, 2048, shade, 0.55, 0), await repaint(doc, 'Head', head, 1024, shade, 0.6, 0, 256)], far = [farPart(body, src[0], shade, flat), farPart(head, src[1], shade)];
  await F.iris(mat('Eye'), [0.95, 0.4, 0.75], 0.6, 256);
  list = [['Body', body, mat('Body'), 0.6, 0], ['Head', head, mat('Head'), 0.7, 0], ['Eye', eyes, mat('Eye'), 0.5, 0.2], ['Far', L.joinParts(far), plain('Far', [1, 1, 1], 0.6, [0.04, 0.02, 0.03]), 0, 0.16, true]];
  clips = { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Punch: 'Attack', 'Shake Out Spores': 'Charge', Death: 'Death' }; opt = { hit: 0.45, chargeEnd: 1.9 }; scales = { Head: 1.06, LeftArm: 0.86, RightArm: 0.86 };
}

if (ID === 'ngan_linh') {
  const body = part('Body'), head = part('Head'), eyes = L.joinParts([part('Eye_L'), part('Eye_R')]);
  const swirl = ([x, y, z]) => { const v = 1.7 * Math.sin(x * 13 + 1.4 * Math.sin(y * 12)) + 1.5 * Math.sin(y * 15 + 1.5 * Math.sin(x * 14 + z * 6)), f = Math.abs(v - Math.round(v)); return smooth(0.1, 0.03, f); };
  const shade = (o, q) => {
    const l = lum(o), [, y, z] = q, blade = z > 0.36 && l > 60;
    if (blade) return [tint([238, 246, 255], clamp(l / 150, 0.75, 1.05)), tint([120, 170, 210], 0.6)];
    if (l > 52 && (y > 0.93 || (Math.abs(q[0]) > 0.24 && z > 0.05))) { const e = swirl(q); return [tint(mix3([196, 204, 216], [104, 124, 158], e), clamp(0.55 + l / 250, 0.72, 1.12)), tint([110, 190, 255], 0.75 * e * smooth(-0.1, 0.5, noise(...q)))]; }
    const t = smooth(0.95, 0.25, y), wave = 0.75 + 0.25 * noise(q[0] * 2, y * 2.4, z * 2); return [tint(mix3([126, 156, 196], [226, 240, 255], t), wave), tint(mix3([34, 58, 92], [116, 160, 205], t), wave * 0.8)]; // khói: sáng dần xuống đuôi
  };
  const whole = L.clonePart(body), src = [await repaint(doc, 'Body', body, 1536, shade, 0.36, 0.35, 512), await repaint(doc, 'Head', head, 768, shade, 0.36, 0.35, 256)];
  // Đuôi khói kéo dài, xòe rách
  L.mapPos(body, ([x, y, z]) => { const d = Math.max(0, 0.82 - y); return z > 0.36 ? null : [x * (1 + d * 0.25) + 0.05 * d * Math.sin(z * 9), y - d * 0.55, z - d * d * 0.5]; });
  const far = L.joinParts([farPart(body, src[0], shade, whole), farPart(head, src[1], shade)]);
  await F.iris(mat('Eye'), [0.75, 0.95, 1], 1, 256);
  for (const n of ['Body', 'Head']) mat(n).setDoubleSided(true);
  list = [['Body', body, mat('Body'), 0.62, 0], ['Head', head, mat('Head'), 0.9, 0], ['Eye', eyes, mat('Eye'), 0.5, 0.2], ['Far', far, plain('Far', [1, 1, 1], 0.4, [0.08, 0.12, 0.16], 0.2).setDoubleSided(true), 0, 0.18, true]];
  clips = { Hover: 'Idle', 'Glide Forward': 'Walk', Rush: 'Run', 'Sword Chop': 'Attack', 'Ghostly Howl': 'Charge', 'Fade Away': 'Death' }; opt = { hit: 0.86, chargeEnd: 2.4 }; scales = { Head: 1.08 };
}

if (ID === 'moc_linh') { widen(root, 'Run', ['Thigh_L', 'Thigh_R'], 1.7); widen(root, 'Walk', ['Thigh_L', 'Thigh_R'], 1.4); }
if (ID === 'diep_linh') { widen(root, 'Run', ['LeftThigh', 'RightThigh'], 1.45); widen(root, 'Walk', ['LeftThigh', 'RightThigh'], 1.3); }

const parent = nodes[0].getParentNode() ?? scene, lods = [0, 1].map((lod) => list.filter((e) => e[3 + lod] > 0).map(([n, p, m, a, b, keep]) => { const r = lod ? b : a; return [n, r < 1 ? L.simplifyPart(p, r, lod ? 0.05 : 0.006) : p, m, keep]; }));
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);
F.retime(doc, buf, clips, opt);
for (const [n, s] of Object.entries(scales)) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = `"${TITLE}"${credit} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
