import { ALTAR, MASTER, TRIAL_LEVEL, atAltar, episodes, hasRelic, type JourneyView, type Stage, type Trial } from '../shared/journey';
import { spawnState } from '../shared/movement';
import type { Heightfield } from '../shared/terrain';
import type { World } from './world';
import type { Monster } from './monsters';
import type { PlayerSession } from './player';
import { dist2, secToTicks } from './units';

interface Run {
  kind: Trial;
  until: number;
  wave: number;
  mob?: Monster;
  bolt?: JourneyView['bolt'];
  flown?: boolean;
  ward?: number;
  nextHit?: number;
}
const site = (kind: Trial) => kind === 'lightning' || kind === 'demon' ? ALTAR :
  kind === 'flight' ? MASTER : episodes[kind][2];

// Only narrative checkpoints are saved. A running encounter belongs to one live session.
export class JourneySystem {
  private runs = new Map<number, Run>();
  private retry = new Map<number, { x:number; z:number }>();
  private nextAction = new Map<number, number>();
  constructor(private world: World, private hf: Heightfield) {}

  view(p: PlayerSession): JourneyView | undefined {
    const j = p.record.journey;
    if (!j) return;
    const r = this.runs.get(p.id);
    return r ? { ...j, trial:r.kind, enemy:r.mob?.id, until:r.until, wave:r.wave, bolt:r.bolt, ward:r.ward } : j;
  }

  flyingLesson(p: PlayerSession) { return this.runs.get(p.id)?.kind === 'flight'; }
  private save(p: PlayerSession) {
    this.world.persist(p);
    this.world.quests.sendLog(p);
  }
  private advance(p: PlayerSession, stage: Stage, text: string) {
    p.record.journey!.stage = stage;
    // Cả hai nhánh gặp đội cứu viện một lần. Sư phụ lại tiếp sức khi mở trận pháp.
    if (stage === 'chief' || stage === 'defend') {
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      text += ' Đã hồi đầy sinh lực và linh lực.';
    }
    this.save(p);
    this.world.notify(p, text, 'quest');
  }
  private land(p: PlayerSession, point: {x:number;z:number}) {
    p.inputs.length = 0;
    p.state = spawnState(this.hf,point.x,point.z);
    p.auto = null;
    p.cast = null;
  }
  private clear(p: PlayerSession) {
    const run = this.runs.get(p.id);
    if (run?.mob) this.world.monsters.removeTemporary(run.mob);
    this.runs.delete(p.id);
    if (run?.kind === 'flight') this.land(p,MASTER);
  }
  disconnect(p: PlayerSession) {
    this.clear(p);
    this.nextAction.delete(p.id);
    this.retry.delete(p.id);
  }
  death(p: PlayerSession, killer: number | undefined) {
    const run = this.runs.get(p.id);
    if (run?.mob && run.mob.id === killer) this.retry.set(p.id,site(run.kind));
    this.clear(p);
  }
  revive(p: PlayerSession) {
    const point = this.retry.get(p.id);
    if (!point) return false;
    this.retry.delete(p.id);
    this.land(p,point);
    return true;
  }

  action(p: PlayerSession, expected: unknown, action: unknown) {
    const j = p.record.journey;
    const tick = this.world.tick;
    if (!j || !p.alive || expected !== j.stage || typeof action !== 'string'
        || tick < (this.nextAction.get(p.id) ?? 0)) return;
    this.nextAction.set(p.id,tick+4);
    const run = this.runs.get(p.id);
    if (action === 'pause' || action === 'resume') {
      this.clear(p);
      j.paused = action === 'pause';
      delete j.altar;
      return this.save(p);
    }
    if (action === 'cancel') return this.clear(p);
    if (action === 'off' || action === 'ember' || action === 'jade' || action === 'storm') {
      if (!hasRelic(j) || (action === 'storm' && j.stage !== 'done') || p.cast) return;
      if (j.relic === 'jade' && action !== 'jade') this.world.combat.removeStatuses(p,s=>s.key==='jade_relic:shield');
      j.relic = action === 'off' ? undefined : action;
      return this.save(p);
    }
    if (j.paused || run || p.state.flying || !p.state.grounded || p.tradeWith !== null) return;
    if (action === 'altar' || action === 'story') {
      if (p.level < TRIAL_LEVEL || j.ascended) return;
      j.altar = action === 'altar';
      return this.save(p);
    }
    if (atAltar(j,p.level) !== (action === 'ascend')) return;
    const point = action === 'ascend' ? ALTAR : episodes[j.stage][2];
    if (dist2(p.state,point) > 4) return this.world.notice(p,'Hãy đến gần cột sáng và đáp xuống.');
    if (action === 'ascend') {
      if (p.level >= TRIAL_LEVEL && !j.ascended) this.begin(p,'lightning');
      return;
    }
    switch (j.stage) {
      case 'alarm':
        if (action === 'start') this.advance(p,'boar','Lý Tuần Sơn: Nanh thú đã tới cổng tây. Dụ nó lao qua người!');
        break;
      case 'boar': case 'gate': case 'chief': case 'defend':
        if (action === 'start') this.begin(p,j.stage);
        break;
      case 'choice':
        if (action !== 'rescue' && action !== 'gate') return;
        j.branch = action;
        this.advance(p,action,action === 'gate' ? 'Lý Tuần Sơn giao cổng thôn cho bạn.' : 'Lý Tuần Sơn trao bạn băng vải.');
        break;
      case 'rescue':
        if (action === 'start') this.advance(p,'chief','Người được cứu chỉ về phía Nanh Chúa. Hạ nó để cứu thôn!');
        break;
      case 'mentor':
        if (action === 'start') this.begin(p,'flight');
        break;
      case 'seal': {
        if (!['earth','human','sky'].includes(action)) return;
        const index = j.seal ?? 0;
        if (['sky','earth','human'][index] !== action) {
          j.seal = 0;
          this.world.notice(p,'Trận pháp khép lại. Hãy bắt đầu từ Thiên.');
        } else if (index === 2) {
          delete j.seal;
          j.relic = 'ember';
          return this.advance(p,'defend','Vân Hạc cho mượn Hỏa Ấn và Ngọc Hộ Thân. Dùng chiêu số 2 để kích hoạt.');
        } else j.seal = index+1;
        this.save(p);
        break;
      }
      case 'fox':
        if (action !== 'friend' && action !== 'elder') return;
        j.fox = action;
        this.advance(p,action,action === 'friend' ? 'Yêu hồ tặng bạn nửa quyển lụa và hẹn ở lôi đài.' : 'Bạn nhặt được nửa quyển lụa bên bẫy. Hãy đưa Vân Hạc xem.');
        break;
      case 'friend': case 'elder':
        if (action === 'start') this.advance(p,'scroll',j.fox === 'friend' ? 'Yêu hồ nhận ra ân nhân và dẫn bạn về bia đá.' : 'Vân Hạc giải mật thư của bạn. Tới bia đá tìm mảnh còn lại.');
        break;
      case 'scroll':
        if (action === 'start') this.advance(p,'done','Ghép đủ hai tàn quyển. Bạn có thể xem và trang bị Thiên Lôi Quyết.');
        break;
    }
  }

  private begin(p: PlayerSession, kind: Trial) {
    const run: Run = { kind, wave:1, until:this.world.tick+secToTicks(kind === 'flight' ? 45 : 90) };
    this.runs.set(p.id,run);
    if (kind === 'lightning') this.warn(p,run);
    else if (kind !== 'flight') {
      if (kind === 'gate' || kind === 'defend') run.ward = 5;
      this.spawn(p,run);
    }
  }

  private spawn(p: PlayerSession, r: Run) {
    const pos = site(r.kind);
    const id = r.kind === 'boar' || r.kind === 'chief' ? 'da_tru' : r.kind === 'gate' ? 'thanh_lang' : 'hac_lang';
    const level = r.kind === 'demon' ? 16 : Math.min(5,p.level);
    const m = this.world.monsters.spawnAt(id,level,pos.x,pos.z+6)!;
    m.trialOwner = p.id;
    m.trialChief = r.kind === 'chief';
    if (m.trialChief || r.kind === 'demon') m.hp = m.maxHp *= 3;
    m.state = 'chase';
    m.addThreat(p.id,1);
    r.mob = m;
    r.nextHit = this.world.tick + secToTicks(6);
  }

  killed(p: PlayerSession, mob: Monster) {
    const r = this.runs.get(p.id);
    if (!r || r.mob !== mob) return;
    this.world.monsters.removeTemporary(mob);
    r.mob = undefined;
    if (r.ward && r.wave === 1) {
      r.wave++;
      this.spawn(p,r);
      return;
    }
    this.clear(p);
    switch (r.kind) {
      case 'boar':
        if (mob.avoidedCharge) this.advance(p,'choice','Bạn đã tránh được cú húc. Hãy quyết định cách cứu thôn.');
        else this.world.notice(p,'Hãy thử lại và né đường húc trước khi hạ Dã Trư.');
        break;
      case 'gate': this.advance(p,'chief','Lý Tuần Sơn: Cổng đã vững! Nay tới lượt Nanh Chúa.'); break;
      case 'chief': this.advance(p,'mentor','Thôn đã yên. Vân Hạc chờ bạn ở quảng trường.'); break;
      case 'defend': this.advance(p,'fox','Một tiếng tru xé gió. Hắc Phong Lang Vương đang truy tìm cuộn lụa!'); break;
      case 'demon':
        if (!p.record.journey!.ascended) {
          p.record.journey!.ascended = true;
          delete p.record.journey!.altar;
          this.world.grantExp(p, 1000);
          this.save(p);
          this.world.notify(p,'Độ kiếp Trúc Cơ thành công! Nhận 1.000 kinh nghiệm.','quest');
        }
        break;
    }
  }

  private warn(p: PlayerSession, r: Run) {
    r.bolt = { x:p.state.x, z:p.state.z, at:this.world.tick+secToTicks(1.8) };
  }

  update(p: PlayerSession) {
    const r = this.runs.get(p.id);
    if (!r) return;
    const now = this.world.tick;
    const point = site(r.kind);
    const fail = (reason: string) => {
      this.clear(p);
      this.world.notice(p,reason + ' Có thể thử lại ngay.');
    };
    if (now >= r.until) return fail('Hết giờ.');
    if (r.kind === 'flight') {
      const end = episodes.seal[2];
      if (p.state.flying) r.flown = true;
      const dx = end.x - MASTER.x, dz = end.z - MASTER.z;
      const t = Math.max(0, Math.min(1, ((p.state.x-MASTER.x)*dx+(p.state.z-MASTER.z)*dz)/(dx*dx+dz*dz)));
      if (dist2(p.state,{x:MASTER.x+t*dx,z:MASTER.z+t*dz}) > 18) return fail('Bạn đã rời đường kiếm.');
      if (r.flown && p.state.flying && dist2(p.state,end) < 5) {
        this.runs.delete(p.id);
        this.land(p,end);
        this.advance(p,'seal','Sư phụ đã thu kiếm. Đọc văn bia để mở động phủ.');
      }
      return;
    }
    if (p.state.flying || dist2(p.state,point) > 16 || r.mob?.evading) return fail('Bạn đã rời thử thách.');
    if (r.kind === 'boar' && r.mob?.avoidedCharge) {
      this.clear(p);
      return this.advance(p,'choice','Bạn đã tránh cú húc. Cổng và dân làng đều cần giúp!');
    }
    if (r.ward && r.mob && now >= r.nextHit!) {
      r.nextHit = now + secToTicks(4);
      if (--r.ward === 0) return fail('Kết giới đã vỡ.');
    }
    if (r.kind !== 'lightning') return;
    if (!r.bolt && now >= r.nextHit!) this.warn(p,r);
    if (!r.bolt || now < r.bolt.at) return;
    if (dist2(p.state,r.bolt) <= 3) return fail('Thiên lôi đánh trúng.');
    delete r.bolt;
    if (r.wave === 3) {
      r.kind = 'demon';
      this.spawn(p,r);
    } else {
      r.wave++;
      r.nextHit = now+secToTicks(2);
    }
  }
}
