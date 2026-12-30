import * as T from 'three';
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
import {preloadModels} from '../../client/src/entities/modelLibrary';
import {proceduralFactory as factory} from '../../client/src/entities/modelApi';
import {jadeFinish} from '../../client/src/entities/surfaceFinish';
import {skyState} from '../../client/src/world/skyState';
import {getSect} from '../../shared/data/sects';
import {getMonster} from '../../shared/data/monsters';
import {visOf} from '../../shared/data/visuals';
import {defaultAppearance} from '../../shared/appearance';
const send=data=>fetch('/result',{method:'POST',body:JSON.stringify(data)});
async function run(){
  const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(960,540);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.1,5000);
  const sun=new T.DirectionalLight(0xffe6c4),hemi=new T.HemisphereLight(0xcfe3ff,0x5a5238),fill=new T.DirectionalLight(0xc2dbff);
  fill.position.set(-3,2,-4);
  const ground=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x667651}));
  ground.rotation.x=-Math.PI/2;scene.add(sun,hemi,fill,ground);
  const list=await (await fetch('/list.json')).json();
  const stats={};
  const loader=new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
  for(const type of ['original','ktx']){
    await send({stage:type});
    const start=performance.now();
    const textures=await Promise.all(list.map(row=>type==='original'?new T.TextureLoader().loadAsync('/'+row.file):loader.loadAsync('/'+row.i+'.ktx2')));
    stats[type]={ms:Math.round(performance.now()-start),bytes:list.reduce((n,r)=>n+r[type],0),gpu:0};
    for(const [i,t] of textures.entries()){
      if(type==='original'){
        let {width:w,height:h}=list[i];
        while(true){
          stats[type].gpu+=4*w*h;
          if(w===1&&h===1)break;
          w=Math.max(1,w>>1);h=Math.max(1,h>>1);
        }
      }else stats[type].gpu+=t.mipmaps.reduce((s,m)=>s+m.data.byteLength,0);
    }
    if(type==='ktx')stats.formats=[...new Set(textures.map(t=>t.format))];
    if(type==='ktx')list.forEach((r,i)=>r.test=textures[i]);
    else textures.forEach(t=>t.dispose());
  }
  await send({stage:'loading models'});await preloadModels();await send({stage:'rendering'});
  const hero=factory.character(getSect('lang_tieu'),{...defaultAppearance('lang_tieu'),gender:'male'});
  const boar=factory.monster(getMonster('da_tru'));
  hero.setGear(visOf({weapon:'w_lang_tieu_2',body:'body_2'},{}));hero.setGlow(0);
  hero.root.position.x=-1.25;boar.root.position.x=1.25;
  hero.root.rotation.y=Math.PI/2;boar.root.rotation.y=-Math.PI/2;
  scene.add(hero.root,boar.root);
  boar.charge(1.2);
  for(let f=0;f<20;f++){
    hero.update(1/30,{level:1,speed:0,flying:false,grounded:true,vy:0,casting:false,combat:true,dead:false},f/30);
    boar.update(1/30,0,false,f/30);
  }
  const draw=(key,d,hour=12)=>{
    const s=skyState(hour,{kind:'clear',intensity:0});
    sun.position.copy(s.sunDir);sun.intensity=s.sunIntensity*2.6;hemi.intensity=s.ambient*2.18;fill.intensity=s.ambient*.46;
    scene.background=new T.Color(s.horizon);
    camera.position.set(0,1+d*Math.sin(.32),d*Math.cos(.32));camera.lookAt(0,1,0);
    renderer.render(scene,camera);
    if(renderer.info.render.triangles<1000)throw Error('Empty scene');
    shots[key]=renderer.domElement.toDataURL();
  };
  const shots={};
  for(const d of [5,10,16])draw('range'+d,d);
  const materials=new Set();
  hero.root.traverse(n=>{if(n.isMesh&&n.material.isMeshStandardMaterial)materials.add(n.material)});
  const find=name=>[...materials].find(m=>m.name===name);
  stats.mats=[...new Set([...materials].map(m=>m.name))];
  stats.errors=[];
  for(const m of materials)for(const slot of ['map','normalMap','roughnessMap','metalnessMap']){
    if(m[slot]&&m[slot].colorSpace!==(slot==='map'?T.SRGBColorSpace:T.NoColorSpace))stats.errors.push(m.name+slot);
  }
  const swatches=new T.Group();
  for(const [i,m] of [find('Outfit'),find('Skin'),find('Blade'),new T.MeshPhysicalMaterial(jadeFinish)].entries()){
    if(!m)throw Error('Missing sample '+i+' '+stats.mats);
    const sample=new T.Mesh(new T.SphereGeometry(.35,48,32),m.clone());
    sample.position.set(i-1.5,1,0);swatches.add(sample);
  }
  scene.add(swatches);hero.root.visible=boar.root.visible=false;
  for(const hour of [12,18,23])draw('light'+hour,2.35,hour);
  swatches.visible=false;hero.root.visible=true;hero.root.position.x=0;hero.root.rotation.y=.4;
  draw('original',2);
  const indices={Skin:[0,1,2],Eye:[3],Outfit:[4,5,6],Leather:[7,8,9],Boots:[7,8,9],Mouth:[11],Leather_Belt:[12],Armor:[13]};
  const used=new Set();
  for(const m of materials){
    const ids=m.name==='Hair'?[list.find(r=>r.hair&&r.width===m.map?.image.width&&r.height===m.map?.image.height)?.i]:indices[m.name];
    if(!ids)continue;
    for(const [k,i] of Object.entries({map:ids[0],normalMap:ids[1],metalnessMap:ids[2],roughnessMap:ids[2]})){
      if(i==null||!m[k])continue;
      const t=list[i].test;t.colorSpace=m[k].colorSpace;t.flipY=false;t.wrapS=m[k].wrapS;t.wrapT=m[k].wrapT;
      t.offset.copy(m[k].offset);t.repeat.copy(m[k].repeat);
      m[k]=t;m.needsUpdate=true;used.add(i);
    }
  }
  stats.used=[...used];draw('ktx',2);
  if(used.size!==list.length||stats.errors.length)throw Error('Texture assignment failed');
  await send({shots,stats});loader.dispose();
}
run().catch(e=>send({error:e.stack}));

