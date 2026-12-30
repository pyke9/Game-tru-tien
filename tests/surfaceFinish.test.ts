import {describe,expect,it} from 'vitest';
import {MeshPhysicalMaterial,MeshStandardMaterial} from 'three';
import {bladeFinish,jadeFinish} from '../client/src/entities/surfaceFinish';

describe('Vật liệu trang bị',()=>{
  it('đổi gỗ sang thép và về gỗ không làm trôi thông số',()=>{
    const m=new MeshStandardMaterial({name:'Blade'});
    for(let i=0;i<3;i++){
      bladeFinish(m,true,.3,.95);
      expect([m.roughness,m.metalness]).toEqual([.85,0]);
      bladeFinish(m,false,.3,.95);
      expect([m.roughness,m.metalness]).toEqual([.3,.74]);
    }
  });
  it('giữ chuôi, làm dịu phản chiếu trên cạnh',()=>{
    const grip=new MeshStandardMaterial({name:'Leather_Black'});
    bladeFinish(grip,true,.55,0);
    expect(grip.roughness).toBe(.55);
    const edge=new MeshStandardMaterial({name:'Edge'});
    bladeFinish(edge,false,.14,1);
    expect([edge.roughness,edge.metalness]).toEqual([.22,.58]);
  });
  it('ngọc bắt sáng bằng lớp phủ và không tự phát sáng',()=>{
    const m=new MeshPhysicalMaterial(jadeFinish);
    expect(m.emissive.getHex()).toBe(0);
    expect(m.metalness).toBe(0);
    expect(m.clearcoat).toBeGreaterThan(0);
  });
});
