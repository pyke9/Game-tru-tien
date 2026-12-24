import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMount } from '../../../shared/data/mounts';
import { getPet } from '../../../shared/data/spiritPets';
import { createNameTag } from './nameTag';

// Bake colored parts together. Moving joints stay separate.
class Parts {
  private shapes: THREE.BufferGeometry[] = [];
  oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0,roll=0) {
    const g = new THREE.SphereGeometry(1,10,7);
    g.scale(w,h,d).rotateX(tilt).rotateZ(roll).translate(x,y,z);
    const c = new THREE.Color(color);
    const rgb = new Float32Array(g.attributes.position.count*3);
    for (let i=0;i<rgb.length;i+=3) c.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    this.shapes.push(g);
  }
  mesh() {
    const merged = mergeGeometries(this.shapes)!;
    this.shapes.forEach(g=>g.dispose());
    return new THREE.Mesh(merged,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.72}));
  }
}
const ink = 0x291c27, gold = 0xf3c467, ivory = 0xffeed0;
class Companion {
  root = new THREE.Group();
  constructor(readonly id:string) {}
  dispose() {
    this.root.removeFromParent();
    this.root.traverse(o=>{
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); }
      if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
    });
  }
}

export class MountView extends Companion {
  private legs: THREE.Mesh[] = [];
  private phase = 0;
  constructor(id:string) {
    super(id);
    const def = getMount(id)!;
    const c = def.color, b = new Parts();
    b.oval(c,0,1.03,0,0.35,0.39,0.89);
    b.oval(c,0,1.42,0.65,0.23,0.59,0.28,0.46);
    b.oval(ink,0,1.52,0.47,0.18,0.56,0.16,0.44);
    b.oval(c,0,1.91,0.94,0.23,0.24,0.39,0.28);
    b.oval(ink,0,1.79,1.23,0.18,0.15,0.18);
    b.oval(ink,0,0.8,-0.96,0.13,0.54,0.16,0.46);
    b.oval(gold,0,1.29,-0.05,0.37,0.15,0.44);
    b.oval(0x672835,0,1.34,-0.05,0.36,0.13,0.42);
    for (const s of [-1,1]) {
      b.oval(c,s*0.14,2.14,0.81,0.07,0.18,0.07,-0.3,-s*0.33);
      b.oval(ink,s*0.207,1.98,1.01,0.035,0.05,0.05);
      b.oval(gold,s*0.224,1.95,0.93,0.022,0.22,0.035,0.25);
      if (def.model !== 'horse') {
        b.oval(gold,s*0.23,2.34,0.91,0.045,0.33,0.05,-0.45,-s*0.35);
        if (def.model==='deer') b.oval(ivory,s*0.32,2.42,1,0.035,0.16,0.04,0.6,-s*0.42);
        else for (let i=0;i<5;i++) b.oval(gold,s*0.3,1.08,0.55-i*0.28,0.055,0.09,0.13,0.5);
      }
      for (const z of [-0.55,0.55]) {
        const leg = new Parts();
        leg.oval(c,0,-0.19,0,0.142,0.32,0.16);
        leg.oval(c,0,-0.6,0,0.082,0.31,0.09);
        leg.oval(gold,0,-0.76,0,0.096,0.053,0.105);
        leg.oval(ink,0,-0.89,0.025,0.097,0.08,0.13);
        const mesh = leg.mesh();
        mesh.position.set(s*0.2,0.97,z);
        this.legs.push(mesh);
        this.root.add(mesh);
      }
    }
    this.root.add(b.mesh());
  }
  update(dt:number,speed:number) {
    this.phase += dt*speed*1.6;
    const swing = Math.min(1,speed/4)*Math.sin(this.phase)*0.55;
    this.legs.forEach((leg,i)=>leg.rotation.x = i===0 || i===3 ? swing : -swing);
    return Math.abs(swing)*0.09;
  }
}

export class PetView extends Companion {
  constructor(id:string,owner:string) {
    super(id);
    const def = getPet(id)!;
    const c = def.color, b = new Parts();
    b.oval(c,0,0,0,0.235,0.24,0.3);
    b.oval(ivory,0,-0.04,0.16,0.19,0.21,0.16);
    b.oval(c,0,0.23,0.13,0.26,0.22,0.235);
    b.oval(def.model==='bird'?gold:ink,0,0.19,0.36,0.044,0.037,0.055);
    b.oval(gold,0,0.02,0.3,0.05,0.06,0.05);
    for (const s of [-1,1]) {
      b.oval(ink,s*0.123,0.26,0.333,0.035,0.052,0.032);
      b.oval(ivory,s*0.12,0.28,0.36,0.012,0.014,0.01);
      if (def.model==='bird') b.oval(c,s*0.29,0.08,-0.04,0.22,0.07,0.14,0,s*0.46);
      else b.oval(c,s*0.15,0.48,0.09,0.068,def.model==='rabbit'?0.235:0.13,0.064,-0.3,-s*0.3);
      b.oval(ivory,s*0.11,-0.19,0.12,0.075,0.07,0.12);
    }
    b.oval(ivory,0,0.05,-0.31,0.11,def.model==='fox'?0.27:0.11,0.12,-0.52);
    const tag = createNameTag(def.name,'Linh thú · '+owner,'#ffdc89');
    tag.scale.multiplyScalar(0.7);
    tag.position.y = 1.05;
    this.root.add(b.mesh(),tag);
  }
  update(time:number) {
    this.root.position.set(1.03,0.74+Math.sin(time*3)*0.09,-0.88);
    this.root.rotation.z = Math.sin(time*2)*0.06;
  }
}
