import * as T from 'three';
import { assetUrl } from '../assetCatalog';

type CultivatorStyle = 'ice' | 'hero' | 'elder' | 'alchemist' | 'demon';
const village = ['smith','granny','guard'] as const;
export type Style = CultivatorStyle | typeof village[number];
const colors = { ice: 0x85d5ff, hero: 0x61efb4, elder: 0xffcf68, alchemist: 0xff8425, demon: 0xfe2444 };

// Open outer robe. The two leading edges and hem use the same deformation as the skirt.
export function mantle(style: Style, length: number) {
  const geo = new T.PlaneGeometry(1, 1, 48, 14);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  const indices: number[][] = [[], []];
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    const gap = .065 + v * .42;
    const a = gap + u * (2 * Math.PI - 2 * gap);
    const fold = Math.sin(a * 10 + v * 1.5);
    const edge = style === 'demon' ? .13 * Math.abs(Math.sin(13*a)) : .035 * fold;
    const drop = v * (.88 - .125 * Math.cos(a) - edge);
    const flare = style === 'smith' ? .155 : style === 'guard' ? .19 : .30;
    const radius = .177 + flare * (Math.pow(v,1.18) + .115 * fold * v);
    uv.setX(i,u*6);
    p.setXYZ(i, radius*Math.sin(a), -length*drop, radius*.86*Math.cos(a) - .025*v);
    if (i % 49 < 48 && i < 14*49) {
      const trim = i%49 === 0 || i%49 === 47;
      indices[+trim].push(i,i+49,i+1,i+1,i+49,i+50);
    }
  }
  geo.setIndex(indices.flat());
  geo.clearGroups();
  geo.addGroup(0,indices[0].length,0);
  geo.addGroup(indices[0].length,indices[1].length,1);
  geo.computeVertexNormals();
  return geo;
}

export function adorn(style: CultivatorStyle, body: T.Group, head: T.Group, hand: T.Group, hips: T.Group) {
  const metal = (color: number) => new T.MeshStandardMaterial({ color, metalness:.46, roughness:.32 });
  const gold = metal(style === 'ice' ? 0xddeaff : 0xe6b55e);
  const gem = new T.MeshStandardMaterial({color:colors[style], emissive:colors[style], emissiveIntensity:.38});
  function part(parent:T.Object3D, geo:T.BufferGeometry, mat:T.Material, x=0,y=0,z=0) {
    const mesh = new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  const ring = (r:number,w:number) => new T.TorusGeometry(r,w,6,24);
  const ball = (r:number) => new T.SphereGeometry(r,16,10);
  const prop = new T.Group();
  prop.name = style;
  body.add(prop);
  if (style === 'elder') {
    hand.add(prop);
    prop.rotation.z = -.63;
    prop.rotation.x = .54;
    part(prop,new T.CylinderGeometry(.012,.009,.54,10),metal(0x62331e),0,.1);
    part(prop,ball(.033),gold,0,.37);
    const silk = new T.MeshStandardMaterial({color:0xfff4de,roughness:.65});
    for(let i=-3;i<=3;i++) {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(0,.38,0),new T.Vector3(.095,.41+i*.008,i*.009),
        new T.Vector3(.19+i*.01,.25,i*.011),new T.Vector3(.25+i*.008,.04,i*.008),
        new T.Vector3(.36+i*.004,-.03+i*.014,0)]);
      part(prop,new T.TubeGeometry(curve,16,.012,5,false),silk);
    }
  } else if (style === 'alchemist') {
    prop.position.set(.52,1.32,.16);
    const bronze = metal(0x945028);
    part(prop,ball(.127),bronze).scale.y=.74;
    for(const y of [-.044,.052,.08]) part(prop,ring(.119-Math.abs(y)*.32,.008),gold,0,y).rotation.x=Math.PI/2;
    part(prop,ball(.087),gold,0,.088).scale.y=.32;
    part(prop,ball(.022),gem,0,.13);
    for(const s of [-1,1]) {
      part(prop,ring(.038,.009),gold,s*.13,.05);
      const pouch = part(hips,ball(.065),bronze,s*.16,-.075,.13);
      pouch.scale.set(.8,1.27,.8);
      part(hips,ring(.035,.007),gold,s*.16,-.021,.13).rotation.x=Math.PI/2;
    }
    for(let i=0;i<3;i++) part(prop,new T.CylinderGeometry(.019,.01,.07,8),bronze,.074*Math.sin(i*2.094),-.093,.074*Math.cos(i*2.094));
  } else if(style === 'demon') {
    hand.add(prop);
    prop.rotation.z=-.64;
    prop.rotation.x=.35;
    const paper=new T.MeshStandardMaterial({color:0xb10b22,side:T.DoubleSide});
    part(prop,new T.RingGeometry(.09,.33,32,1,.36,Math.PI-.72),paper);
    for(let i=0;i<=12;i++){
      const a=(i/12-.5)*(Math.PI-.72);
      part(prop,new T.BoxGeometry(.005,.34,.008),gold,-.17*Math.sin(a),.17*Math.cos(a),.004).rotation.z=a;
    }
    part(prop,ball(.019),gem);
  } else {
    head.add(prop);
    prop.position.y=.105;
    part(prop,new T.CylinderGeometry(.005,.008,.32,8),gold,0,.147,-.065).rotation.z=1.32;
    part(prop,ball(.021),gem,-.15,.185,-.065);
    part(prop,ring(.029,.004),gold,-.15,.185,-.065);
    if(style==='ice') {
      part(prop,new T.CylinderGeometry(.002,.002,.13,6),gold,-.158,.11,-.065);
      part(prop,new T.OctahedronGeometry(.014),gem,-.158,.04,-.065).scale.y=1.8;
    }
  }
  const aura = new T.Group();
  body.add(aura);
  const light = new T.MeshBasicMaterial({color:colors[style],transparent:true,opacity:.38,depthWrite:false,blending:T.AdditiveBlending});
  for(let j=0;j<2;j++){
    const path = Array.from({length:30},(_,i)=>{
      const v=i/29, a=v*3.5+j*Math.PI;
      return new T.Vector3(.49*Math.cos(a),.18+v*.86+.09*Math.sin(a*3),.39*Math.sin(a));
    });
    const tube=new T.TubeGeometry(new T.CatmullRomCurve3(path),32,.004,4,false);
    part(aura,tube,light);
    for(const i of [3,12,25]) part(aura,new T.OctahedronGeometry(.009),light,...path[i].toArray()).scale.y=2;
  }
  return (time:number, full:boolean, drawn:boolean) => {
    aura.visible=full;
    aura.rotation.y=time*.58;
    if(style==='alchemist') prop.position.y=1.32+.036*Math.sin(time*2);
    if(style==='demon') prop.visible=!drawn;
  };
}
import { textureCache } from './characterTextures';
import type { AssetLease } from './assetCache';

const atlases = new Map<string, HTMLImageElement>();
export function brocade(style: Style, fallback: number, lease: AssetLease) {
  return lease.acquire(textureCache, 'brocade-'+style, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#' + fallback.toString(16).padStart(6,'0');
    ctx.fillRect(0,0,256,1024);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = T.MirroredRepeatWrapping;
    texture.anisotropy = 4;
    const panels: readonly string[] = style in colors ? Object.keys(colors) : village;
    const url = style in colors ? '/brocade.png' : '/npc-brocade.png';
    const image = atlases.get(url) ?? new Image();
    if (!atlases.has(url)) {
      atlases.set(url,image);
      image.src = assetUrl(url);
    }
    const paint = () => {
      const width = image.naturalWidth / panels.length;
      const i = panels.indexOf(style);
      ctx.drawImage(image,i*width+3,0,width-6,image.naturalHeight,0,0,256,1024);
      texture.needsUpdate = true;
    };
    if (image.naturalWidth) paint();
    else image.addEventListener('load', paint, {once:true});
    return texture;
  });
}

// Curved overlapping lapels, with a narrow piping on each edge.
export function lapel(side: number, width: number, offset: number) {
  const g = new T.PlaneGeometry(1,1,6,26);
  const {position:p,uv} = g.attributes;
  for(let i=0;i<p.count;i++){
    const t=1-uv.getY(i), u=uv.getX(i)-.5;
    const y=.572-.49*t;
    const x=side*(.081-.215*t+.023*Math.sin(t*Math.PI)+u*width);
    const r=.161+.041*Math.sin(Math.PI*t)-.08*Math.pow(1-t,12);
    const z=.75*Math.sqrt(Math.max(.001,r*r-x*x))+.012+offset+.004*Math.cos(u*Math.PI);
    p.setXYZ(i,x,y,z);
  }
  g.computeVertexNormals();
  return g;
}
