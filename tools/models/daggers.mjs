// Song nhận Huyết Ảnh từ "Rondel Dagger", "Shadow Dagger" của vinish.dev và "Hook Swords" của re1monsen (CC BY 4.0): ba hình theo bậc, trục chuôi tới mũi là +X, gốc ở giữa chuôi.
// Dùng: node tools/models/daggers.mjs <thư mục file gốc>
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
const OUT = 'client/public/models/song_nhan.glb', dir = process.argv[2];
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('song_nhan');
const mats = new Map();
/** Tên vật liệu cho biết game nhuộm theo màu nào của món đồ: Blade, Edge (thép), Guard (chắn tay), Grip (chuôi), Accent (khắc, ngọc). */
async function material(name, rough, metal, from) {
  const key = name + (from ? '_tex' : '');
  if (mats.has(key)) return mats.get(key);
  const m = doc.createMaterial(name).setRoughnessFactor(rough).setMetallicFactor(metal);
  if (from?.getBaseColorTexture()) m.setBaseColorTexture(doc.createTexture(key).setImage(await L.reWebp(from.getBaseColorTexture().getImage(), 256)).setMimeType('image/webp'));
  if (from?.getNormalTexture()) m.setNormalTexture(doc.createTexture(key + '_n').setImage(await L.reWebp(from.getNormalTexture().getImage(), 256)).setMimeType('image/webp')).setNormalScale(from.getNormalScale());
  mats.set(key, m);
  return m;
}
const world = (p, m) => {
  L.mapPos(p, ([x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]));
  if (p.nor) for (let i = 0; i < p.nor.length; i += 3) { const [x, y, z] = p.nor.slice(i, i + 3), r = [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z), l = Math.hypot(...r) || 1; p.nor.set(r.map((v) => v / l), i); }
  return p;
};
let total = 0;
/** Gộp các mảnh cùng vật liệu thành một primitive. `list`: [vật liệu, mảnh]. */
function add(name, list) {
  const mesh = doc.createMesh(name), by = new Map();
  for (const [m, p] of list) by.set(m, [...(by.get(m) ?? []), p]);
  let n = 0;
  for (const [m, ps] of by) { const p = L.joinParts(ps); p.joints = p.weights = null; if (!m.getBaseColorTexture()) p.uv = null; n += p.idx.length / 3; mesh.addPrimitive(L.writePrim(doc, buf, p, m)); }
  scene.addChild(doc.createNode(name).setMesh(mesh)); total += n;
  const b = list.map(([, p]) => L.bounds(p)); console.log(name, 'tam giác', n, 'x', Math.min(...b.map((q) => q.min[0])).toFixed(2), Math.max(...b.map((q) => q.max[0])).toFixed(2));
}

// Bậc 1: dao găm sắt chuôi gỗ, giữ ảnh vân thép và vân gỗ gốc
{
  const root = (await L.io.read(`${dir}/rondel-dagger.glb`)).getRoot(), knife = root.listNodes().find((n) => n.getName() === 'Knife');
  const KIND = { Blade: ['Blade', 0.42, 0.85], Fuller: ['Blade', 0.42, 0.85], Edge: ['Edge', 0.25, 0.9], Steel_Dark: ['Guard', 0.45, 0.8], Wood_Dark: ['Grip', 0.6, 0] }, list = [];
  for (const prim of knife.getMesh().listPrimitives()) {
    const src = prim.getMaterial(), k = KIND[src.getName()], tex = src.getBaseColorTexture() ? src : null;
    const p = L.readPart(prim); // gốc của lưới đã ở giữa chuôi
    L.mapPos(p, ([x, y, z]) => (x > 0.05 ? [0.05 + (x - 0.05) * 1.12, y * 1.1, z * 1.45] : [x, y, z])); // lưỡi bản rộng hơn, dễ thấy từ xa
    list.push([await material(k[0], k[1], k[2], tex), L.simplifyPart(p, 0.6, 0.01)]);
  }
  add('Daggers_T1', list);
}
// Bậc 2: song câu, rút ngắn để hợp dáng cầm hai tay
{
  const list = [];
  for (const n of (await L.io.read(`${dir}/hook_swords.glb`)).getRoot().listNodes()) {
    if (!/^Object_[46]$/.test(n.getName())) continue;
    for (const prim of n.getMesh().listPrimitives()) {
      const src = prim.getMaterial(), p = world(L.readPart(prim), n.getWorldMatrix());
      L.mapPos(p, ([x, y, z]) => [(x + 1.2) * 0.165, z * 0.165, -y * 0.2]);
      p.nor = L.weldedNormals(p);
      list.push([await material('Art_Hook', 0.35, 0.6, src), L.simplifyPart(p, 0.2, 0.03)]);
    }
  }
  add('Daggers_T2', list);
}
// Bậc 3: bỏ đế trưng bày, khói, bản sao và hai lưỡi phụ, còn một lưỡi khắc chữ
{
  const root = (await L.io.read(`${dir}/shadow-dagger.glb`)).getRoot(), KEEP = /^(Weapon|Blade_Middle|Eye|Lid_Top|Lid_Low)$/;
  const KIND = { Steel_E: ['Edge', 0.25, 0.9], Steel_K: ['Guard', 0.4, 0.75], Steel_N: ['Guard', 0.4, 0.75], Grip_K: ['Grip', 0.8, 0], Arc_P: ['Accent', 0.45, 0.2], Arc_L: ['Accent', 0.45, 0.2], Shade: ['Blade', 0.35, 0.7] };
  const nodes = root.listScenes()[0].listChildren().flatMap((n) => { const all = []; n.traverse((c) => all.push(c)); return all; }).filter((n) => n.getMesh() && KEEP.test(n.getName()));
  const weapon = nodes.find((n) => n.getName() === 'Weapon').getWorldMatrix();
  for (const tier of [3]) {
    const list = [];
    for (const n of nodes) {
      for (const prim of n.getMesh().listPrimitives()) {
        const src = prim.getMaterial().getName(), k = KIND[src], p = L.readPart(prim);
        world(p, n.getWorldMatrix());
        // Bỏ vị trí đặt trên đế: gốc về giữa chuôi, trục +Y của file thành +X
        L.mapPos(p, ([x, y, z]) => { const X = x - weapon[12], Y = y - weapon[13], Z = z - weapon[14], long = Y > 0.06 ? 0.06 + (Y - 0.06) * 1.3 : Y; return [long, -X, Z]; });
        p.nor = L.weldedNormals(p);
        const small = /^(Eye|Lid)/.test(n.getName()) ? 0.3 : { Grip_K: 0.35, Arc_P: 0.45 }[src] ?? 1;
        list.push([await material(...k), L.simplifyPart(p, small, 0.02)]);
      }
    }
    add(`Daggers_T${tier}`, list);
  }
}
doc.getRoot().getAsset().copyright = '"Rondel Dagger" and "Shadow Dagger" by vinish.dev (https://vinish.dev/free-3d-models/); "Hook Swords" by re1monsen (https://sketchfab.com/3d-models/6c50f6c521694cbb8d60de69800641a1), CC BY 4.0, modified';
await doc.transform(prune({ keepAttributes: false }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', total, Math.round(statSync(OUT).size / 1024) + ' KB');
