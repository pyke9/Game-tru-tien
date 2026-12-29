/** Trạng thái bàn phím và chuột. Phím dùng KeyboardEvent.code nên không phụ thuộc bộ gõ tiếng Việt. */
export class Input {
  readonly keys = new Set<string>();
  mouseLeft = false;
  mouseRight = false;
  dragX = 0;
  dragY = 0;
  wheel = 0;
  private pressHandlers = new Map<string, () => void>();
  private clickHandler: ((x: number, y: number, button: number) => void) | null = null;
  private downX = 0;
  private downY = 0;
  private dragDist = 0;

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    target.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    target.addEventListener('wheel', this.onWheel, { passive: false });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Gỡ mọi listener (khi rời game về sảnh). */
  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.target.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.target.removeEventListener('wheel', this.onWheel);
    this.pressHandlers.clear();
    this.clickHandler = null;
  }

  /** Click (nhấn rồi thả mà gần như không kéo) lên vùng game: dùng để chọn mục tiêu. */
  onClick(fn: (x: number, y: number, button: number) => void): void {
    this.clickHandler = fn;
  }

  /** Gọi fn một lần mỗi khi phím được nhấn xuống (không lặp khi giữ phím). */
  bindSkillSlots(use: (slot: number) => void): void {
    for (let slot = 0; slot <= 8; slot++) this.onPress('Digit' + (slot + 1), () => use(slot));
  }

  onPress(code: string, fn: () => void): void {
    this.pressHandlers.set(code, fn);
  }

  down(...codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  /** Lấy lượng kéo chuột tích lũy từ lần gọi trước rồi đặt lại về 0. */
  consumeDrag(): [number, number] {
    const d: [number, number] = [this.dragX, this.dragY];
    this.dragX = this.dragY = 0;
    return d;
  }

  consumeWheel(): number {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  private isTyping(e: Event): boolean {
    const el = e.target as HTMLElement | null;
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isTyping(e)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F2', 'F3', 'F4', 'Tab', 'Enter'].includes(e.code)) e.preventDefault();
    if (!e.repeat) this.pressHandlers.get(e.code)?.();
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => {
    this.keys.clear();
    this.mouseLeft = this.mouseRight = false;
  };
  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 0) this.mouseLeft = true;
    if (e.button === 2) this.mouseRight = true;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.dragDist = 0;
  };
  private onMouseUp = (e: MouseEvent) => {
    const wasDown = (e.button === 0 && this.mouseLeft) || (e.button === 2 && this.mouseRight);
    if (e.button === 0) this.mouseLeft = false;
    if (e.button === 2) this.mouseRight = false;
    if (wasDown && this.dragDist < 6 && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) < 6) {
      this.clickHandler?.(e.clientX, e.clientY, e.button);
    }
  };
  private onMouseMove = (e: MouseEvent) => {
    if (this.mouseLeft || this.mouseRight) {
      this.dragX += e.movementX;
      this.dragY += e.movementY;
      this.dragDist += Math.abs(e.movementX) + Math.abs(e.movementY);
    }
  };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.wheel += Math.sign(e.deltaY);
  };
}
