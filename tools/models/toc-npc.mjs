// Tóc riêng của Tố Lam, người dùng chung `ngoc_thao.glb` với Ngọc Thảo: lấy búi cao và đuôi buộc thấp đã có của `nu_lang_tieu.glb`,
// cùng khuôn đầu và cùng bộ 65 xương nên khớp thẳng, không nắn lại. File chỉ có lưới; ảnh tóc mượn từ người mặc.
// Dùng: node tools/models/toc-npc.mjs
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { prune } from '@gltf-transform/functions';
import * as L from './lib.mjs';
const DIR = 'client/public/models', OUT = `${DIR}/toc_ngoc_thao.glb`, KEEP = { Hair_Low: 'Hair_Low', Hair_Bun: 'Hair_Top' }; // tên mới tránh trùng búi đôi của Ngọc Thảo

/** Đọc GLB đã nén, bỏ ảnh vì ảnh nằm ở file ngoài. Trả về thêm mảnh nào dùng ảnh màu nào. */
function strip(name) {
  const b = readFileSync(`${DIR}/${name}.glb`), n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString()), art = {};
  const image = (m) => { const t = json.materials[m].pbrMetallicRoughness?.baseColorTexture; return t && json.images[json.textures[t.index].source].uri; };
  for (const o of json.nodes) if (o.mesh !== undefined) art[o.name] = image(json.meshes[o.mesh].primitives[0].material);
  delete json.images; delete json.textures;
  json.materials = json.materials.map(({ name }) => ({ name }));
  const J = Buffer.from(JSON.stringify(json)), text = Buffer.concat([J, Buffer.alloc((4 - (J.length % 4)) % 4, 32)]), out = Buffer.concat([b.subarray(0, 20), text, b.subarray(20 + n)]);
  out.writeUInt32LE(out.length, 8); out.writeUInt32LE(text.length, 12);
  return { glb: out, art };
}

const from = strip('nu_lang_tieu'), to = strip('ngoc_thao').art, doc = await L.io.readBinary(from.glb);
for (const o of doc.getRoot().listNodes()) {
  const mesh = o.getMesh(); if (!mesh) continue;
  if (!KEEP[o.getName()]) { mesh.dispose(); o.dispose(); continue; }
  // Tên vật liệu là tên mảnh tóc của `ngoc_thao.glb` dùng cùng ảnh, game lấy vật liệu của mảnh đó.
  const lender = ['Hair', 'Hair_Long', 'Hair_Bun', 'Hair_Front'].find((k) => to[k] && to[k] === from.art[o.getName()]);
  if (!lender) throw Error(`${o.getName()}: không có mảnh cùng ảnh ${from.art[o.getName()]}`);
  mesh.listPrimitives()[0].setMaterial(doc.createMaterial(lender));
  o.setName(KEEP[o.getName()]);
  console.log(o.getName(), '← vật liệu', lender);
}
for (const a of doc.getRoot().listAnimations()) a.dispose();
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
doc.getRoot().getAsset().copyright = 'Hair from "Casual Woman", "Average Woman" and "Old Wizard" by vinish.dev, CC BY 4.0';
// Lưới lấy từ file đã nén nên không chạy `pack.mjs` nữa (sẽ lược thêm lần hai), chỉ ghi dấu như file đã nén.
const glb = Buffer.from(await L.io.writeBinary(doc)), n = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + n).toString());
json.asset.generator = 'glTF-Transform; packed';
const J = Buffer.from(JSON.stringify(json)), text = Buffer.concat([J, Buffer.alloc((4 - (J.length % 4)) % 4, 32)]), out = Buffer.concat([glb.subarray(0, 20), text, glb.subarray(20 + n)]);
out.writeUInt32LE(out.length, 8); out.writeUInt32LE(text.length, 12);
writeFileSync(OUT, out);
console.log(OUT, Math.round(statSync(OUT).size / 1024) + ' KB', doc.getRoot().listNodes().length, 'nút');
