// Hai thanh kiếm đi cùng hai bộ trang phục: Vân Lộ (thon, chắn tay hình mây) và Huyền Nhạc (bản rộng, chắn tay hình núi), mỗi thanh có vỏ.
// Hình tự dựng cho dự án. Trục chuôi tới mũi là +X, bề ngang lưỡi là Z, gốc ở chỗ cầm, cùng quy ước với kiem.glb.
// Tên vật liệu Blade / Steel_Dark / Leather_Black theo kiem.glb để game đổi màu theo bậc.
// Dùng: node tools/models/swords.mjs, rồi node tools/models/pack.mjs kiem_bo
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { dedup, prune } from '@gltf-transform/functions';
import * as L from './lib.mjs';
import { crease, loft, noise, paint } from './forms.mjs';
const OUT = 'client/public/models/kiem_bo.glb', TAU = Math.PI * 2;
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('kiem_bo');
const uv = (u, v) => [u, v];
const mats = {
  Blade: doc.createMaterial('Blade').setRoughnessFactor(0.22).setMetallicFactor(0.9), Steel_Dark: doc.createMaterial('Steel_Dark').setRoughnessFactor(0.36).setMetallicFactor(0.8),
  Leather_Black: doc.createMaterial('Leather_Black').setRoughnessFactor(0.7).setMetallicFactor(0),
};
let n = 0;
const add = (group, parts) => { const g = doc.createNode(group); scene.addChild(g); for (const [mat, list] of Object.entries(parts)) { const p = L.joinParts(list.map(({ pos, nor, col, idx }) => ({ pos, nor, col, idx }))); n += p.idx.length / 3; g.addChild(doc.createNode(`${group}_${mat}`).setMesh(doc.createMesh(`${group}_${mat}`).addPrimitive(L.writePrim(doc, buf, p, mats[mat])))); } };
const tone = (p, f = () => 1) => paint(p, (q, m, r) => { const k = f(q, m) * (0.9 + 0.14 * noise(q[0] * 60, q[1] * 60, q[2] * 60)) + (r ? 0.12 : 0); return [k, k, k]; });
/** Lưỡi mặt cắt thoi có rãnh giữa; `w(x)` nửa bề ngang, `t` nửa bề dày. */
const blade = (x0, x1, w, t, steps) => { const at = (x) => { const W = w(x), T = t * Math.min(1, W / 0.012); return [[0, W], [0.32, W * 0.72], [1, W * 0.34], [0.55, 0], [1, -W * 0.34], [0.32, -W * 0.72], [0, -W], [-0.32, -W * 0.72], [-1, -W * 0.34], [-0.55, 0], [-1, W * 0.34], [-0.32, W * 0.72]].map(([y, z]) => [x, y * T, z]); }; return tone(crease(loft(steps.map((s) => at(x0 + (x1 - x0) * s)), uv), 20), (q) => (Math.abs(q[2]) > w(q[0]) * 0.7 ? 1.05 : Math.abs(q[2]) < w(q[0]) * 0.2 ? 0.62 : 0.86)); };
/** Hình phẳng có vát cạnh: viền `out` trong mặt (x, z), dày dần vào giữa. */
const slab = (out, d, bevel = 0.8) => { const c = out.reduce((s, p) => [s[0] + p[0] / out.length, s[1] + p[1] / out.length], [0, 0]), ring = (k, y) => out.map(([x, z]) => [c[0] + (x - c[0]) * k, y, c[1] + (z - c[1]) * k]); return tone(crease(loft([ring(bevel, -d), ring(1, -d * 0.45), ring(1, d * 0.45), ring(bevel, d)], uv), 28)); };
const oval = (list, m = 18) => crease(loft(list.map(([x, ry, rz]) => Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU; return [x, Math.cos(a) * ry, Math.sin(a) * rz]; })), uv), 40);
const bar = (list, k = 5, m = 20) => crease(loft(list.map(([x, ry, rz]) => Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU, c = Math.cos(a), s = Math.sin(a), r = 1 / (Math.abs(c) ** k + Math.abs(s) ** k) ** (1 / k); return [x, c * r * ry, s * r * rz]; })), uv), 34);
const mirror = (half) => [...half, ...half.slice().reverse().map(([x, z]) => [x, -z])];
/** Chuôi quấn dây: các vòng phồng nhẹ. */
const wrapGrip = (x0, x1, ry, rz, turns) => { const list = []; for (let i = 0; i <= turns * 2; i++) { const k = i % 2 ? 1.07 : 0.95; list.push([x0 + ((x1 - x0) * i) / (turns * 2), ry * k, rz * k]); } return tone(oval(list), (q) => (Math.floor(((q[0] - x0) / (x1 - x0)) * turns) % 2 ? 1 : 0.86)); };

// ---- Vân Lộ: lưỡi thon vuốt nhọn dài, chắn tay hai cánh mây cuộn, đốc tròn
{
  const w = (x) => 0.0165 * (1 - 0.24 * L.smooth(0.12, 0.86, x)) * (x > 0.94 ? Math.max(0.02, 1 - ((x - 0.94) / 0.14) ** 1.6) : 1), steps = [0, 0.2, 0.4, 0.6, 0.78, 0.86, 0.9, 0.94, 0.97, 0.99, 1];
  // Cánh mây: thùy lớn ngoài cùng cuộn về phía lưỡi, thùy nhỏ sát chuôi
  const half = [[0.086, 0.004]]; for (let i = 0; i <= 5; i++) { const a = -Math.PI * 0.62 + (i / 5) * Math.PI * 0.72; half.push([0.099 + Math.sin(a) * 0.013, 0.02 + Math.cos(a) * 0.009]); } for (let i = 0; i <= 9; i++) { const a = -Math.PI * 0.5 + (i / 9) * Math.PI * 1.25; half.push([0.118 + Math.sin(a) * 0.017, 0.043 + Math.cos(a) * 0.017]); } half.push([0.122, 0.026], [0.13, 0.013], [0.142, 0.004]);
  add('Van_kiem', {
    Blade: [blade(0.118, 1.08, w, 0.0034, steps)],
    Steel_Dark: [slab(mirror(half), 0.0095, 0.86), tone(oval([[0.074, 0.011, 0.0125], [0.079, 0.0155, 0.0175], [0.088, 0.0155, 0.0175], [0.093, 0.011, 0.0125]])), tone(oval([[-0.098, 0.004, 0.005], [-0.094, 0.014, 0.018], [-0.08, 0.019, 0.024], [-0.068, 0.015, 0.018], [-0.062, 0.0125, 0.0145]]))],
    Leather_Black: [wrapGrip(-0.063, 0.076, 0.0118, 0.0138, 13)],
  });
  const body = (x) => 0.0205 - 0.004 * L.smooth(0.05, 0.9, x), collar = (a, b, k = 1.16) => tone(oval([[a, 0.0105, body(a)], [a + 0.003, 0.0105 * k + 0.001, body(a) * k], [b - 0.003, 0.0105 * k + 0.001, body(b) * k], [b, 0.0105, body(b)]]));
  add('Van_vo', { Leather_Black: [tone(oval([[0, 0.01, 0.0205], [0.15, 0.01, body(0.15)], [0.4, 0.0098, body(0.4)], [0.7, 0.0092, body(0.7)], [0.94, 0.0085, body(0.94)], [0.965, 0.004, 0.007]]))], Steel_Dark: [collar(0, 0.06), collar(0.19, 0.215), collar(0.33, 0.355), tone(oval([[0.86, 0.0095, body(0.86)], [0.864, 0.012, body(0.86) * 1.16], [0.95, 0.0105, body(0.95) * 1.14], [0.975, 0.006, 0.01], [0.984, 0.002, 0.003]])), slab([[0.19, body(0.2) + 0.004], [0.2, body(0.2) + 0.016], [0.34, body(0.34) + 0.016], [0.352, body(0.35) + 0.004], [0.335, body(0.33) + 0.007], [0.21, body(0.2) + 0.007]], 0.005, 0.92)] });
}
// ---- Huyền Nhạc: lưỡi rộng bản, mũi vát gãy, chắn tay ba ngọn núi, đốc bát giác
{
  const w = (x) => 0.0255 * (1 + 0.06 * L.smooth(0.3, 0.8, x)) * (x > 0.93 ? Math.max(0.03, 1 - ((x - 0.93) / 0.115) ** 1.15) : 1), steps = [0, 0.25, 0.5, 0.75, 0.86, 0.875, 0.92, 0.96, 1];
  const half = [[0.082, 0.006], [0.084, 0.05], [0.096, 0.058], [0.128, 0.05], [0.112, 0.038], [0.13, 0.024], [0.117, 0.015], [0.158, 0.003]];
  const oct = (x, ry, rz) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [x, Math.cos(a) * ry, Math.sin(a) * rz]; });
  add('Nhac_kiem', {
    Blade: [blade(0.115, 1.045, w, 0.0044, steps)],
    Steel_Dark: [slab(mirror(half), 0.0125, 0.84), tone(crease(loft([oct(-0.112, 0.012, 0.016), oct(-0.107, 0.0175, 0.0245), oct(-0.08, 0.0195, 0.027), oct(-0.071, 0.015, 0.02), oct(-0.066, 0.013, 0.016)], uv), 24)), tone(oval([[0.066, 0.0125, 0.0145], [0.07, 0.0165, 0.019], [0.083, 0.0165, 0.019]]))],
    Leather_Black: [wrapGrip(-0.067, 0.07, 0.0128, 0.0152, 9)],
  });
  const band = (a, b, k = 1) => tone(bar([[a, 0.0118 * k, 0.0305 * k], [a + 0.003, 0.0148 * k, 0.0335 * k], [b - 0.003, 0.0148 * k, 0.0335 * k], [b, 0.0118 * k, 0.0305 * k]]));
  add('Nhac_vo', { Leather_Black: [tone(bar([[0, 0.0112, 0.0295], [0.5, 0.0112, 0.0295], [0.9, 0.0108, 0.028], [0.93, 0.006, 0.016]]))], Steel_Dark: [band(0, 0.075), band(0.2, 0.225), band(0.36, 0.385), tone(bar([[0.8, 0.0114, 0.029], [0.803, 0.0146, 0.0325], [0.9, 0.014, 0.031], [0.945, 0.007, 0.017], [0.95, 0.003, 0.008]])), slab([[0.2, 0.032], [0.212, 0.048], [0.37, 0.048], [0.383, 0.032], [0.362, 0.037], [0.222, 0.037]], 0.006, 0.92)] });
}
doc.getRoot().getAsset().copyright = 'Original work for this project';
await doc.transform(prune(), dedup()); await L.io.write(OUT, doc); console.log(OUT, 'tam giác', n, Math.round(statSync(OUT).size / 1024) + ' KB');
