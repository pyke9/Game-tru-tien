import * as THREE from 'three';

/**
 * Three.js vẫn tính vị trí mọi nút con của nhóm đang ẩn ở từng khung. Nhóm qua hàm này thì chỉ tính khi đang hiện;
 * lúc hiện lại, cả nhánh được tính lại trọn vẹn. `getWorldPosition` của nút bên trong vẫn đúng vì nó tự tính từ gốc.
 */
export function sleepHidden<T extends THREE.Object3D>(group: T): T {
  group.updateMatrixWorld = function (force?: boolean): void {
    if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force);
    else this.matrixWorldNeedsUpdate = true;
  };
  return group;
}
