import * as T from 'three';
import {preloadModels} from './load-all.mjs';
import {humanSource} from '../../client/src/entities/modelLibrary';
import {GltfCharacter} from '../../client/src/entities/gltfCharacter';
import {getSect} from '../../shared/data/sects';
async function run(){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(600,900);
 const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeed4,2);
 sun.position.set(3,5,5);scene.background=new T.Color(0x48596b);
 scene.add(new T.HemisphereLight(0xf4faff,0xccc4ba,2),sun);
 const shots={},stats={};
 await preloadModels({});
 for(const id of ['nam_lang_tieu','nu_lang_tieu','ly_tuan_son','thanh_y']){
  const h=new GltfCharacter(getSect('lang_tieu'),id,humanSource(id));
  await h.jade.ready;
  scene.add(h.root);
  for(const i of [0,1,2]){
   if(i===2)h.playAttack(1);
   for(let j=0;j<(i===2?8:24);j++)h.update(1/30,{speed:i===1?4:0,flying:false,grounded:true,vy:0},i+j/30);
   if(h.body.visible)throw Error('Missing jade rig '+id);
   const camera=new T.PerspectiveCamera(30,2/3,.01,50);
   camera.position.set(.4,1.2,4.2);camera.lookAt(0,.95,0);
   renderer.render(scene,camera);
   shots[id+i]=renderer.domElement.toDataURL();
  }
  h.update(.1,{speed:0,flying:false,grounded:true,vy:0,meditation:true},4);
  if(!h.body.visible)throw Error('Missing fallback');
  scene.remove(h.root);
  h.dispose();
 }
 return {shots,stats};
}
run().catch(e=>({error:e.stack})).then(data=>fetch('/result',{method:'POST',body:JSON.stringify(data)}));
