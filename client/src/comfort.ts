/** Tùy chọn dễ chịu cho mắt, lưu ở máy. Đọc mỗi khung nên giữ sẵn trong bộ nhớ. */
export interface Comfort {
  /** Bớt lóe sáng, sét không nhấp nháy, trời thiên kiếp không chớp trắng, thân không chớp đỏ dồn dập. */
  reduceFlash: boolean;
  /** Vòng báo đòn quanh giữa màn hình khi mình đứng trong vùng nguy hiểm: chỉ hướng và thời gian còn lại. */
  dangerCue: boolean;
  /** Mũi tên, khoảng cách và cột sáng dẫn đường. Tắt thì tên mục tiêu và dấu trên bản đồ vẫn còn. */
  guide: boolean;
}

const KEY = 'vtl.comfort';

/** Mặc định bớt chớp khi hệ điều hành đã bật giảm chuyển động. */
function initial(): Comfort {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base: Comfort = { reduceFlash: calm, dangerCue: true, guide: true };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Comfort>;
    for (const k of ['reduceFlash', 'dangerCue', 'guide'] as const) if (typeof saved[k] === 'boolean') base[k] = saved[k];
  } catch {
    /* Không có kho lưu hoặc dữ liệu hỏng: dùng mặc định. */
  }
  return base;
}

export const comfort: Comfort = initial();

export function setComfort(change: Partial<Comfort>): void {
  Object.assign(comfort, change);
  try {
    localStorage.setItem(KEY, JSON.stringify(comfort));
  } catch {
    /* Chỉ áp dụng cho lần chơi này. */
  }
}

/** Khoảng cách tối thiểu giữa hai lần chớp đỏ trên cùng một người khi bớt chớp: dưới 3 lần mỗi giây. */
export const CALM_HIT_GAP = 0.4;
/** Phần chớp trời còn lại khi bớt chớp. */
export const CALM_SKY = 0.2;
