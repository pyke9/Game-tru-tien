import * as T from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const motions=['Idle','Walk','Run','Combat','SwordAttack','Cast','Meditation','Fly','Jump','Hit','Death'];
const transient=['SwordAttack','Hit','Jump','Death'];

// Only embedded buffers and images are allowed in files opened from disk.
export function checkContainer(bytes:ArrayBuffer) {
  const view=new DataView(bytes);
  const read=(i:number)=>view.getUint32(i,true);
  if(bytes.byteLength<20 || read(0)!==0x46546c67 || read(4)!==2 || read(8)!==bytes.byteLength ||
      read(16)!==0x4e4f534a || read(12)>bytes.byteLength-20) throw Error('Cần GLB 2.0 nguyên vẹn');
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,read(12))));
  for(const item of [...json.images??[],...json.buffers??[]]){
    if(item.uri!==undefined && !/^data:/i.test(item.uri)) throw Error('Hãy đóng gói texture và buffer vào GLB');
  }
  if(!json.meshes?.length) throw Error('Tệp không có mesh');
}

export function releaseRig(root:T.Object3D) {
  const resources=new Set<{dispose():void}>();
  const images=new Set<ImageBitmap>();
  root.traverse(o=>{
    if(o instanceof T.SkinnedMesh && o.skeleton) resources.add(o.skeleton);
    if(!(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points)) return;
    resources.add(o.geometry);
    for(const m of [o.material].flat()){
      resources.add(m);
      for(const t of Object.values(m)) if(t instanceof T.Texture){
        resources.add(t);
        if(typeof ImageBitmap!=='undefined' && t.image instanceof ImageBitmap) images.add(t.image);
      }
    }
  });
  root.removeFromParent();
  resources.forEach(r=>r.dispose());
  images.forEach(i=>i.close());
}

export class HeroRig {
  readonly root=new T.Group();
  readonly mixer:T.AnimationMixer;
  readonly clips=new Map<string,T.AnimationClip>();
  readonly slots=new Map<string,T.Object3D[]>();
  readonly morphs=new Map<string,Array<(v:number)=>void>>();
  readonly warnings:string[]=[];
  readonly height:number;
  readonly head?:T.Object3D;
  readonly stats:string;
  private current?:T.AnimationAction;

  constructor(gltf:Pick<GLTF,'scene'|'animations'>){
    const {scene,animations}=gltf;
    this.root.add(scene);
    this.mixer=new T.AnimationMixer(scene);
    const bones=new Set<T.Bone>(), materials=new Set<T.Material>();
    let skin=false,hair=false,cloth=false;
    scene.traverse(o=>{
      const slot=/^(Outfit|Weapon)__(.+)$/.exec(o.name);
      if(slot){
        const list=this.slots.get(slot[1])??[];
        o.visible=!list.length;
        list.push(o);
        this.slots.set(slot[1],list);
      }
      if(!(o instanceof T.Mesh))return;
      o.castShadow=o.receiveShadow=true;
      if(o instanceof T.SkinnedMesh) o.skeleton.bones.forEach(b=>bones.add(b));
      const weights=o.morphTargetInfluences;
      if(weights) for(const [name,index] of Object.entries(o.morphTargetDictionary??{})){
        const controls=this.morphs.get(name)??[];
        controls.push(v=>{weights[index]=v});
        this.morphs.set(name,controls);
      }
      for(const m of [o.material].flat()){
        if(materials.has(m))continue;
        materials.add(m);
        if(!(m instanceof T.MeshStandardMaterial)){
          this.warnings.push('Vật liệu không PBR · '+m.name);
          continue;
        }
        if(/^Skin/i.test(m.name)){
          skin=true;
          if(!m.map || !m.normalMap || !m.roughnessMap || !m.aoMap)
            this.warnings.push('Thiếu bản đồ bề mặt · '+m.name);
          if(m.map && (m.map.image as {width:number}|null)?.width!<2048) this.warnings.push('Texture da dưới 2K · '+m.name);
        }
        if(/^Hair/i.test(m.name)) hair=true;
        if(/^(Silk|Cloth)/i.test(m.name)) cloth=true;
      }
    });
    this.head=scene.getObjectByName('FaceFocus')??scene.getObjectByName('Head')??[...bones].find(b=>/head$/i.test(b.name));
    if(!this.head)this.warnings.push('Thiếu mốc FaceFocus hoặc xương Head');
    if(!bones.size)this.warnings.push('Thiếu skeleton');
    if(!skin||!hair||!cloth)this.warnings.push('Kiểm tra nhóm vật liệu Skin, Hair, Silk');
    for(const clip of animations){
      if(clip.duration>0 && clip.tracks.length)this.clips.set(clip.name,clip);
    }
    const missing=motions.filter(name=>!this.clips.has(name));
    if(missing.length)this.warnings.push('Thiếu clip · '+missing.join(', '));
    const bounds=new T.Box3();
    scene.updateMatrixWorld(true);
    scene.traverseVisible(o=>{
      if(o instanceof T.Mesh && !o.name.startsWith('Weapon__')){
        const box=new T.Box3();
        if(o instanceof T.SkinnedMesh){o.computeBoundingBox();box.copy(o.boundingBox!);}
        else {o.geometry.computeBoundingBox();box.copy(o.geometry.boundingBox!);}
        bounds.union(box.applyMatrix4(o.matrixWorld));
      }
    });
    this.height=bounds.max.y-bounds.min.y;
    if(!Number.isFinite(this.height)||this.height<=0) throw Error('Kích thước model không hợp lệ');
    if(this.height<1.5||this.height>2.3)this.warnings.push('Kiểm tra đơn vị mét và tư thế gốc');
    const center=bounds.getCenter(new T.Vector3());
    this.root.position.set(-center.x,-bounds.min.y,-center.z);
    this.stats=this.height.toFixed(2)+' m · '+bones.size+' xương · '+materials.size+' vật liệu';
    this.play(this.clips.has('Idle')?'Idle':[...this.clips.keys()][0]);
  }

  play(name:string){
    const clip=this.clips.get(name);
    if(!clip)return;
    const next=this.mixer.clipAction(clip);
    if(this.current && this.current!==next)this.current.fadeOut(.22);
    next.reset().setLoop(transient.includes(name)?T.LoopOnce:T.LoopRepeat,Infinity);
    next.clampWhenFinished=true;
    if(this.current && this.current!==next)next.fadeIn(.22);
    next.play();
    this.current=next;
  }

  dispose(){
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
    releaseRig(this.root);
  }
}