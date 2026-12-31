import * as THREE from 'three';

/** Camera dời hoặc xoay quá mức này mới xếp lại danh sách vật rải. */
const MOVE = 8;
const TURN = THREE.MathUtils.degToRad(9);
/** Phần chừa quanh khung nhìn: đủ cho lần xoay chưa xếp lại, cho quãng dời và cho thân cây cao, tán rộng. */
const SLACK = Math.sin(TURN + THREE.MathUtils.degToRad(4));
const BODY = 17;

/** Biết vật rải nào có thể lọt vào khung hình, để không gửi cây sau lưng camera đi vẽ. */
export class ViewCull {
  readonly position = new THREE.Vector3(Infinity, 0, Infinity);
  private readonly turn = new THREE.Quaternion();
  private readonly frustum = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  private lens = '';

  /** Trả true khi khung nhìn đã đổi đủ nhiều để xếp lại. */
  follow(cam: THREE.PerspectiveCamera): boolean {
    const lens = `${cam.fov}|${cam.aspect}`;
    if (lens === this.lens && cam.position.distanceToSquared(this.position) < MOVE * MOVE && cam.quaternion.angleTo(this.turn) < TURN) return false;
    this.lens = lens;
    this.position.copy(cam.position);
    this.turn.copy(cam.quaternion);
    this.m.compose(cam.position, cam.quaternion, new THREE.Vector3(1, 1, 1)).invert().premultiply(cam.projectionMatrix);
    this.frustum.setFromProjectionMatrix(this.m, cam.coordinateSystem);
    return true;
  }

  /** Vật đứng ở (x, y, z) còn có thể thấy cho tới lần xếp lại sau. */
  sees(x: number, y: number, z: number): boolean {
    const p = this.position, slack = BODY + MOVE + Math.hypot(x - p.x, y - p.y, z - p.z) * SLACK;
    for (let i = 0; i < 4; i++) {
      const { normal: n, constant } = this.frustum.planes[i];
      if (n.x * x + n.y * y + n.z * z + constant < -slack) return false;
    }
    return true;
  }
}
