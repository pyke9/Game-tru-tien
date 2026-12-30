import * as THREE from 'three';
import { TAG_LIMITS, TAG_RANK, layoutTags, type Rect, type TagMode, type TagRole, type TagSpot } from './tagRules';
import { NAME_HEIGHT, cropTag, tagSize, type HpBar } from './nameTag';

/** Một bảng tên trên cảnh. `bar` là thanh máu đi kèm nếu có. */
export interface Plate {
  id: number;
  role: TagRole;
  tag: THREE.Sprite;
  bar?: HpBar;
  hurt: boolean;
  /** Còn sống và đang được vẽ. */
  shown: boolean;
}

const INTERVAL = 0.1;
const FADE = 9;
/** Cỡ chữ tên trên màn hình (điểm ảnh): đứng sát không phình to, mục tiêu và đồng đội ở xa vẫn đọc được. */
const MAX_PX = 17;
const MIN_PX = 12;
/** Riêng mục tiêu giữ to hơn để đọc được cả dòng cấp và hệ. */
const TARGET_PX = 14;
/** Tên nhỏ hơn mức này thì dòng phụ dưới 8 điểm ảnh, bỏ đi cho gọn. */
const SUB_PX = 12.5;
const MAX_GROW = 2.6;

/** Chọn bảng tên được hiện, giữ cỡ chữ vừa mắt và làm mờ dần khi ẩn hiện. */
export class Nameplates {
  private modes = new Map<number, TagMode>();
  private timer = 0;
  private crowded = false;
  private readonly at = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();

  /** Mức hiện tại, để kiểm tra trong game. */
  mode(id: number): TagMode {
    return this.modes.get(id) ?? 'off';
  }

  update(dt: number, camera: THREE.PerspectiveCamera, plates: readonly Plate[], keepClear: () => Rect[]): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const focal = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const spots: TagSpot[] = [];
    const sizes = new Map<number, number>();
    this.timer -= dt;
    const decide = this.timer <= 0;
    for (const p of plates) {
      if (!p.shown) continue;
      p.tag.getWorldPosition(this.at);
      this.eye.copy(this.at).applyMatrix4(camera.matrixWorldInverse);
      const depth = -this.eye.z;
      if (depth < 0.3) continue;
      const px = (NAME_HEIGHT * focal) / depth;
      const least = p.role === 'target' ? TARGET_PX : TAG_RANK[p.role] <= TAG_RANK.party ? MIN_PX : 0;
      const k = px > MAX_PX ? MAX_PX / px : px < least ? Math.min(MAX_GROW, least / px) : 1;
      sizes.set(p.id, k);
      if (!decide) continue;
      this.at.project(camera);
      const x = (this.at.x * 0.5 + 0.5) * w;
      const y = (0.5 - this.at.y * 0.5) * h;
      if (x < -80 || x > w + 80 || y < -40 || y > h + 40) continue;
      const m = (focal / depth) * k;
      const box = (mode: 'full' | 'name'): Rect => {
        const s = tagSize(p.tag, mode);
        const y1 = y + s.below * m;
        return { x0: x - (s.w * m) / 2, x1: x + (s.w * m) / 2, y0: y1 - s.h * m, y1 };
      };
      spots.push({ id: p.id, role: p.role, dist: depth, full: box('full'), name: box('name'), tiny: px * k < SUB_PX });
    }
    if (decide) {
      this.timer = INTERVAL;
      this.crowded = spots.filter((s) => s.role === 'player' || s.role === 'party').length >= TAG_LIMITS.crowd;
      this.modes = layoutTags(spots, keepClear(), this.modes);
    }
    for (const p of plates) {
      const mode = p.shown ? this.mode(p.id) : 'off';
      const mat = p.tag.material;
      mat.opacity = p.shown ? THREE.MathUtils.clamp(mat.opacity + (mode === 'off' ? -1 : 1) * dt * FADE, 0, 1) : 0;
      p.tag.visible = mat.opacity > 0.01;
      if (mode !== 'off') p.tag.userData.mode = mode;
      const k = sizes.get(p.id) ?? 1;
      cropTag(p.tag, p.tag.userData.mode ?? 'full', k);
      if (!p.bar) continue;
      const near = TAG_RANK[p.role] <= TAG_RANK.self;
      const beast = p.role === 'beast' || p.id >= 1_000_000;
      const s = p.bar.sprite;
      s.visible = p.shown && (beast ? p.hurt : mode !== 'off' && (p.hurt || near || !this.crowded));
      s.scale.set(1.6 * k, 0.175 * k, 1);
    }
  }
}
