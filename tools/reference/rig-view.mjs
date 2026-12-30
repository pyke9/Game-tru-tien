import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';

const q=id=>document.getElementById(id);
async function start(){
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>assets.images[url]??url);
  manager.onError=()=>{document.body.dataset.imageError='true'};
  const loader=new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const {scene:model,animations}=await loader.parseAsync(Uint8Array.from(atob(assets.model),c=>c.charCodeAt(0)).buffer,'');
  const stage=document.querySelector('main'),renderer=new T.WebGLRenderer({antialias:true});
  stage.append(renderer.domElement);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,.01,200);
  const controls=new OrbitControls(camera,renderer.domElement);
  const sun=new T.DirectionalLight(0xffecd2,2.4);
  sun.position.set(3,5,4);
  scene.add(model,sun,new T.HemisphereLight(0xf0faff,0xffddbf,1.7));
  const box=new T.Box3().setFromObject(model,true),center=box.getCenter(new T.Vector3());
  const radius=box.getSize(new T.Vector3()).length()/2;
  if(!Number.isFinite(radius)||radius<=0)throw Error('Biên model không hợp lệ');
  const reset=()=>{
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(new T.Vector3(3,.9,2.1),radius*Math.max(1,1/camera.aspect));
    controls.update();
  };
  const resize=()=>{
    camera.aspect=stage.clientWidth/stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth,stage.clientHeight);
  };
  resize();reset();window.onresize=resize;q('reset').onclick=reset;
  const helper=new T.SkeletonHelper(model);
  helper.material.depthTest=false;helper.renderOrder=100;
  scene.add(helper);
  const grid=document.createElement('canvas');grid.width=grid.height=256;
  const ctx=grid.getContext('2d');
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    ctx.fillStyle=(x+y)%2?'#24495f':'#efce92';ctx.fillRect(16*x,16*y,16,16);
  }
  const map=new T.CanvasTexture(grid);map.flipY=false;map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const uv=new T.MeshBasicMaterial({map,side:T.DoubleSide});
  const meshes=[];
  model.traverse(n=>{if(n.isMesh)meshes.push([n,n.material])});
  function display(){
    helper.visible=q('bones').checked;
    scene.background=new T.Color(q('light').checked?0xe3e9e8:0x172d35);
    model.traverse(n=>{
      if(n.name.includes('LOD0'))n.visible=!q('lod').checked;
      if(n.name.includes('LOD1'))n.visible=q('lod').checked;
    });
    for(const [n,original] of meshes)n.material=q('uv').checked?uv:original;
  }
  for(const id of ['bones','uv','lod','light'])q(id).onchange=display;
  display();
  const mixer=new T.AnimationMixer(model);
  let action,playing=true;
  const play=b=>{playing=b;q('play').textContent=b?'Tạm dừng':'Phát'};
  const seek=t=>{
    action.time=T.MathUtils.clamp(t,0,action.getClip().duration);
    mixer.update(0);
  };
  animations.forEach((a,i)=>q('clip').add(new Option(a.name,i)));
  const change=()=>{
    mixer.stopAllAction();
    action=mixer.clipAction(animations[+q('clip').value]).setLoop(T.LoopOnce,1);
    action.clampWhenFinished=true;action.play();
    q('time').max=action.getClip().duration;seek(0);
  };
  change();q('clip').onchange=change;
  q('play').onclick=()=>play(!playing);
  q('time').oninput=e=>{play(false);seek(+e.target.value)};
  for(const [id,step] of [['back',-1],['forward',1]])q(id).onclick=()=>{play(false);seek(action.time+step/30)};
  const skin=meshes.find(([m])=>m.isSkinnedMesh)[0];
  let last=performance.now();
  renderer.setAnimationLoop(now=>{
    const duration=action.getClip().duration;
    if(playing)seek((action.time+Math.min(.1,Math.max(0,now-last)/1000))%duration);
    last=now;q('time').value=action.time;
    q('frame').textContent=action.time.toFixed(3)+' / '+duration.toFixed(3)+' s';
    renderer.render(scene,camera);
    q('status').textContent=skin.skeleton.bones.length+' xương · '+animations.length+' clip · '+renderer.info.render.triangles+' tam giác'+(document.body.dataset.imageError?' · Lỗi ảnh':'');
  });
}
start().catch(e=>q('status').textContent='Lỗi: '+e.message);
