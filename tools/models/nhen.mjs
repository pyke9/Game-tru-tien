// Ngân Ti Chu từ "Giant Spider" của vinish.dev (CC BY 4.0), lông tơ lấy từ "Black Wolf": vẽ lại da chàm bạc, hoa văn sáng, phủ lông bụng và chân;
// nối hai clip đứng nghỉ, dời khung trúng của clip cắn và nhả tơ vào giữa. Dùng: node tools/models/nhen.mjs <giant-spider.glb> <thư mục có black-wolf.glb>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const ID = 'ngan_ti_chu', OUT = `client/public/models/${ID}.glb`, [SRC, WOLF] = process.argv.slice(2);
/** Giây ra đòn trong clip gốc. */
const HIT = { Attack: 0.7, Web: 1.55 };

const doc = await L.io.read(SRC), root = doc.getRoot(), buf = root.listBuffers()[0], skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName());
const node = root.listNodes().find((n) => n.getMesh()), prim = node.getMesh().listPrimitives()[0], body = L.readPart(prim), mat = prim.getMaterial();
body.nor ??= L.weldedNormals(body);

// ---- Da: giữ thớ lông của ảnh gốc, đổi màu theo từng vùng và theo vị trí trên thân
const src = await L.loadImage(mat.getBaseColorTexture().getImage(), 2048), lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const kind = (c) => { const [r, g, b] = c.map((v) => v / 255), hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0; return { eye: smooth(0.75, 0.92, sat) * smooth(0.2, 0.35, r) * smooth(0.3, 0.12, g / Math.max(r, 0.01)), mark: smooth(0.6, 0.78, sat) * smooth(0.5, 0.75, r) * smooth(0.62, 0.45, g / Math.max(r, 0.01)), band: smooth(0.36, 0.58, sat) * smooth(0.34, 0.52, g / Math.max(r, 0.01)) * smooth(0.3, 0.5, r) }; };
/** Vùng bụng sau: hai hàng giọt bạc hai bên và ánh sương trên lưng. */
const belly = ([x, y, z]) => smooth(-0.24, -0.34, z) * smooth(0.3, 0.36, y) * smooth(0.3, 0.25, Math.abs(x));
const drops = ([x, y, z]) => { let d = 9; for (let i = 0; i < 5; i++) { const Z = -0.42 - i * 0.1, r = 0.03 - i * 0.003; for (const s of [-1, 1]) d = Math.min(d, Math.hypot((z - Z) / 1.25, y - (0.6 - Math.abs(i - 1.5) * 0.02)) / r + (Math.sign(x) === s && Math.abs(x) > 0.09 ? 0 : 9)); } return smooth(1.05, 0.75, d); };
const INK = [[0.028, 0.035, 0.075], [0.15, 0.18, 0.3], [0.5, 0.58, 0.72]], SILVER = [[0.36, 0.42, 0.52], [0.93, 0.97, 1]], GLOW = [0.42, 0.93, 1], EYE = [1, 0.16, 0.36];
const skinTone = (p, c) => {
  const k = kind(c), l = clamp(lum(c) * 2.6), b = belly(p);
  let o = mix3(mix3(INK[0], INK[1], l), INK[2], 0.22 * b * smooth(0.55, 0.85, p[1]) * l);
  o = mix3(o, mix3([0.05, 0.12, 0.17], [0.16, 0.36, 0.42], l), b * smooth(0.62, 0.42, p[1]) * 0.55); // bụng dưới ngả xanh ngọc
  o = mix3(o, mix3(...SILVER, clamp(lum(c) * 1.7)), k.band * 0.95);
  o = mix3(o, SILVER[1], drops(p) * b * 0.8);
  o = mix3(o, GLOW, k.mark); return mix3(o, c[0] > 150 && c[1] > 120 ? [1, 0.9, 0.95] : EYE.map((v) => v * 0.7), k.eye);
};
const gamma = (v) => clamp(v) ** 0.85 * 255;
const base = L.paint(2048, [['b', body]], (p, _, u, v) => skinTone(p, src.at(u, v).slice(0, 3)).map(gamma));
const glow = L.paint(1024, [['b', body]], (p, _, u, v) => { const k = kind(src.at(u, v).slice(0, 3)), d = drops(p) * belly(p) * 0.3; return [0, 1, 2].map((i) => 255 * clamp(GLOW[i] * (k.mark * 0.85 + d) + EYE[i] * k.eye)); });
mat.getBaseColorTexture().setImage(await L.webp(base, 2048, 1536, 92)).setMimeType('image/webp');
mat.setName('Chitin').setEmissiveTexture(doc.createTexture('glow').setImage(await L.webp(glow, 1024, 512, 88)).setMimeType('image/webp')).setEmissiveFactor([0.85, 0.85, 0.85]).setMetallicFactor(0.15).setRoughnessFactor(0.85);
for (const t of [mat.getNormalTexture(), mat.getMetallicRoughnessTexture(), mat.getOcclusionTexture()]) if (t) t.setImage(await L.reWebp(t.getImage(), 1024)).setMimeType('image/webp');

// ---- Lông tơ: bụng dày, ngực và đùi thưa, khớp gối viền bạc
const lite = L.simplifyPart(body, 0.34, 0.004), tufts = await F.wolfTufts(WOLF);
const dark = F.twoTone([0.03, 0.04, 0.085], [0.2, 0.25, 0.42], [0.72, 0.84, 0.98], 0.2), pale = F.twoTone([0.3, 0.36, 0.48], [0.88, 0.94, 1], [1, 1, 1], 0.3);
const fuzz = F.scatter(lite, joints, tufts, ([x, y, z], n, bone) => {
  if (/Abdomen/.test(bone)) {
    if (n[1] > 0.55 && Math.abs(x) < 0.2) return hash(x * 91 + z * 57) < 0.35 ? { gap: 0.06, size: 0.07, width: 0.34, dir: [0, 0.15, -1], sag: 0.05, lift: 0.35, paint: dark } : null; // lưng thưa để hoa văn lộ rõ
    return { gap: 0.043, size: 0.115, width: 0.42, dir: [x * 0.8, -0.35, -1], sag: 0.12, lift: 0.42, paint: dark };
  }
  if (/Head|Hips/.test(bone)) return n[1] > 0.1 && z < 0.27 ? { gap: 0.036, size: 0.075, width: 0.34, dir: [x, 0.35, -0.8], sag: 0.05, lift: 0.5, paint: z < 0.02 ? pale : dark } : null;
  if (/Femur|Coxa/.test(bone)) return { gap: 0.052, size: 0.07, width: 0.3, dir: [x, 0.5, 0], sag: 0, lift: 0.6, paint: dark };
  if (/Tibia/.test(bone)) return { gap: 0.062, size: 0.055, width: 0.26, dir: [x * 0.6, -0.8, 0], sag: 0, lift: 0.6, paint: y > 0.72 ? pale : dark };
  return null;
});
const hair = doc.createMaterial('Mane').setRoughnessFactor(0.62).setMetallicFactor(0).setDoubleSided(true);
const lods = [
  [['Chitin', lite, mat], ['Mane', L.joinParts(fuzz.map((t) => L.simplifyPart(t, 0.45, 0.3))), hair, true]],
  [['Chitin', L.simplifyPart(body, 0.085, 0.03), mat], ['Mane', L.joinParts(fuzz.filter((_, i) => i % 3 === 0).map((t) => L.simplifyPart(t, 0.2, 0.6))), hair, true]],
];
const parent = node.getParentNode() ?? root.listScenes()[0]; node.dispose();
const tris = F.writeLods(doc, buf, ID, skin, parent, lods);

// ---- Động tác
const clips = new Map(root.listAnimations().map((a) => [a.getName(), a]));
const put = (a, c, t, v, type) => { const s = doc.createAnimationSampler().setInput(doc.createAccessor().setArray(Float32Array.from(t)).setType('SCALAR').setBuffer(buf)).setOutput(doc.createAccessor().setArray(Float32Array.from(v)).setType(type).setBuffer(buf)); a.addSampler(s); c.setSampler(s); };
const read = (c) => { const s = c.getSampler(), o = s.getOutput(), v = []; for (let i = 0; i < o.getCount(); i++) v.push(...o.getElement(i, [])); return { t: Array.from(s.getInput().getArray()), v, type: o.getType() }; };
// Nghỉ: đứng thở 4 giây rồi ngó quanh 4,4 giây, cả hai bắt đầu và kết thúc ở cùng một dáng.
const idle = clips.get('Idle'), look = new Map(clips.get('Look Around').listChannels().map((c) => [c.getTargetNode().getName() + c.getTargetPath(), c]));
for (const c of idle.listChannels()) { const a = read(c), b = read(look.get(c.getTargetNode().getName() + c.getTargetPath())), end = 4, w = a.v.length / a.t.length; put(idle, c, [...a.t, ...b.t.slice(1).map((x) => x + end)], [...a.v, ...b.v.slice(w)], a.type); }
for (const [from, to] of Object.entries({ Bite: 'Attack', 'Spin Web': 'Web', Scuttle: 'Run', 'Rear Up': 'Charge' })) clips.get(from).setName(to);
for (const a of root.listAnimations()) {
  if (!['Idle', 'Walk', 'Run', 'Attack', 'Web', 'Hit', 'Death', 'Charge'].includes(a.getName())) { a.dispose(); continue; }
  // Tụ lực: chỉ lấy đoạn dựng hai cặp chân trước lên dọa.
  if (a.getName() === 'Charge') for (const c of a.listChannels()) { const q = read(c), n = Math.max(1, q.t.filter((x) => x <= 1.2).length), w = q.v.length / q.t.length; put(a, c, q.t.slice(0, n), q.v.slice(0, n * w), q.type); }
  const hit = HIT[a.getName()]; if (!hit) continue;
  const end = Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0]));
  for (const c of a.listChannels()) { const r = read(c); put(a, c, r.t.map((x) => (x < hit ? (x / hit) * end * 0.5 : end * 0.5 + ((x - hit) / (end - hit)) * end * 0.5)), r.v, r.type); }
}
root.getAsset().copyright = '"Giant Spider" and "Black Wolf" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), 'chùm lông', fuzz.length, Math.round(statSync(OUT).size / 1024) + ' KB');
