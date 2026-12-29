// Xích Giáp Vương từ "White Rhino" của vinish.dev (CC BY 4.0): da xếp phiến như giáp trận, khe giáp có vân nung, sừng cháy than,
// gai sừng dọc sống lưng nhân từ sừng thật. Dùng: node tools/models/rhino.mjs <thư mục file gốc>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const ID = 'xich_vuong', OUT = `client/public/models/${ID}.glb`, SRC = process.argv[2];
const doc = await L.io.read(`${SRC}/white-rhino.glb`), root = doc.getRoot(), buf = root.listBuffers()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const node = root.listNodes().find((n) => n.getMesh()), prims = new Map(node.getMesh().listPrimitives().map((p) => [p.getMaterial().getName(), p]));
const part = (n) => L.readPart(prims.get(n)), mat = (n) => prims.get(n).getMaterial();
const noise = (x, y, z) => Math.sin(x * 13 + z * 7) * 0.4 + Math.sin(y * 11 - z * 12 + 1.7) * 0.35 + Math.sin((x + y) * 23 + z * 17) * 0.25;

// ---- Khối thân: vai và cổ dày, bụng gọn
const bulk = ([x, y, z]) => { const s = Math.exp(-(((z - 0.55) / 0.38) ** 2)) * smooth(0.9, 1.5, y), b = Math.exp(-((z / 0.5) ** 2)) * smooth(0.95, 0.6, y); return [x * (1 + 0.12 * s), y + 0.16 * s + 0.07 * b, z]; };
const coat = L.islands(part('Coat')).sort((a, b) => b.idx.length - a.idx.length).map((t) => L.mapPos(t, bulk)), [body, head] = coat, rest = coat.slice(1);
for (const t of coat) { const d = P.detail(t); t.col = Float32Array.from(t.pos, (_, i) => d[Math.floor(i / 3)]); } // giữ nếp da, miệng, lỗ mũi của bản gốc
const tone = ([x, y, z]) => {
  const n = noise(x, y, z); let c = mix3([0.17, 0.03, 0.026], [0.06, 0.016, 0.018], smooth(1.2, 1.7, y));
  c = mix3(c, [0.24, 0.085, 0.06], smooth(0.9, 0.65, y) * (z > -0.9 && z < 0.9 ? 0.6 : 0)); c = mix3(c, [0.05, 0.018, 0.018], smooth(0.62, 0.3, y) * (z < 0.85 ? 0.9 : 0)); c = mix3(c, [0.11, 0.035, 0.03], smooth(1.45, 1.8, z) * 0.7);
  return c.map((v) => clamp(v * (0.95 + n * 0.22)));
};
const color = (p) => { for (let i = 0; i < p.pos.length; i += 3) { const d = p.col[i]; p.col.set(tone([p.pos[i], p.pos[i + 1], p.pos[i + 2]]).map((v) => v * d * 0.8), i); } return p; };

// ---- Giáp: phiến xếp hàng như ngói trên lưng và sườn, phiến lớn trên trán và cổ
const fine = P.refine(body), shell = ([x, y, z]) => Math.min(y - 0.98 - 0.03 * noise(x, 0, z), 0.92 - z, z + 1.02), grid = [];
for (let r = 0; r < 11; r++) for (let c = -4; c <= 4; c++) { // hạt so le như ngói, chiếu lên mặt thân
  const z = -1 + r * 0.19, a = (c + (r % 2) / 2) * 0.4; let best = [9, null];
  for (let i = 0; i < body.pos.length; i += 3) { const q = [body.pos[i], body.pos[i + 1], body.pos[i + 2]], d = Math.abs(q[2] - z) + Math.abs(Math.atan2(q[0], q[1] - 0.75) - a); if (q[1] > 0.85 && d < best[0]) best = [d, q]; }
  if (best[0] < 0.08) grid.push(best[1]);
}
const cell = P.cells(grid), scale = (p) => Math.min(cell(p) - 0.0075, shell(p) * 0.6);
const plateTone = (edge, base) => (p, t) => { const n = noise(...p.map((v) => v * 1.7)); return mix3(edge, base, smooth(0.05, 0.75, t)).map((v) => v * (0.85 + n * 0.3)); };
const red = plateTone([0.44, 0.17, 0.07], [0.31, 0.03, 0.024]), gold = plateTone([0.75, 0.42, 0.12], [0.3, 0.028, 0.024]);
const back = P.plate(fine, scale, { lift: 0.012, dome: 0.024, soft: 0.03, paint: red });
{ // ngói chồng: cạnh sau của mỗi phiến nhô cao hơn
  const nor = L.weldedNormals(back); for (let i = 0; i < back.pos.length; i += 3) { const p = [0, 1, 2].map((k) => back.pos[i + k]), g = grid.reduce((m, q) => { const d = Math.hypot(...q.map((v, k) => v - p[k])); return d < m[0] ? [d, q] : m; }, [9, p])[1], up = 0.024 * smooth(0.1, -0.1, p[2] - g[2]); for (let k = 0; k < 3; k++) back.pos[i + k] += nor[i + k] * up; }
  back.nor = L.weldedNormals(back);
}
const headSeeds = [[0, 1.5, 1.36], [0, 1.28, 1.6], [0.2, 1.42, 1.2], [-0.2, 1.42, 1.2], [0.2, 1.2, 1.45], [-0.2, 1.2, 1.45], [0, 1.05, 1.72], [0, 1.72, 1.12]], headCell = P.cells(headSeeds);
const brow = P.plate(P.refine(head), (p) => Math.min(headCell(p) - 0.009, (p[2] < 1.0 ? -1 : 1) * 0.1, p[1] - 1.13 + 0.03 * noise(...p), Math.hypot(Math.abs(p[0]) - 0.17, p[1] - 1.1, p[2] - 1.55) - 0.085, Math.hypot(Math.abs(p[0]) - 0.11, p[1] - 1.55, p[2] - 1.5) - 0.09), { lift: 0.012, dome: 0.022, soft: 0.025, paint: gold });
// Vân nung ở vài khe giáp
const glowAt = (p) => noise(p[0] * 0.8 + 3, p[1] * 0.8, p[2] * 0.7) - 0.05, vein = L.inflate(L.clipPart(fine, (p) => Math.min(0.0085 - cell(p), shell(p) * 0.6 - 0.01, glowAt(p) * 0.08)), 0.003); vein.uv = null;

// ---- Sừng: lớn hơn, nứt than hồng, ngọn cháy; gai lưng nhân từ sừng sau
const horns = L.islands(part('Horn_Dark')).sort((a, b) => b.idx.length - a.idx.length).map((t) => L.mapPos(t, bulk)), grown = horns.map((t, i) => F.stretch(t, i ? 1.75 : 1.4)), ends = grown.map((t) => F.ends(t));
const crack = (e) => (p) => { const h = Math.hypot(...p.map((v, k) => v - e.root[k])) / e.len; return 0.1 + 0.4 * smooth(0.1, 1, h) - Math.abs(Math.sin(p[0] * 60 + p[1] * 34 + Math.sin(p[1] * 47 + p[2] * 31) * 1.6)) + smooth(0.8, 0.95, h); };
const ember = L.joinParts(grown.map((t, i) => { const c = L.inflate(L.clipPart(t, crack(ends[i])), 0.0025); c.uv = null; return c; }));
const spike = F.normalTuft(horns[1], 0.35), spikes = [], V = Array.from({ length: body.pos.length / 3 }, (_, i) => i), nearest = (q) => V.reduce((m, i) => { const d = Math.hypot(body.pos[i * 3] - q[0], body.pos[i * 3 + 1] - q[1], body.pos[i * 3 + 2] - q[2]); return d < m[1] ? [i, d] : m; }, [0, 9])[0];
const top = (x, z) => V.reduce((m, i) => (Math.hypot(body.pos[i * 3] - x, body.pos[i * 3 + 2] - z) < 0.05 && body.pos[i * 3 + 1] > m[1] ? [i, body.pos[i * 3 + 1]] : m), [0, 0])[0];
[[0.78, 0.2], [0.58, 0.3], [0.38, 0.34], [0.18, 0.28], [-0.02, 0.22], [-0.22, 0.18], [-0.42, 0.16], [-0.62, 0.14]].forEach(([z, size], k) => spikes.push(F.plant(body, top(0, z), [spike], { size, dir: [0, 0.6, -0.55], sag: 0, width: 0.42, jitter: 0, lift: 0.5, id: 300 + k, paint: () => [0, 0, 0] })));
for (const s of [1, -1]) [[0.34, 1.56, 0.62, 0.24], [0.42, 1.42, 0.42, 0.2], [0.36, 1.52, 0.2, 0.17]].forEach(([x, y, z, size], k) => spikes.push(F.plant(body, nearest([x * s, y, z]), [spike], { size, dir: [s * 0.5, 0.35, -0.5], sag: 0, width: 0.42, jitter: 0, lift: 0.9, id: 320 + k, paint: () => [0, 0, 0] })));
const plain = (n, c, rough, metal = 0, e = [0, 0, 0]) => doc.createMaterial(n).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setEmissiveFactor(e);
const spikeMat = plain('Spike', [0.055, 0.025, 0.022], 0.35), glow = plain('Ember', [1, 0.3, 0.06], 0.6, 0, [1, 0.27, 0.05]), armour = plain('Armour', [1, 1, 1], 0.5, 0.2).setDoubleSided(true);
mat('Horn_Dark').setBaseColorFactor([0.09, 0.05, 0.04, 1]).setRoughnessFactor(0.4); mat('Coat').setRoughnessFactor(0.75); mat('Hoof_Dark').setBaseColorFactor([0.03, 0.015, 0.014, 1]);
await F.iris(mat('Eye_Brown'), [1, 0.42, 0.06], 1);
const skinPart = (r, h, legs, e) => L.joinParts([L.simplifyPart(body, r, e), ...rest.map((t) => L.simplifyPart(t, t === head ? h : legs, e))].map(color)), dome = L.joinParts([back, brow]);
const bits = [['Eye_Brown', part('Eye_Brown'), 0.3], ['Hair', part('Hair'), 0.3], ['Hoof_Dark', part('Hoof_Dark'), 0.4], ['Sole', part('Sole'), 0.5], ['Lash', part('Lash'), 0.6]];
const lods = [
  [['Coat', skinPart(0.24, 0.42, 0.25, 0.006), mat('Coat'), true], ['Armour', L.simplifyPart(dome, 0.3, 0.004), armour, true], ['Vein', L.simplifyPart(vein, 0.4, 0.003), glow], ['Horn_Dark', L.joinParts(grown), mat('Horn_Dark')], ['Ember', ember, glow], ['Spike', L.joinParts(spikes), spikeMat], ...bits.map(([n, p, r]) => [n, L.simplifyPart(p, r, 0.05), mat(n), n === 'Hair'])],
  [['Coat', skinPart(0.1, 0.16, 0.1, 0.03), mat('Coat'), true], ['Armour', L.simplifyPart(dome, 0.1, 0.03), armour, true], ['Vein', L.simplifyPart(vein, 0.15, 0.05), glow], ['Horn_Dark', L.simplifyPart(L.joinParts(grown), 0.4, 0.05), mat('Horn_Dark')], ['Ember', L.simplifyPart(ember, 0.4, 0.05), glow], ['Spike', L.simplifyPart(L.joinParts(spikes), 0.4, 0.1), spikeMat], ...bits.filter(([n]) => n === 'Eye_Brown' || n === 'Hoof_Dark').map(([n, p]) => [n, L.simplifyPart(p, 0.1, 0.2), mat(n)])],
];
const parent = node.getParentNode() ?? root.listScenes()[0]; node.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);
F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Death: 'Death' }, { hit: 0.95, lean: { Neck1: [-0.14], Neck2: [-0.1], Head: [0.06] } });
P.pawing(doc, buf, bones, joints, 0.05, 0.4);
for (const [n, s] of Object.entries({ Head: 1.08 })) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = '"White Rhino" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
