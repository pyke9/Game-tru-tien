// Trường kiếm từ "Knight Longsword" của vinish.dev (CC BY 4.0): lưỡi hẹp, chắn tay gọn, đồng vàng, chuôi xanh đậm.
// Dùng: node tools/models/sword.mjs <thư mục file gốc>
import { statSync } from 'node:fs';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
const OUT = 'client/public/models/kiem.glb', doc = await L.io.read(`${process.argv[2]}/knight-longsword.glb`), root = doc.getRoot(), buf = root.listBuffers()[0];
const TINT = { Steel_Dark: [1, 0.72, 0.34, 1], Leather_Black: [0.55, 0.8, 1.6, 1], Leather_Oxblood: [0.35, 0.55, 1.1, 1] };
let n = 0;
for (const node of root.listNodes()) {
  if (!node.getMesh()) continue;
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]); // hai mảnh cùng gốc ở chuôi
  const sword = node.getName() === 'Sword', mesh = node.getMesh();
  for (const prim of mesh.listPrimitives()) {
    const mat = prim.getMaterial(), name = mat.getName();
    let p = L.readPart(prim);
    L.mapPos(p, ([x, y, z]) => {
      if (!sword) return [x, y * 1.15, z * 0.78];
      if (name === 'Steel_Dark' && x > 0.06) return [0.1 + (x - 0.1) * 1.25, y * 1.3, Math.sign(z) * Math.min(Math.abs(z), 0.024 + Math.abs(z) * 0.16) ]; // chắn tay ngắn kiểu trường kiếm
      return [x, y, z * (x > 0.1 ? 0.78 : 1)];
    });
    if (sword) L.mapPos(p, ([x, y, z]) => (x < 0.02 ? [0.02 + (x - 0.02) * 0.6, y, z] : [x, y, z])); // chuôi một tay
    p.nor = L.weldedNormals(p);
    p = L.simplifyPart(p, name === 'Leather_Black' && sword ? 0.12 : sword ? 0.45 : 0.25, 0.03);
    n += p.idx.length / 3;
    const next = L.writePrim(doc, buf, p, mat); mesh.removePrimitive(prim).addPrimitive(next);
    if (TINT[name]) mat.setBaseColorFactor(TINT[name]);
    if (name === 'Steel_Dark') mat.setMetallicFactor(0.8).setRoughnessFactor(0.38);
  }
}
// Tua kiếm: các lọn tóc của "Old Wizard" bó lại, treo sau đốc kiếm; màu do game đặt theo bậc
const wiz = (await L.io.read(`${process.argv[2]}/old-wizard.glb`)).getRoot().listNodes().find((x) => x.getName() === 'Hair').getMesh().listPrimitives()[0];
const locks = L.islands(L.readPart(wiz)).filter((s) => { const b = L.bounds(s); return b.max[1] - b.min[1] > 0.16; }).slice(0, 14);
const hilt = Math.min(...root.listNodes().filter((x) => x.getName() === 'Sword').flatMap((x) => x.getMesh().listPrimitives().map((q) => q.getAttribute('POSITION').getMin([])[0])));
const tuft = L.joinParts(locks.map((s, i) => { const b = L.bounds(s), a = i * 2.4, r = 0.012 * Math.sqrt((i + 0.5) / 14); return L.mapPos(s, (p) => { const t = (b.max[1] - p[1]) / (b.max[1] - b.min[1]), w = (p[0] - b.mid[0]) * 0.35; return [hilt + 0.004 - 0.17 * t, -0.03 * t * t + Math.cos(a) * r * (0.35 + t) + w * Math.cos(a), Math.sin(a) * r * (0.35 + t) + w * Math.sin(a)]; }); }));
tuft.joints = tuft.weights = null; tuft.nor = L.weldedNormals(tuft);
const src = wiz.getMaterial(), gray = await (await L.recolor(src.getBaseColorTexture().getImage(), (c) => Array(3).fill(110 + 0.55 * c[0]), 512)).webp({ quality: 84 }).toBuffer();
const tm = doc.createMaterial('Tassel').setBaseColorTexture(doc.createTexture('Tassel').setImage(gray).setMimeType('image/webp')).setAlphaMode('MASK').setAlphaCutoff(0.35).setDoubleSided(true).setRoughnessFactor(0.7).setMetallicFactor(0);
const tp = L.simplifyPart(tuft, 0.6, 0.03); n += tp.idx.length / 3;
root.listScenes()[0].addChild(doc.createNode('Tassel').setMesh(doc.createMesh('Tassel').addPrimitive(L.writePrim(doc, buf, tp, tm))));
for (const t of root.listTextures()) t.setImage(await L.reWebp(t.getImage(), 256)).setMimeType('image/webp');
root.getAsset().copyright = '"Knight Longsword" and tassel from "Old Wizard" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', n, Math.round(statSync(OUT).size / 1024) + ' KB');
