import { ACHIEVEMENTS, type AchGroup, type AchievementView } from '../shared/data/achievements';
import type { PlayerSession } from './player';
import type { World } from './world';

export class AchievementSystem {
  constructor(private world: World) {}

  view(p: PlayerSession): AchievementView {
    const a = p.record.achievements;
    if (!a || typeof a !== 'object' || Array.isArray(a)) {
      return p.record.achievements = {earned:[],progress:{},title:null};
    }
    return a;
  }

  check(p: PlayerSession, group: AchGroup, value?: number): void {
    const a = this.view(p);
    const prev = a.progress[group] ?? 0;
    const current = Math.max(prev,value ?? prev+1);
    a.progress[group] = current;
    for (const def of ACHIEVEMENTS) {
      if (def.group !== group || current < def.threshold || a.earned.includes(def.id)) continue;
      a.earned.push(def.id);
      if (def.reward.gold) this.world.items.addGold(p,def.reward.gold);
      for (const item of def.reward.items ?? []) this.world.grantItem(p,item.id,item.n);
      if (def.reward.items || def.reward.gold) this.world.items.changed(p);
      else this.world.persist(p);
      this.world.send(p,{t:'achievement',id:def.titleId});
    }
    if (prev !== current) this.world.persist(p);
  }

  reconcileOnLoad(p: PlayerSession): void {
    const a = this.view(p);
    if (!Array.isArray(a.earned)) a.earned = [];
    a.earned = ACHIEVEMENTS.filter(d => a.earned.includes(d.id)).map(d => d.id);
    if (!a.progress || typeof a.progress !== 'object' || Array.isArray(a.progress)) a.progress = {};
    for (const key of Object.keys(a.progress) as AchGroup[]) {
      const v = a.progress[key];
      if (!Number.isSafeInteger(v) || v! < 0) delete a.progress[key];
    }
    if (!this.unlocked(p,a.title)) a.title = null;
    this.check(p,'level',p.level);
    this.check(p,'enhance',Math.max(0,...Object.values(p.record.enh)));
    this.check(p,'guild',p.guild === null ? 0 : 1);
    this.check(p,'quest',p.record.quests.done.length);
    if (p.record.quests.done.includes('lang_vuong')) this.check(p,'wolf',1);
  }

  private unlocked(p: PlayerSession, id: unknown) {
    return ACHIEVEMENTS.some(d => d.titleId === id && this.view(p).earned.includes(d.id));
  }

  setTitle(p: PlayerSession, id: string | null): void {
    if (id !== null && !this.unlocked(p,id)) return this.world.notify(p,'Danh hiệu chưa mở.','fail');
    this.view(p).title = id;
    this.world.persist(p);
  }
}
