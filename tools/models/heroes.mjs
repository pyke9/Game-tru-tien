// Người chơi từ model của vinish.dev (CC BY 4.0), chung bộ xương người: thân áo "Old Wizard", đầu và tay "Casual Man" hoặc "Casual Woman".
// Mỗi người có đủ kiểu tóc, giáp, bốn dáng mặt để game bật theo lựa chọn; vải nền vẽ xám, game nhuộm theo phái và trang bị.
// Dùng: node tools/models/heroes.mjs <thư mục file gốc> <tên người>
import * as L from './lib.mjs';
import { kit } from './kit.mjs';
import { maidenShape, maidenEye, maidenPaint, gentPaint, framing } from './maiden.mjs';
import { hairMaterial, TAIL, LOW } from './hair.mjs';
const { clamp, smooth, mix3 } = L, TAU = Math.PI * 2;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`, FEMALE = ID.startsWith('nu_'), SECT = ID.slice(ID.indexOf('_') + 1);
const { open, doc, wizard, man, woman, joints, REST, wizardRest, brocade, take, robe0, cape0, matOf, texture, bring, plain, pattern, cloth, clip, renew, wrap, pixels, noise, hide, sash, stick, EY, up, face, carve, scalpHair, back, bundle, onHead, slick, grayHair, bunOf, hairCap, seat, hairdresser, items, skinItems, GOLD, side, collar, drape, armY, armZ, write } = await kit(SRC, ID, FEMALE);
const J = (n) => REST[joints.indexOf(n)], yw = 1.0 + (REST[3][1] - wizardRest[3][1]), wrist = J('LeftHand')[0], armX = J('LeftArm')[0];
const ranger = await open('forest-ranger'), WHITE = [236, 232, 226];

// ---- Vải nhuộm được: vẽ xám, ghi độ sáng trung bình và màu mặc định vào `extras.dye`
const lin = (v) => { const c = clamp(v / 255); return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const dyed = async (name, parts, size, shade, base, trim) => {
  let sum = 0, n = 0;
  const m = await cloth(name, parts, size, (p, i) => { const c = shade(p, i), l = lin(c[0]) * 0.3 + lin(c[1]) * 0.59 + lin(c[2]) * 0.11; if ((c[0] - c[2]) / (Math.max(...c) + 1) < 0.15 && l < 0.4) { sum += l; n++; } return c; });
  return m.setExtras({ dye: { level: Math.round((sum / n) * 1e4) / 1e4, base, trim } });
};
/** Nền xám có hoa văn; chỉ thêu ra màu vàng để game nhận là viền. */
const gray = (p, col, { k = 1, n = 6, rise = 1, thread = 0.6 } = {}) => { const a = pattern(col, (Math.atan2(p[0], p[2]) / TAU) * n + 0.5, (p[1] - 0.03) * rise), q = 104 * (0.68 + a.l * 0.8) * k; return mix3([q, q, q], GOLD, a.gold * thread); };
const DARK = [44, 44, 46];
/** Màu gấm nguyên bản: `col` là dải trong ảnh, `u` vòng quanh thân, `h` độ cao tính từ gấu. */
const weave = (col, u, h) => { const m = Math.abs((((u % 2) + 2) % 2) - 1); return brocade.at((col + 0.012 + m * 0.976) / 5, clamp(1 - h, 0.06, 0.998)).slice(0, 3); };
const round = (p) => (Math.atan2(p[0], p[2]) / TAU) * 6 + 0.5;
/** Bỉ ngạn đỏ nền đen (Huyết Ảnh); U Minh đổi chỉ đỏ thành lửa lục. */
const lily = (p, y0, ghost, k = 1) => { const c = weave(4, round(p), (p[1] - y0) * 1.15); return (ghost ? [c[1] * 0.6 + c[0] * 0.26, c[0] * 0.62 + c[1] * 0.3, c[2] * 0.6 + c[0] * 0.3] : c).map((v) => v * k); };
/** Sóng nước: lấy nét sáng tối của dải hạc, pha giữa hai màu lụa. */
const waves = (p, y0, a, b) => { const c = weave(0, round(p), (p[1] - y0) * 0.95), l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255; return mix3(a, b, smooth(0.42, 0.86, l)); };
/** Viền kép: vàng, dải sẫm, vàng; ngoài viền trả null. */
const trimmed = (e, w = 0.034, mid = DARK) => (e < 0.007 || (e > w && e < w + 0.0045) ? GOLD : e < w ? mid : null);

// ---- Mặt
const HEROES = {
  nam_huyen_nham: { eyeW: 0.1, eyeH: 0.16, tilt: 0.12, jaw: 0.03, chin: 0.06, short: 0.06, nose: 0.12, noseZ: 0.004, mouth: 0.05, mouthZ: 0.002, smile: 0.0006, neck: 0, jawline: 0.006, ridge: 0.001, sculpt: 0.42, brow: { x: 0.0125, len: 0.041, y: 1.6815, rise: 0.0072, drop: 0.0026, w: 0.0044, c: [38, 28, 25], k: 0.96 }, lip: [180, 100, 86], shadow: [176, 118, 96], iris: [66, 42, 26], hair: { end: 1.57, loose: 1 }, silk: [0.32, 0.1, 0.02] },
  nam_thien_co: { eyeW: 0.14, eyeH: 0.26, tilt: 0.1, jaw: 0.075, chin: 0.09, short: 0.09, nose: 0.25, noseZ: 0.0055, mouth: 0.04, mouthZ: 0.003, smile: 0.0012, neck: 0.06, jawline: 0.01, ridge: 0.0035, sculpt: 0.22, brow: { x: 0.0125, len: 0.039, y: 1.6825, rise: 0.0052, drop: 0.0034, w: 0.0036, c: [44, 34, 33], k: 0.92 }, lip: [196, 108, 104], shadow: [184, 128, 122], iris: [70, 50, 40], hair: { end: 1.49, loose: 2 }, silk: [0.2, 0.09, 0.5] },
  nu_lang_tieu: { eyeW: 0.24, eyeH: 0.5, tilt: 0.14, jaw: 0.13, chin: 0.24, short: 0.17, mouth: 0.12, smile: 0.0016, brow: { x: 0.013, len: 0.035, y: 1.6822, arch: 0.0016, drop: 0.0014, w: 0.0025, c: [66, 48, 46], k: 0.82 }, lip: [206, 84, 92], shadow: [206, 132, 132], iris: [70, 46, 34], hair: { end: 1.41, fringe: 0 } },
  nu_huyen_nham: { eyeW: 0.22, eyeH: 0.5, tilt: 0.06, jaw: 0.1, chin: 0.2, short: 0.18, mouth: 0.1, smile: 0.002, brow: { x: 0.0125, len: 0.034, y: 1.682, arch: 0.001, drop: 0.001, w: 0.003, c: [62, 44, 38], k: 0.88 }, lip: [204, 90, 80], shadow: [208, 138, 118], iris: [78, 48, 30], hair: { end: 1.53, fringe: 7 } },
  nu_thien_co: { eyeW: 0.26, eyeH: 0.56, tilt: 0.08, jaw: 0.15, chin: 0.26, short: 0.19, mouth: 0.16, smile: 0.0018, brow: { x: 0.0135, len: 0.032, y: 1.6824, arch: 0.0014, drop: 0.0026, w: 0.0024, c: [74, 54, 54], k: 0.78 }, lip: [210, 82, 106], shadow: [196, 134, 158], iris: [74, 48, 40], hair: { end: 1.38, fringe: 11 } },
  nam_bich_thuy: { eyeW: 0.15, eyeH: 0.3, tilt: 0.08, jaw: 0.085, chin: 0.11, short: 0.1, nose: 0.26, noseZ: 0.0055, mouth: 0.05, mouthZ: 0.003, smile: 0.0018, neck: 0.06, jawline: 0.008, ridge: 0.0038, sculpt: 0.2, brow: { x: 0.0128, len: 0.038, y: 1.683, rise: 0.0042, drop: 0.0036, w: 0.0033, c: [46, 36, 34], k: 0.9 }, lip: [200, 112, 106], shadow: [150, 150, 146], iris: [46, 92, 90], hair: { end: 1.46, loose: 2 }, silk: [0.12, 0.6, 0.55] },
  nam_u_minh: { eyeW: 0.13, eyeH: 0.2, tilt: 0.16, jaw: 0.08, chin: 0.1, short: 0.07, nose: 0.22, noseZ: 0.004, mouth: 0.05, mouthZ: 0.002, smile: -0.0004, neck: 0.05, jawline: 0.011, ridge: 0.0022, sculpt: 0.34, brow: { x: 0.0122, len: 0.041, y: 1.6812, rise: 0.0078, drop: 0.0022, w: 0.0034, c: [28, 28, 30], k: 0.95 }, lip: [158, 96, 104], shadow: [104, 92, 100], iris: [58, 104, 40], hair: { end: 1.585, loose: 3 }, silk: [0.08, 0.2, 0.06] },
  nam_huyet_anh: { eyeW: 0.12, eyeH: 0.17, tilt: 0.17, jaw: 0.07, chin: 0.09, short: 0.07, nose: 0.2, noseZ: 0.0045, mouth: 0.05, mouthZ: 0.003, smile: 0.0008, neck: 0.03, jawline: 0.011, ridge: 0.002, sculpt: 0.32, brow: { x: 0.0122, len: 0.042, y: 1.6812, rise: 0.0084, drop: 0.002, w: 0.0039, c: [30, 22, 22], k: 0.96 }, lip: [184, 92, 86], shadow: [160, 96, 92], iris: [120, 34, 30], hair: { end: 1.5, loose: 3 }, silk: [0.5, 0.02, 0.03] },
  nu_bich_thuy: { eyeW: 0.26, eyeH: 0.54, tilt: 0.05, jaw: 0.14, chin: 0.25, short: 0.19, mouth: 0.14, smile: 0.0022, brow: { x: 0.0135, len: 0.033, y: 1.6826, arch: 0.0018, drop: 0.0028, w: 0.0023, c: [70, 52, 48], k: 0.78 }, lip: [214, 92, 100], shadow: [170, 170, 160], iris: [44, 104, 100], hair: { end: 1.36, fringe: 0 } },
  nu_u_minh: { eyeW: 0.25, eyeH: 0.44, tilt: 0.17, jaw: 0.15, chin: 0.26, short: 0.16, mouth: 0.14, smile: 0.0008, brow: { x: 0.0125, len: 0.037, y: 1.6818, arch: 0.0012, drop: 0.0008, w: 0.0025, c: [40, 36, 40], k: 0.88 }, lip: [150, 40, 66], shadow: [120, 96, 128], iris: [58, 104, 40], hair: { end: 1.57, fringe: 9 } },
  nu_huyet_anh: { eyeW: 0.24, eyeH: 0.42, tilt: 0.19, jaw: 0.14, chin: 0.25, short: 0.16, mouth: 0.12, smile: 0.0012, brow: { x: 0.0125, len: 0.037, y: 1.6818, arch: 0.0012, drop: 0.0006, w: 0.0027, c: [48, 32, 32], k: 0.88 }, lip: [190, 38, 48], shadow: [196, 108, 104], iris: [128, 40, 34], hair: { end: 1.42, fringe: 5 } },
}[ID];
const SILK = { nu_bich_thuy: [0.1, 0.55, 0.5], nu_u_minh: [0.1, 0.26, 0.07], nu_huyet_anh: [0.52, 0.02, 0.03], nu_lang_tieu: [0.16, 0.36, 0.72], nu_huyen_nham: [0.42, 0.1, 0.03], nu_thien_co: [0.34, 0.18, 0.62] }[ID] ?? HEROES.silk, TONE = FEMALE ? [232, 188, 166] : [208, 160, 138];
const mark = {
  nam_huyen_nham: (c, x, y, z) => { for (const a of [0.028, 0.05, 0.072]) if (Math.hypot(Math.abs(x) - 0.013, z - a + 0.03) < 0.0042 && y > 1.75) return mix3(c, [150, 98, 80], 0.65); return c; }, // sáu chấm hương trên đầu
  nu_lang_tieu: (c, x, y, z, f) => mix3(c, [70, 120, 190], f * 0.85 * smooth(1.3, 0.7, Math.hypot(x / 0.0032, (y - 1.711) / 0.0075))),
  nu_thien_co: (c, x, y, z, f) => { const r = Math.hypot(x, y - 1.711), a = Math.atan2(y - 1.711, x); return mix3(c, [150, 84, 190], f * 0.85 * smooth(1.2, 0.8, r / (0.0032 + 0.0042 * Math.abs(Math.cos(a * 2)) ** 6))); },
  nu_bich_thuy: (c, x, y, z, f) => { const v = (y - 1.7055) / 0.0125; return mix3(c, [40, 150, 144], f * 0.85 * (v > 0 && v < 1 ? smooth(1.15, 0.7, Math.abs(x) / (0.0034 * Math.sqrt(Math.max(1e-4, Math.sin(Math.PI * (1 - v) ** 0.6) * (1 - v * 0.55))))) : 0)); },
  nu_u_minh: (c, x, y, z, f) => { const v = (y - 1.704) / 0.0165, w = 0.0032 * Math.sin(Math.PI * clamp(v)) ** 0.7 * (1 - v * 0.55), sway = 0.0012 * Math.sin(v * 6.5); return mix3(c, [74, 150, 62], f * 0.85 * (v > 0 && v < 1 ? smooth(1.2, 0.7, Math.abs(x - sway) / (w + 1e-5)) : 0)); },
  nu_huyet_anh: (c, x, y, z, f) => { let k = 0; for (const [cx, h, lean] of [[0, 0.0165, 0], [0.0042, 0.0105, 0.2], [-0.0042, 0.0105, -0.2]]) { const v = (y - 1.7035) / h; if (v > 0 && v < 1) k = Math.max(k, smooth(1.2, 0.7, Math.abs(x - cx - lean * h * v * v) / (0.0021 * Math.sin(Math.PI * v) ** 0.7 * (1 - v * 0.5) + 1e-5))); } return mix3(c, [186, 26, 36], f * 0.88 * k); },
}[ID];
/** Xóa viền chân tóc cũ hằn trên da đầu, chừa tai và mặt. */
const shaven = (c, x, y, z) => mix3(c, TONE, 0.92 * Math.max(smooth(0.055, 0.035, z), smooth(1.712, 1.728, y)) * smooth(1.585, 1.605, y) * (1 - smooth(0.076, 0.081, Math.abs(x)) * smooth(1.69, 1.67, y)));
const extra = (c, x, y, z, front) => { const s = shaven(c, x, y, z); return mark ? mark(s, x, y, z, front) : s; };
const D = FEMALE
  ? { tone: TONE, even: 0.42, lipY: 1.595, lip: HEROES.lip, lipK: 0.6, blush: [240, 140, 134], blushK: 0.28, lash: 0.92, lashY: 0.0074, lashW: 0.0015, iris: [84, 52, 32], fringe: 1, bump: 0.12, big: 1.18, ...HEROES, shape: maidenShape(HEROES), eyeShape: maidenEye(HEROES), paint: maidenPaint({ ...HEROES, tone: TONE, extra: mark }) }
  : { tone: TONE, bump: 0.25, big: 1.06, ...HEROES, shape: maidenShape(HEROES), eyeShape: maidenEye(HEROES), paint: gentPaint({ ...HEROES, tone: TONE, extra: mark }) };
const f = await face(FEMALE ? woman : man, D);
f.eyeMat.setName('Eye'); f.skin.setName('Skin');
for (let i = 1; i < f.head.m0.length; i += 3) f.head.m0[i] *= 1 + HEROES.eyeH; // mắt to hơn nên mí phải khép dài hơn
{ // bốn dáng mặt để game trộn theo khuôn mặt người chơi chọn
  const SH = [
    ([x, y, z]) => { const k = smooth(1.665, 1.6, y) * smooth(1.48, 1.54, y); return [x * 0.16 * k, -0.003 * k * smooth(0.04, 0.08, z), 0]; },
    ([x, y, z]) => { const s = Math.sign(x), dx = x - 0.031 * s, dy = y - 1.671, k = smooth(0.026, 0.008, Math.hypot(dx, dy)) * smooth(0.03, 0.06, z); return [dx * 0.06 * k, -dy * 0.3 * k + dx * s * 0.14 * k, 0]; },
    ([x, y, z]) => { const k = smooth(1.676, 1.688, y) * smooth(1.715, 1.7, y) * smooth(0.06, 0.08, z); return [0, -0.0045 * k * smooth(0.05, 0.012, Math.abs(x)), 0.003 * k]; },
    ([x, y, z]) => { const k = smooth(0.03, 0.008, Math.abs(x)) * smooth(0.09, 0.104, z) * smooth(1.605, 1.625, y) * smooth(1.69, 1.66, y); return [x * 0.3 * k, 0, 0.005 * k]; },
  ];
  for (const q of [f.head, f.eyes, f.mouth]) SH.forEach((g, j) => { const m = (q['m' + (j + 3)] = new Float32Array(q.pos.length)); for (let i = 0; i < m.length; i += 3) m.set(g(up([q.pos[i], q.pos[i + 1], q.pos[i + 2]])), i); });
}

// ---- Dáng áo: vai, eo, ngực, chân váy, tay áo
const gown = ({ waist, flare, bust = 0, sleeve, girth = 0 }) => ([x, y, z]) => {
  const a = Math.abs(x);
  if (a > armX + 0.05 && y > 1.1) { const k = 1 + sleeve * smooth(armX + 0.1, wrist + (sleeve > 0 ? 0.08 : -0.06), a); return [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; }
  const k = 1 - waist * Math.exp(-(((y - yw - 0.07) / 0.1) ** 2)) + flare * smooth(0.95, 0.15, y) + girth * smooth(0.7, 1.1, y) * smooth(1.5, 1.36, y);
  return [x * k, y, z * k + (z > 0 ? bust * Math.exp(-(((y - yw - 0.25) / 0.06) ** 2)) * Math.exp(-(((a - 0.065) / 0.05) ** 2)) : 0)];
};
const top = 1.475 + (FEMALE ? 0 : 0.025), armhole = (r) => (p) => (p[1] > yw + 0.12 ? r - Math.abs(p[0]) : 9), rim = (r) => (p) => (p[1] > armY - 0.035 ? armhole(r)(p) : 9), bulge = (x, y) => 0.012 * smooth(0.1, 0.19, Math.abs(x)) * smooth(yw + 0.12, yw + 0.25, y);
const cuffEdge = (p, end) => (Math.abs(p[0]) > wrist - 0.2 && p[1] > 1.1 ? end - Math.abs(p[0]) : 9), robeEnd = L.bounds(robe0).max[0];
const bracers = async (tint) => { const m = await bring(ranger, 'Leather', 512, 'Leather_Cuff'); m.setBaseColorFactor([...tint, 1]); return ['Cuffs', L.joinParts(['Bracer_L', 'Bracer_R'].map((n) => L.mapPos(take(ranger, n), ([x, y, z]) => [x, armY + (y - armY) * 1.04, armZ + (z - armZ) * 1.04]))), m, 0.5]; };
/** Đai thêu hồi văn. */
const belt = async (body, y0, y1, out, base, trim) => ['Sash', sash(body, y0, y1, out), doc.createMaterial('Sash').setBaseColorTexture(await pixels('Sash_c', 1024, 128, (x, y) => { const v = y / 128, k = ((x / 1024) * 26) % 1, r = Math.hypot((k - 0.5) * 1.1, (v - 0.5) * 2.4); return v < 0.09 || v > 0.91 ? trim : Math.abs(r - 0.4) < 0.05 || r < 0.13 ? trim.map((q) => q * 0.85) : base.map((q) => q * (0.9 + 0.14 * Math.sin(y * 0.6))); })).setRoughnessFactor(0.55).setMetallicFactor(0).setDoubleSided(true), 0.9];
/** Dải phù giấy vàng cắt từ mặt trước tà áo, treo dưới đai. */
const charms = async (body, xs, y1, y0, off) => {
  const w = 0.021, list = xs.map((cx, i) => { const lo = y0 + 0.03 * (i % 2), q = L.inflate(clip(L.filterPart(body, (m) => m[2] > 0 && Math.abs(m[0] - cx) < 0.09 && m[1] < y1 + 0.08 && m[1] > lo - 0.08), (p) => w - Math.abs(p[0] - cx), (p) => y1 - p[1], (p) => p[1] - lo), off + 0.004 * (i % 2)); q.uv = new Float32Array((q.pos.length / 3) * 2); for (let k = 0; k < q.pos.length / 3; k++) q.uv.set([clamp((q.pos[k * 3] - cx) / (2 * w) + 0.5, 0.01, 0.99), clamp((y1 - q.pos[k * 3 + 1]) / (y1 - lo), 0.01, 0.99)], k * 2); return q; });
  const ink = (x, y) => { const X = x / 64 - 0.5, Y = y / 256; const s = (a, b, t) => Math.abs(a - b) < t; return (Y > 0.12 && Y < 0.18 && Math.hypot(X, (Y - 0.15) * 4) < 0.2 && Math.hypot(X, (Y - 0.15) * 4) > 0.1) || (Y > 0.22 && Y < 0.8 && s(X, 0.2 * Math.sin(Y * 34) * (1 - Y * 0.5), 0.06)) || (Math.abs(X) < 0.3 && [0.24, 0.4, 0.58, 0.82].some((q) => s(Y, q, 0.011))); };
  return ['Phu', L.joinParts(list), doc.createMaterial('Phu').setBaseColorTexture(await pixels('Phu_c', 64, 256, (x, y) => (ink(x, y) ? [168, 30, 28] : Math.min(x, 63 - x) < 4 || Math.min(y, 255 - y) < 5 ? [176, 120, 40] : [232, 196, 104].map((v) => v * (0.92 + noise(x, y) * 0.1))))).setRoughnessFactor(0.8).setMetallicFactor(0).setDoubleSided(true), 1];
};
/** Khóa vàng của áo choàng đặt trước ngực hoặc trên tóc. */
const leather = await bring(wizard, 'Leather', 512, 'Leather');
const jewel = (list, bone) => { const cl = take(wizard, 'Clasp'), cb = L.bounds(cl); return stick(L.joinParts(list.map(([x, y, z, s]) => L.mapPos(L.clonePart(cl), (p) => [x + (p[0] - cb.mid[0]) * s, y + (p[1] - cb.mid[1]) * s, z + (p[2] - cb.mid[2]) * s * 0.8]))), bone); };
/** Chỗ xa nhất về phía trước (hoặc sau) của thân áo quanh (x, y), kèm trọng số xương ở đó. */
const surface = (body, x, y, front) => { let best = -1, z = front ? -9 : 9; for (let i = 0; i < body.pos.length / 3; i++) if (Math.hypot(body.pos[i * 3] - x, body.pos[i * 3 + 1] - y) < 0.024 && (front ? body.pos[i * 3 + 2] > z : body.pos[i * 3 + 2] < z)) { z = body.pos[i * 3 + 2]; best = i; } return { z, best }; };
/** Tràng hạt: từng hạt lấy từ nhãn cầu của model gốc, xếp theo mặt áo. */
const rosary = (body, { n, r, w, y0, y1 }) => {
  const half = L.simplifyPart({ ...take(FEMALE ? woman : man, 'Eye_L'), uv: null, m0: null }, 0.12, 0.05), hb = L.bounds(half), flip = L.mapPos(L.clonePart(half), ([x, y, z]) => [x, y, 2 * hb.min[2] - z]); for (let i = 0; i < flip.idx.length; i += 3) [flip.idx[i], flip.idx[i + 1]] = [flip.idx[i + 1], flip.idx[i]];
  const seed = L.joinParts([half, flip]), b = L.bounds(seed), R = (b.max[1] - b.min[1]) / 2, D3 = (b.max[2] - b.min[2]) / 2, out = [], M = 720, len = [0]; // nhãn cầu chỉ có nửa trước: ghép thêm nửa soi gương; chia hạt đều theo chiều dài dây
  const at = (t) => [w * Math.sin(t) * (1 - 0.25 * Math.max(0, -Math.cos(t))), y0 + (y1 - y0) * (0.5 + 0.5 * Math.cos(t))]; for (let i = 1; i <= M; i++) { const [a, c] = [at(((i - 1) / M) * TAU), at((i / M) * TAU)]; len.push(len[i - 1] + Math.hypot(c[0] - a[0], c[1] - a[1])); }
  for (let i = 0; i < n; i++) { const t = (len.findIndex((v) => v >= (i / n) * len[M]) / M) * TAU, x = w * Math.sin(t) * (1 - 0.25 * Math.max(0, -Math.cos(t))), y = y0 + (y1 - y0) * (0.5 + 0.5 * Math.cos(t)), s = surface(body, x, y, y < y1 - 0.05); if (s.best < 0) continue; const big = i === n / 2 ? 1.45 : 1, z = s.z + (y < y1 - 0.05 ? 1 : -1) * r * 0.55;
    const q = L.clonePart(seed); L.mapPos(q, (p) => [0, 1, 2].map((k) => [x, y, z][k] + ((p[k] - b.mid[k]) / (k === 2 ? D3 : R)) * r * big)); for (let k = 0; k < q.pos.length / 3; k++) { q.joints.set(body.joints.slice(s.best * 4, s.best * 4 + 4), k * 4); q.weights.set(body.weights.slice(s.best * 4, s.best * 4 + 4), k * 4); } q.nor = L.weldedNormals(q); out.push(q); }
  return ['Trang_hat', L.joinParts(out), plain('Go_Hat', [0.11, 0.028, 0.012], 0.32), 1];
};
/** Vải của "Forest Ranger" (mũ trùm, khăn, áo choàng, quần): giữ nếp gốc, vẽ màu mới. */
let rangerCloth; const rcloth = async (name, parts, size, shade) => {
  rangerCloth ??= [await L.loadImage(matOf(ranger, 'Outfit').getBaseColorTexture().getImage(), 1024), texture('Ranger_n', await L.reWebp(matOf(ranger, 'Outfit').getNormalTexture().getImage(), 1024))];
  const [img, normal] = rangerCloth, l = (u, v) => { const c = img.at(u, v); return (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255; };
  const t = L.paint(size, parts.map((p, i) => [String(i), p]), (p, n, u, v) => shade(p, +n).map((c) => c * clamp(0.62 + l(u, v) * 1.5, 0.6, 1.25)));
  return doc.createMaterial(name).setBaseColorTexture(texture(name + '_c', await L.webp(t, size, size, 86))).setNormalTexture(normal).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
};
const NECK = 1.5 - EY;
/** Mũ trùm chia hai: phần choàng vai luôn hiện, phần trùm đầu chỉ hiện với kiểu tóc `hood`. */
const cowl = (puff, pile = 0.13) => {
  const h = take(ranger, 'Hood'), y0 = NECK - 0.015, fold = L.mapPos(L.clonePart(h), ([x, y, z]) => { const k = Math.max(0, y - y0), t = smooth(0, 0.1, k), a = Math.atan2(x, z + 0.02), r = 1 + 0.05 * t * Math.sin(a * 3 + k * 40); return [x * r, Math.min(y, y0) + k * pile + 0.02 * t + 0.006 * t * Math.sin(a * 4), (z + 0.02) * r - 0.02 + 0.012 * t]; }); // phần trùm đầu xếp xuống thành vòng khăn quanh cổ
  return { mantle: renew(L.inflate(fold, ([x, y, z]) => puff + (FEMALE ? 0.006 : 0) + 0.014 * smooth(0.08, 0.17, Math.abs(x)) + 0.016 * smooth(NECK - 0.05, NECK - 0.12, y) * smooth(0.02, 0.07, Math.abs(z + 0.03)))), hood: L.inflate(clip(h, (p) => p[1] - NECK), ([x, y]) => 0.004 + 0.012 * smooth(NECK + 0.16, NECK + 0.23, y)) };
};
/** Lụa hoa chìm của mũ trùm, khăn. */
const damask = (p, c) => c.map((v) => v * (0.8 + pattern(4, p[0] * 5 + 0.5, 0.62 + (p[1] * 1.3) % 0.36).l * 1.6));
/** Gấu rách: răng cưa dài ngắn không đều theo bề ngang tà áo. */
const torn = (x) => { const u = x * 34, i = Math.floor(u), a = noise(i, 3) * 0.13, b = noise(i + 1, 3) * 0.13, t = u - i; return a + (b - a) * t + 0.035 * Math.abs(t * 2 - 1) * noise(i, 8); };
const raggedCloak = (low, back0) => clip(L.mapPos(take(ranger, 'Cloak'), ([x, y, z]) => [x * (1.04 + 0.12 * smooth(1.2, 0.3, y)), y, z - back0 * smooth(1.46, 1.3, y)]), (p) => p[1] - low - torn(p[0]));
/** Dải treo ở đai: ngọc bội xanh có tua. */
const pendants = async (list, y1, z0, color) => {
  const bone = 'Hips', gems = jewel(list.map((x) => [x, y1 - 0.05, z0(x) + 0.006, 1.25]), bone); return [['Buckle_Jade', gems, leather, 1], await strips(list, y1 - 0.075, y1 - 0.21, z0, color)];
};
const strips = async (xs, y1, y0, off, color) => { const s = await charms(body, xs, y1, y0, 0.034); s[0] = 'Phu'; s[2] = doc.createMaterial('Tua').setBaseColorTexture(await pixels('Tua_c', 64, 128, (x, y) => (y < 9 ? GOLD : color.map((v) => v * (0.62 + 0.5 * noise(Math.floor(x / 3), 1)))))).setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true); return s; };
const beads = (item) => { item[2] = plain('Go_Hat', [0.5, 0.46, 0.33], 0.45); return item; };
/** Thích khách: áo đỏ bó tay xẻ hai bên hông, áo ngoài đen thêu bỉ ngạn, khăn quấn cổ có hai đuôi, quần gọn, dao sau hông. */
const assassin = async ({ y0, y1, ch }) => {
  const side2 = (w) => (p) => (p[1] < yw - 0.04 ? Math.abs(p[2] + 0.03) - w - 0.16 * (yw - 0.04 - p[1]) : 9), hem = (p) => p[1] - y0 - 0.55 * Math.abs(p[0]), hem2 = (p) => p[1] - y1 - 0.4 * (0.2 - Math.abs(p[0])), ink = [26, 20, 24], RED = [104, 16, 24], a = side2(0.004), b = side2(0.016), end = wrist - 0.05;
  const tunic = renew(L.inflate(clip(body, hem, a, (p) => (p[1] > 1.1 ? end - Math.abs(p[0]) : 9)), 0.004)), split = (p) => (p[2] > 0 && p[1] < yw + 0.02 ? Math.abs(p[0]) - 0.03 - 0.3 * (yw + 0.02 - p[1]) : 9);
  const tunicMat = await dyed('Outfit', [tunic], 2048, (p) => collar(p, { top, waist: yw + 0.02, w: 0.038, trim: GOLD, body: DARK, inner: [30, 28, 30] }) ?? trimmed(Math.min(hem(p), a(p)), 0.03) ?? gray(p, 4, { k: 1, thread: 0.4 }), 0x9e1f33, 0xd8a868);
  const vest = renew(L.inflate(clip(body, armhole(ch), hem2, b, split), 0.018));
  const vestMat = await cloth('Outfit_2', [vest], 2048, (p) => collar(p, { top, waist: yw + 0.02, w: 0.038, trim: GOLD, body: RED, inner: [30, 28, 30] }) ?? trimmed(Math.min(hem2(p), b(p), split(p), rim(ch)(p)), 0.016, RED) ?? lily(p, y1 - 0.1, false, 1.1));
  const { mantle, hood } = cowl(0.014), cloak = L.mapPos(take(ranger, 'Cloak'), ([x, y, z]) => [x, y, z - 0.045 * smooth(1.46, 1.3, y)]), tail = (cx, low) => clip(L.clonePart(cloak), (p) => 0.034 + 0.012 * smooth(1.3, 0.8, p[1]) - Math.abs(p[0] - cx), (p) => p[1] - low - 0.7 * Math.abs(p[0] - cx - 0.02)), tails = L.joinParts([tail(-0.055, 0.72), tail(0.045, 0.86)]);
  const red = [124, 18, 28], sm = await rcloth('Scarf', [mantle, hood, tails], 1024, (p, i) => (i === 2 ? mix3([70, 10, 18], red, smooth(0.75, 1.2, p[1])) : damask(p, red))), pants = L.inflate(take(ranger, 'Trousers'), 0.004);
  const gear = L.joinParts([take(ranger, 'Knife'), L.mapPos(take(ranger, 'Pouches'), ([x, y, z]) => [x * 1.1, y - 0.01, z + 0.035])]), cuffs = await bracers([0.42, 0.3, 0.32]);
  items.push(['Robe', tunic, tunicMat, 0.8], ['Coat', vest, vestMat, 0.8], ['Mantle', mantle, sm, 0.8], ['Hood', hood, sm, 0.85], ['Tails', tails, sm, 0.7], ['Trousers', pants, await rcloth('Trousers', [pants], 512, () => [40, 34, 40]), 0.8], cuffs, ['Gear', gear, cuffs[2], 0.6], await belt(body, yw + 0.005, yw + 0.075, 0.028, ink, [196, 146, 84]), ['Buckle', jewel([[0, yw + 0.04, surface(body, 0, yw + 0.04, true).z + 0.036, 1.55]], 'Spine'), leather, 1]);
};
let ARMOR = 0.013, titles = ['Forest Ranger'], body, hands = 0.58;

if (ID === 'nam_huyen_nham') {
  const g = gown({ waist: -0.06, flare: 0.02, sleeve: -0.36, girth: 0.09 }); body = renew(L.mapPos(drape(L.clonePart(robe0)), g)); hands = 0.6; ARMOR = 0.036;
  const robe = renew(clip(body, (p) => 0.6 - Math.abs(p[0]), (p) => p[1] - 0.16));
  const brown = (p) => { const a = pattern(0, p[0] * 5 + 0.5, p[1]); return [96, 50, 32].map((v) => v * (0.72 + a.l * 0.8)); };
  const robeMat = await cloth('Outfit_2', [robe], 1024, (p) => collar(p, { top, waist: 1.02, w: 0.05, trim: GOLD, body: [66, 32, 22], inner: [214, 200, 172] }) ?? trimmed(p[1] - 0.16, 0.034, [66, 32, 22]) ?? brown(p));
  // Cà sa: vắt vai trái, luồn dưới nách phải, may từng ô
  const lap = ([x, y, z]) => x * 0.86 + (1.47 - y) * 0.47 - (z > 0 ? 0.012 : 0.03), hem = (p) => p[1] - 0.44 - 0.16 * smooth(0.18, -0.2, p[0]), edge = (p) => Math.min(lap(p), hem(p), 0.262 - p[0]);
  const kasaya = renew(L.inflate(clip(body, lap, hem, (p) => 0.262 - p[0], (p) => (p[1] > 1.1 ? 0.2 + p[0] : 9)), ([x, y]) => 0.017 + 0.012 * smooth(1.2, 1.4, y) + 0.01 * smooth(0.9, 0.5, y)));
  const kMat = await dyed('Outfit', [kasaya], 2048, (p) => {
    const e = edge(p), t = trimmed(e, 0.03); if (t) return t;
    const u = (Math.atan2(p[0], p[2]) / TAU) * 14 + 40, c = Math.floor(u), v = p[1] * 5.2 + (c % 2) * 0.5, du = Math.min(u - c, 1 - u + c) * 0.085, dv = Math.min(v % 1, 1 - (v % 1)) * 0.19; // ô ruộng so le
    if (Math.min(du, dv) < 0.0022) return GOLD.map((q) => q * 0.9); const q = (Math.min(du, dv) < 0.0085 ? 78 : 112) * (0.94 + 0.1 * noise(c, Math.floor(v))); return [q, q, q];
  }, 0xa8701f, 0xe9c878);
  const ring = surface(kasaya, 0.085, 1.31, true);
  items.push(['Robe', robe, robeMat, 0.7], ['Kasaya', kasaya, kMat, 0.8], ['Buckle', L.mapPos(jewel([[0.085, 1.31, ring.z + 0.004, 1.7]], 'Spine2'), (p) => p), leather, 1], ['Belt', sash(L.inflate(L.clonePart(body), 0.02), 1.0, 1.052, 0.014), await hide('Leather_Belt', [78, 46, 30], GOLD), 0.9], rosary(L.joinParts([robe, kasaya].map((q) => ({ ...q, uv: null }))), { n: 34, r: 0.0165, w: 0.128, y0: 1.13, y1: 1.475 }), await bracers([0.8, 0.62, 0.5]));
  titles.push('Casual Man');
}

if (ID === 'nam_thien_co') {
  body = renew(L.mapPos(drape(L.clonePart(robe0)), gown({ waist: 0.03, flare: 0.08, sleeve: 0.45 }))); ARMOR = 0.028;
  const hemC = 0.24, slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.03 - 0.07 * (yw + 0.1 - p[1]) : 9);
  // Chòm sao: các chấm nối nhau bằng chỉ vàng
  const stars = (p, q) => { const u = (Math.atan2(p[0], p[2]) / TAU) * 9 + 20, v = p[1] * 5, c = [Math.floor(u), Math.floor(v)], at = (i, j) => [i + 0.2 + 0.6 * noise(i * 3.1, j * 1.7), j + 0.2 + 0.6 * noise(i * 1.3 + 9, j * 2.9)]; let m = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const s = at(c[0] + i, c[1] + j); m = Math.min(m, Math.hypot((u - s[0]) * 0.11, (v - s[1]) * 0.2) - 0.0062); const e = at(c[0] + i + 1, c[1] + j), dx = e[0] - s[0], dy = e[1] - s[1], t = clamp(((u - s[0]) * dx + (v - s[1]) * dy) / (dx * dx + dy * dy)); m = Math.min(m, Math.hypot((u - s[0] - dx * t) * 0.11, (v - s[1] - dy * t) * 0.2) + 0.0012); } return mix3(q, GOLD, 0.85 * smooth(0.0036, 0.0014, m)); };
  const robeMat = await dyed('Outfit', [body], 2048, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: GOLD, body: DARK, inner: WHITE }) ?? trimmed(Math.min(cuffEdge(p, robeEnd), p[1] - 0.035), 0.05) ?? gray(p, 1, { thread: 0.5 }), 0x7a5cc4, 0xf0d77a);
  const coat = renew(L.inflate(clip(body, armhole(0.215), (p) => p[1] - hemC, slit), ([x, y]) => 0.012 + bulge(x, y)));
  const coatMat = await cloth('Outfit_2', [coat], 1024, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: GOLD, body: [34, 24, 58], inner: WHITE }) ?? trimmed(Math.min(slit(p), p[1] - hemC, rim(0.215)(p)), 0.03, [30, 20, 52]) ?? stars(p, [56, 38, 96].map((v) => v * (0.75 + pattern(1, p[0] * 5, p[1]).l * 0.8))));
  const capeMat = await cloth('Outfit_3', [cape0], 1024, (p) => stars([p[0] * 1.4, p[1] * 1.6, p[2]], [46, 30, 82]));
  items.push(['Robe', body, robeMat, 0.75], ['Coat', coat, coatMat, 0.7], ['Cape', L.inflate(L.clonePart(cape0), ([x]) => 0.022 + 0.018 * smooth(0.1, 0.2, Math.abs(x))), capeMat, 0.55], await belt(body, 0.985, 1.065, 0.026, [40, 26, 70], [222, 180, 92]), ['Buckle', L.mapPos(jewel([[0, 1.025, surface(body, 0, 1.025, true).z + 0.034, 1.7]], 'Spine'), (p) => p), leather, 1], await charms(body, [-0.125, -0.075, 0.08, 0.128], 0.985, 0.66, 0.036));
  // Mũ học sĩ: vòm đầu kéo thành thân mũ đứng, đỉnh phẳng, viền vàng
  const base = 1.712, R = {}, head = f.head; for (let i = 0; i < head.pos.length; i += 3) { const [x, y, z] = head.pos.slice(i, i + 3); if (Math.abs(y - base) < 0.006) { const a = Math.round((Math.atan2(x, z + 0.005) / TAU) * 32); R[a & 31] = Math.max(R[a & 31] ?? 0, Math.hypot(x, z + 0.005)); } }
  const rad = (a) => { const u = (((a / TAU) * 32) % 32 + 32) % 32, i = Math.floor(u); return (R[i] ?? 0.09) * (1 - u + i) + (R[(i + 1) % 32] ?? 0.09) * (u - i); };
  const hat = L.clonePart(clip(head, (p) => p[1] - base + 0.02 * smooth(0.0, 0.09, p[2]) - 0.016)); for (const k of ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']) hat[k] = null;
  L.mapPos(hat, ([x, y, z]) => { const a = Math.atan2(x, z + 0.005), r = rad(a) + 0.02, el = clamp(Math.atan2(y - base + 0.006, Math.hypot(x, z + 0.005)) / (Math.PI / 2)), wall = clamp(el / 0.5), lid = clamp((el - 0.5) / 0.5), sq = 1 + 0.06 * Math.cos(a * 4) ** 2, rr = r * (1 + 0.1 * wall) * sq * (1 - lid); return [rr * Math.sin(a), base - 0.012 + 0.012 * smooth(-0.05, 0.08, z) + 0.125 * wall + 0.012 * Math.sin(lid * 1.57) - 0.03 * wall * smooth(-0.02, 0.1, rr * Math.cos(a)), rr * Math.cos(a) - 0.005 - 0.018 * wall]; });
  const hw = wrap(L.simplifyPart(hat, 0.6, 0.01), [6, 1 / 0.13]); for (let i = 0; i < hw.uv.length / 2; i++) hw.uv[i * 2 + 1] = (hw.pos[i * 3 + 1] - (base - 0.012)) / 0.14;
  items.push(['Hat', stick(hw, 'Head'), doc.createMaterial('Hat').setBaseColorTexture(await pixels('Hat_c', 128, 256, (x, y) => { const v = y / 256, u = (x / 128 - 0.5) * 2; return v < 0.03 || (v > 0.2 && v < 0.225) || v > 0.965 || (v > 0.8 && v < 0.815) ? [206, 164, 84] : v < 0.2 && Math.abs(Math.hypot(u * 0.6, (v - 0.115) * 7) - 0.3) < 0.07 ? [206, 164, 84] : [36, 24, 60].map((q) => q * (0.9 + 0.2 * noise(x, y))); })).setRoughnessFactor(0.75).setMetallicFactor(0).setDoubleSided(true), 0.9], ['Hat_Jewel', jewel([[0, 1.752, 0.121, 1.05]], 'Head'), leather, 1]);
  titles.push('Casual Man');
}

if (ID === 'nam_bich_thuy') {
  body = renew(L.mapPos(drape(L.clonePart(robe0)), gown({ waist: 0.07, flare: 0.14, sleeve: 0.62 }))); ARMOR = 0.026;
  const hemC = 0.3, slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.022 - 0.13 * (yw + 0.1 - p[1]) : 9), JADE = [24, 92, 88], hem = (p) => p[1] - hemC - 0.035 * Math.sin(Math.atan2(p[0], p[2]) * 5);
  const robeMat = await dyed('Outfit', [body], 2048, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: GOLD, body: DARK, inner: WHITE }) ?? trimmed(Math.min(cuffEdge(p, robeEnd), p[1] - 0.035), 0.045) ?? gray(p, 1, { thread: 0.45 }), 0x35b3a8, 0xdff5f1);
  const coat = renew(L.inflate(clip(body, armhole(0.225), hem, slit), ([x, y]) => 0.012 + bulge(x, y)));
  const coatMat = await cloth('Outfit_2', [coat], 2048, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: GOLD, body: JADE, inner: WHITE }) ?? trimmed(Math.min(slit(p), hem(p), rim(0.225)(p)), 0.026, JADE) ?? mix3(waves(p, hemC, [58, 150, 146], [242, 246, 240]), [240, 243, 236], smooth(0.62, 0.9, p[1])));
  items.push(['Robe', body, robeMat, 0.75], ['Coat', coat, coatMat, 0.72], await belt(body, 0.99, 1.06, 0.026, JADE, [226, 206, 150]), ['Buckle', jewel([[0, 1.025, surface(body, 0, 1.025, true).z + 0.034, 1.6]], 'Spine'), leather, 1], ...await pendants([-0.095, 0.095], 1.0, (x) => surface(body, x, 0.95, true).z + 0.04, [60, 170, 160]));
  titles = ['Casual Man'];
}

if (ID === 'nam_u_minh') {
  body = renew(L.mapPos(drape(L.clonePart(robe0)), gown({ waist: 0.05, flare: 0.05, sleeve: 0.3 }))); ARMOR = 0.026;
  const hemC = 0.2, slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.02 - 0.1 * (yw + 0.1 - p[1]) : 9), BONE = [176, 168, 138], ink = [18, 22, 20], edge = (e) => (e < 0.006 || (e > 0.026 && e < 0.03) ? BONE : e < 0.026 ? ink : null), hem = (p) => p[1] - hemC - torn(p[0] * 1.2 + p[2]) * 0.7;
  const robeMat = await dyed('Outfit', [body], 2048, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: BONE, body: DARK, inner: [38, 40, 40] }) ?? trimmed(Math.min(cuffEdge(p, robeEnd), p[1] - 0.035), 0.05) ?? gray(p, 1, { thread: 0.3 }), 0x46684a, 0x9be36a);
  const coat = renew(L.inflate(clip(body, armhole(0.225), hem, slit), ([x, y]) => 0.012 + bulge(x, y)));
  const coatMat = await cloth('Outfit_2', [coat], 2048, (p) => collar(p, { top, waist: 1.02, w: 0.042, trim: BONE, body: ink, inner: [38, 40, 40] }) ?? edge(Math.min(slit(p), rim(0.225)(p))) ?? lily(p, hemC, true, 1.35));
  const { mantle, hood } = cowl(0.016), cloak = raggedCloak(0.2, 0.05), dark = [58, 76, 62];
  const rm = await rcloth('Cloak', [mantle, hood, cloak], 1024, (p, i) => (i === 2 ? mix3(dark, lily(p, 0.3, true, 1.3), 0.55 * smooth(1.0, 0.6, p[1])) : damask(p, dark)));
  items.push(['Robe', body, robeMat, 0.75], ['Coat', coat, coatMat, 0.72], ['Cloak', cloak, rm, 0.5], ['Mantle', mantle, rm, 0.8], ['Hood', hood, rm, 0.85], await belt(body, 0.985, 1.06, 0.026, ink, BONE), ['Buckle', jewel([[0, 1.022, surface(body, 0, 1.022, true).z + 0.034, 1.6]], 'Spine'), leather, 1], beads(rosary(L.joinParts([coat, mantle].map((q) => ({ ...q, uv: null }))), { n: 26, r: 0.0175, w: 0.125, y0: 1.12, y1: 1.45 })), ...[await strips([-0.12, -0.075, 0.1], 0.985, 0.62, 0, [96, 128, 78])]);
  titles.push('Casual Man');
}

if (ID === 'nam_huyet_anh') {
  body = renew(L.mapPos(drape(L.clonePart(robe0)), gown({ waist: 0.08, flare: 0.03, sleeve: -0.36, girth: 0.02 }))); ARMOR = 0.032; hands = 0.6;
  await assassin({ y0: 0.5, y1: 0.66, ch: 0.178 }); titles.push('Casual Man');
}

if (FEMALE && SECT === 'huyet_anh') {
  body = renew(L.mapPos(drape(L.clonePart(robe0)), gown({ waist: 0.21, flare: 0.1, bust: 0.03, sleeve: -0.36 }))); ARMOR = 0.034; hands = 0.6;
  await assassin({ y0: 0.46, y1: 0.62, ch: 0.172 }); titles.push('Casual Woman');
} else if (FEMALE) {
  const S = {
    nu_bich_thuy: { waist: 0.2, flare: 0.24, sleeve: 0.5, bust: 0.03, col: 1, thread: 0.3, base: 0x35b3a8, trim: 0xe8dca8, over: [238, 243, 236], lining: [26, 98, 94], skirt: [[92, 190, 182], [246, 250, 246]], sash: [[24, 96, 92], [226, 206, 150]], hem: 0.2, short: 0.5 },
    nu_u_minh: { waist: 0.21, flare: 0.14, sleeve: 0.22, bust: 0.03, col: 1, thread: 0.25, base: 0x46684a, trim: 0xb4c890, over: [24, 30, 27], lining: [16, 20, 18], skirt: [[34, 46, 38], [62, 78, 60]], sash: [[18, 22, 20], [176, 168, 138]], hem: 0.22, short: 0.5 },
    nu_lang_tieu: { waist: 0.2, flare: 0.16, sleeve: -0.0001, bust: 0.03, col: 1, thread: 0.28, base: 0x5f92dc, trim: 0xe6d6a4, over: [40, 68, 132], lining: [28, 46, 92], skirt: [[150, 184, 232], [244, 247, 252]], sash: [[34, 54, 108], [206, 176, 110]], hem: 0.24, short: 0.6 },
    nu_huyen_nham: { waist: 0.17, flare: 0.1, sleeve: -0.36, bust: 0.028, col: 0, base: 0xa8701f, trim: 0xf0d28a, over: [112, 52, 32], lining: [72, 32, 22], skirt: [[96, 44, 28], [120, 62, 40]], sash: [[78, 32, 22], [214, 168, 88]], hem: 0.36, short: 0.68 },
    nu_thien_co: { waist: 0.2, flare: 0.22, sleeve: 0.28, bust: 0.03, col: 1, base: 0xb39ae6, trim: 0xf0d77a, over: [92, 66, 152], lining: [54, 38, 104], skirt: [[176, 150, 226], [246, 240, 250]], sash: [[66, 44, 124], [226, 186, 100]], hem: 0.22, short: 0.56 },
  }[ID], tight = S.sleeve < -0.1; hands = tight ? 0.6 : 0.58; ARMOR = 0.034;
  const g = gown(S); body = renew(L.mapPos(drape(L.clonePart(robe0)), g));
  const slit = (p) => (p[2] > 0 && p[1] < yw + 0.1 ? Math.abs(p[0]) - 0.015 - 0.2 * (yw + 0.1 - p[1]) : 9), hem = (p) => p[1] - S.hem - 0.08 * smooth(0.1, -0.1, p[2]), end = tight ? wrist - 0.05 : robeEnd;
  const lace = (p) => p[1] - S.short - (ID === 'nu_lang_tieu' || SECT === 'bich_thuy' ? 0.09 * Math.abs(Math.sin(Math.atan2(p[0], p[2]) * 2)) : 0.04 * Math.cos(Math.atan2(p[0], p[2]) * 6)), ov = armhole(0.205);
  const skirt = clip(L.inflate(L.clonePart(body), -0.004), (p) => yw + 0.12 - p[1], (p) => 0.4 - Math.abs(p[0]));
  const coat = renew(L.inflate(clip(body, hem, slit, (p) => (p[1] > 1.1 ? end - Math.abs(p[0]) : 9)), ([x, y]) => 0.006 + 0.012 * smooth(yw, 0.5, y)));
  const over = renew(L.inflate(clip(body, ov, lace, (p) => (slit(p) === 9 ? 9 : slit(p) - 0.02)), ([x, y]) => 0.02 + 0.02 * smooth(yw, 0.6, y) + bulge(x, y)));
  const neck = { top, waist: yw + 0.02, w: 0.036, trim: GOLD, inner: [248, 246, 242] };
  const skirtMat = await cloth('Outfit_3', [skirt], 1024, (p) => { const h = p[1] - 0.03, a = pattern(S.col, (Math.atan2(p[0], p[2]) / TAU) * 10 + 0.5, h * 1.2); return h < 0.012 || (h > 0.06 && h < 0.066) ? GOLD.map((v) => v * 1.12) : mix3(mix3(S.skirt[0], S.skirt[1], smooth(0.05, 0.6, h)).map((v) => v * (0.86 + a.l * 0.3)), GOLD, a.gold * 0.6 * smooth(0.45, 0.1, h)); });
  const coatMat = await dyed('Outfit', [coat], 2048, (p) => collar(p, { ...neck, body: [58, 58, 60] }) ?? trimmed(Math.min(slit(p), hem(p), tight ? 9 : cuffEdge(p, end))) ?? gray(p, S.col, { thread: S.thread ?? 0.55 }), S.base, S.trim);
  const special = (p) => (SECT === 'bich_thuy' ? mix3(waves(p, S.short, [70, 164, 158], [244, 248, 243]), [240, 245, 238], smooth(0.78, 1.0, p[1])) : SECT === 'u_minh' ? lily(p, S.short, true, 1.35) : null);
  const overMat = await cloth('Outfit_2', [over], SECT === 'bich_thuy' || SECT === 'u_minh' ? 2048 : 1024, (p) => { const a = pattern(S.col, (Math.atan2(p[0], p[2]) / TAU) * 6 + 0.5, p[1] - 0.03); return collar(p, { ...neck, body: S.lining }) ?? trimmed(Math.min(slit(p) - 0.02, lace(p), rim(0.205)(p)), 0.02, S.lining) ?? special(p) ?? mix3(S.over.map((v) => v * (0.72 + a.l * 0.75)), GOLD, a.gold * (S.thread ?? 0.6)); });
  items.push(['Skirt', skirt, skirtMat, 0.75], ['Robe', coat, coatMat, 0.72], ['Over', over, overMat, 0.78], await belt(body, yw + 0.01, yw + 0.1, 0.03, ...S.sash));
  if (tight) items.push(await bracers([0.8, 0.6, 0.48]), rosary(over, { n: 40, r: 0.0125, w: 0.112, y0: yw + 0.17, y1: top - 0.012 }), ['Buckle', jewel([[0, yw + 0.055, surface(body, 0, yw + 0.055, true).z + 0.036, 1.6]], 'Spine'), leather, 1]);
  else { const rope = L.mapPos(take(wizard, 'Rope'), (p) => { const q = g(p); return [q[0], q[1] + 0.03, q[2] + 0.03]; }); rope.uv = null; items.push(['Rope', rope, plain('Rope', S.sash[1].map((v) => lin(v) * 0.9), 0.55), 0.45]); }
  if (ID === 'nu_thien_co') items.push(await charms(body, [-0.13, -0.085, 0.1, 0.142], yw + 0.01, 0.66, 0.05));
  if (SECT === 'bich_thuy') titles = []; // không dùng mảnh nào của Forest Ranger
  if (SECT === 'bich_thuy') items.push(...await pendants([-0.1], yw + 0.02, (x) => surface(body, x, yw - 0.03, true).z + 0.05, [60, 170, 160]));
  if (SECT === 'u_minh') {
    const { mantle, hood } = cowl(0.018), cloak = raggedCloak(0.2, 0.105), dark = [58, 76, 62], rm = await rcloth('Cloak', [mantle, hood, cloak], 1024, (p, i) => (i === 2 ? mix3(dark, lily(p, 0.3, true, 1.3), 0.55 * smooth(1.0, 0.6, p[1])) : damask(p, dark)));
    items.push(['Cloak', cloak, rm, 0.5], ['Mantle', mantle, rm, 0.8], ['Hood', hood, rm, 0.85], await strips([-0.13, 0.12], yw + 0.01, 0.6, 0, [96, 128, 78])); 
  }
  titles.push('Casual Woman');
}
titles.push('Average Woman', 'Old Wizard');

// ---- Quần, giày, đầu, tay
const ASSASSIN = SECT === 'huyet_anh', src = FEMALE ? woman : man, pants = L.inflate(L.filterPart(take(src, 'Jeans'), (m) => m[1] < 0.72), -0.012); pants.uv = null;
if (!ASSASSIN) items.push(['Pants', pants, plain('Pants', SECT === 'huyen_nham' ? [0.05, 0.02, 0.012] : SECT === 'u_minh' ? [0.02, 0.03, 0.022] : SECT === 'bich_thuy' && !FEMALE ? [0.3, 0.42, 0.4] : FEMALE ? [0.5, 0.48, 0.5] : [0.02, 0.012, 0.045], 0.92), 0.2]);
const boots = await bring(ASSASSIN ? ranger : wizard, 'Leather', 512, 'Boots'); boots.setBaseColorFactor(ASSASSIN ? [0.4, 0.3, 0.32, 1] : SECT === 'u_minh' ? [0.34, 0.36, 0.32, 1] : SECT === 'huyen_nham' ? [0.55, 0.42, 0.34, 1] : FEMALE ? [0.8, 0.78, 0.86, 1] : [0.38, 0.33, 0.48, 1]);
const shoes = L.joinParts(ASSASSIN ? [take(ranger, 'Boot_L'), take(ranger, 'Boot_R')] : [take(wizard, 'Shoe_L'), take(wizard, 'Shoe_R')]), tall = SECT === 'huyen_nham' || ASSASSIN ? 9 : 0.15;
items.push(['Shoes', clip(shoes, (p) => tall - p[1]), boots, 0.55]);
skinItems(f, hands);

// ---- Mảnh trang bị: cắt từ chính áo, giày, đầu rồi phồng ra; game bật theo món đang mặc
{
  const plate = doc.createMaterial('Armor').setBaseColorTexture(await pixels('Plate', 256, 256, (x, y) => { // phiến giáp so le, viền vàng, đinh tán
    const row = Math.floor(y / 64), X = (x + (row % 2) * 32) % 64, Y = y % 64, e = Math.min(X, 63 - X, 63 - Y), curve = Y > 40 ? (X - 32) ** 2 / 60 - (63 - Y) : -9, s = 0.72 + 0.28 * (1 - Y / 64) - (0.1 * Math.abs(X - 32)) / 32;
    if (Math.hypot(X - 32, Y - 12) < 4) return GOLD; if (e < 1 || curve >= 0) return [26, 28, 34]; return e < 3 || curve > -4 ? GOLD.map((k) => k * 0.85) : [118, 124, 134].map((k) => k * s);
  })).setRoughnessFactor(0.42).setMetallicFactor(0.3).setDoubleSided(true);
  const inner = SECT === 'u_minh' || ASSASSIN ? -0.045 : 0.02; // có khăn choàng thì giáp vai bắt đầu ngoài mép khăn, giáp ngực không khoét cổ
  const torso = clip(body, (p) => p[1] - yw - (FEMALE ? 0.11 : 0.075), (p) => top - 0.13 - p[1] - (inner < 0 ? 0 : 0.09) * smooth(0.09, 0, Math.abs(p[0])) * (p[2] > 0 ? 1 : 0), (p) => 0.19 - Math.abs(p[0]));
  const cap = clip(body, (p) => Math.abs(p[0]) - armX + inner, (p) => armX + 0.15 - Math.abs(p[0]), (p) => p[1] - armY + 0.055), off = armX + 0.065;
  items.push(['Armor_Chest', wrap(L.inflate(torso, ARMOR), [6, 9]), plate, 0.9], ['Armor_Shoulder', wrap(L.inflate(cap, ([x]) => ARMOR + 0.018 - 0.05 * Math.abs(Math.abs(x) - off)), [5, 11], off), plate, 0.9], ['Armor_Shin', wrap(L.inflate(clip(shoes, (p) => p[1] - 0.17), 0.009), [3, 9], 0.1), plate, 0.6]);
  const h0 = (p) => 1.722 - EY + 0.012 * smooth(0, 0.1, p[2]), ring = L.inflate(clip(f.head, (p) => p[1] - h0(p), (p) => h0(p) + 0.019 - p[1]), 0.014); for (const k of ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'uv']) ring[k] = null;
  items.push(['Headband', ring, plain('Headband', [0.02, 0.03, 0.08]), 0.6]);
}

// ---- Tóc: lọn dày ôm sọ, ảnh xám để game nhân màu đã chọn
const INK = [0.0095, 0.0075, 0.009, 1], hm = await hairMaterial(doc, INK), S0 = hairdresser(f.head), HI = ID === 'nu_thien_co';
items.push(await hairCap(f.head, INK)); // bỏ khi cạo trọc
const lay = (name, list, keep = 0.8) => items.push([name, seat(list), hm, keep]);
lay('Hair_Slick', S0.swept());
lay('Hair_Tail', S0.tail(TAIL, 46)); lay('Hair_Low', S0.tail(LOW, 30, { rad: 0.03, base: 0.014 }));
lay('Hair_Ribbon', S0.ribbons()); items.at(-1)[2] = plain('Ribbon', SILK, 0.5);
if (FEMALE) {
  lay('Hair_Front', S0.wrapLocks(framing(back, { ...HEROES.hair, fringe: 0, n: 9 }), { w: 0.028, fat: 0.003, tip: 0.35 }).concat(S0.wrapLocks(framing(back, { ...HEROES.hair, n: 0 }), { w: 0.0125, fat: 0.0012, tip: 0.18, root: 0.45, wisp: true })));
  lay('Hair_Long', SECT === 'u_minh' || ASSASSIN ? S0.falling(1.12, 40, 0.085) : S0.falling(1.12)); // có khăn choàng thì tóc phủ ngoài khăn
  lay('Hair_Bob', S0.falling(1.555, 36));
  items.push(await bunOf(HI ? [0, 1.818, -0.05] : [0, 1.8, -0.06], HI ? [1.6, 2.1, 1.5] : [1.45, 1.6, 1.3], INK.slice(0, 3), HI ? -1.25 : -1.1));
  const l = await bunOf([0.058, 1.775, -0.05], [1.15, 1.25, 1.1], INK.slice(0, 3), -1), r = await bunOf([-0.058, 1.775, -0.05], [1.15, 1.25, 1.1], INK.slice(0, 3), -1); items.push(['Hair_Twin', L.joinParts([l[1], r[1]]), l[2], 0.6]);
} else {
  lay('Hair_Front', S0.bangs(HEROES.hair)); lay('Hair_Loose', [...S0.swept(), ...S0.falling(1.14, 40, 0.06)]); lay('Hair_Crop', S0.cropped());
  items.push(await bunOf([0, 1.805, -0.055], [1.25, 1.35, 1.2], INK.slice(0, 3), -1.2));
}
// Trâm, quan cài búi tóc
const CROWN = { nu_lang_tieu: [[0, 1.812, -0.014, 1.0]], nu_huyen_nham: [[0, 1.806, -0.014, 0.85]], nu_thien_co: [[0, 1.826, -0.004, 1.2], [0.052, 1.806, -0.026, 0.62], [-0.052, 1.806, -0.026, 0.62]] }[ID] ?? [[0, 1.818, -0.03, 1.15]];
const crown = [jewel(CROWN.map(([x, y, z, s]) => [x, y - EY, z, s]), 'Head')];
items.push(['Crown', crown[0], await bring(wizard, 'Leather', 256, 'Leather_Crown'), 1]);
await write([...new Set(titles)].map((t) => `"${t}"`).join(', ').replace(/, ([^,]*)$/, ' and $1'), OUT, /^(Eyes|Mouth|Crown|Buckle|Hat_Jewel|Headband|Hair_(Bun|Twin|Low|Cap|Bob|Ribbon)|Phu)/);
