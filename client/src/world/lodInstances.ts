import * as THREE from 'three';
import type { ViewCull } from './viewCull';

/** Vật rải số lượng lớn (cây, đá): gần dùng hình đầy đủ, xa dùng hình thưa, ngoài tầm thì bỏ. */
export interface LodRange {
  /** Từ khoảng cách này tới camera (m) thì dùng hình thưa. */
  far: number;
  /** Ngoài khoảng cách này thì không vẽ. */
  radius: number;
  /** Chỉ vật quanh người chơi trong tầm này đổ bóng. */
  shadow: number;
}

/** Vật đang dùng hình thưa phải vào gần hơn mức này mới đổi lại, nên đứng sát ranh giới không bị đổi qua đổi lại. */
export const LOD_BACK = 0.85;

export class LodInstances {
  /** 1 = đang dùng hình thưa. */
  private readonly thin: Uint8Array;
  /** Số lần đổi hình từ đầu, để đo nhấp nháy. */
  swaps = 0;
  private readonly matrices: Float32Array;
  private readonly colors: Float32Array | null;

  /** `near` đã đặt sẵn mọi vị trí; `far` cùng sức chứa, để trống. Không có `far` thì mọi khoảng cách dùng `near`. */
  constructor(readonly near: THREE.InstancedMesh, readonly far: THREE.InstancedMesh | null) {
    this.matrices = new Float32Array(near.instanceMatrix.array);
    this.thin = new Uint8Array(this.matrices.length / 16);
    this.colors = near.instanceColor ? new Float32Array(near.instanceColor.array) : null;
    for (const m of this.meshes) {
      let all = 0;
      // Vật gần người chơi xếp đầu danh sách, nên lượt vẽ bóng chỉ cần lấy phần đầu.
      m.onBeforeShadow = () => {
        all = m.count;
        m.count = Math.min(all, m.userData.near ?? all);
      };
      m.onAfterShadow = () => void (m.count = all);
      m.boundingSphere = near.boundingSphere;
    }
  }

  get meshes(): THREE.InstancedMesh[] {
    return this.far ? [this.near, this.far] : [this.near];
  }

  /** Có `view` thì bỏ vật ngoài khung nhìn; vật quanh người chơi luôn giữ vì bóng của nó có thể đổ vào khung hình. */
  update(cam: THREE.Vector3, player: THREE.Vector3, r: LodRange, view?: ViewCull): void {
    const M = this.matrices;
    const reach = (r.shadow + 10) ** 2;
    const count = [0, 0];
    const meshes = this.meshes;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < M.length; i += 16) {
        const d = (M[i + 12] - cam.x) ** 2 + (M[i + 14] - cam.z) ** 2;
        if (d > r.radius ** 2) continue;
        if (((M[i + 12] - player.x) ** 2 + (M[i + 14] - player.z) ** 2 < reach) !== (pass === 0)) continue;
        if (pass === 1 && view && !view.sees(M[i + 12], M[i + 13], M[i + 14])) continue;
        const was = this.thin[i / 16];
        const k = this.far && d > (was ? r.far * LOD_BACK : r.far) ** 2 ? 1 : 0;
        if (k !== was) {
          this.thin[i / 16] = k;
          this.swaps++;
        }
        const n = count[k]++;
        const to = meshes[k].instanceMatrix.array;
        for (let j = 0; j < 16; j++) to[n * 16 + j] = M[i + j];
        const tint = meshes[k].instanceColor?.array;
        if (tint && this.colors) for (let j = 0; j < 3; j++) tint[n * 3 + j] = this.colors[(i / 16) * 3 + j];
      }
      if (pass === 0) meshes.forEach((m, k) => (m.userData.near = count[k]));
    }
    meshes.forEach((m, k) => {
      m.count = count[k];
      m.visible = count[k] > 0;
      // Chỉ gửi phần đầu mảng đang dùng.
      for (const a of [m.instanceMatrix, m.instanceColor]) {
        if (!a || !count[k]) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, count[k] * a.itemSize);
        a.needsUpdate = true;
      }
    });
  }
}
