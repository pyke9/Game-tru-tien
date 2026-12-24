import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HeroRig,checkContainer,releaseRig } from './entities/heroRig';

const main=document.querySelector('main')!;
const el=(id:string)=>document.getElementById(id)!;
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
main.append(renderer.domElement);
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(32,1,.015,70);
camera.position.set(0,1.2,4);
const orbit=new OrbitControls(camera,renderer.domElement);
orbit.enableDamping=true;
orbit.target.set(0,1,0);
orbit.maxPolarAngle=Math.PI*.54;
new ResizeObserver(()=>{
  const w=main.clientWidth,h=main.clientHeight;
  if(!w||!h)return;
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}).observe(main);
const room=new RoomEnvironment();
const pmrem=new T.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(room,.04).texture;
scene.environmentIntensity=.38;
room.dispose();
pmrem.dispose();
scene.background=new T.Color(0x152f38);
scene.fog=new T.FogExp2(0x152f38,.074);
function light(color:number,power:number,x:number,y:number,z:number){
  const l=new T.DirectionalLight(color,power);
  l.position.set(x,y,z);
  scene.add(l);
  return l;
}
const key=light(0xffe3c9,2.25,3,5,4);
key.castShadow=true;
key.shadow.mapSize.set(2048,2048);
Object.assign(key.shadow.camera,{left:-2,right:2,bottom:-2,top:2,near:.1,far:14});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias=.005;
light(0xc0ddff,.72,-4,2,2);
light(0xa1e4ff,3,-2,3,-3);
function base(radius:number,y:number,color:number,metalness:number){
  const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,.045,128),
    new T.MeshStandardMaterial({color,metalness,roughness:.32}));
  mesh.position.y=y-.0225;
  mesh.receiveShadow=true;
  scene.add(mesh);
}
base(1.28,0,0x1d3738,.24);
base(1.3,-.045,0xba9351,.8);
base(1.38,-.09,0x162326,.4);
base(35,-.135,0x102125,.18);
const motes=new T.BufferGeometry();
const points=[];
for(let i=0;i<360;i++){
  const a=i*2.4,r=2+i%11;
  points.push(Math.cos(a)*r,(i*37%100)*.046,Math.sin(a)*r);
}
motes.setAttribute('position',new T.Float32BufferAttribute(points,3));
const air=new T.Points(motes,new T.PointsMaterial({color:0xffdc96,size:.013,transparent:true,opacity:.58,depthWrite:false}));
scene.add(air);
const ktx=new KTX2Loader().detectSupport(renderer);
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
let rig:HeroRig|undefined;
function focus(face:boolean){
  if(!rig)return;
  const h=rig.height;
  const target=face && rig.head?rig.head.getWorldPosition(new T.Vector3()):new T.Vector3(0,h*(face?.92:.5),0);
  orbit.target.copy(target);
  camera.position.copy(target).add(new T.Vector3(0,0,h*(face?.39:2.2)/Math.min(1,camera.aspect)));
  orbit.minDistance=h*.09;
  orbit.maxDistance=Math.max(h*6,camera.position.z*1.2);
  orbit.update();
}
el('face').onclick=()=>focus(true);
el('body').onclick=()=>focus(false);
function menu(label:string,names:string[],set:(v:string)=>void){
  const select=document.createElement('select');
  for(const n of names)select.add(new Option(n,n));
  select.onchange=()=>set(select.value);
  el('tools').append(label,select);
  return select;
}
function controls(model:HeroRig){
  const panel=el('tools');
  panel.replaceChildren();
  if(model.clips.size){
    const clips=menu('Chuyển động',[...model.clips.keys()],n=>model.play(n));
    if(model.clips.has('Idle'))clips.value='Idle';
    const replay=document.createElement('button');
    replay.textContent='Phát lại';
    replay.onclick=()=>model.play(clips.value);
    panel.append(replay,document.createElement('hr'));
    menu('Tốc độ',['1','0.5','0.25','0'],v=>model.mixer.timeScale=Number(v));
  }
  for(const [slot,list] of model.slots){
    const names=list.map(o=>o.name.slice(slot.length+2));
    if(slot==='Weapon')names.push('Cất vũ khí');
    menu(slot==='Weapon'?'Vũ khí':'Trang phục',names,v=>list.forEach(o=>o.visible=o.name===slot+'__'+v));
  }
  for(const [name,bindings] of model.morphs){
    const input=document.createElement('input');
    input.type='range';input.min='0';input.max='1';input.step='.01';input.value='0';
    input.oninput=()=>bindings.forEach(set=>set(input.valueAsNumber));
    panel.append(name,input,document.createElement('br'));
  }
  el('report').textContent=[model.stats,...model.warnings,'Cần duyệt ngoại hình, chuyển động và quyền sử dụng thủ công.'].join('\n');
  for(const id of ['body','face'])el(id).removeAttribute('disabled');
}
const file=el('file') as HTMLInputElement;
file.onchange=async()=>{
  const asset=file.files?.[0];
  if(!asset)return;
  file.disabled=true;
  el('status').textContent='Đang đọc '+asset.name;
  try{
    const bytes=await asset.arrayBuffer();
    checkContainer(bytes);
    const gltf=await loader.parseAsync(bytes,'');
    let next:HeroRig;
    try{next=new HeroRig(gltf);}catch(e){releaseRig(gltf.scene);throw e;}
    rig?.dispose();
    rig=next;
    scene.add(next.root);
    controls(next);
    focus(false);
    el('status').textContent='';
  }catch(e){
    el('status').textContent='Không thể mở GLB · '+(e instanceof Error?e.message:String(e));
  }finally{file.value='';file.disabled=false;}
};
let last=performance.now(),sample=0;
renderer.setAnimationLoop(now=>{
  const dt=Math.min(.06,(now-last)/1000);
  last=now;
  air.rotation.y+=dt*.025;
  rig?.mixer.update(dt);
  orbit.update();
  renderer.render(scene,camera);
  if(now-sample>500){
    const stats=renderer.info.render;
    el('meter').textContent='Toàn cảnh · '+stats.calls+' draw calls · '+stats.triangles.toLocaleString('vi')+' tam giác';
    sample=now;
  }
});