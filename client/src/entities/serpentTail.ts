import * as THREE from 'three';
import { getHeightfield } from '../../../shared/terrain';

/** Bộ xương loài rắn: 0 là đầu, 12 là chỗ cổ chạm đất, 44 là chót đuôi. Khoảng cách và bề dày tính trên file gốc. */
export const base = 12, last = 44, GAP = 0.108;
export const joint = (i: number) => (i === 0 ? 'Head' : i === last ? 'Tail' : 'Ring_' + i);
export const radius = (i: number) => 0.128 * (1 - 0.92 * Math.pow(Math.max(0, i - base) / (last - base), 2.6));

type Ground = (x: number, z: number) => number;
interface Step { x: number; z: number; /** Quãng đường đã trườn tới đây, dùng làm pha uốn nên khúc uốn đứng yên trên đất. */ d: number }

/** Biên độ và tần số uốn, góc gập lớn nhất mỗi đốt, bước ghi vết, bước nhảy coi là dịch chuyển tức thời. */
const SWAY = 0.17, WAVE = 3.45, BEND = 0.36, MARK = 0.07, JUMP = 4;
/** Quét đuôi: rụt về phía an toàn rồi vung nửa vòng, tới trước mặt đúng lúc trúng (p = 0,5); chót đuôi trễ hơn gốc nên vút như roi. */
const COCK = 0.85, OVER = 0.3, LAG = 0.04;
const ease = THREE.MathUtils.smoothstep;
function swing(p: number): number {
  const u = THREE.MathUtils.clamp((p - 0.29) / 0.22, 0, 1);
  return (-COCK * ease(p, 0, 0.26) + (Math.PI + OVER + COCK) * (1 - (1 - u) ** 2)) * (1 - ease(p, 0.64, 0.94));
}
/** Chót đuôi nhấc lên ve vẩy lúc đứng yên: số đốt và góc ngửa. */
const TIP = 8, RAISE = 0.5;
const UP = new THREE.Vector3(0, 1, 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Thân rắn trườn theo đúng vết đầu đã đi: clip chỉ lo đầu và cổ, từ đốt 13 trở đi đặt lại theo quãng đường thật trên địa hình.
 * Chỉ đổi hình. Vị trí, hướng và vùng trúng vẫn do server quyết định.
 */
export class SerpentTail {
  private readonly bones: THREE.Object3D[] = [];
  /** Tư thế cổ do clip đặt; phải trả lại trước khi mixer chạy vì mixer không ghi lại khớp đứng yên. */
  private readonly neck: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
  private readonly at = Array.from({ length: last + 1 }, () => new THREE.Vector3());
  private readonly turn = Array.from({ length: last + 1 }, () => new THREE.Quaternion());
  private trail: Step[] = [];
  private side = 1;
  /** Đòn quét đang diễn; `gain` tắt dần khi đòn bị ngắt để đuôi trườn về vết cũ, không nhảy. */
  private whip = { p: 0, side: 1, gain: 0 };
  private rest = 0;
  private clock = 0;

  constructor(private readonly root: THREE.Object3D, private readonly ground: Ground = (x, z) => getHeightfield().heightAt(x, z)) {
    for (let i = 0; i <= last; i++) {
      const b = root.getObjectByName(joint(i));
      if (!b) throw new Error(`Model rắn thiếu khớp ${joint(i)}`);
      this.bones.push(b);
      if (i <= base) this.neck.push({ p: b.position.clone(), q: b.quaternion.clone() });
    }
  }

  /** Gọi trước `mixer.update`. */
  restore(): void {
    for (let i = 1; i <= base; i++) {
      this.bones[i].position.copy(this.neck[i].p);
      this.bones[i].quaternion.copy(this.neck[i].q);
    }
  }

  /** Gọi sau `mixer.update`. */
  update(dt = 1 / 60, sweep: { p: number; side: number } | null = null, still = false): void {
    this.clock += dt;
    this.rest = THREE.MathUtils.damp(this.rest, still && !sweep ? 1 : 0, still && !sweep ? 2 : 9, dt);
    if (sweep) this.whip = { p: sweep.p, side: sweep.side, gain: 1 };
    else this.whip.gain = Math.max(0, this.whip.gain - dt / 0.6);
    const { bones, at, turn, root } = this;
    root.updateWorldMatrix(true, false);
    const chain: THREE.Object3D[] = [];
    for (let o = bones[0].parent; o && o !== root; o = o.parent) chain.push(o);
    for (const o of chain.reverse()) o.updateWorldMatrix(false, false);
    const size = new THREE.Vector3();
    for (let i = 0; i <= base; i++) {
      this.neck[i].p.copy(bones[i].position);
      this.neck[i].q.copy(bones[i].quaternion);
      bones[i].updateWorldMatrix(false, false);
      bones[i].matrixWorld.decompose(at[i], turn[i], size);
    }
    const k = size.x, floor = root.getWorldPosition(new THREE.Vector3()).y;
    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    this.follow(at[base].x, at[base].z, facing, k);
    this.lay(k, facing);
    if (this.whip.gain > 0) this.lash(k, facing);
    this.wag(k);
    // Cổ đổi độ cao theo đất dưới từng đốt, nhạt dần lên đầu để mõm vẫn ở đúng tầm của vùng trúng.
    for (let i = 1; i <= base; i++) at[i].y += (this.ground(at[i].x, at[i].z) - floor) * THREE.MathUtils.smoothstep(i, 3, base);
    this.climb(k);
    const dir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), m = new THREE.Matrix4();
    const inv = new THREE.Quaternion();
    for (let i = base - 1; i <= last; i++) {
      dir.subVectors(at[i - 1], at[Math.min(last, i + 1)]).normalize();
      right.crossVectors(UP, dir).normalize();
      up.crossVectors(dir, right);
      const q = turn[i];
      if (i >= base) q.setFromRotationMatrix(m.makeBasis(right, up, dir));
    }
    for (let i = 1; i <= last; i++) {
      inv.copy(turn[i - 1]).invert();
      bones[i].position.subVectors(at[i], at[i - 1]).applyQuaternion(inv).divideScalar(k);
      bones[i].quaternion.multiplyQuaternions(inv, turn[i]);
    }
  }

  /** Vị trí khớp trong thế giới ở khung vừa tính, để đo và kiểm thử. */
  get joints(): readonly THREE.Vector3[] {
    return this.at;
  }

  private follow(x: number, z: number, f: THREE.Vector3, k: number): void {
    const t = this.trail;
    if (t.length && Math.hypot(x - t[0].x, z - t[0].z) > JUMP) t.length = 0;
    if (!t.length) this.coil(x, z, f, k);
    // Mổ xong rút cổ: lùi ngược hướng mặt thì cuốn vết lại, thân về đúng chỗ cũ.
    const head = t[0];
    if ((x - head.x) * f.x + (z - head.z) * f.z < 0) {
      while (t.length > 3 && Math.hypot(x - t[2].x, z - t[2].z) < Math.hypot(t[1].x - t[2].x, t[1].z - t[2].z)) t.splice(1, 1);
    }
    const from = t[1], step = Math.hypot(x - from.x, z - from.z);
    t[0] = { x, z, d: from.d + step };
    if (step > MARK * k) t.unshift({ ...t[0] });
    const need = t[0].d - (last - base + 12) * GAP * k - 1.2 * k;
    while (t.length > 3 && t[t.length - 2].d < need) t.pop();
  }

  /** Vừa xuất hiện: thẳng một đoạn sau cổ rồi cuộn nửa vòng, không nằm thẳng đờ. */
  private coil(x: number, z: number, f: THREE.Vector3, k: number): void {
    let a = Math.atan2(-f.x, -f.z), d = 0;
    this.trail.push({ x, z, d });
    for (let i = 0; i < 64; i++) {
      const s = i * GAP * k;
      if (s > 1.1 * k) a += GAP / 0.8;
      x += Math.sin(a) * GAP * k;
      z += Math.cos(a) * GAP * k;
      d -= GAP * k;
      this.trail.push({ x, z, d });
    }
  }

  /** Điểm trên đường uốn, cách đầu vết `s` mét. */
  private sample(s: number, k: number, out: THREE.Vector3): number {
    const t = this.trail, d = t[0].d - s;
    let i = this.cursor;
    while (i > 0 && t[i].d < d) i--;
    while (i < t.length - 2 && t[i + 1].d > d) i++;
    this.cursor = i;
    const a = t[i], b = t[i + 1], len = Math.max(1e-5, a.d - b.d), u = (a.d - d) / len;
    // Hướng lấy trên một đoạn rộng để chỗ gấp khúc của vết không làm lệch bên đột ngột.
    const p = t[Math.max(0, i - 2)], q = t[Math.min(t.length - 1, i + 3)], n = Math.hypot(p.x - q.x, p.z - q.z) || 1;
    const swing = SWAY * k * Math.sin((WAVE * d) / k) * THREE.MathUtils.smoothstep(s, 0, 0.56 * k);
    out.set(a.x + (b.x - a.x) * u + ((p.z - q.z) / n) * swing, 0, a.z + (b.z - a.z) * u - ((p.x - q.x) / n) * swing);
    return Math.sqrt(1 + (SWAY * WAVE * Math.cos((WAVE * d) / k)) ** 2);
  }
  private cursor = 0;

  private lay(k: number, f: THREE.Vector3): void {
    const { at } = this, gap = GAP * k, want = new THREE.Vector3();
    let heading = Math.atan2(-f.x, -f.z), s = 0, stretch = 1, off = 0;
    this.cursor = 0;
    for (let i = base + 1; i <= last; i++) {
      s += gap / stretch;
      stretch = this.sample(s + off * 0.8, k, want);
      const p = at[i - 1];
      let bend = wrap(Math.atan2(want.x - p.x, want.z - p.z) - heading);
      if (Math.abs(bend) > 2.5) bend = Math.abs(bend) * this.side;
      else if (Math.abs(bend) > 0.4) this.side = Math.sign(bend);
      heading += THREE.MathUtils.clamp(bend, -BEND, BEND);
      at[i].set(p.x + Math.sin(heading) * gap, 0, p.z + Math.cos(heading) * gap);
      off = Math.hypot(at[i].x - want.x, at[i].z - want.z);
      at[i].y = this.ground(at[i].x, at[i].z) + radius(i) * k;
    }
  }

  /** Bẻ dần hướng từng đốt theo cú quét, giữ nguyên độ dài mỗi đốt. */
  private lash(k: number, f: THREE.Vector3): void {
    const { at } = this, { p, side, gain } = this.whip, back = Math.atan2(-f.x, -f.z);
    const w = ease(gain, 0, 1) * ease(p, 0, 0.14) * (1 - ease(p, 0.9, 1)), aim: number[] = [];
    let turn = 0;
    for (let i = base + 1; i <= last; i++) {
      const u = (i - base) / (last - base), was = Math.atan2(at[i].x - at[i - 1].x, at[i].z - at[i - 1].z);
      const want = back - side * swing(p - LAG * u) * ease(i, base, base + 10);
      // Tính nối tiếp từ đốt trước để hai đốt liền nhau không bẻ về hai phía.
      turn += wrap(want - was - turn);
      aim[i] = was + turn * w;
    }
    for (let i = base + 1; i <= last; i++) {
      at[i].x = at[i - 1].x + Math.sin(aim[i]) * GAP * k;
      at[i].z = at[i - 1].z + Math.cos(aim[i]) * GAP * k;
      at[i].y = this.ground(at[i].x, at[i].z) + radius(i) * k;
    }
  }

  /** Đứng yên thì chót đuôi nhấc khỏi đất, đưa qua đưa lại chậm rãi. */
  private wag(k: number): void {
    if (this.rest < 0.01) return;
    const { at } = this, t = this.clock, was = at.slice(last - TIP).map((p) => p.clone());
    for (let n = 1; n <= TIP; n++) {
      const i = last - TIP + n, u = n / TIP, seg = was[n].clone().sub(was[n - 1]), flat = Math.hypot(seg.x, seg.z) || 1;
      // Xoay ngang và ngửa từng đốt nên độ dài đốt giữ nguyên.
      const yaw = Math.atan2(seg.x, seg.z) + this.rest * 0.5 * u * Math.sin(t * 1.7 - u * 1.4), pitch = Math.atan2(seg.y, flat) + this.rest * RAISE * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.85 + 0.15 * Math.sin(t * 1.1));
      const len = seg.length();
      at[i].set(at[i - 1].x + Math.sin(yaw) * Math.cos(pitch) * len, at[i - 1].y + Math.sin(pitch) * len, at[i - 1].z + Math.cos(yaw) * Math.cos(pitch) * len);
      at[i].y = Math.max(at[i].y, this.ground(at[i].x, at[i].z) + radius(i) * k);
    }
  }

  /** Quay đầu trườn qua chính mình thì khúc trước gác lên khúc sau, không xuyên vào nhau. */
  private climb(k: number): void {
    const { at } = this, lift = new Float32Array(last + 1);
    for (let i = last - 5; i >= base + 1; i--) for (let j = last; j > i + 4; j--) {
      const r = (radius(i) + radius(j)) * k, dx = at[i].x - at[j].x, dz = at[i].z - at[j].z, d2 = dx * dx + dz * dz;
      if (d2 < r * r) lift[i] = Math.max(lift[i], at[j].y + lift[j] + Math.sqrt(r * r - d2) - at[i].y);
    }
    for (let i = base + 1; i <= last; i++) {
      const near = Math.max(lift[i - 1] ?? 0, lift[i], lift[i + 1] ?? 0);
      if (near > 0) at[i].y += Math.max(lift[i], near * 0.6);
    }
  }
}
