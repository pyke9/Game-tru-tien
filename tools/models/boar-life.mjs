// Thêm hai clip sinh hoạt cho Dã Trư: `Forage` ủi đất kiếm ăn, `Rest` nằm nghỉ. Chỉ ghi thêm động tác, hình khối giữ nguyên.
// Chạy sau boar.mjs và pack.mjs: node tools/models/boar-life.mjs [file vào] [file ra]. Chạy lại thì thay clip cũ.
import { statSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
const { smooth, clamp } = L;
const [IN = 'client/public/models/da_tru.glb', OUT = IN] = process.argv.slice(2);
const doc = await L.io.read(IN), root = doc.getRoot(), buf = root.listBuffers()[0];
for (const a of root.listAnimations()) if (['Forage', 'Rest'].includes(a.getName())) a.dispose();

// Bộ xương dựng lại bằng Three.js để tính tư thế; `nodes` giữ khớp gốc để ghi động tác.
const nodes = new Map(), bones = new Map();
const build = (n, parent) => { const o = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); parent.add(o); if (!n.getMesh()) { nodes.set(n.getName(), n); bones.set(n.getName(), o); } n.listChildren().forEach((c) => build(c, o)); };
const scene = new THREE.Scene(); root.listScenes()[0].listChildren().forEach((n) => build(n, scene));
const rest = new Map([...bones].map(([n, o]) => [n, [o.position.clone(), o.quaternion.clone()]]));
const reset = () => { for (const [n, o] of bones) { o.position.copy(rest.get(n)[0]); o.quaternion.copy(rest.get(n)[1]); } scene.updateMatrixWorld(true); };
reset();
const at = (n) => bones.get(n).getWorldPosition(new THREE.Vector3()), home = new Map([...bones.keys()].map((n) => [n, at(n)]));
/** Xoay thêm theo trục của cả con (x: cúi, y: quay sang, z: nghiêng), không theo trục riêng của khớp. */
const turn = (n, x, y = 0, z = 0) => { const o = bones.get(n), pq = o.parent.getWorldQuaternion(new THREE.Quaternion()), d = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)); o.quaternion.premultiply(pq.clone().invert().multiply(d).multiply(pq)); o.updateMatrixWorld(true); };
/** Chĩa đoạn xương `n`→`child` vào điểm `to`. */
const aim = (n, child, to) => { const o = bones.get(n), p = at(n), q = new THREE.Quaternion().setFromUnitVectors(at(child).sub(p).normalize(), to.clone().sub(p).normalize()), pq = o.parent.getWorldQuaternion(new THREE.Quaternion()); o.quaternion.premultiply(pq.clone().invert().multiply(q).multiply(pq)); o.updateMatrixWorld(true); };
const chain = (s, fore) => ['Upper', 'Lower', 'Cannon', 'Hoof'].map((k) => `${fore ? 'Front' : 'Hind'}_${k}_${s}`);
/** Giữ cổ chân và móng ở chỗ cũ khi thân hạ: khuỷu tự gập thêm về phía vốn có. */
function plant(s, fore) {
  const [a, b, c, h] = chain(s, fore), A = at(a), C = home.get(c), l1 = home.get(a).distanceTo(home.get(b)), l2 = home.get(b).distanceTo(C), d = Math.min(A.distanceTo(C), l1 + l2 - 1e-4);
  const dir = C.clone().sub(A).normalize(), bend = home.get(b).clone().sub(home.get(a)); bend.addScaledVector(dir, -bend.dot(dir)).normalize();
  const k = (l1 * l1 + d * d - l2 * l2) / (2 * d);
  aim(a, b, A.clone().addScaledVector(dir, k).addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - k * k)))); aim(b, c, C); aim(c, h, home.get(h));
}
/** Gập chân dưới bụng: mỗi đoạn một hướng trong mặt phẳng dọc thân, `x` là độ xòe ra ngoài. */
function fold(s, fore, dirs, out) {
  const names = chain(s, fore), side = s === 'L' ? 1 : -1;
  for (let i = 0; i < 3; i++) aim(names[i], names[i + 1], at(names[i]).add(new THREE.Vector3(side * out[i], dirs[i][0], dirs[i][1])));
  const o = bones.get(names[3]), pq = o.parent.getWorldQuaternion(new THREE.Quaternion()); o.quaternion.premultiply(pq.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), fore ? 0.5 : -0.35)).multiply(pq)); o.updateMatrixWorld(true);
}
const low = (y) => { const h = bones.get('Hips'); h.position.add(new THREE.Vector3(0, y, 0).applyQuaternion(h.parent.getWorldQuaternion(new THREE.Quaternion()).invert())); scene.updateMatrixWorld(true); };

const wave = (t, period, phase = 0) => Math.sin((t / period) * Math.PI * 2 + phase);
/** Vẩy tai: vài nhịp ngắn ở những lúc định trước. */
const flick = (t, times) => times.reduce((v, s) => v + Math.sin(Math.PI * clamp((t - s) / 0.22)) * (t > s && t < s + 0.22 ? 1 : 0), 0);
const CLIPS = {
  // Ủi đất: cúi sát đất, hất mõm ba lần, ngẩng lên nghe ngóng rồi cúi lại.
  Forage: { len: 6, keys: 72, pose(t) {
    const up = smooth(3.9, 4.5, t) * (1 - smooth(5.3, 5.95, t)), d = 1 - up * 0.72, dig = Math.max(0, wave(t, 1.3)) ** 2 * (1 - up);
    turn('Spine', 0.1 * d); turn('Chest', 0.05 * d);
    turn('Neck1', 0.1 * d - 0.06 * dig - 0.2 * up, 0.1 * wave(t, 6) * d); turn('Neck2', 0.09 * d - 0.05 * dig - 0.16 * up, 0.1 * wave(t, 3, 0.6) * d); turn('Neck3', 0.05 * d - 0.1 * up, 0.24 * up * wave(t, 6, 1.4));
    turn('Head', -0.12 * d - 0.14 * dig + 0.1 * up, 0.12 * wave(t, 2, 1) * d, 0.08 * wave(t, 3) * d); turn('Jaw', 0.05 + 0.1 * Math.max(0, wave(t, 0.5)) * d);
    turn('Tail1', -0.25 + 0.1 * wave(t, 1), 0.35 * wave(t, 1.5)); for (const s of ['L', 'R']) { turn(`Ear_${s}`, -0.5 * flick(t, s === 'L' ? [1.1, 4.6] : [2.6, 4.75])); plant(s, true); plant(s, false); }
  } },
  // Nằm sấp, chân gập dưới bụng, đầu gác thấp; phập phồng thở, thỉnh thoảng vẩy tai.
  Rest: { len: 5, keys: 60, pose(t) {
    const b = 0.5 - 0.5 * Math.cos((t / 2.5) * Math.PI * 2);
    low(-0.262 + 0.006 * b); turn('Spine', 0.02 - 0.012 * b); turn('Neck1', -0.2 + 0.014 * b, 0.05); turn('Neck2', -0.18, 0.05); turn('Neck3', -0.1, 0.05); turn('Head', 0.2 + 0.012 * wave(t, 5), 0.03 * wave(t, 5), 0.05);
    turn('Tail1', 0.2, 0.18 * wave(t, 5)); for (const s of ['L', 'R']) { turn(`Ear_${s}`, -0.55 * flick(t, s === 'L' ? [1.4, 1.7] : [3.6])); fold(s, true, [[-0.14, -0.108], [-0.09, 0.163], [-0.012, -0.114]], [0.02, 0, -0.02]); fold(s, false, [[-0.179, 0.143], [-0.13, -0.248], [-0.012, 0.158]], [0.07, 0.03, 0]); }
  } },
};
const acc = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf);
for (const [name, c] of Object.entries(CLIPS)) {
  const a = doc.createAnimation(name), times = acc(Float32Array.from({ length: c.keys + 1 }, (_, i) => (i / c.keys) * c.len), 'SCALAR'), rot = new Map(), hips = new Float32Array((c.keys + 1) * 3);
  let feet = 0;
  for (let i = 0; i <= c.keys; i++) {
    reset(); c.pose(i === c.keys ? 0 : (i / c.keys) * c.len);
    for (const [n, o] of bones) { if (!rest.has(n) || /^(Armature|Root)/.test(n.trim())) continue; if (!rot.has(n)) rot.set(n, new Float32Array((c.keys + 1) * 4)); rot.get(n).set(o.quaternion.toArray(), i * 4); }
    hips.set(bones.get('Hips').position.toArray(), i * 3);
    if (name === 'Forage') for (const s of ['L', 'R']) for (const f of [true, false]) feet = Math.max(feet, at(chain(s, f)[3]).distanceTo(home.get(chain(s, f)[3])));
  }
  const add = (n, path, out, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(acc(out, type)); a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(n)).setTargetPath(path).setSampler(s)); };
  for (const [n, out] of rot) add(n, 'rotation', out, 'VEC4');
  add('Hips', 'translation', hips, 'VEC3');
  console.log(name, 'khớp', rot.size, name === 'Forage' ? `móng lệch ${(feet * 1000).toFixed(1)} mm` : '');
}
await MeshoptEncoder.ready; // file đã lượng tử hóa sẵn: chỉ ghi lại với bộ nén cũ, không làm tròn lưới lần nữa
await L.io.write(OUT, doc); // rồi `node tools/models/pack.mjs da_tru --ghi-lai` để dồn khít mà không lược lưới lần nữa
console.log(OUT, Math.round(statSync(OUT).size / 1024) + ' KB');
