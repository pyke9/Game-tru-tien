/** Mức hiển thị Sect_Resource cho người chơi ở xa: rỗng, dưới nửa, từ nửa tới gần đầy, đầy. */
export type ResourceLevel = 0 | 1 | 2 | 3;

export const RESOURCE_VIS_INTERVAL_MS = 500;

/** Chuyển giá trị chính xác sang một trong bốn mức hiển thị, an toàn với đầu vào không hữu hạn. */
export function resourceLevel(value: number, max: number): ResourceLevel {
  if (!(Number.isFinite(value) && Number.isFinite(max)) || max <= 0 || value <= 0) return 0;
  if (value >= max) return 3;
  return value < max * 0.5 ? 1 : 2;
}

interface ThrottleState {
  sent: ResourceLevel | null;
  sentAt: number;
  pending: ResourceLevel | null;
}

/**
 * Chỉ phát khi mức đổi, tối đa hai lần mỗi giây cho từng Player. Nếu mức đổi nhiều lần trong cửa sổ
 * khóa, `flush` chỉ phát mức cuối cùng và bỏ pending nếu nó quay lại đúng mức đã gửi.
 */
export class ResourceVisThrottle {
  private states = new Map<number, ThrottleState>();

  update(id: number, level: ResourceLevel, nowMs: number): ResourceLevel | null {
    const now = Number.isFinite(nowMs) ? nowMs : 0;
    let state = this.states.get(id);
    if (!state) {
      state = { sent: level, sentAt: now, pending: null };
      this.states.set(id, state);
      return level;
    }
    if (level === state.sent) {
      state.pending = null;
      return null;
    }
    if (now - state.sentAt >= RESOURCE_VIS_INTERVAL_MS) {
      state.sent = level;
      state.sentAt = now;
      state.pending = null;
      return level;
    }
    state.pending = level;
    return null;
  }

  flush(nowMs: number): [number, ResourceLevel][] {
    const now = Number.isFinite(nowMs) ? nowMs : 0;
    const out: [number, ResourceLevel][] = [];
    for (const [id, state] of this.states) {
      if (state.pending === null || now - state.sentAt < RESOURCE_VIS_INTERVAL_MS) continue;
      state.sent = state.pending;
      state.pending = null;
      state.sentAt = now;
      out.push([id, state.sent]);
    }
    return out;
  }

  remove(id: number): void {
    this.states.delete(id);
  }

  clear(): void {
    this.states.clear();
  }
}
