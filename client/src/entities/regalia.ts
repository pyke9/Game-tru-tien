import * as THREE from 'three';
import { REALMS } from '../../../shared/progression';
import type { SectDef } from '../../../shared/data/sects';
import type { NpcStyle } from './characterLooks';
import { AssetLease } from './assetCache';
import { Inlay } from './ornament';

const brass=0xeeb968, pearl=0xffefd0, jade=0x48d1af, ink=0x293041;
const tau=2*Math.PI;
export function realmStage(level:number) {
  return REALMS.reduce((n,r)=>n+Number(level>=r.minLevel),0);
}

function vest(b:Inlay,sect:SectDef,stage:number,npc?:NpcStyle) {
  const edge=stage>=3?brass:pearl;
  const stone=npc?jade:sect.accent;
  // Double cloud collar, knotted clasps and a hanging jade bi.
  for (const side of [-1,1]) {
    const x=side;
    b.line([[x*.045,.554,.084],[x*.134,.498,.127],[x*.16,.406,.116],[x*.099,.345,.16],[x*.056,.351,.16]],.006,edge,.45);
    b.line([[x*.146,.463,.125],[x*.106,.433,.149],[x*.113,.4,.153],[x*.14,.404,.14]],.004,edge,.35);
    b.line([[x*.015,.054,.15],[x*.085,.018,.132],[x*.142,.032,.093]],.006,brass);
    b.gem([x*.09,.012,.144],[.011,.03,.011],stone);
    if (stage>=2) {
      const count=sect.role==='tank'||npc==='guard'?5:3;
      for (let i=0;i<count;i++) {
        const len=(.102-i*.009)*(stage>=4?1.35:1);
        const roll=-x*(1.02+i*.24);
        const y=.535-i*.026;
        b.gem([x*(.185+i*.011),y,0],[.032,len,.102],i%2?ink:sect.color,roll);
        b.line([[x*.117,y,.09],[x*.213,y+.018,.106],[x*(.186+len),y+len*Math.cos(roll),0]],.006,edge,.3);
      }
      b.gem([x*.204,.505,.106],[.023,.047,.014],stone,-x*.8);
    }
    if (stage>=3) {
      for(let i=0;i<3;i++) {
        const a=.32+i*.32;
        b.line([[x*.15,.37,-.125],[x*(.22+.05*i),.54,-.185],[x*(.2+.26*a),.84-.13*i,-.25]],.019,edge,.03);
      }
    }
  }
  b.ring([0,-.046,.175],.036,.009,jade);
  b.gem([0,.008,.16],[.013,.03,.012],brass);
  b.line([[0,-.08,.18],[.012,-.137,.204],[.018,-.225,.237]],.01,stone,.18);
  if (npc==='smith') {
    for (let i=0;i<3;i++) b.line([[.09+i*.022,.14,.139],[.09+i*.022,-.1,.16]],.009,i===1?brass:ink);
    b.line([[-.16,.48,.12],[-.1,.23,.14],[.12,.03,.15]],.026,0x633727);
  }
  if (npc==='granny'||npc==='healer') {
    const bg=npc==='healer'?0x684227:0x7b3626;
    for(let i=0;i<7;i++) b.ring([0,.16+i*.045,-.235],.115+.009*i,.019,bg,true);
    for(const x of [-1,1]) {
      b.line([[x*.1,.16,-.32],[x*.146,.52,-.22],[x*.122,.54,.05]],.012,brass);
      if(npc==='healer') for(let j=0;j<5;j++)
        b.gem([x*(.035+j*.032),.5+.06*Math.cos(j),-.27],[.036,.18,.025],j%2?0x92b55d:0x33735d,-x*j*.26);
      else b.line([[x*.087,.31,-.3],[x*.11,.62,-.28]],.052,pearl);
    }
  }
  if(npc==='guard') for (const x of [-1,1])
    for(let i=0;i<4;i++) b.gem([x*.097,.14+i*.053,.138],[.072,.044,.019],i%2?ink:0x657c92,x*.22);
}

// The seal is one draw call regardless of its number of strokes.
function seal(b:Inlay,arms:number) {
  b.ring([0,0,0],.54,.004,pearl);
  b.ring([0,0,0],.48,.006,brass);
  for(let i=0;i<arms;i++) {
    const a=tau*i/arms;
    const point=(angle:number,r:number):[number,number,number]=>[Math.sin(angle)*r,Math.cos(angle)*r,0];
    b.gem(point(a,.54),[.021,i%2?.042:.087,.009],pearl,-a);
    b.line([point(a-.13,.48),point(a,.394),point(a+.13,.48)],.005,pearl);
    b.line([point(a+.03,.513),point(a+.105,.513)],.007,brass);
  }
}

export class Regalia {
  private lease=new AssetLease();
  private metal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.32});
  private light:THREE.MeshBasicMaterial;
  private crest?:THREE.Mesh;
  private halo:THREE.Mesh;
  private floor:THREE.Mesh;
  /** Vòng ngoài xoay ngược, chỉ có từ Hóa Thần. */
  private outer:THREE.Mesh;
  private stage=-1;
  private burst=0;
  private pulse=0;

  constructor(private chest:THREE.Group, root:THREE.Group,private sect:SectDef,private npc?:NpcStyle,private aura=false) {
    this.light=new THREE.MeshBasicMaterial({color:new THREE.Color(sect.accent).lerp(new THREE.Color(0xffffff),.34),
      transparent:true,vertexColors:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
    const arms=sect.role==='tank'?8:sect.role==='healer'?12:10;
    this.halo=Inlay.mesh(this.lease,'halo'+arms,this.light,b=>seal(b,arms));
    this.halo.position.set(0,.52,-.4);
    chest.add(this.halo);
    this.outer=new THREE.Mesh(this.halo.geometry,this.light);
    this.outer.position.set(0,.52,-.44);
    this.outer.visible=false;
    chest.add(this.outer);
    this.floor=new THREE.Mesh(this.halo.geometry,this.light);
    this.floor.rotation.x=-Math.PI/2;
    this.floor.position.y=.045;
    root.add(this.floor);
    this.floor.visible=this.halo.visible=false;
  }

  update(dt:number,time:number,level:number,show:boolean,channel:boolean,ground:boolean) {
    const stage=this.npc ? ({elder:4,guard:2,healer:1,granny:0,smith:0})[this.npc] : realmStage(level);
    if(stage!==this.stage) {
      if(this.stage>=0 && stage>this.stage) this.burst=1;
      this.stage=stage;
      this.crest?.removeFromParent();
      // `aura`: model GLB có áo giáp riêng, chỉ lấy vòng sáng cảnh giới.
      if (!this.aura) this.crest=Inlay.mesh(this.lease,'vest/'+(this.npc??this.sect.id)+'/'+stage,this.metal,
        b=>vest(b,this.sect,stage,this.npc));
      if (this.crest) this.chest.add(this.crest);
    }
    this.burst=Math.max(0,this.burst-dt*.58);
    this.pulse=THREE.MathUtils.damp(this.pulse,channel?1:0,6,dt);
    if (this.crest) this.crest.visible=show;
    this.halo.visible=show && (stage>=3 || this.burst>0);
    this.outer.visible=show && stage>=5;
    this.outer.rotation.z=-time*.09;
    this.outer.scale.setScalar(1.52+.03*Math.sin(time*1.3)+this.burst*.4);
    this.floor.visible=show && ground && (this.pulse>.025 || this.burst>0);
    this.light.opacity=Math.min(.9,(stage===3?.23:.43)+.07*Math.sin(time*2)+this.pulse*.34+this.burst*.55);
    this.halo.rotation.z=time*.135;
    this.halo.scale.setScalar((stage===3?.78:1.1)+this.burst*.4);
    this.floor.rotation.z=-time*.45;
    this.floor.scale.setScalar(1.28+this.pulse*.4+this.burst*.75);
  }

  dispose() {
    this.crest?.removeFromParent();
    this.halo.removeFromParent();
    this.outer.removeFromParent();
    this.floor.removeFromParent();
    this.light.dispose();
    this.metal.dispose();
    this.lease.releaseAll();
  }
}
