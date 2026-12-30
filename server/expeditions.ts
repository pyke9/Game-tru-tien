import { SIM_HZ } from '../shared/constants';
import { TITLES } from '../shared/data/achievements';
import { awards, center, modes, readTravel, seal, sites, type Award, type Mode, type Point, type Role, type TravelView } from '../shared/expeditions';
import type { Monster } from './monsters';
import type { PlayerSession as Player } from './player';
import type { World } from './world';

interface Run {
  mode:Mode; floor:number; mob:Monster; end:number; ward:number;
  players:Map<number,number>; tasks:Set<Role>; used:Set<number>;
  castEnd:number;
}
function near(p:Player,[x,z]:Point,r=4) {
  return !p.state.flying && Math.hypot(p.state.x-x,p.state.z-z)<=r;
}
function data(p:Player) { return p.record.travel ??= readTravel(); }
function hall(p:Player) {
  const t=data(p);
  const displays=[t.won.filter(k=>k!=='chest'&&k!=='trade').map(k=>awards[k]).pop() ?? 'Chưa có chiến tích',
    TITLES.get(p.record.achievements?.title ?? '') ?? 'Chưa đeo danh hiệu',
    t.won.includes('chest')?awards.chest:t.won.includes('trade')?awards.trade:'Chưa khám phá'];
  return {name:p.name,layout:t.layout,displays:displays.slice(t.layout).concat(displays.slice(0,t.layout))};
}
export class Expeditions {
  private active = new Map<number,Run>();
  private ready = new WeakMap<Player,{mode:Mode;until:number}>();
  constructor(private w:World) {}
  private get wet() { return ['rain','fog','snow'].includes(this.w.environment.climate?.kind ?? ''); }
  private get merchant():Point {
    const phase=Math.floor(this.w.tick/SIM_HZ/60)%2;
    return phase ? [-21,4] : [-4,-14];
  }
  award(p:Player,key:Award) {
    const t=data(p);
    if(t.won.includes(key)) return;
    t.won.push(key);
    this.w.items.addGold(p,100);
    this.w.items.changed(p);
    this.w.notify(p,awards[key]+' · +100 vàng lần đầu','loot');
  }
  view(p:Player):TravelView {
    const run=this.active.get(p.record.id);
    const home=near(p,sites.home);
    return {...data(p),wet:this.wet,...(this.w.escort.busy(p)?{escort:true}:{}),merchant:this.merchant,
      seconds:Math.max(0,Math.ceil(((this.w.environment.climate?.endMs ?? 0)-Date.now())/1000)),
      clue:p.record.quests.done.includes('lang_vuong') || !!p.record.achievements?.earned.includes('wolf_1'),
      hall:home?hall(p):undefined,
      guests:home?[...this.w.sessions.values()].filter(q=>q!==p && near(q,sites.home)).map(hall):undefined,
      run:run && {mode:run.mode,floor:run.floor,enemy:run.mob.id,ward:run.ward,
        seconds:Math.ceil((run.end-this.w.tick)/SIM_HZ),tasks:[...run.tasks],points:run.players.get(p.record.id)!}};
  }
  busy(p:Player) { return this.active.has(p.record.id); }
  action(p:Player,a:unknown) {
    const id=p.record.id, t=data(p), run=this.active.get(id);
    const fail=(s:string)=>this.w.notice(p,s);
    if(typeof a!=='string'||!p.alive||p.state.flying||this.w.quests.journey.view(p)?.trial||this.w.cultivation.active(p)||this.w.kin.fighting(p)||(this.w.escort.busy(p)&&a!=='leave')) return fail('Cần đứng trên đất ngoài thử thách.');
    if(run) {
      if(a==='leave') return this.finish(run,'Đã rút lui');
      const role=a as Role;
      if(!run.tasks.has(role)||role==='dodge'||!near(p,seal(run.mode,role),3)||this.w.tick>=run.end) return;
      if(run.mode==='dungeon' && run.used.has(id)) return fail('Để đồng đội kích hoạt ấn còn lại.');
      if(role==='stop') {
        if(!run.mob.pendingSpecial) return fail('Chờ quái niệm phép.');
        this.w.combat.cancelMonsterSpecial(run.mob);
      }
      if(role==='guard') {
        run.ward=Math.min(100,run.ward+40);
        for(const q of this.w.sessions.values()) {
          if(q.alive&&run.players.has(q.record.id)&&near(q,center(run.mode),15))
            this.w.combat.heal(p,q,Math.ceil(q.maxHp*.2),false,false);
        }
      }
      run.used.add(id);
      run.players.set(id,run.players.get(id)!+1);
      run.tasks.delete(role);
      run.mob.expedition!.locked=!!run.tasks.size;
      return;
    }
    if(a==='escort') return this.w.escort.start(p);
    if(a==='leave') return this.w.escort.leave(p);
    if(a==='layout'&&near(p,sites.home)) {
      t.layout=(t.layout+1)%3;
      this.w.persist(p);
    }
    if(a==='chest'&&near(p,sites.chest,2.5)&&this.view(p).clue) this.award(p,'chest');
    if(a==='herb'&&near(p,sites.herb)&&this.wet&&!t.herb&&!t.won.includes('trade')) {
      t.herb=true;
      this.w.persist(p);
      this.w.notify(p,'Đã hái Ngọc thảo','quest');
    }
    if(a==='trade'&&near(p,this.merchant)&&t.herb) {
      t.herb=false;
      this.award(p,'trade');
    }
    if(!Object.prototype.hasOwnProperty.call(modes,a)) return;
    const k=a as Mode;
    if(!near(p,center(k),7)) return fail('Hãy đến gần cột sáng.');
    if(k==='mist'&&!this.wet) return fail('Cần mưa, tuyết hoặc sương.');
    if(k==='guild'&&p.guild===null) return fail('Cần gia nhập bang.');
    if(k==='tower'&&t.floor===3) return fail('Đã vượt đỉnh tháp.');
    const min=k==='dungeon'?3:k==='pair'||k==='guild'?2:1;
    const pool=k==='guild'?[...this.w.sessions.values()].filter(q=>q.guild===p.guild):this.w.party.members(p);
    const group=[p,...pool.filter(q=>{
      const ready=this.ready.get(q);
      return q!==p&&ready?.mode===k&&ready.until>this.w.tick&&q.alive&&near(q,center(k),7)
        && !this.active.has(q.record.id)&&!this.w.quests.journey.view(q)?.trial&&!this.w.cultivation.active(q)&&!this.w.kin.fighting(q)&&!this.w.escort.busy(q);
    })].slice(0,k==='pair'?2:k==='tower'||k==='mist'?1:5);
    const waiting=this.ready.get(p);
    const confirmed=waiting?.mode===k&&waiting.until>this.w.tick;
    const slots=Math.min(5,pool.filter(q=>q.alive&&near(q,center(k),7)&&!this.active.has(q.record.id)).length);
    if((k==='dungeon'||k==='village'||k==='guild')&&group.length>=min&&group.length<slots&&!confirmed) {
      this.ready.set(p,{mode:k,until:this.w.tick+60*SIM_HZ});
      return fail('Chờ thêm đồng đội hoặc chọn lại để vào với '+group.length+' người.');
    }
    if(group.length<min || (k==='pair'&&group[0].level===group[1].level)) {
      this.ready.set(p,{mode:k,until:this.w.tick+60*SIM_HZ});
      return fail('Chờ 60s · Cần '+min+(k==='guild'?' người cùng bang':' người cùng tổ')+' cùng chọn'+(k==='pair'?' · khác cấp':''));
    }
    for(const q of group) this.ready.delete(q);
    const floor=k==='tower'?t.floor+1:0;
    const [x,z]=center(k);
    const mob=this.w.monsters.spawnAt('thach_khoi',Math.min(...group.map(q=>q.level)),x,z)!;
    const tasks=new Set<Role>(k==='dungeon'?['break','guard','stop']:k==='guild'||k==='pair'?['guard']:
      floor===2?['dodge']:floor===3||k==='mist'?['stop']:[]);
    const r:Run={mode:k,floor,mob,ward:100,tasks,used:new Set(),castEnd:0,
      end:this.w.tick+120*SIM_HZ,players:new Map(group.map(q=>[q.record.id,0]))};
    mob.hp=mob.maxHp*=group.length;
    mob.expedition={members:new Set(group.map(q=>q.id)),locked:!!tasks.size,credit:sid=>{
      const q=this.w.sessions.get(sid);
      if(q&&r.players.has(q.record.id)) r.players.set(q.record.id,r.players.get(q.record.id)!+1);
    }};
    for(const q of group) this.active.set(q.record.id,r);
    if(k==='village') {
      mob.patrol=true;
      mob.moveTo(x-6,z);
      mob.wander={x:x+6,z};
    }
    if(k==='pair') {
      const [master,student]=[...group].sort((a,b)=>b.level-a.level);
      this.w.notify(master,'Hộ pháp cho đệ tử '+student.name+' · kích hoạt ấn lục','quest');
      this.w.notify(student,'Cùng sư phụ '+master.name+' hạ Thạch Khôi','quest');
    }
    if(tasks.size) this.cast(r);
  }
  private cast(r:Run) {
    if(!r.tasks.has('stop')&&!r.tasks.has('dodge')) return;
    this.w.combat.monsterSpecial(r.mob,{name:'Địa chấn',radius:5,windup:8,cooldown:10,coef:1.5});
    r.castEnd=r.mob.pendingSpecial!.atTick;
  }
  killed(m:Monster) {
    for(const r of this.active.values()) if(r.mob===m) {
      return this.finish(r,this.w.tick>=r.end?'Hết giờ':r.tasks.size?'Thất bại':'Thắng');
    }
  }
  private finish(r:Run,result:string) {
    if((r.mode==='pair'||r.mode==='guild')&&result==='Thắng'&&[...r.players.values()].filter(n=>n>0).length<2)
      result='Cần hai người góp sức';
    this.w.monsters.removeTemporary(r.mob);
    for(const id of r.players.keys()) this.active.delete(id);
    for(const q of this.w.sessions.values()) {
      const points=r.players.get(q.record.id);
      if(points===undefined) continue;
      this.w.notify(q,modes[r.mode]+' · '+result+' · '+points+' đóng góp','quest');
      if(result!=='Thắng'||!points||!near(q,center(r.mode),30)) continue;
      if(r.mode==='tower') {
        data(q).floor=r.floor;
        this.w.persist(q);
        if(r.floor<3) continue;
      }
      this.award(q,r.mode);
    }
  }
  beforeCombat() {
    for(const [id,r] of this.active) {
      if(!r.tasks.has('dodge') || r.mob.pendingSpecial?.atTick!==this.w.tick) continue;
      for(const p of this.w.sessions.values()) {
        if(p.record.id===id && p.alive && near(p,center(r.mode),15)&&!near(p,center(r.mode),5.5)) {
          r.tasks.delete('dodge');
          r.mob.expedition!.locked=false;
        }
      }
    }
  }
  update() {
    const online=new Map([...this.w.sessions.values()].map(p=>[p.record.id,p]));
    for(const r of new Set(this.active.values())) {
      const members=r.mob.expedition!.members;
      members.clear();
      for(const id of r.players.keys()) {
        const q=online.get(id);
        if(q) members.add(q.id);
      }
      if(this.w.tick>=r.end) {this.finish(r,'Hết giờ');continue;}
      const live=[...members].map(id=>this.w.sessions.get(id)!).filter(p=>p.alive);
      if(members.size===r.players.size&&!live.length) {this.finish(r,'Thất bại');continue;}
      if(r.mode==='village'||r.mode==='guild') {
        if(!live.some(p=>near(p,sites.village,10))) r.ward-=5;
        if(r.ward<=0) {this.finish(r,'Vỡ linh mạch');continue;}
        if(r.mob.state==='idle'&&!r.mob.wander) r.mob.wander={x:sites.village[0]+(r.mob.x<sites.village[0]?6:-6),z:sites.village[1]};
      }
      if(r.castEnd && this.w.tick>=r.castEnd && !r.mob.pendingSpecial) this.cast(r);
    }
    for(const p of online.values()) this.w.send(p,{t:'travel',view:this.view(p)});
  }
}
