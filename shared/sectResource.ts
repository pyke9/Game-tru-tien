export function clampResource(value: number, max: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
}

export function applyOfflineDecay(saved: number, rate: number, sec: number): number {
  return Math.max(0, saved - Math.max(0, rate) * Math.max(0, sec));
}
