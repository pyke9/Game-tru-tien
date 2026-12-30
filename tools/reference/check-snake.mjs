import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {contact, joint, last} from '../snakeMotion.ts';

const file=await readFile(new URL('../../reference/reports/loi-xa/loi_xa.glb',import.meta.url));
const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'');
const mesh=scene.getObjectByName('LoiXa');
assert.equal(mesh.skeleton.bones.length,last+1);
assert.deepEqual(animations.map(a=>a.name),['Idle','Walk','Run','Attack','Hit','Death']);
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
console.log(file.length,'bytes',mesh.geometry.index.count/3,'triangles');
