import * as T from 'three';
import {preloadModels} from './load-all.mjs';
import {humanSource} from '../../client/src/entities/modelLibrary';
import {GltfCharacter} from '../../client/src/entities/gltfCharacter';
import {getNpc} from '../../shared/data/npcs';
import {getSect} from '../../shared/data/sects';
import {defaultAppearance} from '../../shared/appearance';

async function run(){
  await preloadModels({});
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(480,480);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))};
  const camera=new T.PerspectiveCamera(29,1,.01,50);
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeed4,2.4);
  sun.position.set(4,5,4);
  scene.background=new T.Color(0x354755);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xaba495,1.6),sun);
  const shots={},stats={};
  const ids=['nam_lang_tieu','nu_lang_tieu','van_hac','thanh_y','ly_tuan_son','ngoc_thao','nam_huyen_nham','nu_bich_thuy',
    'nu_huyen_nham','nam_bich_thuy','nam_thien_co','nu_thien_co','nam_u_minh','nu_u_minh','nam_huyet_anh','nu_huyet_anh'];
  for(const key of import.meta.env.PEOPLE ? ['ngoc_thao','to_lam','nu_bich_thuy','nam_bich_thuy','nu_huyet_anh','nam_huyet_anh','nu_huyen_nham','nam_huyen_nham','nu_thien_co','nam_thien_co','nu_u_minh','nam_u_minh'] : ids){
    const id=key==='to_lam'?'ngoc_thao':key;
    const sect=getSect(id.replace(/^n[amu]+_/,''))??getSect('lang_tieu');
    const npc=getNpc(key);
    const h=new GltfCharacter(npc?{...sect,color:npc.robe,accent:npc.trim}:sect,id,humanSource(id),{...defaultAppearance(sect.id),gender:id.startsWith('nu_')?'female':'male'},key);
    scene.add(h.root);
    h.setBlinkSeed(2);
    for(let i=0;i<15;i++)h.update(1/30,{speed:0,flying:false,grounded:true,vy:0},i/30);
    const y=h.bones.get('Neck').getWorldPosition(new T.Vector3()).y;
    camera.position.set(.44,y+.11,1.61);camera.lookAt(0,y,0);
    if(import.meta.env.FACES){
      const head=h.bones.get('Head').getWorldPosition(new T.Vector3());
      head.y+=import.meta.env.PEOPLE?-.05:.062;
      camera.position.copy(head).add(new T.Vector3(.19,.03,import.meta.env.PEOPLE?1.46:.81));
      camera.lookAt(head);
      renderer.render(scene,camera);
      shots[key]=renderer.domElement.toDataURL();
      stats[key]=renderer.info.render.calls;
      scene.remove(h.root);h.dispose();
      continue;
    }
    for(const show of [false,true]){
      if(h.mantle)h.mantle.visible=show;
      renderer.render(scene,camera);
      const key=id+(show?'-after':'-before');
      shots[key]=renderer.domElement.toDataURL();stats[key]=renderer.info.render.calls;
    }
    scene.remove(h.root);h.dispose();
  }
  return {shots,stats};
}
run().catch(e=>({error:e.stack})).then(data=>fetch('/result',{method:'POST',body:JSON.stringify(data)}));
