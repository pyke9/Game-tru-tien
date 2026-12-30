import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {contact, joint, last} from '../snakeMotion.ts';

for(const [id,clips] of [['loi_xa',['Idle','Walk','Run','Attack','Hit','Death','Slam','Charge']],['xa_vuong',['Idle','Idle2','Walk','Run','Attack','Hit','Death','Slam','Sweep','SweepR','Shift','Charge']]]){
const file=await readFile(new URL(`../../reference/reports/loi-xa/${id}.glb`,import.meta.url));
// Node không giải mã được ảnh: bỏ ảnh da, giữ lưới, xương và clip.
const size=file.readUInt32LE(12),json=JSON.parse(file.subarray(20,20+size));
delete json.images;delete json.textures;json.materials=json.materials.map(({name})=>({name}));
const text=Buffer.from(JSON.stringify(json).padEnd(size,' ')),plain=Buffer.concat([file.subarray(0,20),text,file.subarray(20+size)]);
const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(plain).buffer,'');
let mesh;scene.getObjectByName(id+'_LOD0').traverse(o=>{if(!mesh&&o.isSkinnedMesh)mesh=o});
assert.equal(mesh.skeleton.bones.length,last+3);
assert.deepEqual(animations.map(a=>a.name),clips);
const mixer=new T.AnimationMixer(scene);
for(const clip of animations){
  const a=mixer.clipAction(clip);
  a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;
  for(const fps of [30,60]){
    a.reset().play();
    for(let i=0;i<=Math.ceil(clip.duration*fps);i++){
      if(i)mixer.update(1/fps);
      scene.updateMatrixWorld(true);
      for(const b of mesh.skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite));
      if(clip.name==='Attack' && i===Math.ceil(contact*fps)){
        const tip=new T.Vector3(0,.016,.22).applyMatrix4(scene.getObjectByName(joint(0)).matrixWorld);
        console.log(fps,'FPS',i,'tip',tip.toArray());
        assert.ok(Math.abs(tip.z-1.55)<.001);
      }
    }
    a.stop();
  }
}
console.log(id,file.length,'bytes, lưới da',mesh.geometry.index.count/3,'triangles');
}
