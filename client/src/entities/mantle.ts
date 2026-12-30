import * as T from 'three';
import type { HumanModelId } from './humanModels';

const styles: Record<string, [number,number,number]> = {
  lang_tieu: [0x254267,0xf3cb77,0x45dbce],
  huyen_nham: [0x443934,0xe6ad67,0xff9955],
  bich_thuy: [0x286470,0xf8df96,0x8cffe2],
  thien_co: [0x344664,0xfad785,0xb2dfff],
  u_minh: [0x39294e,0xc3b2e2,0xe58cff],
  huyet_anh: [0x652433,0xe6af64,0xff6153],
  van_hac: [0xddd6be,0xa77b37,0x238a84],
  thanh_y: [0x8e4241,0xf1c78e,0x79edbc],
  ly_tuan_son: [0x304643,0xc49757,0xe8af67],
  to_lam: [0x344678,0xf4c978,0x81d3ff],
  ngoc_thao: [0x396658,0xefd592,0xe1f597],
};
const cache = new Map<string,T.BufferGeometry>();

// Từng dải dùng chung một vật liệu. Vòng đầu ôm gáy, hai đầu rủ xuống trước ngực.
function weave(style: string, female: boolean) {
  const [cloth,trim,jade] = styles[style].map(c=>new T.Color(c));
  const cape = ['u_minh','huyet_anh'].includes(style) || (style==='thien_co' && !female);
  const guard = cape || ['huyen_nham','ly_tuan_son'].includes(style);
  const pale = trim.clone().lerp(new T.Color(0xffffff),.45);
  const dark = cloth.clone().multiplyScalar(.42);
  const coords:number[]=[], colors:number[]=[], indices:number[]=[];
  function row(points:T.Vector3[], color:T.Color, connect:boolean) {
    const n=points.length;
    points.forEach((p,i)=>{
      const k=coords.length/3;
      coords.push(p.x,p.y,p.z);
      colors.push(color.r,color.g,color.b);
      if(connect && i) indices.push(k-n-1,k-n,k,k-n-1,k,k-1);
    });
  }
  const width = female ? .185 : .214;
  const depth = female ? .181 : .163;
  const floral = ['thanh_y','ngoc_thao','bich_thuy'].includes(style);
  const front = female ? .032 : .049;
  const at=(a:number,t:number,lift=0)=>{
    const c=Math.cos(a), s=Math.sin(a), f=Math.max(0,c);
    const edge = .022*Math.abs(s)**4;
    const radius = .087+(width-.087)*t;
    return new T.Vector3(s*radius, .215 - .023*t - (.215-front)*f**4*(.47+.53*t)
      - .074*Math.max(0,-c)**2*t + edge*Math.sin(Math.PI*t)+lift,
      c*(.083+(depth-.083)*t + lift + (female ? .023 : .008)*Math.sin(Math.PI*t)*f*f)-.012);
  };
  const arc=(t:number,lift=0)=>Array.from({length:81},(_,i)=>at(i*Math.PI/40,t,lift));
  const bands:[number,T.Color][]=[[0,dark],[.035,pale],[.075,trim],[.09,dark],[.14,cloth],
    [.38,cloth],[.58,cloth],[.76,cloth],[.78,trim],[.80,trim],[.82,dark],[.9,dark],[.92,pale],[.98,trim],[1,dark]];
  if(!cape) for(const [t,color] of bands) row(arc(t),color,t>0);
  for(const side of [-1,1]){
    // Hình thoi dọc nẹp, xen kẽ ngọc với chỉ vàng.
    if(!cape) for(let i=1;i<=9;i++){
      const a=side*i*.145, r=i%3===0?.052:.032;
      if(floral) {
        if(i%2===0) continue;
        for(let petal=0;petal<5;petal++){
          const point=(angle:number,k:number)=>at(a+.060*k*Math.cos(angle),.47+.21*k*Math.sin(angle),.004);
          const angle=petal*Math.PI*2/5;
          row([point(angle,0),point(angle-.45,.55)],jade,false);
          row([point(angle+.45,.55),point(angle,1)],pale,true);
        }
        continue;
      }
      if(style==='van_hac') {
        row([at(a-.08,.24,.003),at(a,.38,.003)],trim,false);
        row([at(a-.03,.48,.003),at(a+.04,.70,.003)],pale,true);
        continue;
      }
      row([at(a-r,.48,.003),at(a,.31,.003)],trim,false);
      row([at(a,.65,.003),at(a+r,.48,.003)],i%3===0?jade:pale,true);
    }
    if(guard) for(let j=0;j<3;j++){
      const x=side*(width-(cape ? .102 : .095)+j*.035),y=(cape ? .246 : .214)-j*.016;
      for(const t of [0,.12,.68,.88,1]){
        row(Array.from({length:15},(_,k)=>{
          const a=(k-7)*.19;
          return new T.Vector3(x+side*t*(.038+.018*Math.cos(a)),y-.105*(1-Math.cos(a))+.011*Math.sin(t*3),(cape ? .157 : .135)*Math.sin(a)-.01);
        }),t===.88?trim:t===1?dark:t===.12 && cape?jade:cloth,t>0);
      }
    }
  }
  // Khóa ngọc có vành kim loại, mặt cắt nổi.
  if(!cape && style!=='van_hac' && style!=='huyen_nham') for(const [r,z,col] of [[1,0,dark],[.89,.006,trim],[.73,.009,pale],[.61,.01,dark],[.53,.013,jade],[0,.023,pale]] as const){
    row(Array.from({length:9},(_,i)=>new T.Vector3(.029*r*Math.sin(i*Math.PI/4),
      front+.009+.039*r*Math.cos(i*Math.PI/4),depth-.009+z)),col,r!==1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function attachMantle(model:T.Object3D,id:HumanModelId|'to_lam') {
  const key=id.replace(/^(nam|nu)_/,'');
  const bone=model.getObjectByName('Spine2');
  if(!styles[key] || !bone || !model.getObjectByName('Neck')) return;
  let geometry=cache.get(id);
  if(!geometry) {
    geometry=weave(key,id.startsWith('nu_')||id==='thanh_y'||id==='ngoc_thao'||id==='to_lam');
    cache.set(id,geometry);
  }
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.55,metalness:.15});
  m.name='Mantle';
  const mesh=new T.Mesh(geometry,m);
  mesh.name='Mantle_'+id;
  bone.updateWorldMatrix(true,false);
  mesh.matrixAutoUpdate=false;
  mesh.matrix.copy(bone.matrixWorld).invert().multiply(model.matrixWorld).setPosition(0,0,0);
  mesh.matrixWorldNeedsUpdate=true;
  bone.add(mesh);
  return mesh;
}

