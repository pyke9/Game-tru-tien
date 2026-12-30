import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BEAST_MODELS, MONSTER_MODELS } from '../client/src/assets';
import { HUMAN_MODELS } from '../client/src/entities/humanModels';
import { loadGlb } from './helpers/glb';

// D1: quy ước xương chung, ghi trong ASSETS.md. File mới không theo thì clip và vũ khí gắn sai chỗ.
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap((f) => [1, 2, 3, 4].map((i) => f + i));
const side = (s: string) => [`${s}Shoulder`, `${s}Arm`, `${s}ForeArm`, `${s}Hand`, ...FINGERS.map((f) => `${s}Hand${f}`), `${s}UpLeg`, `${s}Leg`, `${s}Foot`, `${s}ToeBase`, `${s}Toe_End`];
const HUMAN_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End', ...side('Left'), ...side('Right')].sort();
const LOOPS = ['Walk', 'Jog', 'Run', 'Sprint'];

function look(scene: THREE.Object3D) {
  scene.updateWorldMatrix(true, true);
  const bones: string[] = [];
  scene.traverse((o) => void (o instanceof THREE.Bone && bones.push(o.name)));
  return { bones: bones.sort(), at: (n: string) => scene.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()), node: (n: string) => scene.getObjectByName(n)! };
}

describe('Quy ước xương', () => {
  it('21 người dùng chung bộ xương, tư thế nghỉ chữ T, nhìn về +Z, tính bằng mét', async () => {
    for (const id of Object.keys(HUMAN_MODELS)) {
      const { bones, at, node } = look((await loadGlb(id)).scene);
      expect(bones, id).toEqual(HUMAN_BONES);
      // Gốc file ở mặt đất giữa hai chân; hông cao như nhau để dùng chung clip.
      expect(at('Hips').distanceTo(new THREE.Vector3(0, 0.965, 0)), id).toBeLessThan(0.005);
      expect(at('LeftToe_End').y, id).toBeLessThan(0.05);
      expect(at('LeftToe_End').z - at('LeftFoot').z, `${id}: mũi chân hướng +Z`).toBeGreaterThan(0.1);
      // Tay trái ở +X; hai tay dang ngang vai, đối xứng.
      const [l, r] = [at('LeftHand'), at('RightHand')];
      expect(l.x, id).toBeGreaterThan(0.6);
      expect(Math.abs(l.x + r.x) + Math.abs(l.y - r.y) + Math.abs(l.z - r.z), id).toBeLessThan(0.01);
      expect(Math.abs(l.y - at('LeftArm').y), id).toBeLessThan(0.05);
      // Tỉ lệ thân: đỉnh đầu và tầm tay so với hông.
      expect(at('HeadTop_End').y / at('Hips').y, id).toBeGreaterThan(1.75);
      expect(at('HeadTop_End').y / at('Hips').y, id).toBeLessThan(1.9);
      // Trục bàn tay trùng trục thế giới và không co giãn: vũ khí gắn vào mới đúng góc, đúng cỡ.
      const q = node('RightHand').getWorldQuaternion(new THREE.Quaternion());
      expect(q.angleTo(new THREE.Quaternion()), id).toBeLessThan(0.02);
      expect(node('RightHand').getWorldScale(new THREE.Vector3()).distanceTo(new THREE.Vector3(1, 1, 1)), id).toBeLessThan(0.01);
    }
  });

  it('clip người chỉ xoay khớp và nhấc hông; đi, chạy tại chỗ vì game tự dời gốc', async () => {
    const { scene } = await loadGlb('nam_lang_tieu');
    const { animations } = await loadGlb('dong_tac_nguoi');
    const mixer = new THREE.AnimationMixer(scene);
    for (const clip of animations) {
      for (const t of clip.tracks) {
        const [bone, prop] = t.name.split('.');
        expect(HUMAN_BONES, `${clip.name}: ${t.name}`).toContain(bone);
        expect(prop === 'quaternion' || t.name === 'Hips.position', `${clip.name}: ${t.name}`).toBe(true);
      }
      if (!LOOPS.includes(clip.name)) continue;
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      for (let i = 0; i < 20; i++) {
        mixer.setTime((clip.duration * i) / 20);
        const { at } = look(scene);
        expect(Math.hypot(at('Hips').x, at('Hips').z), clip.name).toBeLessThan(0.03);
        expect(Math.min(at('LeftToeBase').y, at('RightToeBase').y), clip.name).toBeGreaterThan(-0.02);
      }
    }
  });

  it('36 quái và 6 thú nhìn về +Z, clip chỉ gọi khớp có trong file', async () => {
    for (const id of [...Object.keys(MONSTER_MODELS), ...Object.keys(BEAST_MODELS)]) {
      const { scene, animations } = await loadGlb(id);
      const { at, node } = look(scene);
      for (const clip of animations) for (const t of clip.tracks) expect(node(t.name.split('.')[0]), `${id} ${clip.name}: ${t.name}`).toBeTruthy();
      // Quỷ Khư Chủ không có hàm hay đuôi; hướng của nó do test vung đòn về +Z trong attackContact kiểm tra.
      if (id === 'quy_khu_chu') continue;
      const tail = ['Tail2', 'Tail1', 'Hind_Upper_L', ...(MONSTER_MODELS[id]?.serpent ? ['Tail'] : []), ...(MONSTER_MODELS[id]?.spider ? ['Abdomen_End'] : [])].find((n) => node(n));
      // Bốn chân: đầu ở trước đuôi. Dáng người: hàm ở trước khớp đầu.
      const [front, back] = tail ? [['Head_End', 'Jaw', 'Head'].find((n) => node(n))!, tail] : [node('Jaw_End') ? 'Jaw_End' : 'Jaw', 'Head'];
      expect(at(front).z, `${id}: ${front} trước ${back}`).toBeGreaterThan(at(back).z);
    }
  });
});
