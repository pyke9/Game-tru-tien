export const MAX_VOICES = 24;

export type FxRelation = 'self' | 'targetsSelf' | 'party' | 'other';

export const VOICE_PRIORITY: Readonly<Record<FxRelation, 0 | 1 | 2 | 3>> = {
  other: 0,
  party: 1,
  targetsSelf: 2,
  self: 3,
};

export interface ActiveVoice {
  priority: number;
  startedAt: number;
}

/** Tiếng báo đòn của quái: không bị chiêu nào giành chỗ. */
export const THREAT_PRIORITY = 4;

/** Pick the lowest-priority voice, then the oldest voice among equal priorities. */
export function pickVoiceToSteal(active: readonly ActiveVoice[], incoming: number): number | null {
  if (active.length === 0) return null;
  let candidate = 0;
  for (let i = 1; i < active.length; i++) {
    const voice = active[i];
    const selected = active[candidate];
    if (voice.priority < selected.priority || (voice.priority === selected.priority && voice.startedAt < selected.startedAt)) {
      candidate = i;
    }
  }
  return incoming < active[candidate].priority ? null : candidate;
}

/** Distance attenuation for skill audio. Party and unrelated effects are quieter. */
export function skillVolume(dist: number, rel: FxRelation): number {
  if (!Number.isFinite(dist) || dist >= 60) return 0;
  const normalized = Math.max(0, dist) / 60;
  const base = (1 - normalized) ** 2;
  return rel === 'party' || rel === 'other' ? base * 0.5 : base;
}
