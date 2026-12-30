import * as T from 'three';
import { ATTACK_PHASES, attackWeights, impactAt, attackDuration } from '../client/src/entities/attackTiming';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { planHitFeedback } from '../client/src/fx/hitFeedback';

export const bite = {shape:'line',r:1.55,width:.48} as const;
export const contact = impactAt(ATTACK_PHASES.monster);
export const duration = attackDuration(ATTACK_PHASES.monster);
export const warning = {half:bite.width/2+PLAYER_BODY, start:-PLAYER_BODY,end:bite.r+PLAYER_BODY};
export function outcome(x:number,z:number){
  const hit=inTelegraph(bite,0,0,0,x,z,PLAYER_BODY);
  return {hit, feedback:planHitFeedback({s:1,d:2,a:hit?100:0,h:hit?'dmg':'miss'},2,1000,true)};
}
export const base=12, last=44;
export const joint=(i:number)=>i===0?'Head':i===last?'Tail':'Ring_'+i;
export const radius=(i:number)=>.128*(1-.92*Math.pow(Math.max(0,i-base)/(last-base),2.6));
export type Mode='Idle'|'Walk'|'Run'|'Attack'|'Hit'|'Death';
type Ground=(x:number,z:number)=>number;
export const flat:Ground=()=>0;
export const straight=(s:number)=>new T.Vector3(0,0,s);
// Đoạn thẳng nối cung tròn bán kính 2,6 m, tham số là quãng đường dọc tuyến.
export function turn(s:number) {
  const a=T.MathUtils.clamp(s/2.6,0,Math.PI/2);
  return new T.Vector3(2.6*(1-Math.cos(a))+Math.max(0,s-Math.PI*1.3),0,2.6*Math.sin(a)+Math.min(0,s));
}
export function pose(mode:Mode,t:number,d=0,path=straight,ground=flat,amplitude=mode==='Run'?.205:mode==='Walk'?.155:.08){
  const pts:T.Vector3[]=[];
  const dead=mode==='Death'?T.MathUtils.smoothstep(t,0,.8):0;
  const recoil=mode==='Hit'?Math.sin(Math.PI*Math.min(t/.4,1)):0;
  const {wind,hit}=attackWeights(mode==='Attack'?t:0,ATTACK_PHASES.monster);
  const origin=path(d), forward=path(d+.001).sub(origin).normalize();
  const right=new T.Vector3(forward.z,0,-forward.x);
  const breath=mode==='Idle'?Math.sin(Math.PI*t):0;
  const curl=T.MathUtils.smoothstep(.155-amplitude,0,.075);
  for(let i=base;i<=last;i++){
    const l=(i-base)*.108, s=d-l;
    const p=path(s), dir=path(s+.001).sub(p).normalize();
    // Cùng vị trí trên đường đi cho cùng độ uốn, không phụ thuộc FPS.
    const sway=amplitude*Math.sin(3.45*s)*T.MathUtils.smoothstep(l,0,.56);
    p.x+=dir.z*sway; p.z-=dir.x*sway;
    if(l>1.25 && curl>0){
      const r=.51/curl, angle=(l-1.25)/r;
      p.addScaledVector(forward,l-1.25-r*Math.sin(angle))
        .addScaledVector(right,r*(1-Math.cos(angle)));
    }
    p.y=ground(p.x,p.z)+radius(i);
    pts[i]=p;
  }
  for(let i=0;i<base;i++){
    const u=1-i/base;
    const z=.29*u-.24*Math.sin(Math.PI*u)-.32*u*wind+1.04*hit*u+.82*dead*u-.18*recoil*u;
    const p=origin.clone().addScaledVector(forward,z).addScaledVector(right,u*(.045*breath+.28*dead+.12*recoil));
    const height=(1.21+.036*breath+.1*wind-.73*hit-.11*recoil)*(1-dead);
    p.y=ground(p.x,p.z)+radius(i)+height*(u+.066*Math.sin(Math.PI*u));
    pts[i]=p;
  }
  return pts.map((p,i)=>{
    const dir=i===0?forward:pts[i-1].clone().sub(pts[Math.min(i+1,last)]).normalize();
    const x=new T.Vector3(dir.z,0,-dir.x);
    if(i<base)x.copy(right);
    x.normalize();
    const y=dir.clone().cross(x).normalize();
    x.copy(y).cross(dir);
    return new T.Matrix4().makeBasis(x,y,dir).setPosition(p);
  });
}
export function local(frames:T.Matrix4[],i:number){
  return i?frames[i-1].clone().invert().multiply(frames[i]):frames[0];
}
