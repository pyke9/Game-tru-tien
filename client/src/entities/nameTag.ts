import * as THREE from 'three';

/** Bảng tên nổi trên đầu, vẽ bằng canvas. */
/** Bảng tên: dòng bang hội (nếu có) ở trên, tên ở giữa, môn phái/cấp ở dưới. Phần dưới cùng luôn ở cùng độ cao. */
export function createNameTag(name: string, sub: string, color = '#ffffff', guild?: string | null, guildEnemy = false, title?: string, badge?: { text: string; color: string }): THREE.Sprite {
  const scale = 2;
  const top = (guild ? 22 : 0) + (title ? 22 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = 256 * scale;
  canvas.height = (64 + top) * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  if (guild) {
    ctx.font = '600 15px "Segoe UI", "Noto Sans", sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    // Bang đang bang chiến với bang mình: đỏ, có dấu kiếm.
    const label = guildEnemy ? `⚔ «${guild}» ⚔` : `«${guild}»`;
    ctx.strokeText(label, 128, 16);
    ctx.fillStyle = guildEnemy ? '#ff6a5a' : '#7fe3c4';
    ctx.fillText(label, 128, 16);
    ctx.translate(0, 22);
  }
  if (title) {
    ctx.font = '600 16px "Segoe UI", sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#231509';
    ctx.fillStyle = '#ffe090';
    ctx.strokeText(title,128,17);
    ctx.fillText(title,128,17);
    ctx.translate(0,22);
  }
  ctx.font = '600 22px "Segoe UI", "Noto Sans", sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(name, 128, 28);
  ctx.fillStyle = color;
  ctx.fillText(name, 128, 28);
  ctx.font = '15px "Segoe UI", "Noto Sans", sans-serif';
  ctx.lineWidth = 3;
  // Dấu hệ ngũ hành đứng sau cấp: chữ có màu, cả cụm vẫn canh giữa.
  const tail = badge ? ' · ' + badge.text : '';
  const x = 128 - ctx.measureText(tail).width / 2;
  ctx.strokeText(sub, x, 50);
  ctx.fillStyle = '#e8d9a8';
  ctx.fillText(sub, x, 50);
  if (badge) {
    const at = 128 + ctx.measureText(sub).width / 2;
    ctx.strokeText(tail, at, 50);
    ctx.fillStyle = badge.color;
    ctx.fillText(tail, at, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  const h = (0.8 * (64 + top)) / 64;
  sprite.scale.set(3.2, h, 1);
  // Giữ mép dưới cố định: dịch tâm lên khi có thêm dòng bang.
  sprite.center.set(0.5, 0.5 * (0.8 / h));
  sprite.renderOrder = 10;
  return sprite;
}

/** Thanh máu nổi trên đầu: một sprite vẽ bằng canvas, chỉ vẽ lại khi % máu đổi. */
export class HpBar {
  readonly sprite: THREE.Sprite;
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private pct = -1;

  constructor(private color: string) {
    this.canvas.width = 128;
    this.canvas.height = 14;
    this.ctx = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthWrite: false, transparent: true }));
    this.sprite.scale.set(1.6, 0.175, 1);
    this.sprite.renderOrder = 11;
    this.set(100);
  }

  set(pct: number): void {
    pct = Math.max(0, Math.min(100, Math.round(pct)));
    if (pct === this.pct) return;
    this.pct = pct;
    const { ctx } = this;
    ctx.clearRect(0, 0, 128, 14);
    ctx.fillStyle = 'rgba(10,10,10,0.85)';
    ctx.fillRect(0, 0, 128, 14);
    ctx.fillStyle = this.color;
    ctx.fillRect(2, 2, (124 * pct) / 100, 10);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    this.sprite.material.dispose();
  }
}
