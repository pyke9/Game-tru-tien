import * as THREE from 'three';

/** Số sát thương / hồi máu bay lên trên đầu đơn vị (DOM, chiếu từ tọa độ 3D). */

export type FloatKind = 'dealt' | 'taken' | 'heal' | 'miss' | 'absorb' | 'immune' | 'dodge' | 'exp';

interface Item {
  el: HTMLElement;
  anchor: () => THREE.Vector3;
  age: number;
  life: number;
  dx: number;
}

export class FloatingText {
  private items: Item[] = [];
  private layer: HTMLElement;
  private v = new THREE.Vector3();

  constructor(root: HTMLElement) {
    this.layer = document.createElement('div');
    this.layer.className = 'float-layer';
    root.appendChild(this.layer);
  }

  show(anchor: () => THREE.Vector3, text: string, kind: FloatKind, crit = false, el?: { color?: string; note?: string; weak?: boolean }): void {
    const node = document.createElement('div');
    node.className = `float ${kind}${crit ? ' crit' : ''}${el?.weak ? ' weak' : ''}`;
    node.textContent = text;
    if (el?.color) node.style.color = el.color;
    if (el?.note) node.appendChild(document.createElement('small')).textContent = el.note;
    this.layer.appendChild(node);
    this.items.push({ el: node, anchor, age: 0, life: crit ? 1.4 : 1.1, dx: kind === 'miss' || kind === 'dodge' ? 70 : (Math.random() - 0.5) * 40 });
    if (this.items.length > 60) this.remove(0);
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.life) {
        this.remove(i);
        continue;
      }
      this.v.copy(it.anchor()).project(camera);
      if (this.v.z > 1) {
        it.el.style.display = 'none';
        continue;
      }
      const t = it.age / it.life;
      const x = (this.v.x * 0.5 + 0.5) * width + it.dx * t;
      const y = (-this.v.y * 0.5 + 0.5) * height - 60 * t;
      it.el.style.display = '';
      it.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      it.el.style.opacity = String(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
    }
  }

  private remove(i: number): void {
    this.items[i].el.remove();
    this.items.splice(i, 1);
  }
}
