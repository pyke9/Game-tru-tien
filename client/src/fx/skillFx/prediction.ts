import type { StatusType } from '../../../../shared/combat';
import type { SkillDef } from '../../../../shared/data/skills';
import type { SelfCombat } from '../../../../shared/protocol';

export const PREDICTION_TIMEOUT = 0.3;
export const PREDICTION_CANCEL_BLEND = 0.15;

export type PredictionOutcome = 'pending' | 'confirmed' | 'cancel';

type PredictionCombat = Pick<SelfCombat, 'mp' | 'resource' | 'cds' | 'gcd' | 'st'> & { now?: number; tick?: number };

const DISABLING: ReadonlySet<StatusType | 'silence'> = new Set(['stun', 'root', 'silence']);

/** Client-side eligibility only. The server remains authoritative. */
export function predictable(skill: Pick<SkillDef, 'id' | 'castTime' | 'mpCost'> & Partial<Pick<SkillDef, 'effects'>>, me: PredictionCombat): boolean {
  const now = Number.isFinite(me.now) ? me.now! : Number.isFinite(me.tick) ? me.tick! : 0;
  const cooldownEnd = Number.isFinite(me.cds[skill.id]) ? me.cds[skill.id] : 0;
  const gcdEnd = Number.isFinite(me.gcd) ? me.gcd : 0;
  return (
    skill.castTime === 0 &&
    me.mp >= skill.mpCost &&
    (me.resource?.value ?? 0) >= (skill.effects?.reduce((sum, e) =>
      e.type === 'resource_cost' ? sum + e.amount : sum, 0) ?? 0) &&
    cooldownEnd <= now &&
    gcdEnd <= now &&
    !me.st.some((status) => DISABLING.has(status.type))
  );
}

export function predictionOutcome(
  pressAt: number,
  useAt: number | null,
  rejectedAt: number | null,
  now: number,
): PredictionOutcome {
  const pressed = Number.isFinite(pressAt) ? pressAt : now;
  const deadline = pressed + PREDICTION_TIMEOUT;
  const use = useAt !== null && Number.isFinite(useAt) ? useAt : null;
  const rejected = rejectedAt !== null && Number.isFinite(rejectedAt) ? rejectedAt : null;

  if (use !== null && use <= deadline && (rejected === null || use <= rejected)) return 'confirmed';
  if (rejected !== null && (use === null || rejected < use)) return 'cancel';
  return now >= deadline ? 'cancel' : 'pending';
}
