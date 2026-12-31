import * as T from 'three';
import {preloadModels} from './load-all.mjs';
import {proceduralFactory} from '../../client/src/entities/modelApi';
import {REST_STYLES} from '../../client/src/entities/motion/idle';
import {getSect} from '../../shared/data/sects';
import {defaultAppearance} from '../../shared/appearance';

// R4: dáng nghỉ và thói quen của từng phái, nam và nữ, nhìn trước và nghiêng.
async function run(){
  await preloadModels({});
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(520,780);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))};
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeed4,2.4);
  sun.position.set(3,5,5);scene.background=new T.Color(0x4a5c69);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xaba495,1.6),sun);
  const shots={},stats={};
  for(const id of Object.keys(REST_STYLES))for(const gender of ['male','female']){
    const h=proceduralFactory.character(getSect(id),{...defaultAppearance(id),gender});
    scene.add(h.root);
    const s=REST_STYLES[id].habit;let time=0;
    const to=sec=>{for(;time<sec;time+=1/30)h.update(1/30,{speed:0,flying:false,grounded:true,vy:0},time)};
    const shot=(name,at)=>{const c=new T.PerspectiveCamera(30,2/3,.01,50);c.position.set(...at);c.lookAt(0,.95,0);renderer.render(scene,c);shots[id+'-'+gender+'-'+name]=renderer.domElement.toDataURL()};
    h.setBlinkSeed(1);
    to(4);shot('truoc',[.5,1.3,3.9]);shot('nghieng',[3.6,1.3,1.4]);
    let best=0,at=4;for(let t=4;t<s.every*2;t+=.1){to(t);const k=h.relax.habitNow??0;if(k>best){best=k;at=t}if(best>.99)break}
    shot('thoi_quen',[.5,1.3,3.9]);stats[id+gender]=at;
    scene.remove(h.root);h.dispose();
  }
  return {shots,stats};
}
run().catch(e=>({error:e.stack})).then(data=>fetch('/result',{method:'POST',body:JSON.stringify(data)}));
