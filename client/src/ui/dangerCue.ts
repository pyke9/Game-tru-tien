/** Hướng màn hình (rad, 0 là phía trên, theo chiều kim đồng hồ) từ mình tới nguồn nguy hiểm, theo góc camera. */
export function screenAngle(src: { x: number; z: number }, me: { x: number; z: number }, yaw: number): number {
  const [dx, dz] = [src.x - me.x, src.z - me.z];
  return Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw));
}

/** Vòng báo đòn: thay tiếng báo khi tắt tiếng hoặc vệt trên đất bị che. Vòng cạn dần, hết vòng là lúc đòn ra; không nhấp nháy. */
export class DangerCue {
  private readonly el = document.createElement('div');
  private shown = false;

  constructor(root: HTMLElement) {
    this.el.className = 'danger-cue';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = '<i class="danger-ring"></i><i class="danger-arrow"></i><b>Né</b>';
    root.append(this.el);
  }

  update(threat: { x: number; z: number; left: number } | null, me: { x: number; z: number }, yaw: number): void {
    if (!!threat !== this.shown) {
      this.shown = !!threat;
      this.el.classList.toggle('on', this.shown);
    }
    if (!threat) return;
    this.el.style.setProperty('--left', `${(threat.left * 360).toFixed(1)}deg`);
    this.el.style.setProperty('--turn', `${screenAngle(threat, me, yaw).toFixed(3)}rad`);
  }

  dispose(): void {
    this.el.remove();
  }
}
