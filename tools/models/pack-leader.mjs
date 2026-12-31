// Bộ sừng và hàng gai lưng của Nham Lang đầu đàn. Đá lấy từ chính `nham_lang.glb` ("Stone Golem"), sừng từ `nham_giac_vuong.glb` ("White Rhino"),
// kéo dáng lại rồi gắn cứng theo từng khớp. Tên nút là tên khớp, gốc nút là gốc khớp ở tư thế nghỉ.
// Dùng: node tools/models/pack-leader.mjs, rồi node tools/models/pack.mjs giap_dau_dan
import { statSync } from 'node:fs';
import * as THREE from 'three';
import { Document } from '@gltf-transform/core';
import * as L from './lib.mjs';
const { smooth, mix3 } = L, OUT = 'client/public/models/giap_dau_dan.glb';

/** Đọc một vật liệu ở lưới đầy đủ, đưa về hệ của cả con lúc đứng nghỉ. */
async function read(id, names) {
  const root = (await L.io.read(`client/public/models/${id}.glb`)).getRoot(), node = root.listNodes().find((n) => n.getMesh() && /LOD0/.test(n.getName())), skin = node.getSkin(), j0 = skin.listJoints()[0];
  const m = new THREE.Matrix4().fromArray(j0.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(skin.getInverseBindMatrices().getElement(0, []))), nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3();
  const at = (n) => new THREE.Vector3(...root.listNodes().find((x) => x.getName() === n).getWorldTranslation());
  const parts = names.map((n) => { const prim = node.getMesh().listPrimitives().find((p) => p.getMaterial().getName() === n), p = L.readPart(prim); for (let i = 0; i < p.pos.length; i += 3) { v.fromArray(p.pos, i).applyMatrix4(m).toArray(p.pos, i); v.fromArray(p.nor, i).applyMatrix3(nm).normalize().toArray(p.nor, i); } return p; });
  return { at, parts, material: (n) => root.listMaterials().find((x) => x.getName() === n) };
}
const wolf = await read('nham_lang', ['Fur', 'Rock']), king = await read('nham_giac_vuong', ['Horn']);

/** Mép trên của lưng ở chỗ `z`. */
const back = (z) => { let y = 0; for (const p of wolf.parts) for (let i = 0; i < p.pos.length; i += 3) if (Math.abs(p.pos[i]) < 0.05 && Math.abs(p.pos[i + 2] - z) < 0.03) y = Math.max(y, p.pos[i + 1]); return y; };
const rocks = L.islands(wolf.parts[1]).filter((t) => t.idx.length / 3 > 120).sort((a, b) => b.idx.length - a.idx.length);
/** Kéo một tảng đá thành gai: chiều dài nhất dựng đứng, thuôn dần lên ngọn, ngả về sau. */
function spike(src, x, z, h, lean, girth) {
  const p = L.clonePart(src); p.joints = p.weights = null; const b = new THREE.Box3().setFromArray(p.pos), size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
  const order = [0, 1, 2].sort((i, k) => size.getComponent(k) - size.getComponent(i)), [up, wide, thin] = order, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-lean, 0, x * -2.4)), v = new THREE.Vector3(), y0 = back(z) - h * 0.4;
  L.mapPos(p, (r) => { const f = (r[up] - mid.getComponent(up)) / size.getComponent(up) + 0.5, k = 1 - 0.86 * smooth(0.12, 1, f), bend = f * f * h * 0.16; v.set(((r[thin] - mid.getComponent(thin)) / size.getComponent(thin)) * h * girth * 0.62 * k, f * h * 1.4, ((r[wide] - mid.getComponent(wide)) / size.getComponent(wide)) * h * girth * k - bend).applyQuaternion(q); return [v.x + x, v.y + y0, v.z + z]; });
  // Trục đổi chỗ có thể lật mặt lưới: đảo lại nếu thể tích ra âm.
  let vol = 0; const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), ox = new THREE.Vector3(x, y0, z);
  for (let i = 0; i < p.idx.length; i += 3) vol += a.fromArray(p.pos, p.idx[i] * 3).sub(ox).dot(c.fromArray(p.pos, p.idx[i + 1] * 3).sub(ox).cross(d.fromArray(p.pos, p.idx[i + 2] * 3).sub(ox)));
  if (vol < 0) for (let i = 0; i < p.idx.length; i += 3) [p.idx[i + 1], p.idx[i + 2]] = [p.idx[i + 2], p.idx[i + 1]];
  p.nor = L.weldedNormals(p) ?? p.nor;
  // Ngọn sáng như đá mới vỡ, chân lẫn màu lông.
  for (let i = 0; i < p.col.length; i += 3) { const f = Math.min(1, Math.max(0, (p.pos[i + 1] - y0) / (h * 1.1))); p.col.set(mix3([0.24, 0.2, 0.16], [0.86, 0.78, 0.64], smooth(0.2, 1, f)).map((u, k) => u * (0.75 + 0.25 * p.col[i + k])), i); }
  return p;
}
const ROW = [['Neck1', 0.36, 0.16, 0.5], ['Chest', 0.24, 0.25, 0.42], ['Chest', 0.1, 0.33, 0.5], ['Spine', -0.05, 0.31, 0.58], ['Spine', -0.2, 0.25, 0.66], ['Hips', -0.33, 0.19, 0.74], ['Hips', -0.45, 0.13, 0.84]];
const bones = new Map(), put = (bone, name, p) => { const l = bones.get(bone) ?? bones.set(bone, new Map()).get(bone); l.set(name, [...(l.get(name) ?? []), p]); };
ROW.forEach(([bone, z, h, lean], i) => put(bone, 'Rock', spike(rocks[i * 2], i % 2 ? 0.026 : -0.02, z, h, lean, 0.62)));

// Hai sừng lớn cuốn ngược ra sau gáy, khác bốn sừng chĩa lên của Nham Giác Vương.
const from = king.at('Head'), to = wolf.at('Head'), sweep = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z).multiply(new THREE.Matrix4().makeRotationX(-0.42)).multiply(new THREE.Matrix4().makeScale(0.78, 0.86, 0.86)).multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
for (const t of L.islands(king.parts[0]).sort((a, b) => b.idx.length - a.idx.length).slice(0, 2)) { const p = L.clonePart(t), v = new THREE.Vector3(); p.joints = p.weights = null; L.mapPos(p, (r) => v.fromArray(r).applyMatrix4(sweep).toArray()); p.nor = L.weldedNormals(p) ?? p.nor; put('Head', 'Horn', p); }

const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), mats = new Map();
for (const [n, src] of [['Rock', wolf], ['Horn', king]]) {
  const s = src.material(n), m = doc.createMaterial(n).setRoughnessFactor(s.getRoughnessFactor()).setMetallicFactor(s.getMetallicFactor()), t = s.getNormalTexture();
  if (t) m.setNormalTexture(doc.createTexture(n).setImage(t.getImage()).setMimeType(t.getMimeType())).setNormalScale(s.getNormalScale());
  const c = s.getBaseColorTexture(); if (c) m.setBaseColorTexture(doc.createTexture(n + '_mau').setImage(c.getImage()).setMimeType(c.getMimeType()));
  mats.set(n, m);
}
let tris = 0;
for (const [bone, list] of bones) for (const [n, ps] of list) {
  const o = wolf.at(bone), p = L.joinParts(ps); if (!mats.get(n).getBaseColorTexture()) p.uv = null; L.mapPos(p, (r) => [r[0] - o.x, r[1] - o.y, r[2] - o.z]); tris += p.idx.length / 3;
  scene.addChild(doc.createNode(bone).setTranslation(o.toArray()).setMesh(doc.createMesh(bone).addPrimitive(L.writePrim(doc, buf, p, mats.get(n)))));
}
doc.getRoot().getAsset().copyright = 'Rock from "Stone Golem", horns from "White Rhino" by vinish.dev, CC BY 4.0, reshaped';
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris, Math.round(statSync(OUT).size / 1024) + ' KB');
