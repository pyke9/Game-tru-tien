import {afterAll,beforeAll,describe,it,expect,vi} from 'vitest';
import {Bone,Group,SkinnedMesh,Vector3,Vector4,type MeshStandardMaterial} from 'three';
import {attachInRestPose,bindFrame,GarmentWind,GuardPose,grip,keepOff,legGap,swayAt,CLOTH,SWAY_MAX,type Cloth} from '../client/src/entities/garmentMotion';
import {SHELTER_WIND} from '../shared/wind';
import {SECT_WEAPON_KIND} from '../shared/data/visuals';
import {realPerson} from './helpers/person';

describe('Trang bị GLB',()=>{
  it('gắn theo tư thế gốc dù đang xoay tay và đã đổi tỉ lệ',()=>{
    const bone=new Bone(),first=new Group(),next=new Group();
    bone.scale.setScalar(.01);bone.rotation.z=.3;
    const rest=bindFrame(bone);
    const put=(item:Group)=>attachInRestPose(item,bone,rest,grip,[1,0,0],[0,0,1]);
    put(first);
    expect(first.getWorldPosition(new Vector3()).distanceTo(new Vector3(...grip))).toBeLessThan(1e-6);
    bone.rotation.y=1;bone.scale.setScalar(.012);put(next);
    expect(first.position.equals(next.position)).toBe(true);
    expect(first.scale.equals(next.scale)).toBe(true);
    expect(first.quaternion.equals(next.quaternion)).toBe(true);
  });
  it('sáu thế thủ khác nhau, không tích lũy góc hoặc làm lệch đòn đánh',()=>{
    const shapes=new Set<string>();
    for(const kind of Object.values(SECT_WEAPON_KIND)){
      const r=new Bone(),l=new Bone();
      const guard=new GuardPose(kind,new Map([['RightArm',r],['LeftArm',l]]));
      for(let i=0;i<120;i++){guard.restore();guard.apply(1/30,true,false)}
      shapes.add(JSON.stringify([r.quaternion,l.quaternion]));
      guard.restore();guard.apply(1/60,true,true);
      expect([r.quaternion.w,l.quaternion.w]).toEqual([1,1]);
    }
    expect(shapes.size).toBe(6);
  });
});

describe('Tà áo và tóc',()=>{
  it.each([15,30,60,120])('giới hạn độ lệch khi xoay và tiếp đất ở %i FPS',fps=>{
    const g=new GarmentWind(),p=new Vector3();
    g.own={dirX:-1,dirZ:0,strength:1};
    for(let i=0;i<fps*2;i++){
      g.step(p,i<fps?0:2,1.8,16,i<fps,1/fps,i/fps);
      for(const v of Object.values(g.layers))expect(Math.hypot(v.x,v.z)).toBeLessThanOrEqual(SWAY_MAX+1e-6);
    }
    p.x=100;g.own=null;
    g.step(p,0,1.8,0,false,1/fps,2);
    // Dịch chuyển 100 m: cả ba lớp về đúng chỗ ngay, không quật theo.
    for(const v of Object.values(g.layers))expect([v.x,v.z].map(Math.abs)).toEqual([0,0]);
  });
  it('mái che giảm gió, ngắt mô phỏng xóa quán tính',()=>{
    const sample=(covered:boolean)=>{
      const g=new GarmentWind();
      g.own={dirX:1,dirZ:0,strength:1};g.sheltered=covered;
      g.step(new Vector3(),0,1.8,0,false,.1,0);
      const x=g.offset.x;g.reset();expect(g.offset.x).toBe(0);return x;
    };
    expect(sample(true)/sample(false)).toBeCloseTo(SHELTER_WIND);
  });
});

// R3: chạy rồi dừng, đổi hướng, đáp đất.
describe('Nhịp riêng của tóc, tà áo, dây đeo',()=>{
  beforeAll(()=>{
    const ctx=new Proxy({},{get:()=>()=>({addColorStop(){}}),set:()=>true});
    vi.stubGlobal('document',{createElement:()=>({width:0,height:0,getContext:()=>ctx})});
  });
  afterAll(()=>vi.unstubAllGlobals());
  const names=['hair','hem','cord'] as const;
  /** Chạy 1,5 giây rồi dừng, ghi độ lệch dọc hướng chạy của từng lớp sau khi dừng. */
  const stop=(fps:number,sec=2)=>{
    const g=new GarmentWind(),p=new Vector3(),out={hair:[] as number[],hem:[] as number[],cord:[] as number[]};
    g.own={dirX:0,dirZ:0,strength:0};
    for(let i=0;i<fps*(1.5+sec);i++){
      const run=i<fps*1.5; if(run)p.z+=6/fps;
      g.step(p,0,1.8,run?6:0,false,1/fps,i/fps);
      if(!run)for(const n of names)out[n].push(g.layers[n].z);
    }
    return out;
  };
  it('mỗi lớp vung qua lại theo nhịp khác nhau rồi lắng trong 1,5 giây',()=>{
    const o=stop(120), first=(n:typeof names[number])=>o[n].findIndex(z=>z>=0)/120;
    // Dây nhẹ bật về trước, rồi tới tóc, tà áo nặng sau cùng.
    expect(first('cord')).toBeLessThan(first('hair')-.03);
    expect(first('hair')).toBeLessThan(first('hem')-.03);
    const over=(n:typeof names[number])=>Math.max(...o[n]);
    expect(over('cord')).toBeGreaterThan(over('hair'));
    expect(over('hair')).toBeGreaterThan(over('hem'));
    for(const n of names)for(const z of o[n].slice(180))expect(Math.abs(z),n).toBeLessThan(.002);
  });
  it('30 và 120 FPS cho cùng nhịp',()=>{
    const slow=stop(30),fast=stop(120);
    for(const n of names)slow[n].forEach((z,i)=>expect(Math.abs(z-fast[n][i*4+3]),`${n} khung ${i}`).toBeLessThan(.004));
  });
  it('vải bị đẩy vào thân chỉ lay một phần, lay ra ngoài thì đủ',()=>{
    for(const c of Object.keys(CLOTH) as Cloth[]){
      const low=CLOTH[c].low-.05;
      expect(swayAt(c,low,0,-.2,0,-.05)[1]).toBeCloseTo(-.05*CLOTH[c].gain);
      expect(swayAt(c,low,0,.2,0,-.05)[1]).toBeCloseTo(-.05*CLOTH[c].gain*CLOTH[c].inward);
      expect(swayAt(c,CLOTH[c].high+.01,0,.2,0,.05).map(Math.abs)).toEqual([0,0]);
    }
  });
  it.each(['nu_lang_tieu','nam_lang_tieu'] as const)('%s chạy, quay gấp, dừng: tà áo và dây không lún thêm vào chân quá 1 cm',async id=>{
    const c=await realPerson(id),g=(c as unknown as {wind:GarmentWind}).wind,fps=30;
    c.setWind({dirX:0,dirZ:1,strength:.4});
    const holder=new Group();holder.add(c.root);
    const cloth:{m:SkinnedMesh;kind:Cloth}[]=[];
    c.root.traverse(o=>{
      if(!(o instanceof SkinnedMesh)||/_LOD1$|^Merged$/.test(o.name)||!o.visible)return;
      const n=(o.material as MeshStandardMaterial).name;
      if(/^Outfit(_\d+)?$/.test(n))cloth.push({m:o,kind:'hem'});
      else if(/^(Rope|Sash)$/.test(n))cloth.push({m:o,kind:'cord'});
    });
    expect(cloth.length).toBeGreaterThan(1);
    const at=(n:string,r:number)=>{const p=c.root.getObjectByName(n)!.getWorldPosition(new Vector3());return new Vector4(p.x,p.y,p.z,r)};
    const v=new Vector3(),q=new Vector3(),from=new Vector3();
    /** Khoảng cách tới ống chân gần nhất, âm là nằm trong. */
    const gap=(p:Vector3,legs:[Vector4,Vector4][])=>Math.min(...legs.map(([a,b])=>legGap(p,a,b,q)));
    let now=0,naive=0,yaw=0;
    for(let i=0;i<fps*2.6;i++){
      const t=i/fps,run=t<1.6;if(t>=.9&&t<1.1)yaw+=Math.PI/(.2*fps);
      holder.rotation.y=yaw;
      if(run)holder.position.add(v.set(Math.sin(yaw)*6/fps,0,Math.cos(yaw)*6/fps));
      holder.updateMatrixWorld(true);
      c.update(1/fps,{speed:run?6:0,flying:false,grounded:true,vy:0},t);
      if(t<.8||i%2)continue;
      holder.updateMatrixWorld(true);
      const legs=(['Left','Right'] as const).flatMap(s=>[[at(s+'UpLeg',.075),at(s+'Leg',0)],[at(s+'Leg',.055),at(s+'Foot',0)]] as [Vector4,Vector4][]);
      for(const {m,kind} of cloth){
        m.skeleton.update();
        const w=g.layers[CLOTH[kind].layer];
        for(let k=0;k<m.geometry.attributes.position.count;k+=7){
          m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld);
          const y=(v.y-w.y)*w.w;if(y>.55)continue;
          from.copy(v);const base=gap(v,legs);if(base<-.01||base>.12)continue;
          const deeper=()=>Math.max(0,Math.min(0,base)-gap(v,legs));
          const [x,z]=swayAt(kind,y,from.x-g.root.x,from.z-g.root.y,w.x,w.z);
          v.set(from.x+x,from.y,from.z+z);keepOff(v,from,g.legs);
          now=Math.max(now,deeper());
          const free=swayAt(kind,y,w.x,w.z,w.x,w.z);
          naive=Math.max(naive,(v.set(from.x+free[0],from.y,from.z+free[1]),deeper()));
        }
      }
    }
    console.info(`${id}: lún thêm ${(now*100).toFixed(1)} cm, không chặn thì ${(naive*100).toFixed(1)} cm`);
    expect(now).toBeLessThan(.01);
    c.dispose();
  },30_000);
});
