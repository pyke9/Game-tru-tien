// In cấu trúc một file GLB: mesh, vật liệu, texture, xương, clip. Dùng: node tools/models/inspect.mjs a.glb b.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const r = doc.getRoot();
  console.log(`== ${f}  ${r.getAsset().copyright ?? ''}  ext: ${r.listExtensionsUsed().map((e) => e.extensionName).join(',')}`);
  for (const s of r.listScenes()) console.log(' scene', s.getName(), s.listChildren().map((n) => n.getName()).join(','));
  for (const n of r.listNodes()) {
    const m = n.getMesh();
    if (!m) continue;
    for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION');
      console.log(' mesh', n.getName(), '| cha', n.getParentNode()?.getName(), '|', p.getMaterial()?.getName(), '| tam giác', (p.getIndices() ?? pos).getCount() / 3, '|', p.listSemantics().join(' '), '| morph', p.listTargets().length, '|', pos.getMin([]).map((v) => +v.toFixed(2)), pos.getMax([]).map((v) => +v.toFixed(2)));
    }
  }
  for (const m of r.listMaterials()) console.log(' mat', m.getName(), m.getBaseColorFactor().map((v) => +v.toFixed(2)).join(','), m.getAlphaMode(), 'r', m.getRoughnessFactor(), 'm', m.getMetallicFactor(), [['c', m.getBaseColorTexture()], ['n', m.getNormalTexture()], ['mr', m.getMetallicRoughnessTexture()]].map(([k, t]) => (t ? k + ':' + t.getSize() : '')).join(' '));
  for (const s of r.listSkins()) console.log(' skin', s.listJoints().length, s.listJoints().map((j) => j.getName()).join(' '));
  console.log(' clip', r.listAnimations().map((a) => a.getName() + ' ' + Math.max(...a.listSamplers().map((x) => x.getInput().getMax([])[0])).toFixed(2)).join(' | '));
}
