import type { EffectDef, BuffStat } from '../combat';
import { SECTS } from './sects';
import type { SkillDef, SkillFx, SkillTarget } from './skills';

type Move = { target: SkillTarget; fx: SkillFx; effects: EffectDef[] };
const move = (target: SkillTarget, fx: SkillFx, ...effects: EffectDef[]): Move => ({ target, fx, effects });
const hit = (coef: number, hits = 1): EffectDef => ({ type: 'damage', coef, hits });
const shield = (pctMaxHp: number): EffectDef => ({ type: 'shield', pctMaxHp, duration: 8 });
const heal = (coef: number): EffectDef => ({ type: 'heal', coef });
const poison = (coef: number): EffectDef => ({ type: 'dot', coef, duration: 6 });
const buff = (stat: BuffStat, pct: number, name: string): EffectDef => ({ type: 'buff', stat, pct, name, duration: 8 });
const field = (effect: EffectDef): EffectDef => ({ type: 'deploy', effect, radius: 7, tickSec: 1, duration: 6 });
const ghost = (maxAlive: number): EffectDef => ({ type: 'summon', summonId: 'hon_ma', durationSec: 20, count: maxAlive, maxAlive });
const strike = (coef: number, hits = 1) => move('enemy', 'heavy_slash', hit(coef, hits));
const wave = (...e: EffectDef[]) => move('enemy_area', 'ring', ...e);
const aid = (...e: EffectDef[]) => move('ally_area', 'heal', ...e);
const guard = (...e: EffectDef[]) => move('self', 'shield', ...e);
const drain = (coef: number, pct: number) => move('self_area', 'ring', hit(coef), { type: 'lifesteal', pct });

// Each row follows the order of skillIds in the corresponding path.
const moves: Record<string, [Move, Move, Move]> = {
  pha_quan: [strike(2.8), move('enemy', 'slash', hit(2), buff('damageTaken', 20, 'Phá giáp')), strike(1.5, 4)],
  kiem_tran: [wave(hit(1, 2)), wave(hit(0.8, 4)), wave(hit(4), { type: 'root', duration: 2 })],
  kiem_tam: [guard(shield(25)), guard(heal(2), shield(12)), guard(shield(40), { type: 'cleanse' })],
  bat_dong: [guard(buff('damageTaken', -35, 'Như Sơn')), move('ally', 'shield', { type: 'guard', pct: 30, duration: 8 }), guard(shield(50), buff('damageTaken', -50, 'Kim Thân'))],
  phuc_ma: [strike(1.2, 2), move('self_area', 'stun', hit(2), { type: 'stun', duration: 1 }), wave(hit(4), { type: 'taunt' })],
  tu_bi: [aid(heal(1.6)), aid({ type: 'cleanse' }), aid(heal(3), shield(20))],
  bat_quai: [move('enemy', 'stun', hit(1.5), { type: 'root', duration: 3 }), move('enemy', 'stun', { type: 'silence', duration: 2 }), wave(field({ type: 'slow', pct: 50, duration: 2 }), hit(3))],
  ngu_hanh: [move('enemy', 'bolt', hit(2.6)), wave(hit(0.65, 5)), wave(field(hit(0.8)))],
  thien_dien: [aid(field({ type: 'mana', pct: 5 })), move('ally', 'shield', shield(30)), aid(field(heal(0.6)), shield(18))],
  hoi_xuan: [move('ally', 'heal', heal(3)), aid(field(heal(0.55))), aid({ type: 'revive', windowSec: 5, pct: 35 }, heal(2))],
  co_vu: [aid(buff('damageDealt', 15, 'Chiến Khúc')), aid(buff('moveSpeed', 25, 'Tật Phong')), aid(heal(2), buff('damageDealt', 25, 'Huyền Âm'))],
  loan_am: [move('enemy', 'stun', { type: 'confuse', duration: 2 }), move('enemy', 'bolt', hit(2.4), buff('damageDealt', -20, 'Đoạn Huyền')), wave(hit(3), { type: 'slow', pct: 45, duration: 4 })],
  van_doc: [move('enemy', 'bolt', poison(0.5)), wave(poison(0.4)), wave(hit(2), poison(0.7))],
  bach_quy: [move('self', 'buff', ghost(3)), guard(shield(25)), move('self', 'buff', ghost(1), buff('damageDealt', 30, 'Quỷ Vương'))],
  huyet_te: [guard({ type: 'sacrifice', pct: 15 }, buff('damageDealt', 30, 'Huyết Tế')), drain(2, 60), drain(4, 80)],
  am_sat: [strike(3), move('enemy', 'stun', { type: 'mark', pct: 40, duration: 8 }), strike(6.5)],
  lien_hoan: [strike(0.7, 4), guard(buff('moveSpeed', 35, 'Phong Hành')), wave(hit(0.8, 6))],
  doc_nhan: [move('enemy', 'slash', hit(1), poison(0.3)), move('enemy', 'stun', { type: 'bind', duration: 3 }), move('enemy', 'slash', hit(3), poison(0.65))],
};

export const DAO_SKILLS: SkillDef[] = SECTS.flatMap(sect => sect.daoPaths.flatMap(path =>
  moves[path.id].map(({ fx, target, effects }, i) => {
    const ultimate = i === 2;
    const amount = sect.resource.perGenerate;
    const resource: EffectDef = ultimate ? { type: 'resource_cost', amount: 2 * amount } : { type: 'resource_gen', amount };
    return {
      id: path.skillIds[i], name: path.skillNames[i], sectId: sect.id, daoId: path.id,
      slot: 6 + i, unlockLevel: [31, 38, 46][i], ultimate, fx, target,
      damageType: sect.damageType, mpCost: [28, 36, 60][i], cooldown: [10, 16, 40][i],
      castTime: ultimate ? 1 : 0, range: target.startsWith('self') ? 0 : sect.damageType === 'physical' && target === 'enemy' ? 4 : 18,
      radius: target.endsWith('_area') ? 7 : undefined, effects: [...effects, resource],
      description: (ultimate ? 'Tuyệt kỹ ' : '') + path.name + '.',
    };
  })));
