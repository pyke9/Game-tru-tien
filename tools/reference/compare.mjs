import {readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
import {join} from 'node:path';
const root='reference/reports';
const {run,results}=JSON.parse(readFileSync(join(root,'model-cost.json')));
const models=[];
for(const [index,dir] of [root+'/'+run+'/client/public/models',root+'/'+run+'/packed','client/public/models'].entries()){
  for(const row of results[index].rows.slice(0,3)){
    const encode=f=>readFileSync(join(dir,f)).toString('base64');
    models.push({id:row.id,model:encode(row.id+'.glb'),images:Object.fromEntries(row.extras.map(f=>[f,'data:image/'+f.split('.').pop()+';base64,'+encode(f)]))});
  }
}
const bundle=await build({write:false,bundle:true,minify:true,stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
async function compare(){
 const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(280,220);
 const cameras=[];
 for(const [i,item] of models.entries()){
   const manager=new T.LoadingManager();
   manager.setURLModifier(s=>item.images[s]??s);
   manager.onError=()=>document.title='Image error';
   const {scene:model}=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(atob(item.model),c=>c.charCodeAt(0)).buffer,'');
   model.traverse(n=>{if(/LOD[12]/.test(n.name))n.visible=false});
   const scene=new T.Scene(),light=new T.DirectionalLight(0xffffff,2);
   light.position.set(3,4,5);
   scene.background=new T.Color(0x35414b);
   scene.add(model,light,new T.HemisphereLight(0xffffff,0xeeeaff,1.8));
   const k=i%3;
   if(!cameras[k]){
     const camera=new T.PerspectiveCamera(35,280/220,.001,200);
     const box=new T.Box3().setFromObject(model,true),center=box.getCenter(new T.Vector3());
     camera.position.copy(center).addScaledVector(new T.Vector3(k===2?1:.3,.2,1).normalize(),box.getSize(new T.Vector3()).length()*1.68);
     camera.lookAt(center);cameras[k]=camera;
   }
   renderer.render(scene,cameras[k]);
   const img=new Image();img.src=renderer.domElement.toDataURL();img.alt=item.id;
   document.querySelectorAll('section')[Math.floor(i/3)].append(img);
 }
}
compare().catch(e=>document.body.textContent=e.message);
`}});
writeFileSync(root+'/compare.html','<!doctype html><meta charset=utf-8><style>body{background:#17242a;color:white;font:15px system-ui}section{display:flex;gap:6px;margin:4px 0}</style><body>17bddf1<section></section>Nén thử<section></section>Hiện tại<section></section><script>const models='+JSON.stringify(models)+';'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>');
