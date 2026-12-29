// Hắc Phong Lang Vương từ "Three-Headed Hound" của vinish.dev (CC BY 4.0), bờm lấy từ chùm lông của "Black Wolf":
// da tím đen, vòng cổ thành vòng ấn đồng, vân gió phát sáng, bờm quanh ba cổ, sống lưng và đuôi; kèm bản nhẹ LOD1.
// Dùng: node tools/models/hound.mjs <thư mục file gốc>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
const { smooth, mix3, clamp } = L;
const ID = 'hac_phong_vuong', OUT = `client/public/models/${ID}.glb`, SRC = process.argv[2];
const doc = await L.io.read(`${SRC}/three-headed-hound.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const nodes = root.listNodes().filter((n) => n.getMesh()), get = (n) => L.readPart(nodes.find((x) => x.getName() === n).getMesh().listPrimitives()[0]);
const mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const body = get('Body'), head = get('Head'), eyes = L.joinParts(nodes.filter((n) => n.getName().startsWith('Eye')).map((n) => get(n.getName())));

// ---- Da: vẽ lại theo loại điểm ảnh gốc (da, vòng cổ, gai, răng, lưỡi) và vị trí trên thân
const kind = ([r, g, b]) => (r > 145 && r - b > 18 && g > 130 ? 'tooth' : Math.abs(r - g) < 14 && Math.abs(g - b) < 22 && r + g + b > 270 ? 'spike' : r - g > 42 && b >= g - 4 && r > 95 ? 'gum' : r > g * 2.15 && r > 52 && g < 52 ? 'collar' : 'hide');
/** Vân gió: các vệt uốn thuôn hai đầu chạy dọc sườn, vai và đùi. */
const STROKES = [[0.86, -0.42, 0.2, 0.03, 9], [0.78, -0.5, 0.06, 0.035, 11], [0.7, -0.3, 0.3, 0.03, 10], [0.62, 0.05, 0.36, 0.025, 14], [0.58, -0.62, -0.36, 0.03, 13]];
const wind = ([x, y, z]) => { if (Math.abs(x) < 0.05) return 0; let v = 0; STROKES.forEach(([yc, a, b, amp, f], i) => { if (z < a || z > b) return; const t = (z - a) / (b - a), w = 0.009 * Math.sin(Math.PI * t) ** 0.6; v = Math.max(v, smooth(w, w * 0.35, Math.abs(y - yc - amp * Math.sin(z * f + i * 1.7) * (0.4 + t)))); }); return v; };
async function skinOf(name, part, size) {
  const m = mat(name), src = await L.loadImage(m.getBaseColorTexture().getImage(), size);
  const collar = (u, v, P) => { const ring = Math.sin(Math.atan2(P[1] - 0.9, P[0] - Math.sign(P[0]) * (Math.abs(P[0]) > 0.14 ? 0.28 : 0)) * 14); return ring > 0.55; };
  const base = L.paint(size, [[name, part]], (P, _, u, v) => {
    const o = src.at(u, v), k = kind(o), l = (o[0] + o[1] + o[2]) / 3;
    if (k === 'tooth') return [o[0] * 0.98, o[1] * 0.95, o[2] * 0.88];
    if (k === 'spike') { const s = l / 140; return [150 * s, 140 * s, 172 * s]; }
    if (k === 'gum') return [o[0] * 0.8, o[1] * 0.55, o[2] * 0.75];
    if (k === 'collar') { const s = clamp(l / 48, 0.5, 1.5); return collar(u, v, P) ? [214 * s, 160 * s, 74 * s] : [104 * s, 66 * s, 34 * s]; }
    const warm = clamp((o[0] - o[2] - 4) / 45), s = clamp(l / (32 + warm * 24), 0.45, 1.7), [x, y, z] = P;
    let c = mix3([33, 27, 50], [92, 72, 116], warm); // lưng tím đen, bụng ngực tím tro
    c = mix3(c, [20, 16, 32], smooth(0.4, 0.12, y) * 0.75); c = mix3(c, [18, 14, 30], smooth(0.93, 1.06, y) * smooth(0.5, 0.2, z) * 0.6);
    const g = wind(P); return mix3(c.map((q) => q * s), [170, 110, 235], g * 0.8);
  });
  const glow = L.paint(size, [[name, part]], (P, _, u, v) => { const k = kind(src.at(u, v)); if (k === 'collar' && collar(u, v, P)) return [70, 34, 96]; if (k !== 'hide') return [0, 0, 0]; const g = wind(P); return [120 * g, 46 * g, 220 * g]; }, new Uint8ClampedArray(size * size * 4));
  const tex = async (n, raw, out, q) => doc.createTexture(n).setImage(await L.webp(raw, size, out, q)).setMimeType('image/webp');
  m.setBaseColorTexture(await tex(name + '_c', base, size, 88)).setEmissiveTexture(await tex(name + '_e', glow, size / 2, 82)).setEmissiveFactor([1, 1, 1]).setMetallicRoughnessTexture(null).setRoughnessFactor(0.62).setMetallicFactor(0);
  m.getNormalTexture().setImage(await L.reWebp(m.getNormalTexture().getImage(), size / 2)).setMimeType('image/webp');
  return src;
}
const bodyImg = await skinOf('Body', body, 2048); await skinOf('Head', head, 1024);
const eye = mat('Eye'); await F.iris(eye, [0.72, 0.36, 1], 1, 256);

// ---- Bờm: chùm lông thật của sói, cắm theo pháp tuyến mặt thân, ngả về sau
const tufts = await F.wolfTufts(SRC), paint = F.twoTone([0.022, 0.016, 0.042], [0.12, 0.085, 0.21], [0.3, 0.16, 0.62]);
const mane = F.scatter(body, joints, tufts, ([x, y, z], n, bone, i) => {
  const neck = /Neck/.test(bone), ridge = /Spine|Chest|Hips/.test(bone) && n[1] > 0.75 && Math.abs(x) < 0.09, scruff = bone === 'Chest' && n[1] > -0.1 && z > 0.1 && y > 0.75, tail = /Tail/.test(bone), elbow = /ArmLower|Hock/.test(bone) && n[2] < -0.6 && y > 0.24;
  if (!(neck || ridge || scruff || tail || elbow) || kind(bodyImg.at(body.uv[i * 2], body.uv[i * 2 + 1])) !== 'hide') return null;
  const under = n[1] < -0.2;
  if (tail) return { gap: 0.03, size: 0.13 + 0.12 * smooth(-0.75, -1.2, z), dir: [0, 0.1, -1.4], sag: 0.25, paint };
  if (elbow) return { gap: 0.045, size: 0.12, dir: [0, -0.5, -1], sag: 0.2, paint };
  return { gap: neck || ridge ? 0.029 : 0.045, size: neck ? (under ? 0.13 : 0.2) : ridge ? 0.17 : 0.16, dir: under ? [0, -0.8, -0.4] : [0, 0.25, -1], sag: under ? 0.3 : 0.18, paint };
});
const furMat = doc.createMaterial('Mane').setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true);

// ---- Ghi LOD0, LOD1
const lod0 = [['Body', L.simplifyPart(body, 0.5, 0.004), mat('Body')], ['Head', L.simplifyPart(head, 0.75, 0.003), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.4), eye], ['Mane', L.joinParts(mane), furMat, true]];
const lod1 = [['Body', L.simplifyPart(body, 0.2, 0.02), mat('Body')], ['Head', L.simplifyPart(head, 0.35, 0.02), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.2, 0.1), eye], ['Mane', L.joinParts(mane.filter((_, i) => i % 5 < 3).map((t) => L.simplifyPart(t, 0.4, 0.6))), furMat, true]];
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, scene, [lod0, lod1]);

// ---- Động tác: đổi tên, đưa lúc ngoạm vào giữa clip, tụ lực là lấy hơi rồi hú
F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Bite: 'Attack', Howl: 'Charge', Death: 'Death' }, { hit: 0.74, chargeEnd: 2.5 });
for (const [n, s] of Object.entries({ Head: 1.14, LeftHead: 1.1, RightHead: 1.1, LeftFoot: 1.25, RightFoot: 1.25, LeftHand: 1.35, RightHand: 1.35 })) bones.get(n).setScale([s, s, s]);

root.getAsset().copyright = '"Three-Headed Hound" and "Black Wolf" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), `${mane.length} chùm lông`, lod0.map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
