import * as T from 'three';
import {Document,NodeIO} from '@gltf-transform/core';
import {mkdirSync} from 'node:fs';
import {joint,pose,base,last,local,radius,duration,contact} from '../snakeMotion.ts';
const out='reference/reports/loi-xa';
mkdirSync(out,{recursive:true});
const doc=new Document(),buf=doc.createBuffer(),scene=doc.createScene('Loi Xa');
const attr=(type,data)=>doc.createAccessor().setType(type).setArray(data).setBuffer(buf);
const rest=pose('Idle',0),skin=doc.createSkin(),bones=[];
const xyz=[],col=[],ids=[],wt=[],idx=[];
const ink=0x122139, jade=0x117278, gold=0xeab45c,ice=0x8effee;
for(let i=0;i<=last;i++){
  const m=local(rest,i),q=new T.Quaternion().setFromRotationMatrix(m);
  const bone=doc.createNode(joint(i)).setTranslation(new T.Vector3().setFromMatrixPosition(m).toArray()).setRotation(q.toArray());
  (bones[i-1]??scene).addChild(bone);bones.push(bone);skin.addJoint(bone);
}
skin.setSkeleton(bones[0]).setInverseBindMatrices(attr('MAT4',new Float32Array(rest.flatMap(m=>m.clone().invert().toArray()))));
function point(i,x,y,z,c){
  xyz.push(...new T.Vector3(x,y,z).applyMatrix4(rest[i]).toArray());
  col.push(...new T.Color(c).toArray());
  ids.push(i,0,0,0);wt.push(1,0,0,0);
  return xyz.length/3-1;
}
function gem(i,p,scale,c,rot=0){
  const g=new T.SphereGeometry(1,12,8).scale(...scale).rotateZ(rot).translate(...p);
  const v=g.attributes.position, k=xyz.length/3;
  for(let j=0;j<v.count;j++)point(i,v.getX(j),v.getY(j),v.getZ(j),c);
  for(const x of g.index.array)idx.push(x+k);
}
const n=32;
for(let i=1;i<=last;i++){
  const hood=i<base?Math.exp(-(((i-4)/2.55)**2)):0;
  const w=radius(i)+.342*hood, h=radius(i)*(i<base?.82:1);
  for(let j=0;j<n;j++){
    const a=j*2*Math.PI/n,x=Math.cos(a),y=Math.sin(a);
    const band=Math.abs(x), belly=y<-.54;
    const c=belly?(i%2?0xdaa76b:0xf1cd89):hood>.18&&band>.88?gold:
      hood>.3&&band>.56?ink: i%4===0?0x153754:band>.72?jade:0x224668;
    const k=point(i,x*w,y*h,0,c);
    if(i>1){const b=k+(j===n-1?1-n:1);idx.push(k-n,k,b,b,b-n,k-n)}
  }
  if(i>=base&&i<last-1){
    const r=radius(i);
    gem(i,[0,r*.94,0],[r*.45,r*.13,.069],i%4===0?gold:jade);
    for(const s of [-1,1])gem(i,[s*r*.78,r*.59,0],[r*.23,r*.12,.055],i%4===0?ice:0x23577a,-s*.92);
  }
}
for(let j=1;j<n-1;j++)idx.push(n*(last-1),n*(last-1)+j+1,n*(last-1)+j);
gem(0,[0,0,-.025],[.219,.139,.205],ink);
gem(0,[0,.016,.083],[.173,.099,.137],jade);
gem(0,[0,-.09,.074],[.144,.037,.125],gold);
gem(0,[0,-.057,.09],[.152,.018,.124],0x34182f);
gem(0,[0,.137,.023],[.035,.016,.076],ice);
for(const s of [-1,1]){
  gem(0,[s*.15,.044,.111],[.048,.048,.048],gold);
  gem(0,[s*.167,.047,.142],[.011,.036,.014],ink);
  gem(0,[s*.176,.062,.15],[.007,.007,.008],0xffffff);
  gem(0,[s*.143,.088,.056],[.085,.019,.104],0x29a39b,-s*.25);
  gem(0,[s*.097,-.08,.192],[.011,.062,.012],0xfff7dc,s*.12);
  gem(0,[s*.102,.116,-.096],[.037,.139,.043],gold,-s*.50);
  gem(0,[s*.107,.131,-.097],[.028,.145,.034],0x45dccc,-s*.50);
  for(const face of [-1,1]){
    gem(4,[s*.284,face*.062,0],[.09,.032,.098],gold);
    gem(4,[s*.284,face*.074,0],[.072,.025,.082],ink);
    gem(4,[s*.284,face*.091,0],[.026,.012,.058],ice);
  }
}
const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(xyz,3)).setIndex(idx);
geo.computeVertexNormals();
const prim=doc.createPrimitive().setIndices(attr('SCALAR',new Uint16Array(idx)))
  .setMaterial(doc.createMaterial('Storm jade').setDoubleSided(true).setMetallicFactor(.14).setRoughnessFactor(.48));
for(const [key,size,data] of [['POSITION',3,xyz],['NORMAL',3,geo.attributes.normal.array],['COLOR_0',3,col],['JOINTS_0',4,ids],['WEIGHTS_0',4,wt]])
  prim.setAttribute(key,attr('VEC'+size,key==='JOINTS_0'?new Uint16Array(data):new Float32Array(data)));
scene.addChild(doc.createNode('LoiXa').setMesh(doc.createMesh().addPrimitive(prim)).setSkin(skin));
for(const [name,length,speed] of [['Idle',2,0],['Walk',1.5,1],['Run',.75,1],['Attack',duration,0],['Hit',.4,0],['Death',.8,0]]){
  const animation=doc.createAnimation(name);
  const times=Array.from({length:Math.ceil(length*30)+1},(_,i)=>Math.min(i/30,length));
  if(name==='Attack')times.push(contact,.15);
  times.sort((a,b)=>a-b);
  const input=attr('SCALAR',new Float32Array(times));
  const frames=times.map(t=>{
    const d=speed*t/length*Math.PI*2/3.45;
    const f=pose(name,t,d);
    for(const m of f)m.elements[14]-=d;
    return f;
  });
  for(let i=0;i<=last;i++){
    const tr=[],rot=[];
    for(const f of frames){
      const m=local(f,i);
      tr.push(...new T.Vector3().setFromMatrixPosition(m).toArray());
      rot.push(...new T.Quaternion().setFromRotationMatrix(m).toArray());
    }
    for(const [path,data,type] of [['translation',tr,'VEC3'],['rotation',rot,'VEC4']]){
      const sampler=doc.createAnimationSampler().setInput(input).setOutput(attr(type,new Float32Array(data)));
      animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones[i]).setTargetPath(path).setSampler(sampler));
    }
  }
}
await new NodeIO().write(out+'/loi_xa.glb',doc);
console.log(xyz.length/3,idx.length/3);
