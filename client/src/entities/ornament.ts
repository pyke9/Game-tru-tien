import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetLease, RefCache } from './assetCache';

type Point = [number,number,number];
const shapes = new RefCache<string,THREE.BufferGeometry>();
const maps = new RefCache<string,THREE.DataTexture>();

// Bake the decoration into one vertex-coloured mesh per moving joint.
export class Inlay {
  private parts: THREE.BufferGeometry[] = [];

  private add(g:THREE.BufferGeometry, color:number) {
    const rgb = new THREE.Color(color);
    const data = new Float32Array(g.attributes.position.count*3);
    for (let i=0;i<data.length;i+=3) rgb.toArray(data,i);
    g.setAttribute('color',new THREE.BufferAttribute(data,3));
    this.parts.push(g);
  }

  gem(at:Point,size:Point,color:number,roll=0,tilt=0) {
    // A faceted spindle has a distinct ridge at its widest cross section.
    const g = new THREE.LatheGeometry([new THREE.Vector2(0,-1),new THREE.Vector2(1,0),
      new THREE.Vector2(0,1)],6);
    this.add(g.scale(...size).rotateX(tilt).rotateZ(roll).translate(...at),color);
  }

  ring(at:Point,r:number,width:number,color:number,flat=false) {
    this.add(new THREE.TorusGeometry(r,width,5,48).rotateX(flat?Math.PI/2:0).translate(...at),color);
  }

  line(points:Point[],width:number,color:number,tip=1) {
    const path = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const n = points.length*3;
    const g = new THREE.TubeGeometry(path,n,width,5,false);
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let j=0;j<=n && tip!==1;j++) {
      const center = path.getPointAt(j/n);
      for (let k=0;k<=5;k++) {
        const i=j*6+k;
        v.fromBufferAttribute(pos,i).lerp(center,(1-tip)*j/n);
        pos.setXYZ(i,v.x,v.y,v.z);
      }
    }
    this.add(g,color);
  }

  static mesh(lease:AssetLease,key:string,material:THREE.Material,draw:(b:Inlay)=>void) {
    const geo = lease.acquire(shapes,key,()=>{
      const b = new Inlay();
      draw(b);
      const merged = mergeGeometries(b.parts)!;
      for (const g of b.parts) g.dispose();
      return merged;
    });
    return new THREE.Mesh(geo,material);
  }
}

export type Surface = 'silk'|'hide'|'fur'|'stone'|'grain'|'scale'|'hair';
const tau = Math.PI*2;
function height(kind:Surface,u:number,v:number) {
  const x=u*tau, y=v*tau;
  switch (kind) {
    case 'silk': return 0.54*Math.sin(x*9+Math.sin(y*2))+0.16*Math.cos(x*18-y)+0.08*Math.sin(x*48)*Math.cos(y*48);
    case 'hair': return 0.4*Math.sin(x*34+Math.sin(y*3)*2)+0.25*Math.sin(x*53+y);
    case 'grain': return Math.sin(x*12+Math.sin(y*3)+0.5*Math.cos(x*5+y));
    case 'hide': return 0.4*Math.cos(x*23+Math.sin(y*17)*2)*Math.sin(y*24+Math.sin(x*13));
    case 'stone': return Math.abs(Math.sin(x*6+Math.cos(3*y))+Math.sin(y*7+x))+0.18*Math.sin(x*29)*Math.cos(y*33);
    case 'fur': return Math.cos(32*x+Math.sin(5*y)*3)*Math.pow(0.5+0.5*Math.sin(9*y+x*4),2);
    case 'scale': return Math.sin(12*y+Math.cos(10*x)*1.6)+0.2*Math.cos(20*x);
  }
}

// Linear tangent normals and packed occlusion/roughness, shared across skins.
export function relief(lease:AssetLease,kind:Surface,strength:number) {
  const size=128;
  function texture(normal:boolean) {
    return lease.acquire(maps,kind+(normal?'-n':'-ar'),()=>{
      const texels = new Uint8ClampedArray(size*size*4);
      const dir = new THREE.Vector3();
      for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
        const u=x/size,v=y/size,s=1/size,i=(y*size+x)*4;
        if (normal) {
          dir.set(height(kind,u-s,v)-height(kind,u+s,v),height(kind,u,v-s)-height(kind,u,v+s),1).normalize();
          texels[i]=128+127*dir.x;
          texels[i+1]=128+127*dir.y;
          texels[i+2]=128+127*dir.z;
        } else {
          const h=height(kind,u,v);
          texels[i]=234+31*h;
          texels[i+1]=230-23*h;
        }
        texels[i+3]=255;
      }
      const t = new THREE.DataTexture(new Uint8Array(texels.buffer),size,size);
      t.wrapS=t.wrapT=THREE.RepeatWrapping;
      t.generateMipmaps=true;
      t.minFilter=THREE.LinearMipmapLinearFilter;
      t.magFilter=THREE.LinearFilter;
      t.needsUpdate=true;
      return t;
    });
  }
  const packed=texture(false);
  return {normalMap:texture(true),normalScale:new THREE.Vector2(strength,strength),
    aoMap:packed,aoMapIntensity:0.75,roughnessMap:packed};
}
