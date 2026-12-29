// Liệt Diệm Thú từ "Minotaur" của vinish.dev (CC BY 4.0), bờm lửa từ chùm lông "Black Wolf": da đen nứt vân dung nham,
// sừng rộng cháy ngọn, khố đen viền đồng, rìu đôi nung đỏ. Dùng: node tools/models/minotaur.mjs <thư mục file gốc>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
import * as P from './plates.mjs';
const { smooth, mix3, clamp } = L;
const ID = 'liet_diem', OUT = `client/public/models/${ID}.glb`, SRC = process.argv[2];
const doc = await L.io.read(`${SRC}/minotaur.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const nodes = root.listNodes().filter((n) => n.getMesh()), get = (n) => L.readPart(root.listMeshes().find((m) => m.getName() === n).listPrimitives()[0]), mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const body = get('Mesh_Body'), head = get('Mesh_Head'), eyes = L.joinParts([get('Mesh_Eye_L'), get('Mesh_Eye_R')]);
const AXE = [-0.63, 1.26, 0.76]; // tâm lưỡi rìu ở dáng gốc
{ // Bản gốc dồn tọa độ ảnh của lưỡi rìu trên vào vài điểm ảnh: mượn tọa độ của lưỡi dưới, đối xứng qua cán
  const uv = body.uv, good = [], bad = [];
  for (let i = 0; i < uv.length / 2; i++) { const [x, y, z] = [0, 1, 2].map((k) => body.pos[i * 3 + k]), u = uv[i * 2], v = uv[i * 2 + 1]; if (x > -0.5 || z < 0.4) continue; if (Math.abs(u - 0.183) < 0.012 && Math.abs(v - 0.96) < 0.015) bad.push([i, y, z]); else if (u > 0.46 && u < 0.67 && v > 0.42 && v < 0.6) good.push([i, y, z]); }
  const src = uv.slice(); for (const [i, y, z] of bad) { const h = 2 * AXE[1] - Math.max(y, AXE[1] + 0.02); let m = [9, i]; for (const [j, y2, z2] of good) { const d = Math.hypot(y2 - h, z2 - z); if (d < m[0]) m = [d, j]; } uv.set([src[m[1] * 2], src[m[1] * 2 + 1]], i * 2); }
}
const kind = ([r, g, b], [x, y, z]) => (x < -0.5 && z > 0.42 && y < 1.62 && y > 0.9 && Math.abs(r - b) < 45 && b > 62 ? 'steel' : r > 150 && b > 95 && r - b > 20 ? 'horn' : r > 105 && g > r * 0.68 && b < r * 0.5 && !(Math.abs(x) < 0.24 && y > 1.5 && y < 2.2) ? 'gold' : r > 88 && g < r * 0.5 ? 'cloth' : 'hide');
const noise = (x, y, z) => Math.sin(x * 9 + z * 6) * 0.4 + Math.sin(y * 8 - z * 7 + 1.7) * 0.35 + Math.sin((x + y) * 17 + z * 13) * 0.25;

// Vân nứt: biên ô Voronoi trên mặt thân, bẻ gợn; chỉ hiện từng vùng
const seeds = P.seedsOn(body, 0.13, () => true).flat(), N = seeds.length / 3;
const crack = ([x, y, z]) => {
  const px = x + 0.014 * Math.sin(y * 41 + z * 23), py = y + 0.014 * Math.sin(z * 37 + x * 29), pz = z + 0.014 * Math.sin(x * 43 + y * 19); let a = 9, b = 9;
  for (let i = 0; i < N; i++) { const u = seeds[i * 3] - px, v = seeds[i * 3 + 1] - py, w = seeds[i * 3 + 2] - pz, d = u * u + v * v + w * w; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  const edge = (Math.sqrt(b) - Math.sqrt(a)) / 2, zone = smooth(-0.05, 0.45, noise(x, y, z) + 0.45 * smooth(1.6, 2.1, y) - 0.2); return { line: smooth(0.0085, 0.001, edge) * zone, halo: smooth(0.045, 0, edge) * zone };
};
const skinOf = async (name, part, size) => {
  const m = mat(name), src = await L.loadImage(m.getBaseColorTexture().getImage(), size), glow = new Uint8ClampedArray(size * size * 4);
  const pix = (u, v) => ((((Math.floor(v * size) % size) + size) % size) * size + (((Math.floor(u * size) % size) + size) % size)) * 4;
  const base = L.paint(size, [[name, part]], (Q, _, u, v) => {
    const o = src.at(u, v), k = kind(o, Q), l = (o[0] + o[1] + o[2]) / 3, [x, y, z] = Q, put = (c) => glow.set([...c, 255], pix(u, v));
    if (k === 'steel') { const r = Math.abs(y - AXE[1]), hot = smooth(0.1, 0.29, r + 0.02 * noise(x * 9, y * 7, z * 7)); put(mix3([0, 0, 0], mix3([170, 28, 4], [255, 170, 50], smooth(0.5, 1, hot)), hot)); return mix3([46, 40, 42], [255, 130, 50], hot).map((c) => c * clamp(l / 165, 0.6, 1.25)); }
    if (k === 'horn') { const h = smooth(0.2, 0.56, Math.abs(x)); if (name === 'Head' && (Math.abs(x) > 0.1 || y > 2.56)) { const s = Math.abs(Math.sin(Math.abs(x) * 60 + y * 40)); put(mix3([0, 0, 0], [255, 110, 26], clamp(smooth(0.66, 1, h) + 0.6 * h * smooth(0.25, 0, s)))); return mix3([58, 40, 36], [150, 46, 20], h).map((c) => c * clamp(l / 180, 0.6, 1.2)); } return o; }
    if (k === 'gold') return [196, 128, 52].map((c) => c * clamp(l / 120, 0.5, 1.4));
    if (k === 'cloth') { const f = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 26); return mix3([52, 14, 14], [104, 26, 20], f).map((c) => c * clamp(l / 75, 0.5, 1.5)); }
    const s = clamp((l / 58) ** 0.9, 0.5, 1.7); let c = mix3([62, 46, 45], [36, 25, 27], smooth(0.02, -0.18, z)); c = mix3(c, [104, 52, 40], smooth(0.24, 0.05, Math.abs(x)) * smooth(0.05, 0.18, z) * smooth(1.45, 1.7, y) * smooth(2.25, 2.0, y) * 0.55);
    if (name === 'Head') c = mix3([58, 34, 32], [26, 18, 20], smooth(0.2, 0.4, z));
    const q = crack(Q); if (name === 'Head') { const f = smooth(0.3, 0.12, z); q.line *= f; q.halo *= f; } put(mix3([0, 0, 0], mix3([190, 36, 6], [255, 160, 44], q.line), clamp(q.line + q.halo * 0.13)));
    return mix3(c.map((v2) => v2 * s), [255, 120, 40], q.line).map((v2, i) => v2 * (1 - q.halo * (1 - q.line) * (i ? 0.45 : 0.1)));
  });
  const tex = async (n, raw, out) => doc.createTexture(n).setImage(await L.webp(raw, size, out, 88)).setMimeType('image/webp');
  m.setBaseColorTexture(await tex(name + '_c', base, size)).setEmissiveTexture(await tex(name + '_e', glow, size / 2)).setEmissiveFactor([1, 1, 1]).setMetallicRoughnessTexture(null).setRoughnessFactor(0.62).setMetallicFactor(0);
  const nt = m.getNormalTexture(); if (nt) nt.setImage(await L.reWebp(nt.getImage(), size / 2)).setMimeType('image/webp');
  return src;
};
// Sừng rộng và cong hơn (dời đỉnh trước khi vẽ để vân theo dáng mới)
const headImg = await L.loadImage(mat('Head').getBaseColorTexture().getImage(), 1024);
L.mapPos(head, ([x, y, z], i) => { const ax = Math.abs(x); if (ax < 0.1 || y < 2.55 || kind(headImg.at(head.uv[i * 2], head.uv[i * 2 + 1]), [x, y, z]) !== 'horn') return null; const d = ax - 0.1; return [Math.sign(x) * (ax + d * 0.75), y + d * d * 1.9 + (y - 2.62) * 0.35, z - d * 0.12 + d * d * 0.8]; });
head.nor = L.weldedNormals(head);
const img = await skinOf('Body', body, 2048); await skinOf('Head', head, 1024); await F.iris(mat('Eye'), [1, 0.55, 0.1], 1, 256);

// ---- Bờm lửa: gốc than đen, ngọn cháy
const flames = F.flameUv(await F.wolfTufts(SRC)), white = () => [1, 1, 1];
const mane = F.scatter(body, joints, flames, ([x, y, z], n, bone, i) => {
  const ax = Math.abs(x); if (kind(img.at(body.uv[i * 2], body.uv[i * 2 + 1]), [x, y, z]) !== 'hide' || x < -0.5 && y < 1.65 && z > 0.3) return null;
  if (/Neck/.test(bone) && n[2] < 0.35 || (y > 2.12 && z < 0.1 && ax < 0.42 && n[2] < 0.4)) return { gap: 0.04, size: 0.36, width: 0.9, dir: [x * 0.8, 0.75, -0.9], sag: -0.12, paint: white };
  if (/Spine|Chest/.test(bone) && z < -0.05 && ax < 0.12 && y > 1.55) return { gap: 0.05, size: 0.3, width: 0.9, dir: [0, 0.6, -0.9], sag: -0.15, paint: white };
  if (/ForeArm/.test(bone) && n[2] < 0.1 && y > 1.62) return { gap: 0.055, size: 0.2, dir: [Math.sign(x) * 0.5, 0.5, -0.7], sag: -0.1, paint: white };
  if (/Tail[34]/.test(bone)) return { gap: 0.03, size: 0.22, dir: [0, -0.8, -0.4], sag: 0, paint: white };
  if (/Hock/.test(bone) && n[2] < -0.1 && y < 0.5) return { gap: 0.05, size: 0.17, dir: [0, 0.4, -0.9], sag: -0.1, paint: white };
  return null;
});
const fire = doc.createMaterial('Flame').setBaseColorTexture(doc.createTexture('flame_c').setImage(await F.ramp([[0, [22, 12, 12]], [0.4, [90, 20, 10]], [1, [255, 150, 50]]])).setMimeType('image/webp')).setEmissiveTexture(doc.createTexture('flame_e').setImage(await F.ramp([[0, [0, 0, 0]], [0.3, [60, 8, 0]], [0.7, [235, 70, 10]], [1, [255, 170, 60]]])).setMimeType('image/webp')).setEmissiveFactor([1, 1, 1]).setRoughnessFactor(0.8).setMetallicFactor(0).setDoubleSided(true);
const lods = [
  [['Body', L.simplifyPart(body, 0.66, 0.003), mat('Body')], ['Head', L.simplifyPart(head, 0.8, 0.002), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.5), mat('Eye')], ['Flame', L.joinParts(mane), fire]],
  [['Body', L.simplifyPart(body, 0.22, 0.02), mat('Body')], ['Head', L.simplifyPart(head, 0.3, 0.02), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.2, 0.1), mat('Eye')], ['Flame', L.joinParts(mane.filter((_, i) => i % 5 < 3).map((t) => L.simplifyPart(t, 0.4, 0.6))), fire]],
];
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, scene, lods);
F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', 'Overhead Chop': 'Attack', Roar: 'Charge', Death: 'Death' }, { hit: 0.84, chargeEnd: 2.2, lean: { Spine2: [0.06], Chest: [0.08], Head: [-0.1] } });
for (const [n, s] of Object.entries({ Head: 1.12, RightHand: 1.3, LeftHand: 1.15 })) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = '"Minotaur" and "Black Wolf" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), mane.length + ' chùm lửa', Math.round(statSync(OUT).size / 1024) + ' KB');
