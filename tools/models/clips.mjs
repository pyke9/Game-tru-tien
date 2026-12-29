// Gom động tác người của vinish.dev (CC BY 4.0) vào một file dùng chung cho mọi model cùng bộ xương 65 khớp.
// Dùng: node tools/models/clips.mjs <thư mục file gốc>
import { readdirSync, statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';

const SRC = process.argv[2], OUT = 'client/public/models/dong_tac_nguoi.glb';
const KEEP = ['Idle', 'Breathing Idle', 'Look Around', 'Walk', 'Jog', 'Run', 'Sprint', 'Fall Loop', 'Jump In Place', 'Sitting Idle', 'Kneeling Idle', 'Talking 1', 'Talking 2', 'Nod', 'Bow', 'Sword Idle', 'Sword Slash', 'Sword Thrust', 'Fight Idle', 'Punch', 'Hit Front', 'Death Backward'];

const doc = await L.io.read(`${SRC}/old-wizard.glb`), root = doc.getRoot(), buffer = root.listBuffers()[0];
for (const a of root.listAnimations()) a.dispose();
for (const n of root.listNodes()) if (n.getMesh()) n.dispose();
const bones = new Map(root.listNodes().map((n) => [n.getName(), n]));
const hipY = bones.get('Hips').getTranslation()[1];
const done = new Set();
for (const f of readdirSync(SRC).filter((x) => /^a\d+-/.test(x))) {
  const src = (await L.io.read(`${SRC}/${f}`)).getRoot();
  const k = hipY / src.listNodes().find((n) => n.getName() === 'Hips').getTranslation()[1];
  for (const a of src.listAnimations()) {
    if (!KEEP.includes(a.getName()) || done.has(a.getName())) continue;
    done.add(a.getName());
    const out = doc.createAnimation(a.getName());
    for (const c of a.listChannels()) {
      const bone = c.getTargetNode().getName(), path = c.getTargetPath(), s = c.getSampler();
      if (path === 'scale' || path === 'weights' || (path === 'translation' && bone !== 'Hips')) continue;
      let v = Float32Array.from(s.getOutput().getArray());
      if (path === 'translation') v = v.map((x, i) => (/Fall Loop|Jump/.test(a.getName()) ? [0, hipY, 0][i % 3] : x * k)); // nhảy, rơi: game tự nâng người
      // // chân dài khác mẫu gốc: hông co theo
      const acc = (arr, t) => doc.createAccessor().setArray(arr).setType(t).setBuffer(buffer);
      const smp = doc.createAnimationSampler().setInput(acc(Float32Array.from(s.getInput().getArray()), 'SCALAR')).setOutput(acc(v, path === 'rotation' ? 'VEC4' : 'VEC3')).setInterpolation(s.getInterpolation());
      out.addSampler(smp).addChannel(doc.createAnimationChannel().setTargetNode(bones.get(bone)).setTargetPath(path).setSampler(smp));
    }
  }
}
const miss = KEEP.filter((k) => !done.has(k)); if (miss.length) throw new Error('Thiếu động tác: ' + miss);
root.getAsset().copyright = 'Humanoid animation packs by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified';
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await L.io.write(OUT, doc);
console.log(OUT, done.size, 'động tác', Math.round(statSync(OUT).size / 1024) + ' KB');
