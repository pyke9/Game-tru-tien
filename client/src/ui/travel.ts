import * as THREE from 'three';
import { getNpc } from '../../../shared/data/npcs';
import { center, modes, roles, seal, sites, type Point, type Role, type TravelView } from '../../../shared/expeditions';
import { ESCORT } from '../../../shared/field';
import type { Heightfield } from '../../../shared/terrain';
import { NpcView } from '../entities/npcView';
import { mergeStatic } from '../world/mergeStatic';

type Pos={x:number;z:number;y:number};
const colors={break:0xff9751,guard:0x50efaf,stop:0xc29aff,dodge:0xff6256};
export class TravelUi {
  private root=new THREE.Group();
  private badge=document.createElement('button');
  private panel=document.createElement('section');
  private trader=new NpcView({...getNpc('han_thiet')!,name:'Thương nhân Ngọc Thảo',title:'Hành thương'},0,undefined,'trader');
  private chest=new THREE.Group();
  private latest?:[TravelView,Pos];
  private shelves:THREE.Group[]=[];
  private visitor='';
  private halo=new THREE.Group();
  private herb=new THREE.Group();
  private gate=new THREE.Group();
  private marks=new Map<Role,THREE.Group>();
  private box=new THREE.BoxGeometry();
  private crystal=new THREE.OctahedronGeometry();
  private materials=new Map<number,THREE.MeshBasicMaterial>();
  private owned:{dispose():void}[]=[];
  private place(g:THREE.Group,[x,z]:Point) {
    g.position.set(x,this.hf.heightAt(x,z),z);
  }
  private part(g:THREE.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,gem=false) {
    if(!this.materials.has(color)) this.materials.set(color,new THREE.MeshBasicMaterial({color}));
    const m=new THREE.Mesh(gem?this.crystal:this.box,this.materials.get(color));
    m.scale.set(w,h,d);
    m.position.set(x,y,z);
    g.add(m);
    return m;
  }
  constructor(scene:THREE.Scene,private hf:Heightfield,ui:HTMLElement,private send:(a:string)=>void) {
    scene.add(this.root);
    this.root.add(this.chest,this.gate,this.herb,this.halo,this.trader.root);
    this.root.visible=false;
    this.place(this.chest,sites.chest);
    this.place(this.gate,sites.gate);
    this.place(this.herb,sites.herb);
    this.part(this.herb,0x69ff86,0,.6,0,.35,.7,.35,true);
    this.part(this.gate,0x8cdeff,0,2,0,1,2,.35,true);
    this.part(this.chest,0x853b21,0,.42,0,1.5,.84,.88);
    for(const x of [-.56,0,.56]) this.part(this.chest,0xffcd64,x,.45,0,.14,.92,.94);
    const cave=new THREE.Group();
    this.root.add(cave);
    this.place(cave,sites.chest);
    // Vòm hang bằng đá tảng, cửa quay về phía bờ có ba vết móng.
    const stone=[0x9a9ca3,0x7f828c].map(color=>new THREE.MeshStandardMaterial({color,flatShading:true,roughness:.95}));
    const boulder=new THREE.DodecahedronGeometry(1);
    this.owned.push(boulder,...stone);
    for(let row=0;row<3;row++) for(let i=0;i<9;i++) {
      const a=Math.PI*i/8, r=2.7-row*.12;
      const m=new THREE.Mesh(boulder,stone[(i+row)%2]);
      m.position.set(Math.cos(a)*r,Math.sin(a)*r*1.05,-1.5+row*1.5);
      m.scale.setScalar(1+.18*Math.sin(i*2.3+row*1.7));
      m.rotation.set(i,row*2,i*.7);
      m.castShadow=m.receiveShadow=true;
      cave.add(m);
    }
    this.part(cave,0x14141d,0,1.2,2.2,4.6,3.6,.8);
    mergeStatic(cave);
    for(const pt of [[-149,158],[-156,165],[-163,172],[-168,176]] as Point[]) {
      const rock=new THREE.Group();
      this.root.add(rock);
      this.place(rock,pt);
      const slab:THREE.Mesh=this.part(rock,0x464259,0,.5,0,1.4,1.4,1);
      slab.material=stone[1];
      slab.castShadow=slab.receiveShadow=true;
      for(const x of [-.28,0,.28]) this.part(rock,0xffd668,x,.64,-.51,.08,.8,.05).rotation.z=.32;
    }
    for(let i=0;i<6;i++) this.part(this.halo,0xfce09a,Math.cos(i*Math.PI/3)*.52,2.2,Math.sin(i*Math.PI/3)*.52,.07,.16,.07,true);
    for(const pt of [sites.tower,sites.village,sites.home]) {
      const post=new THREE.Group();
      this.root.add(post);
      this.place(post,pt);
      this.part(post,0x84dce7,0,3,0,.42,1,.42,true);
      this.part(post,0x486576,0,1,0,.28,2,.28);
    }
    const hall=new THREE.Group();
    this.root.add(hall);
    this.place(hall,sites.home);
    this.part(hall,0x49363a,0,0,2,6,.18,2);
    for(const x of [-2,0,2]) {
      this.part(hall,0x936849,x,.5,2,1,1,1);
      this.part(hall,0xedbe77,x,1,2,1.2,.12,1.2);
      const g=new THREE.Group();
      hall.add(g);
      this.shelves.push(g);
    }
    this.part(this.shelves[0],0xffb850,0,1.64,2,.38,.6,.38,true);
    this.part(this.shelves[1],0xb99afc,0,1.55,2,.72,.84,.16);
    this.part(this.shelves[2],0x5eeedc,0,1.55,2,.48,.48,.48,true);
    for(const role of ['break','guard','stop'] as Role[]) {
      const mark=new THREE.Group();
      this.root.add(mark);
      this.marks.set(role,mark);
      this.part(mark,colors[role],0,1,0,.6,1,.6,true);
    }
    // Bình thường mở từ thanh công cụ; nhãn chỉ hiện khi đang trong một chuyến để báo thời gian.
    this.badge.className='panel travel-badge';
    this.badge.hidden=true;
    this.panel.className='panel travel-panel';
    this.badge.onclick=()=>this.toggle();
    this.panel.hidden=true;
    ui.append(this.badge,this.panel);
  }
  toggle() {
    this.panel.hidden=!this.panel.hidden;
    if(this.latest&&!this.panel.hidden) this.draw(...this.latest);
  }
  /** Thương nhân đổi trạm theo máy chủ: chỉ tải hình khi lại gần, gần mới thở và chớp mắt. */
  live(p:Pos,dt:number,time:number) {
    if(!this.root.visible) return;
    const at=this.trader.root.position, far=Math.hypot(at.x-p.x,at.z-p.z);
    this.trader.setNear(far);
    if(far<60) this.trader.idle(dt,time);
  }
  move(p:Pos) {
    if(this.halo.visible) this.halo.position.set(p.x,p.y,p.z);
    const v=this.latest?.[0];
    if(!v||v.run) return;
    // Đứng cạnh rương thì nói cách mở, không bắt người chơi tự đoán phím.
    const near=!v.won.includes('chest')&&Math.hypot(sites.chest[0]-p.x,sites.chest[1]-p.z)<6;
    this.badge.hidden=!near;
    this.badge.classList.toggle('near',near);
    if(near) this.badge.textContent=v.clue?'U · Mở rương':'Rương còn ấn · Trả nhiệm vụ Lang Vương để giải';
  }
  draw(v:TravelView,p:Pos) {
    this.latest=[v,p];
    this.root.visible=true;
    const hall=v.guests?.find(h=>h.name===this.visitor)??v.hall;
    if(!hall) this.visitor='';
    for(const [i,shelf] of this.shelves.entries()) {
      const slot=(i+3-(hall?.layout??0))%3;
      shelf.visible=!!hall&&!hall.displays[slot].startsWith('Chưa ');
      shelf.position.x=2*(slot-1);
    }
    this.halo.visible=v.floor===3;
    this.herb.visible=v.wet&&!v.herb&&!v.won.includes('trade');
    this.gate.visible=v.wet;
    this.chest.visible=!v.won.includes('chest');
    this.place(this.trader.root,v.merchant);
    const r=v.run;
    for(const [role,g] of this.marks) {
      g.visible=!!r?.tasks.includes(role);
      if(g.visible&&r) this.place(g,seal(r.mode,role));
    }
    if(r) this.badge.hidden=false;
    if(r) this.badge.classList.remove('near');
    if(r) this.badge.textContent='U · '+modes[r.mode]+' '+r.seconds+'s';
    if(this.panel.hidden) return;
    const range=([x,z]:Point)=>Math.hypot(x-p.x,z-p.z);
    const guide=([x,z]:Point)=>['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(z-p.z,x-p.x)*4/Math.PI)+8)%8]+' '+Math.round(range([x,z]))+'m';
    const line=(s:string)=>this.panel.append(document.createTextNode(s+'\n'));
    const button=(a:string,label:string,pt?:Point,radius=4)=>{
      const b=document.createElement('button');
      b.textContent=label+(pt?' · '+guide(pt):'');
      b.disabled=!!pt&&range(pt)>radius;
      b.onclick=()=>a==='close'?this.toggle():this.send(a);
      this.panel.append(b);
    };
    this.panel.replaceChildren();
    button('close','Du ký · Đóng [U]');
    line('  Hướng trên bản đồ');
    if(r) {
      line(modes[r.mode]+' · '+r.seconds+'s · Góp sức '+r.points);
      if(['guild','village'].includes(r.mode)) line('Trụ '+r.ward+'% · Giữ trong 10m '+guide(center(r.mode)));
      if(!r.tasks.length) line('Hạ Thạch Khôi · '+guide(center(r.mode)));
      if(r.mode==='dungeon') line('Mỗi người chọn một ấn còn sáng.');
      for(const a of r.tasks as Role[]) {
        if(a==='dodge') line('Khi Địa chấn nổ, đứng cách tâm 6–15m · '+guide(center(r.mode)));
        else button(a,roles[a]+({guard:' · lục',break:' · cam',stop:' · tím'})[a],seal(r.mode,a),3);
      }
      button('leave','Rút cả đội');
      return;
    }
    if(v.escort) {
      line('Đang hộ tống dược xa. Thắp mốc phía trước, chặn sói, sửa xe khi gãy trục.');
      button('leave','Rút cả đoàn');
      return;
    }
    line('Lần đầu vượt mỗi hoạt động +100 vàng');
    button('escort','Hộ tống dược xa · bang 2–5',ESCORT.route[0],8);
    for(const k of ['village','tower','dungeon','pair','guild'] as const)
      button(k,modes[k]+({village:' · 1–5',tower:' · '+v.floor+'/3',dungeon:' · 3–5',pair:' · 2',guild:' · 2–5'})[k],center(k),7);
    line('\nCùng chọn trong 60s để ghép đội. Sư đồ cần khác cấp. Đỉnh tháp tặng hào quang.');
    line(v.clue?'Hồ An · Theo ba vết móng vàng từ bờ đông đến sau thác.':'Trả nhiệm vụ Lang Vương để giải ấn rương.');
    if(v.clue&&!v.won.includes('chest')&&range(sites.chest)<3) button('chest','Mở rương',sites.chest,2.5);
    line((v.wet?'Thảo và bí cảnh đã mở':'Chờ sương, mưa hoặc tuyết')+' · đổi thời tiết sau '+v.seconds+'s. Tuyến chính vẫn đi qua thôn.');
    if(v.wet) button('mist',modes.mist,sites.gate,7);
    if(this.herb.visible) button('herb','Hái Ngọc thảo',sites.herb);
    if(v.herb) button('trade','Đổi thảo · thương nhân đổi trạm mỗi phút',v.merchant);
    line('\nĐộng phủ · '+guide(sites.home));
    if(v.hall) {
      for(const h of [v.hall,...v.guests??[]]) {
        const b=document.createElement('button');
        b.textContent='Xem · '+h.name;
        b.onclick=()=>{this.visitor=h.name;this.draw(v,p);};
        this.panel.append(b);
      }
      if(hall) line('\n'+hall.name+' · '+hall.displays.join('  |  '));
      if(hall===v.hall) button('layout','Xoay ba kệ của tôi');
    }
  }
  dispose() {
    this.badge.remove(); this.panel.remove(); this.root.removeFromParent();
    this.trader.dispose(); this.box.dispose();this.crystal.dispose();for(const o of this.owned) o.dispose();
    for(const m of this.materials.values()) m.dispose();
  }
}
