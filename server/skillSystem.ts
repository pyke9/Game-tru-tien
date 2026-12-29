import { getSkill, sectSkills, type SkillDef } from '../shared/data/skills';
import { harmonize } from '../shared/elements';
import { removeItem } from '../shared/inventory';
import { maxSkillLevel, skillUpgradeCost, skillResetCost, scaledSkill } from '../shared/skillScaling';
import type { PlayerSession } from './player';
import { secToTicks } from './units';

type Actor = Pick<PlayerSession, 'record' | 'sect' | 'level'>;

function unspent(p: Actor): number {
  return p.level - 1 - Object.values(p.record.skillLevels ?? {}).reduce((n, lv) => n + lv - 1, 0);
}

function verify(p: Actor): null {
  const points = unspent(p);
  if (points !== p.record.skillPoints || points < 0) throw new Error('Invalid skill point balance');
  return null;
}

export class SkillSystem {
  constructor(private now: () => number, private cleanup: (p: PlayerSession, dao: string) => void) {}

  private validPath(p: Actor, id: string): boolean {
    return p.sect.daoPaths.some(d => d.id === id);
  }

  // Old saves may lack the entire skill tree. Only retain unlocked skills and legal ranks.
  restore(p: Actor): void {
    const r = p.record;
    if (p.level < 31 || !r.dao || !this.validPath(p, r.dao)) r.dao = null;
    if (!Number.isSafeInteger(r.skillResets) || r.skillResets! < 0) r.skillResets = 0;
    const saved = r.skillLevels ?? {};
    r.skillLevels = {};
    for (const sk of sectSkills(p.sect.id, r.dao)) {
      this.onSkillUnlocked(p, sk);
      const lv = saved[sk.id];
      if (sk.slot && r.skillLevels[sk.id] && Number.isInteger(lv) && lv > 1 && lv <= maxSkillLevel(p.level)) {
        r.skillLevels[sk.id] = lv;
      }
    }
    if (unspent(p) < 0) for (const id of Object.keys(r.skillLevels)) r.skillLevels[id] = 1;
    r.skillPoints = unspent(p);
    verify(p);
  }

  onSkillUnlocked(p: Actor, sk: SkillDef): void {
    if (sk.sectId !== p.sect.id || sk.unlockLevel > p.level || (sk.daoId && sk.daoId !== p.record.dao)) return;
    (p.record.skillLevels ??= {})[sk.id] ??= 1;
  }

  grantPointOnLevel(p: Actor): void {
    this.restore(p);
  }

  chooseDao(p: PlayerSession, id: string): string | null {
    if (p.level < 31) return 'Cần cấp 31 để chọn Đạo.';
    if (p.record.dao) return 'Đã chọn Đạo. Dùng Tẩy Tủy Đan để đổi.';
    if (!this.validPath(p, id)) return 'Đạo không thuộc môn phái.';
    p.record.dao = id;
    this.restore(p);
    return null;
  }

  upgrade(p: PlayerSession, id: string): string | null {
    const r = p.record;
    const sk = getSkill(id);
    if (!sk || sk.sectId !== p.sect.id || sk.unlockLevel > p.level || (sk.daoId && sk.daoId !== r.dao)) return 'Kỹ năng chưa mở.';
    if (!sk.slot) return 'Không thể nâng đòn đánh thường.';
    const level = r.skillLevels?.[id] ?? 1;
    if (level >= maxSkillLevel(p.level)) return 'Đã đạt giới hạn cấp kỹ năng.';
    if (!r.skillPoints) return 'Không đủ điểm kỹ năng.';
    const gold = skillUpgradeCost(level + 1, p.level);
    if (r.gold < gold) return 'Không đủ vàng.';
    r.gold -= gold;
    r.skillPoints--;
    r.skillLevels![id] = level + 1;
    return verify(p);
  }

  private blocked(p: PlayerSession): string | null {
    if (p.cast) return 'Đang vận công.';
    if (this.now() - p.lastCombatTick < secToTicks(6)) return 'Cần rời giao tranh 6 giây.';
    return null;
  }

  switchDao(p: PlayerSession, id: string): string | null {
    const old = p.record.dao;
    if (p.level < 31 || !old || old === id || !this.validPath(p, id)) return 'Cần chọn một Đạo khác của môn phái.';
    const reason = this.blocked(p);
    if (reason) return reason;
    if (!removeItem(p.record.bag, 'tay_tuy_dan', 1)) return 'Cần 1 Tẩy Tủy Đan.';
    this.cleanup(p, old);
    p.record.dao = id;
    this.restore(p);
    return null;
  }

  resetPoints(p: PlayerSession): string | null {
    const reason = this.blocked(p);
    if (reason) return reason;
    const r = p.record;
    const times = r.skillResets ?? 0;
    const gold = skillResetCost(p.level, times);
    if (r.gold < gold) return 'Không đủ vàng đặt lại kỹ năng.';
    if (r.dao) this.cleanup(p, r.dao);
    r.gold -= gold;
    r.skillResets = times + 1;
    r.skillLevels = {};
    this.restore(p);
    return null;
  }

  effective(p: Actor, sk: SkillDef): SkillDef {
    return harmonize(scaledSkill(sk, p.record.skillLevels?.[sk.id] ?? 1), p.record.root);
  }
}
