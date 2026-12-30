import {expect,it} from 'vitest';
import * as T from 'three';
import { getHeightfield } from '../shared/terrain';
import { base, last, pose, straight, turn, flat, radius, outcome, warning, contact, duration } from '../tools/snakeMotion';

const pos=(m:T.Matrix4)=>new T.Vector3().setFromMatrixPosition(m);
const slope=(x:number,z:number)=>getHeightfield().heightAt(x-278,z+67);
it.each([30,60])('Lôi Xà bám đường và giữ khoảng cách thân ở %i FPS',fps=>{
  for(const [name,path,ground] of [['flat',straight,flat],['slope',straight,slope],['turn',turn,slope]] as const){
    let sink=0,slide=0,cross=0;
    const history:T.Matrix4[][]=[];
    // Đi đúng một đốt mỗi 3 hoặc 6 khung để so dấu vết của hai đốt liền kề.
    for(let frame=0;frame<=fps*9;frame++){
      const d=frame/fps*1.08-2;
      const f=pose('Walk',frame/fps,d,path,ground);
      history.push(f);
      const prev=history.length>fps/10?history.shift():undefined;
      for(let i=base;i<=last;i++){
        const p=pos(f[i]);
        for(let j=0;j<16;j++){
          const a=j*Math.PI/8;
          const v=new T.Vector3(radius(i)*Math.cos(a),radius(i)*Math.sin(a),0).applyMatrix4(f[i]);
          sink=Math.max(sink,ground(v.x,v.z)-v.y);
        }
        if(prev && i>=base+7) {
          const q=pos(prev[i-1]);slide=Math.max(slide,Math.hypot(p.x-q.x,p.z-q.z));
        }
        for(let j=base;j<i-3;j++)if(p.distanceTo(pos(f[j]))<radius(i)+radius(j))cross++;
      }
    }
    console.log({fps,name,sink,slide,cross});
    expect(cross).toBe(0);
    expect(sink).toBeLessThan(.04);
    expect(slide).toBeLessThan(.001);
  }
});
it.each([30,60])('Mõm chạm ở khung đầu qua mốc trúng %i FPS',fps=>{
  function tip(t:number){return new T.Vector3(0,.016,.22).applyMatrix4(pose('Attack',t)[0]).z}
  const frame=Math.ceil(contact*fps);
  expect(tip(.15)).toBeLessThan(tip(0));
  expect(tip((frame-1)/fps)).toBeLessThan(1.55);
  expect(tip(frame/fps)).toBeCloseTo(1.55,5);
  expect(tip(duration)).toBeCloseTo(tip(0));
  expect(pos(pose('Death',1)[0]).y).toBeLessThan(.15);
  expect(pos(pose('Hit',.2)[0]).z).toBeLessThan(pos(pose('Idle',0)[0]).z);
});
it('Vùng mổ có biên đúng và chỉ dừng hình khi trúng',()=>{
  for(const sign of [-1,1]){
    expect(outcome(sign*warning.half,warning.end).hit).toBe(true);
    expect(outcome(sign*(warning.half+.001),1).hit).toBe(false);
  }
  expect(outcome(0,warning.start-.001).hit).toBe(false);
  expect(outcome(0,warning.end+.001).hit).toBe(false);
  expect(outcome(0,1.91).feedback.stop).toBeGreaterThan(0);
  expect(outcome(1.18,1.91).feedback.stop).toBe(0);
});
