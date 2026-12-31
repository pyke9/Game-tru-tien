import * as T from 'three';
import {preloadModels} from './load-all.mjs';
import {humanSource} from '../../client/src/entities/modelLibrary';
import {GltfCharacter} from '../../client/src/entities/gltfCharacter';
import {getSect} from '../../shared/data/sects';

// R2: hai người dùng chung file, cùng áo xám, không nẹp, không trâm: chỉ còn tóc và nét mặt để phân biệt.
async function run(){
  await preloadModels({});
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(640,640);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))};
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeed4,2.4);
  sun.position.set(3,5,5);
  scene.background=new T.Color(0x4a5c69);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xaba495,1.6),sun);
  const shots={},stats={},id='ngoc_thao';
  for(const [key,look] of [['chung',undefined],['ngoc_thao','ngoc_thao'],['to_lam','to_lam']]){
    const src={...humanSource(id)};
    if(!look)src.hair=null;
    const h=new GltfCharacter(getSect('lang_tieu'),id,src,undefined,look??'van_hac');
    for(const o of [h.crest,h.mantle])if(o)o.removeFromParent();
    h.root.traverse(o=>{if(o.isMesh&&/^(Outfit|Sash|Rope)/.test(o.material.name)){o.material=new T.MeshStandardMaterial({color:0x8d9399,roughness:.9,side:T.DoubleSide})}});
    scene.add(h.root);h.setBlinkSeed(2);
    for(let i=0;i<20;i++)h.update(1/30,{speed:0,flying:false,grounded:true,vy:0},i/30);
    h.root.updateMatrixWorld(true);
    const head=h.bones.get('Head').getWorldPosition(new T.Vector3());
    for(const [name,at,y,fov] of [['mat',[0,.02,.95],.065,24],['nghieng',[.95,.05,-.3],-.02,34],['toan_than',[1.1,.1,3.6],-.72,30]]){
      const camera=new T.PerspectiveCamera(fov,1,.01,50),to=head.clone();to.y+=y;
      camera.position.copy(to).add(new T.Vector3(...at));camera.lookAt(to);
      renderer.render(scene,camera);
      shots[key+'-'+name]=renderer.domElement.toDataURL();stats[key+'-'+name]=renderer.info.render.calls;
    }
    scene.remove(h.root);h.dispose();
  }
  return {shots,stats};
}
run().catch(e=>({error:e.stack})).then(data=>fetch('/result',{method:'POST',body:JSON.stringify(data)}));
