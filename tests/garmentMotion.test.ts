import {describe,it,expect} from 'vitest';
import {Bone,Group,Vector3} from 'three';
import {attachInRestPose,bindFrame,GarmentWind,GuardPose,grip} from '../client/src/entities/garmentMotion';
import {SHELTER_WIND} from '../shared/wind';
import {SECT_WEAPON_KIND} from '../shared/data/visuals';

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
      expect(Math.hypot(g.offset.x,g.offset.z)).toBeLessThanOrEqual(.105001);
    }
    p.x=100;g.own=null;
    g.step(p,0,1.8,0,false,1/fps,2);
    expect(g.offset.x).toBe(0);expect(g.offset.z).toBe(0);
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
