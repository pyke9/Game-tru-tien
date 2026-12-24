import {it,expect} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {HeroRig,checkContainer} from '../client/src/entities/heroRig';

// Binary fixture for parser tests only. Never included in the showroom.
function container(external=false){
  const json=JSON.stringify({
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:'Outfit__Test'}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    buffers:[{byteLength:36,uri:external?'outside.bin':undefined}],
    bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,2,0]}]
  });
  const length=Math.ceil(json.length/4)*4;
  const bytes=new ArrayBuffer(length+64);
  new Uint32Array(bytes,0,5).set([0x46546c67,2,bytes.byteLength,length,0x4e4f534a]);
  new Uint8Array(bytes,20,length).set(new TextEncoder().encode(json.padEnd(length)));
  new Uint32Array(bytes,20+length,2).set([36,0x004e4942]);
  new Float32Array(bytes,28+length).set([0,0,0,1,0,0,0,2,0]);
  return bytes;
}
it('rejects truncated and externally linked GLB assets',()=>{
  expect(()=>checkContainer(container().slice(0,30))).toThrow();
  expect(()=>checkContainer(container(true))).toThrow(/GLB/);
});
it('imports binary GLB and reports missing rig, clips and materials',async()=>{
  const bytes=container();
  checkContainer(bytes);
  const gltf=await new GLTFLoader().parseAsync(bytes,'');
  const model=new HeroRig(gltf);
  expect(model.height).toBe(2);
  expect(model.slots.get('Outfit')?.length).toBe(1);
  expect(model.warnings.join()).toMatch(/skeleton.*Skin.*Idle/);
  model.dispose();
});
it('blends skeletal animation, holds death pose and releases resources',()=>{
  const scene=new T.Group();
  const head=new T.Bone();
  head.name='Head';
  scene.add(head);
  const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial());
  scene.add(mesh);
  let freed=false;
  mesh.geometry.addEventListener('dispose',()=>freed=true);
  const clips=['Idle','Death'].map((name,i)=>new T.AnimationClip(name,1,[new T.NumberKeyframeTrack('Head.position[y]',[0,1],[0,i])]));
  const model=new HeroRig({scene,animations:clips});
  expect(model.head).toBe(head);
  model.play('Death');
  model.mixer.update(.1);
  expect(head.position.y).toBeGreaterThan(0);
  expect(head.position.y).toBeLessThan(.1);
  model.mixer.update(1.3);
  expect(head.position.y).toBeCloseTo(1);
  model.dispose();
  expect(freed).toBe(true);
});