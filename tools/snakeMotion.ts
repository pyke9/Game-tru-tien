import * as T from 'three';
import { ATTACK_PHASES, attackWeights, impactAt, attackDuration } from '../client/src/entities/attackTiming';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { planHitFeedback } from '../client/src/fx/hitFeedback';
import { base, last, joint, radius } from '../client/src/entities/serpentTail';

export const bite = {shape:'line',r:1.55,width:.48} as const;
export const contact = impactAt(ATTACK_PHASES.monster);
export const duration = attackDuration(ATTACK_PHASES.monster);
export const warning = {half:bite.width/2+PLAYER_BODY, start:-PLAYER_BODY,end:bite.r+PLAYER_BODY};
export function outcome(x:number,z:number){
  const hit=inTelegraph(bite,0,0,0,x,z,PLAYER_BODY);
  return {hit, feedback:planHitFeedback({s:1,d:2,a:hit?100:0,h:hit?'dmg':'miss'},2,1000,true)};
}
export { base, last, joint, radius };
export type Mode='Idle'|'Walk'|'Run'|'Attack'|'Hit'|'Death'|'Slam'|'Charge'|'Sweep'|'SweepR'|'Shift'|'Idle2';
/** Lôi Mổ: nửa đầu clip là báo đòn, đúng giữa clip là lúc trúng, nửa sau thu về. Thân trước trườn tới rồi rút lại. */
export const slam={length:1.8,hit:.9,reach:2.4,slide:.85} as const;
function slamWeights(t:number){
  const ease=T.MathUtils.smoothstep;
  const back=ease(t,1.05,1.7);
  const hit=T.MathUtils.clamp((t-.8)/.1,0,1)*(1-back);
  return {wind:ease(t,0,.5)*(1-T.MathUtils.clamp((t-.8)/.08,0,1)),hit};
}
const smooth=T.MathUtils.smoothstep, bump=(t:number,a:number,b:number,c:number,d:number)=>smooth(t,a,b)*(1-smooth(t,c,d));
/** Góc há hàm (rad) theo từng động tác: mở lúc lao tới, khép ngay sau khi chạm. */
export function jaw(mode:Mode,t:number){
  switch(mode){
    case 'Attack':return .85*bump(t,contact*.35,contact*.85,contact+.02,contact+.12);
    case 'Slam':return 1.05*bump(t,.3,.82,.93,1.08);
    case 'Charge':return .5*smooth(t,.1,.8);
    case 'Sweep':case 'SweepR':return .4*bump(t,.2,.6,1.1,1.6);
    case 'Shift':return .12+1.05*bump(t,1.0,1.3,1.75,2.1);
    case 'Idle2':return .16+.07*Math.sin(Math.PI*t);
    case 'Hit':return .5*Math.sin(Math.PI*Math.min(t/.4,1));
    case 'Death':return .42*smooth(t,.1,.6);
    case 'Run':return .1;
    default:return .05*bump(t%2,.95,1.05,1.4,1.5);
  }
}
/** Lưỡi thụt trong miệng, chốc chốc thè ra rung hai nhịp. `out` 0..1, `tilt` rad. */
export function tongue(mode:Mode,t:number){
  const at=mode==='Idle'||mode==='Idle2'?Math.max(bump(t,1,1.1,1.4,1.5),bump(t,2.7,2.8,3.25,3.35)):mode==='Walk'?bump(t,.4,.5,.8,.9):0;
  const roar=mode==='Shift'?bump(t,1.05,1.3,1.7,1.9)*.7:mode==='Death'?.8*smooth(t,.3,.7):0;
  return {out:Math.max(at,roar),tilt:at*.38*Math.sin(t*34)};
}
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
  const {wind,hit}=mode==='Slam'?slamWeights(t):mode==='Charge'?{wind:T.MathUtils.smoothstep(t,0,.8),hit:0}:attackWeights(mode==='Attack'?t:0,ATTACK_PHASES.monster);
  if(mode==='Slam')d+=slam.slide*hit-.14*wind;
  const origin=path(d), forward=path(d+.001).sub(origin).normalize();
  const right=new T.Vector3(forward.z,0,-forward.x);
  const idle=mode==='Idle'||mode==='Idle2', breath=idle?Math.sin(Math.PI*t):0;
  // Đứng nghỉ: đầu lắc chậm sang hai bên như đang dò hơi người, chu kỳ 4 giây.
  const look=idle?Math.sin(Math.PI*t/2)*(mode==='Idle'?.085:.05):0;
  const side=mode==='Sweep'?-1:mode==='SweepR'?1:0;
  const lean=side*bump(t,.1,.75,1.15,1.8), dip=Math.abs(lean);
  const bow=mode==='Shift'?bump(t,0,.55,.85,1.15):0, rear=mode==='Shift'?bump(t,.95,1.3,1.7,2):0;
  const tall=mode==='Idle2'?.1:rear*.2+(mode==='Shift'?.1*smooth(t,1.6,2):0);
  const shake=mode==='Shift'?Math.sin(t*46)*(bow*.02+rear*.012):0;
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
    const z=.29*u-.24*Math.sin(Math.PI*u)-.32*u*wind+1.04*hit*u+.82*dead*u-.18*recoil*u+.34*bow*u-.1*rear*u-.12*dip*u;
    const p=origin.clone().addScaledVector(forward,z).addScaledVector(right,u*(.02*breath+look+shake+.3*lean+.28*dead+.12*recoil)+.05*Math.sin(Math.PI*2*u)*(idle?Math.cos(Math.PI*t/2):0));
    const height=(1.21+.036*breath+.1*wind-.73*hit-.11*recoil+tall-.62*bow-.34*dip)*(1-dead);
    p.y=ground(p.x,p.z)+radius(i)+height*(u+.066*Math.sin(Math.PI*u));
    pts[i]=p;
  }
  return pts.map((p,i)=>{
    const dir=i===0?forward:pts[i-1].clone().sub(pts[Math.min(i+1,last)]).normalize();
    if(i===0&&(look||lean||bow||rear))dir.addScaledVector(right,look*1.6-lean*.45).addScaledVector(new T.Vector3(0,1,0),rear*.5-bow*.3).normalize();
    const x=new T.Vector3(dir.z,0,-dir.x);
    if(i<base)x.copy(right);
    if(i===0)x.set(dir.z,0,-dir.x);
    x.normalize();
    const y=dir.clone().cross(x).normalize();
    x.copy(y).cross(dir);
    return new T.Matrix4().makeBasis(x,y,dir).setPosition(p);
  });
}
export function local(frames:T.Matrix4[],i:number){
  return i?frames[i-1].clone().invert().multiply(frames[i]):frames[0];
}
