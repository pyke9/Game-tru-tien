import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
import {getHeightfield} from '../../shared/terrain';
import {pose,local,turn,straight,flat,contact,duration,warning,outcome,last,joint} from '../snakeMotion';
const $=id=>document.getElementById(id);
const labels=['Nghỉ','Trườn','Tăng tốc','Dốc & cua','Mổ trúng','Né được','Trúng đòn','Gục'];
async function start(){
 const loader=new GLTFLoader(new T.LoadingManager().setURLModifier(u=>assets.images[u]??u)).setMeshoptDecoder(MeshoptDecoder);
 const parse=s=>loader.parseAsync(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer,'');
 const [snake,wolf]=await Promise.all([parse(assets.snake),parse(assets.wolf)]);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.03,90);
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 const stage=document.querySelector('main');stage.append(renderer.domElement);
 const controls=new OrbitControls(camera,renderer.domElement);
 scene.background=new T.Color(0x253c48);scene.fog=new T.FogExp2(0x253c48,.048);
 const sun=new T.DirectionalLight(0xffedcb,2.25);sun.position.set(4,6,4);
 const rim=new T.DirectionalLight(0x98dcff,2);rim.position.set(-2,3,-4);
 scene.add(sun,rim,new T.HemisphereLight(0xe3fbff,0xaaa79c,1.75),snake.scene,wolf.scene);
 wolf.scene.traverse(o=>{if(o.name.endsWith('_LOD1'))o.visible=false});
 const box=new T.Box3().setFromObject(wolf.scene), k=1.3/(box.max.y-box.min.y);
 wolf.scene.scale.multiplyScalar(k);wolf.scene.position.set(2,-box.min.y*k,0);
 const wm=new T.AnimationMixer(wolf.scene);wm.clipAction(wolf.animations.find(a=>a.name==='Idle')).play();
 const bones=Array.from({length:last+1},(_,i)=>snake.scene.getObjectByName(joint(i)));
 const terrain=getHeightfield(), slope=(x,z)=>terrain.heightAt(x-278,z+67)-terrain.heightAt(-278,67);
 const plane=new T.PlaneGeometry(36,36,144,144).rotateX(-Math.PI/2);
 const floor=new T.Mesh(plane,new T.MeshStandardMaterial({color:0x344b48,roughness:1}));
 const grid=new T.GridHelper(36,36,0x50726a,0x405955);grid.position.y=.003;
 const zone=new T.Mesh(new T.PlaneGeometry(warning.half*2,warning.end-warning.start).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({color:0xff7138,transparent:true,opacity:.65}));
 zone.position.set(0,.009,(warning.end+warning.start)/2);
 const target=new T.Mesh(new T.CapsuleGeometry(.4,.85),new T.MeshStandardMaterial({color:0x95c8e6,transparent:true,opacity:.55}));
 const shadow=new T.InstancedMesh(new T.CircleGeometry(1,16).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x102328,transparent:true,opacity:.28,depthWrite:false}),last+1);
 scene.add(floor,grid,zone,target,shadow);
 let mode=0,time=0,paused=false,view=0;
 function frame(){
   const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();
   const a=Math.max(1,1.7/camera.aspect);
   const pos=[[4.6,3.5,4.8],[0,1.4,4.4],[5.6,1.4,0],[3.3,2.6,6.5]][view];
   controls.target.set(view===3?1:0,.8,mode===4||mode===5?.1:-.54);
   camera.position.set(...pos).sub(controls.target).multiplyScalar(a).add(controls.target);
   controls.update();
 }
 function choose(i){
   mode=i;time=0;
   for(const [j,b] of [...$('modes').children].entries())b.classList.toggle('on',j===i);
   const v=plane.attributes.position;
   for(let j=0;j<v.count;j++)v.setY(j,i===3?slope(v.getX(j),v.getZ(j)):0);
   v.needsUpdate=true;plane.computeVertexNormals();grid.visible=i!==3;
   frame();render(0);
 }
 function render(t){
   const combat=mode===4||mode===5, moving=mode>=1&&mode<=3;
   const cycle=t%2.4, attack=cycle-.72;
   const route=mode===3?turn:straight, ground=mode===3?slope:flat;
   const run=mode===2, s=t%5;
   const d=mode===3?(t%6)*1.55-2:run?(s<1?1.5*s*s:s<3?1.5+3*(s-1):s<4?9-1.5*(4-s)**2:9)-4:s*1.2-3;
   const travel=moving?d:0;
   const name=combat&&attack>=0&&attack<=duration?'Attack':mode===6?'Hit':mode===7?'Death':moving?(run?'Run':'Walk'):'Idle';
   const amp=run?.08+.125*T.MathUtils.smoothstep(Math.min(s,4-s),0,1):undefined;
   const f=pose(name,combat&&name==='Attack'?attack:mode===6?t%1.6:t,travel,route,ground,amp);
   for(let i=0;i<=last;i++){
     local(f,i).decompose(bones[i].position,bones[i].quaternion,bones[i].scale);
     const p=new T.Vector3().setFromMatrixPosition(f[i]),r=i<12?0:.155*(1-.9*((i-12)/32)**3);
     shadow.setMatrixAt(i,new T.Matrix4().makeScale(r,1,r).setPosition(p.x,ground(p.x,p.z)+.012,p.z));
   }
   shadow.instanceMatrix.needsUpdate=true;shadow.frustumCulled=false;
   const p=route(travel);p.y=ground(p.x,p.z);
   const focus=p.add(new T.Vector3(view===3?1:0,.8,combat?.1:-.54));
   camera.position.add(focus.clone().sub(controls.target));controls.target.copy(focus);controls.update();
   wolf.scene.visible=view===3&&!moving&&!combat;wm.setTime(t);
   target.visible=combat;zone.visible=combat&&attack<contact;
   target.position.set(mode===5?1.18:0,.825,1.91);
   const result=outcome(target.position.x,target.position.z);
   const show=combat&&attack>=contact&&attack<contact+.5;
   target.material.color.setHex(show&&result.feedback.stop?0xff7444:0x95c8e6);
   $('status').textContent=show?(result.hit?'Trúng':'Trượt'):(combat&&attack<contact?'Báo đòn':labels[mode]);
   renderer.render(scene,camera);
 }
 labels.forEach((text,i)=>{const b=document.createElement('button');b.textContent=text;b.onclick=()=>choose(i);$('modes').append(b)});
 $('view').onchange=()=>{view=$('view').selectedIndex;frame()};
 $('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Tiếp tục':'Tạm dừng'};
 window.onresize=frame;choose(0);
 let prev=performance.now(),acc=0;
 window.preview=(i,v,t)=>{paused=true;view=v;choose(i);time=t;render(t);return renderer.domElement.toDataURL('image/png')};
 window.samplePose=(i,v,t)=>{
   paused=true;
   if(mode!==i||view!==v){view=v;choose(i)}
   time=t;render(t);
 };
 renderer.setAnimationLoop(now=>{
   const step=1/parseInt($('fps').value);acc+=Math.min(.1,(now-prev)/1000);prev=now;
   if(acc>=step){if(!paused)time+=Math.floor(acc/step)*step;acc%=step;render(time)}
 });
}
start().catch(e=>document.body.innerText=e.stack);
