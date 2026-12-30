// Đe và búa rèn của Hàn Thiết: đe sắt trên khúc gỗ, thanh sắt nung, kìm, búa. Hình tự dựng cho dự án; vỏ gỗ lấy ảnh từ "Treant" của vinish.dev (CC BY 4.0).
// Gốc tọa độ là chỗ thợ đứng, +Z là trước mặt. Mặt đe và chỗ đặt tay phải khớp ANVIL trong client/src/entities/motion/forge.ts.
// Dùng: node tools/models/anvil.mjs <thư mục file gốc>, rồi node tools/models/pack.mjs de_ren
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { dedup, prune } from '@gltf-transform/functions';
import * as L from './lib.mjs';
import { crease, hash, loft, noise, paint } from './forms.mjs';
const OUT = 'client/public/models/de_ren.glb', Z = 0.56, TOP = 0.84, B = 0.56;
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('de_ren');
const box = (y, hx, hz, x0 = 0, k = 7) => Array.from({ length: 28 }, (_, i) => { const a = -(i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = 1 / (Math.abs(c) ** k + Math.abs(s) ** k) ** (1 / k); return [x0 + c * r * hx, y, Z + s * r * hz]; });
const iron = (q, n, rim) => { const g = noise(q[0] * 38, q[1] * 38, q[2] * 38), w = noise(q[0] * 11, q[1] * 11, q[2] * 11); let c = L.mix3([0.052, 0.05, 0.05], [0.12, 0.112, 0.108], g * 0.6 + w * 0.4); if (n[1] > 0.7 && q[1] > TOP - 0.06) c = L.mix3([0.27, 0.27, 0.28], [0.46, 0.45, 0.44], g); if (rim) c = L.mix3(c, [0.42, 0.4, 0.38], 0.45 + 0.4 * w); return L.mix3(c, [0.17, 0.075, 0.035], L.smooth(0.62, 0.85, w) * (n[1] > 0.7 ? 0.15 : 0.55)); };

// Đe: chân loe, eo thắt, mặt phẳng rộng, một đầu sừng, một đầu vuông
const body = loft([box(B, 0.135, 0.1), box(B + 0.032, 0.135, 0.1), box(B + 0.04, 0.128, 0.094), box(B + 0.062, 0.095, 0.07, 0, 4), box(B + 0.095, 0.07, 0.052, 0, 3.4), box(B + 0.13, 0.074, 0.052, 0, 3.4), box(B + 0.165, 0.115, 0.058, 0.015, 5), box(B + 0.195, 0.165, 0.064, 0.03, 9), box(TOP - 0.006, 0.165, 0.064, 0.03, 9), box(TOP, 0.16, 0.059, 0.03, 9)], (u, v) => [u * 3, v]);
const horn = loft([[-0.12, 0.05, 0.05], [-0.15, 0.05, 0.048], [-0.2, 0.043, 0.043], [-0.25, 0.034, 0.035], [-0.3, 0.023, 0.025], [-0.335, 0.012, 0.014], [-0.35, 0.004, 0.005]].map(([x, ry, rz]) => Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return [x, TOP - 0.012 - ry * 0.98 + Math.sin(a) * ry + (-0.12 - x) * 0.06, Z + Math.cos(a) * rz]; })), (u, v) => [u, v]);
const anvil = L.joinParts([crease(body), crease(horn, 60)].map((p) => paint(p, iron)));

// Khúc gỗ: vỏ sần, mặt cắt có vân, hai đai sắt
const bark = (r, y) => Array.from({ length: 30 }, (_, i) => { const a = -(i / 30) * Math.PI * 2, k = r * (1 + 0.07 * (noise(Math.cos(a) * 3 + 5, y * 3, Math.sin(a) * 3 + 5) - 0.5) + 0.05 * (hash(i, 1, 1) - 0.5)); return [Math.cos(a) * k, y, Z + Math.sin(a) * k]; });
const stump = paint(crease(loft([[0.235, -0.04], [0.225, 0.05], [0.212, 0.2], [0.208, 0.35], [0.21, B - 0.015], [0.2, B]].map(([r, y]) => bark(r, y)), (u, v) => [u * 2, v * 1.1])), (q, n) => { if (n[1] > 0.7) { const d = Math.hypot(q[0], q[2] - Z); return L.mix3([0.3, 0.2, 0.115], [0.17, 0.105, 0.055], 0.5 + 0.5 * Math.sin(d * 190 + noise(q[0] * 9, 0, q[2] * 9) * 3)); } const d = 0.55 + 0.45 * L.smooth(-0.05, 0.25, q[1]); return [0.42 * d, 0.27 * d, 0.17 * d]; });
const band = (y) => { const r = (k, h) => Array.from({ length: 30 }, (_, i) => { const a = -(i / 30) * Math.PI * 2; return [Math.cos(a) * k, h, Z + Math.sin(a) * k]; }); return paint(crease(loft([r(0.2, y), r(0.232, y), r(0.232, y + 0.034), r(0.2, y + 0.034)], (u, v) => [u, v])), iron); };

// Thanh sắt nung và kìm: đầu kẹp ôm thanh sắt, hai cán chạy về phía tay trái
const tube = (pts, r) => loft(pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = b.map((v, k) => v - a[k]), l = Math.hypot(...d), t = d.map((v) => v / l), s = [-t[2], 0, t[0]], sl = Math.hypot(...s) || 1, e = s.map((v) => v / sl), f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]]; return Array.from({ length: 8 }, (_, j) => { const q = (j / 8) * Math.PI * 2; return p.map((v, k) => v + (e[k] * Math.cos(q) + f[k] * Math.sin(q)) * r); }); }), (u, v) => [u, v]);
const bar = (y0, y1) => { const x = [-0.075, 0.115], z = 0.017; return loft([[y0, 1], [y1 - 0.003, 1], [y1, 0.86]].map(([y, k]) => [[x[0], -z], [x[0], z], [x[1], z], [x[1], -z]].map(([a, b]) => [a, y, Z + b * k])), (u, v) => [u, v]); };
const billet = paint(crease(bar(TOP, TOP + 0.022)), (q) => L.mix3([1, 0.62, 0.2], [0.55, 0.05, 0.01], L.smooth(0.02, 0.115, q[0]) * 0.9 + 0.1 * noise(q[0] * 60, q[1] * 60, q[2] * 60)));
const grip = [0.31, 0.92, 0.42];
const tongs = L.joinParts([1, -1].map((s) => paint(crease(tube([[0.07, TOP + 0.011 + s * 0.016, Z], [0.115, TOP + 0.012 + s * 0.017, Z - 0.004], [0.15, TOP + 0.022, Z - 0.02 + s * 0.004], [0.2, TOP + 0.042 - s * 0.012, Z - 0.05 - s * 0.006], [grip[0], grip[1] - s * 0.014, grip[2]], [0.37, 0.938 - s * 0.017, 0.35]], 0.0075), 60), (q, n, r) => L.mix3(iron(q, n, 0), [0.5, 0.12, 0.02], 1 - L.smooth(0.06, 0.13, q[0])))));

// Búa: chỗ nắm ở gốc, cán theo +X, mặt búa theo +Z. Đầu vuông vát cạnh, đuôi búa dẹt, cán gỗ tròn dẹt có nêm.
const ring = (z, hx, hy, k = 6) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = 1 / (Math.abs(c) ** k + Math.abs(s) ** k) ** (1 / k); return [0.25 + c * r * hx, s * r * hy, z]; });
const head = paint(crease(loft([ring(-0.082, 0.006, 0.026), ring(-0.075, 0.009, 0.028), ring(-0.034, 0.024, 0.027), ring(-0.024, 0.029, 0.029), ring(0.026, 0.029, 0.029), ring(0.034, 0.025, 0.025), ring(0.044, 0.026, 0.026), ring(0.05, 0.031, 0.031), ring(0.066, 0.031, 0.031), ring(0.07, 0.028, 0.028)], (u, v) => [u, v])), (q, n, r) => (Math.abs(n[2]) > 0.8 && q[2] > 0 ? [0.5, 0.49, 0.48] : iron([q[0], q[1] * 0.6, q[2]], [0, 0, 0], r)));
const oval = (x, ry, rz) => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [x, Math.cos(a) * ry, Math.sin(a) * rz]; });
const haft = paint(crease(loft([[-0.115, 0.012, 0.015], [-0.11, 0.0165, 0.02], [-0.08, 0.0155, 0.0195], [0, 0.0135, 0.0175], [0.1, 0.0125, 0.016], [0.2, 0.013, 0.0165], [0.284, 0.013, 0.016]].map((r) => oval(...r)), (u, v) => [u * 0.5, v]), 50), (q) => { const g = noise(q[0] * 9, q[1] * 160, q[2] * 160), grip = 1 - L.smooth(0.05, 0.12, Math.abs(q[0] + 0.01)); return L.mix3(L.mix3([0.24, 0.12, 0.05], [0.42, 0.24, 0.11], g), [0.1, 0.05, 0.025], grip * 0.7); });

const tree = (await L.io.read(`${process.argv[2]}/treant.glb`)).getRoot(), skin = tree.listMaterials().filter((m) => m.getBaseColorTexture()).sort((a, b) => /bark|wood|trunk/i.test(b.getName()) - /bark|wood|trunk/i.test(a.getName()))[0];
console.log('vỏ gỗ:', skin.getName());
const wood = doc.createMaterial('Wood').setRoughnessFactor(0.95).setMetallicFactor(0).setBaseColorTexture(doc.createTexture('Wood').setImage(await L.reWebp(skin.getBaseColorTexture().getImage(), 256)).setMimeType('image/webp'));
const metal = doc.createMaterial('Iron').setRoughnessFactor(0.46).setMetallicFactor(0.55), hot = doc.createMaterial('Billet').setRoughnessFactor(0.7).setMetallicFactor(0).setEmissiveFactor([1, 0.24, 0.03]);
let n = 0; const add = (name, p, mat) => { n += p.idx.length / 3; delete p.rim; if (mat !== wood) p.uv = null; scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(L.writePrim(doc, buf, p, mat)))); };
add('De', anvil, metal); add('Dai', L.joinParts([band(0.07), band(0.46)]), metal); add('Go', stump, wood); add('Sat_nung', billet, hot); add('Kim', tongs, metal);
const bua = doc.createNode('Bua'), haftMat = doc.createMaterial('Haft').setRoughnessFactor(0.6).setMetallicFactor(0); scene.addChild(bua);
for (const [name, p, mat] of [['Bua_dau', head, metal], ['Bua_can', haft, haftMat]]) { n += p.idx.length / 3; delete p.rim; p.uv = null; bua.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(L.writePrim(doc, buf, p, mat)))); }
doc.getRoot().getAsset().copyright = 'Anvil, hammer, tongs and stump: original work for this project; bark texture from "Treant" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(prune(), dedup()); await L.io.write(OUT, doc); console.log(OUT, 'tam giác', n, Math.round(statSync(OUT).size / 1024) + ' KB');
