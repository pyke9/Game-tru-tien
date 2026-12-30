import { expect, it, vi } from 'vitest';
import type { Mesh, Vector4 } from 'three';
import { realPerson } from './helpers/person';

it.each([30,60])('biểu cảm hội thoại và gió trên NPC ở %i FPS',async fps=>{
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  try {
    for(const id of ['thanh_y','ly_tuan_son','van_hac'] as const){
      const actor=await realPerson(id);
      const head=actor.root.getObjectByName('Head_1') as Mesh;
      const weight=(name:string)=>head.morphTargetInfluences![head.morphTargetDictionary![name]];
      const wind=(actor as unknown as {wind:{offset:Vector4}}).wind.offset;
      actor.setWind({dirX:1,dirZ:0,strength:1});
      const input={speed:0,grounded:true,flying:false,vy:0,talking:true};
      let peak=0;
      for(let i=0;i<fps*2;i++){
        actor.update(1/fps,input,i/fps);
        peak=Math.max(peak,weight('mouthOpen'));
      }
      expect(peak).toBeGreaterThan(.15);
      expect(wind.x).toBeGreaterThan(.02);
      expect(wind.x).toBeLessThan(.05);
      if(id==='thanh_y')expect(weight('smile')).toBeGreaterThan(.34);
      if(id==='ly_tuan_son')expect(weight('smile')).toBeLessThan(.1);
      for(let i=0;i<fps;i++)actor.update(1/fps,{...input,dead:true},2+i/fps);
      expect(weight('mouthOpen')).toBeLessThan(.001);
      expect(weight('smile')).toBeLessThan(.001);
      expect(wind.x).toBe(0);
      actor.dispose();
    }
  } finally {vi.unstubAllGlobals()}
});
