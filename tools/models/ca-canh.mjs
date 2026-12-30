// Cá cảnh cho Vũng Cá từ "Round Goldfish Bowl" của vinish.dev (CC BY 4.0): chỉ lấy một con cá, bỏ bể kính và đồ trang trí;
// kéo thân thon dài kiểu cá chép, thu mắt lồi, chia nhỏ và uốn vây cho mềm. Hoa văn, bơi lượn do `client/src/world/koiPond.ts` vẽ.
// Dùng: node tools/models/ca-canh.mjs <round-goldfish-bowl.glb>
import { statSync } from 'node:fs';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as P from './plates.mjs';
const { smooth, clamp } = L, OUT = 'client/public/models/ca_canh.glb';
const doc = await L.io.read(process.argv[2]), root = doc.getRoot(), scene = root.listScenes()[0], buf = root.listBuffers()[0];
const fish = root.listNodes().find((n) => n.getName() === 'Goldfish_1'), tail = root.listNodes().find((n) => n.getName() === 'Goldfish_1_Tail'), off = tail.getTranslation();
const strip = (p) => ({ ...p, uv: null, m0: null, joints: null, weights: null, nor: null });
const parts = new Map(fish.getMesh().listPrimitives().map((p) => [p.getMaterial().getName(), strip(L.readPart(p))]));
const fan = L.mapPos(strip(L.readPart(tail.getMesh().listPrimitives()[0])), (q) => q.map((v, k) => v + off[k]));
const gold = L.bounds(parts.get('F_Gold')); // thân
console.log('thân', gold.min.map((v) => v.toFixed(4)), gold.max.map((v) => v.toFixed(4)), 'đuôi', L.bounds(fan).min.map((v) => v.toFixed(4)));
const nose = L.bounds(parts.get('F_Orange')).max[2], end = L.bounds(fan).min[2], len = nose - end, midY = (gold.min[1] + gold.max[1]) / 2;
/** Về khung dài 1, mũi ở z = 0,5; thân dẹp bớt và thuôn dần về cuống đuôi. */
const shape = ([x, y, z]) => { const t = (z - end) / len, slim = 0.6 + 0.12 * smooth(0.35, 0.75, t); return [(x / len) * slim, ((y - midY) / len) * 0.68, t - 0.5]; };
/** Màu đỉnh là mặt nạ: đỏ = thân, lục = vây, lam = mắt. */
const mask = (p, c) => { p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) p.col.set(c, i); return p; };
const eyes = L.islands(parts.get('F_Black')).sort((a, b) => b.idx.length - a.idx.length).slice(0, 2).map((e) => { const { mid } = L.bounds(e); return mask(L.mapPos(e, (q) => shape([mid[0] * 0.8 + (q[0] - mid[0]) * 1.2, mid[1] + (q[1] - mid[1]) * 1.5, mid[2] + (q[2] - mid[2]) * 1.1])), [0, 0, 1]); });
const hull = ['F_Gold', 'F_Yellow'].map((n) => mask(L.mapPos(parts.get(n), shape), [1, 0, 0]));
let fins = [parts.get('F_Orange'), fan];
fins = fins.map((p) => P.refine(p));
fins = fins.map((p, k) => mask(L.mapPos(p, (q) => { const [x, y, z] = shape(q), t = k ? smooth(-0.24, -0.5, z) : 0; return [x * (k ? 1 : 1.25) + (k ? Math.sin(y * 34) * 0.012 * t : 0), y * (k ? 1.1 : 1), k ? z - t * 0.1 * (0.6 + Math.abs(y) * 3) : z]; }), [0, 1, 0]));
const all = L.joinParts([...hull.map((p) => L.simplifyPart(p, 0.6, 0.004)), ...eyes.map((p) => L.simplifyPart(p, 0.35, 0.03)), ...fins.map((p) => L.simplifyPart(p, 0.4, 0.006))]); all.nor = L.weldedNormals(all);
for (const n of root.listNodes()) n.dispose(); for (const a of root.listAnimations()) a.dispose();
const mat = doc.createMaterial('Fish').setRoughnessFactor(0.4), mesh = doc.createMesh('ca_canh').addPrimitive(L.writePrim(doc, buf, all, mat));
scene.addChild(doc.createNode('ca_canh').setMesh(mesh));
root.getAsset().copyright = '"Round Goldfish Bowl" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 8 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', all.idx.length / 3, L.bounds(all).min, L.bounds(all).max, statSync(OUT).size);
