import * as THREE from 'three';

/** Lời NPC nói với nhau, hiện cạnh đầu người nói. Nằm dưới mọi bảng và cửa sổ, không nhận chuột. */
export class NpcBubble {
  private readonly layer = document.createElement('div');
  private readonly items = new Map<string, { el: HTMLElement; text: string; k: number }>();
  private readonly v = new THREE.Vector3();

  constructor(root: HTMLElement) {
    this.layer.className = 'bubble-layer';
    root.prepend(this.layer);
  }

  dispose(): void {
    this.layer.remove();
    this.items.clear();
  }

  /** `say`: ai đang nói câu gì và điểm neo trên đầu (thế giới). Người không có trong danh sách thì bóng thoại mờ dần. */
  update(dt: number, camera: THREE.Camera, width: number, height: number, say: readonly { id: string; name: string; text: string; at: THREE.Vector3 }[]): void {
    for (const s of say) {
      let it = this.items.get(s.id);
      if (!it) {
        const el = document.createElement('div');
        el.className = 'npc-bubble';
        el.append(document.createElement('b'), document.createElement('span'));
        this.layer.appendChild(el);
        this.items.set(s.id, (it = { el, text: '', k: 0 }));
      }
      if (it.text !== s.text) {
        it.text = s.text;
        it.k = 0;
        it.el.firstElementChild!.textContent = s.name;
        it.el.lastElementChild!.textContent = s.text;
      }
      it.k = Math.min(1, it.k + dt / 0.25);
      this.v.copy(s.at).project(camera);
      const shown = this.v.z < 1 && Math.abs(this.v.x) < 1.15 && Math.abs(this.v.y) < 1.4;
      it.el.style.display = shown ? '' : 'none';
      // Giữ trọn bóng thoại trong màn hình.
      const half = Math.min(150, width * 0.42);
      const x = Math.max(half + 8, Math.min(width - half - 8, (this.v.x * 0.5 + 0.5) * width));
      const y = Math.max(96, Math.min(height - 230, (-this.v.y * 0.5 + 0.5) * height));
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      it.el.style.opacity = it.k.toFixed(2);
    }
    for (const [id, it] of this.items) {
      if (say.some((s) => s.id === id)) continue;
      it.k -= dt / 0.3;
      if (it.k > 0) it.el.style.opacity = it.k.toFixed(2);
      else {
        it.el.remove();
        this.items.delete(id);
      }
    }
  }
}
