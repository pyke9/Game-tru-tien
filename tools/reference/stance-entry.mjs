import * as T from 'three';
import {preloadModels} from '../../client/src/entities/modelLibrary';
import {proceduralFactory} from '../../client/src/entities/modelApi';
import {SECTS} from '../../shared/data/sects';
import {defaultAppearance} from '../../shared/appearance';
import {visOf} from '../../shared/data/visuals';

const send=data=>fetch('/result',{method:'POST',body:JSON.stringify(data)});
const assert=(ok,why)=>{if(!ok)throw Error(why)};
async function run(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setSize(400,400);
 renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+gl.getShaderInfoLog(f))};
 const camera=new T.PerspectiveCamera(36,1,.01,100);
 camera.position.set(.9,1.8,6.3);camera.lookAt(0,1.27,0);
 const scene=new T.Scene();
 const sun=new T.DirectionalLight(0xffeed4,2.4);sun.position.set(4,5,4);
 scene.add(new T.HemisphereLight(0xe7f5ff,0xaba495,1.6),sun);
 await preloadModels();
 const stats={swaps:0,people:0,checks:0,peak:0},shots={};
 for(const [idx,sect] of SECTS.entries())for(const gender of ['male','female']){
  const large=gender==='male';
  const h=proceduralFactory.character(sect,{...defaultAppearance(sect.id),gender,height:large?108:92,build:large?115:85,hair:0});
  const tag=sect.id+' '+gender;
  assert(h.handSword&&h.wind,tag+' missing GLB');
  scene.add(h.root);stats.people++;
  let time=0;
  const tick=(mode,n)=>{
   const flying=mode==='flight';
   for(let i=0;i<n;i++){
    h.update(1/30,{level:12,combat:mode!=='idle',speed:flying?14:mode==='run'?6:0,dead:false,grounded:!flying,flying,vy:0,casting:false},time+=1/30);
    const o=h.wind.offset;
    stats.peak=Math.max(stats.peak,Math.hypot(o.x,o.z));
   }
  };
  for(const mode of ['idle','run','flight','guard']){
   tick(mode,35);
   for(const tier of [1,3,2]){
    const gear=visOf({weapon:'w_'+sect.id+'_'+tier,body:'body_'+tier,feet:'feet_'+tier,head:'head_'+tier},{},sect.id);
    assert(gear.w&&gear.b&&gear.h&&gear.f,tag+' gear');
    h.setGear(gear);assert(h.flySword.visible===(mode==='flight')&&h.handSword.visible===(mode==='guard'||mode==='run'),tag+' instant swap');tick(mode,3);stats.swaps++;
    const weapons=[];
    h.root.traverse(o=>{if(o.name==='weapon')weapons.push(o)});
    assert(weapons.length===(sect.id==='huyet_anh'?2:1),tag+' duplicate '+weapons.length);
    assert(h.handSword.parent.name==='RightHand'&&(!h.offSword||h.offSword.parent.name==='LeftHand'),tag+' grip');
    assert(h.flySword.visible===(mode==='flight')&&h.handSword.visible===(mode==='guard'||mode==='run'),tag+' '+mode);
    assert(h.hipSword.visible||h.handSword.visible||h.flySword.visible,tag+' no weapon');
    assert(h.meshes.full.some(o=>o.visible&&/Robe|Outfit|Over|Skirt|Body|Chest|Coat|Shirt/.test(o.name)),tag+' clothing');
    const band=h.meshes.full.find(m=>m.name==='Headband');
    if(band)assert(band.visible===(tier<3),tag+' headband');
    for(const m of h.meshes.full.filter(m=>m.name.startsWith('Armor_')))assert(m.visible===h.worn.has(m.name),tag+' '+m.name);
    h.root.updateMatrixWorld(true);
    assert(h.handSword.matrixWorld.elements.every(Number.isFinite),tag+' transform');
    stats.checks++;
   }
  }
  tick('guard',20);
  renderer.render(scene,camera);
  if(large){
   const c=document.createElement('canvas');c.width=c.height=400;
   const ctx=c.getContext('2d');
   ctx.drawImage(renderer.domElement,0,0);
   ctx.globalCompositeOperation='source-in';ctx.fillStyle='#13262e';ctx.fillRect(0,0,400,400);
   ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#f5eddc';ctx.fillRect(0,0,400,400);
   shots[sect.id]=c.toDataURL();
  }
  h.setWind({dirX:1,dirZ:0,strength:1});
  tick('flight',12);h.root.rotation.y=2.5;tick('guard',3);
  h.root.position.x=100;h.setWind({dirX:0,dirZ:1,strength:0});tick('guard',1);
  assert(h.wind.offset.x===0&&h.wind.offset.z===0,tag+' teleport');
  h.setLod('reduced');tick('flight',4);
  assert(h.wind.offset.x===0&&h.wind.offset.z===0,tag+' LOD');
  h.dispose();
 }
 assert(stats.peak>0&&stats.peak<=.105001,'wind limit');
 await send({stats,shots});
}
run().catch(e=>send({error:e.stack}));



