import * as THREE from 'three';

/** Chiều cao dòng bang và dòng danh hiệu: đủ chỗ cho dấu chồng như Ẫ, Ổ. */
const ROW = 26;
const WIDTH = 256;
/** Mét trên mỗi điểm vẽ của bảng tên. */
const METRE = 0.8 / 64;
/** Dòng tên cao chừng này điểm, tính từ mép trên của nó. */
const NAME_ROW = 37;
/** Chiều cao cỡ chữ tên (m) khi chưa thu phóng. */
export const NAME_HEIGHT = 22 * METRE;
/** Mép dưới bảng tên nằm dưới điểm neo chừng này (m). */
const BELOW = 0.4;

interface TagData {
  top: number;
  height: number;
  /** Bề rộng chữ thật: dòng tên, và dòng rộng nhất. */
  nameW: number;
  fullW: number;
}

/** Kích thước phần có chữ (m), để biết bảng tên chiếm chỗ nào trên màn hình. */
export function tagSize(s: THREE.Sprite, mode: 'full' | 'name'): { w: number; h: number; below: number } {
  const d = s.userData.tag as TagData;
  return { w: (mode === 'full' ? d.fullW : d.nameW) * METRE, h: (mode === 'full' ? d.height : NAME_ROW) * METRE, below: BELOW };
}

/** Hiện đủ bảng hoặc chỉ dòng tên, phóng theo `k`; mép dưới đứng yên. */
export function cropTag(s: THREE.Sprite, mode: 'full' | 'name', k = 1): void {
  const d = s.userData.tag as TagData;
  const rows = mode === 'full' ? d.height : NAME_ROW;
  const map = s.material.map!;
  map.repeat.y = rows / d.height;
  map.offset.y = mode === 'full' ? 0 : 1 - (d.top + NAME_ROW) / d.height;
  s.scale.set(WIDTH * METRE * k, rows * METRE * k, 1);
  s.center.set(0.5, BELOW / (rows * METRE * k));
}

/** Chữ dài quá khổ thì thu nhỏ vừa bảng, không để bị cắt. */
function fit(ctx: CanvasRenderingContext2D, weight: string, size: number, text: string): number {
  const face = '"Segoe UI", "Noto Sans", sans-serif';
  ctx.font = `${weight}${size}px ${face}`;
  const w = ctx.measureText(text).width;
  const room = WIDTH - 10;
  if (w <= room) return w;
  ctx.font = `${weight}${(size * room) / w}px ${face}`;
  return room;
}

/** Bảng tên nổi trên đầu, vẽ bằng canvas. */
/** Bảng tên: dòng bang hội (nếu có) ở trên, tên ở giữa, môn phái/cấp ở dưới. Phần dưới cùng luôn ở cùng độ cao. */
export function createNameTag(name: string, sub: string, color = '#ffffff', guild?: string | null, guildEnemy = false, title?: string, badge?: { text: string; color: string }): THREE.Sprite {
  const scale = 2;
  const top = (guild ? ROW : 0) + (title ? ROW : 0);
  const canvas = document.createElement('canvas');
  canvas.width = 256 * scale;
  canvas.height = (64 + top) * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  let wide = 0;
  if (guild) {
    // Bang đang bang chiến với bang mình: đỏ, có dấu kiếm.
    const label = guildEnemy ? `⚔ «${guild}» ⚔` : `«${guild}»`;
    wide = Math.max(wide, fit(ctx, '600 ', 15, label));
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(label, 128, 20);
    ctx.fillStyle = guildEnemy ? '#ff6a5a' : '#7fe3c4';
    ctx.fillText(label, 128, 20);
    ctx.translate(0, ROW);
  }
  if (title) {
    wide = Math.max(wide, fit(ctx, '600 ', 16, title));
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#231509';
    ctx.fillStyle = '#ffe090';
    ctx.strokeText(title, 128, 21);
    ctx.fillText(title, 128, 21);
    ctx.translate(0, ROW);
  }
  const nameW = fit(ctx, '600 ', 22, name);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(name, 128, 28);
  ctx.fillStyle = color;
  ctx.fillText(name, 128, 28);
  // Dấu hệ ngũ hành đứng sau cấp: chữ có màu, cả cụm vẫn canh giữa.
  const tail = badge ? ' · ' + badge.text : '';
  wide = Math.max(wide, nameW, fit(ctx, '', 15, sub + tail));
  ctx.lineWidth = 3;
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
  sprite.userData.tag = { top, height: 64 + top, nameW: nameW + 6, fullW: wide + 6 } satisfies TagData;
  cropTag(sprite, 'full');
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
