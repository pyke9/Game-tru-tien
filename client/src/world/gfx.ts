import type { GfxQuality } from './environment';

/** Ba mức đồ họa người chơi chọn. Mọi con số của từng mức nằm ở bảng này. */
export type GfxPreset = 'high' | 'medium' | 'low';
export const GFX_ORDER: readonly GfxPreset[] = ['high', 'medium', 'low'];

export interface GfxSettings {
  name: string;
  /** Mức cho các phần chỉ có hai bậc: hạt kỹ năng, chi tiết nhân vật, shader đất và nước. */
  base: GfxQuality;
  /** Trần tỉ lệ điểm ảnh; bộ tự chỉnh có thể hạ xuống tới `minScale` lần khi máy đuối. */
  pixelRatio: number;
  minScale: number;
  /** Chuỗi hậu kỳ (chỉnh màu, tối góc); tắt thì vẽ thẳng ra màn hình. */
  post: boolean;
  msaa: number;
  bloom: boolean;
  /** Cạnh bản đồ bóng; 0 = không bóng. */
  shadowSize: number;
  grass: number;
  /** Bán kính vẽ cây (m) và bán kính cây đổ bóng. */
  trees: number;
  treeShadows: number;
  npcDist: number;
}

export const GFX: Record<GfxPreset, GfxSettings> = {
  high: { name: 'Cao', base: 'high', pixelRatio: 1.5, minScale: 0.6, post: true, msaa: 4, bloom: true, shadowSize: 2048, grass: 1, trees: 240, treeShadows: 60, npcDist: 85 },
  medium: { name: 'Vừa', base: 'low', pixelRatio: 1, minScale: 0.75, post: true, msaa: 2, bloom: false, shadowSize: 1024, grass: 0.5, trees: 160, treeShadows: 32, npcDist: 60 },
  low: { name: 'Thấp', base: 'low', pixelRatio: 1, minScale: 0.75, post: false, msaa: 0, bloom: false, shadowSize: 0, grass: 0.35, trees: 110, treeShadows: 0, npcDist: 42 },
};

/** Dưới mức này trong cả chu kỳ đo thì hạ độ phân giải, trên mức kia thì nâng lại. */
export const ADAPT = { period: 1.5, lowFps: 40, highFps: 56, step: 0.1 } as const;

/**
 * Tự chỉnh độ phân giải theo tốc độ khung hình. Mỗi lần nâng lên mà lại bị hụt thì ghi nhớ trần đó,
 * nhờ vậy hình không nhảy qua lại giữa hai mức.
 */
export class ResolutionGovernor {
  scale = 1;
  private ceiling = 1;
  private time = 0;
  private frames = 0;
  private raised = false;

  constructor(private min: number) {}

  /** Trả về true khi `scale` vừa đổi. Khung hình quá dài (chuyển tab, tải cảnh) bị bỏ qua. */
  frame(dt: number): boolean {
    if (dt <= 0 || dt > 0.25) return false;
    this.time += dt;
    this.frames++;
    if (this.time < ADAPT.period) return false;
    const fps = this.frames / this.time;
    this.time = this.frames = 0;
    const before = this.scale;
    if (fps < ADAPT.lowFps) {
      if (this.raised) this.ceiling = Math.max(this.min, this.scale - ADAPT.step);
      this.scale = Math.max(this.min, this.scale - (fps < ADAPT.lowFps * 0.6 ? 2 : 1) * ADAPT.step);
      this.raised = false;
    } else if (fps > ADAPT.highFps && this.scale < this.ceiling) {
      this.scale = Math.min(this.ceiling, this.scale + ADAPT.step);
      this.raised = true;
    } else this.raised = false;
    this.scale = Math.round(this.scale * 100) / 100;
    return this.scale !== before;
  }
}
