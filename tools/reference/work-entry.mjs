import * as T from 'three';
import {preloadModels} from './load-all.mjs';
import {humanSource} from '../../client/src/entities/modelLibrary';
import {GltfCharacter} from '../../client/src/entities/gltfCharacter';
import {getSect} from '../../shared/data/sects';

// S2: Tố Lam mở bản đồ, Thanh Y xem dược liệu, chụp theo giây trong một lượt rồi bị ngắt để nói chuyện.
async function run(){
  await preloadModels({});
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(640,800);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))};
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffeed4,2.4);
  sun.position.set(3,5,5);scene.background=new T.Color(0x4a5c69);
  scene.add(new T.HemisphereLight(0xe7f5ff,0xaba495,1.6),sun);
  const shots={},stats={};
  for(const [id,look,times] of [['ngoc_thao','to_lam',[.65,1.5,3.2,6,10,11.8]],['thanh_y','thanh_y',[.9,2.05,3.6,5.4,7.4,9.5]]]){
    const h=new GltfCharacter(getSect('lang_tieu'),id,humanSource(id),undefined,look);
    scene.add(h.root);if(h.work.station)scene.add(h.work.station);h.setBlinkSeed(2);
    let t=0;const to=(end,on=true)=>{for(;t<end;t+=1/60)h.update(1/60,{speed:0,flying:false,grounded:true,vy:0,working:on,talking:!on},t)};
    const shot=(name,at,y)=>{const c=new T.PerspectiveCamera(27,.8,.01,50);c.position.set(...at);c.lookAt(0,y,.15);renderer.render(scene,c);shots[look+'-'+name]=renderer.domElement.toDataURL();stats[look+'-'+name]=renderer.info.render.calls};
    for(const s of times){to(s);shot('t'+s,[1.15,1.75,2.5],1.12)}
    const last=times.at(-1);to(last+22);
    let open=0;for(let i=0;i<900&&!h.work.holding;i++)to(t+1/60);to(t+3.4);
    shot('sau-lung',[.55,1.95,-1.3],1.1);shot('nghieng',[-2.3,1.4,1.5],1.12);to(t+.45,false);shot('ngat-0.45s',[1.15,1.75,2.5],1.12);to(t+1.6,false);shot('ngat-2s',[1.15,1.75,2.5],1.12);
    scene.remove(h.root);if(h.work.station)scene.remove(h.work.station);h.dispose();
  }
  return {shots,stats};
}
run().catch(e=>({error:e.stack})).then(data=>fetch('/result',{method:'POST',body:JSON.stringify(data)}));
