import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BEAST_MODELS, MONSTER_MODELS } from '../client/src/assets';
import { HUMAN_MODELS, type HumanModelId } from '../client/src/entities/humanModels';
import { SALUTE, SALUTE_TIME, saluteClip } from '../client/src/entities/motion/salute';
import { BUILD_RANGE, HEIGHT_RANGE } from '../shared/data/appearance';
import { loadGlb } from './helpers/glb';
import { realClips, realPerson } from './helpers/person';

// D6: một clip tự dựng (chào ôm quyền) chạy trên mọi dáng người, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const still = { speed: 0, flying: false, grounded: true, vy: 0 };
const people = Object.keys(HUMAN_MODELS) as HumanModelId[];
const small = { height: HEIGHT_RANGE.min, build: BUILD_RANGE.min };
const big = { height: HEIGHT_RANGE.max, build: BUILD_RANGE.max };
const cases: [string, HumanModelId, Partial<typeof small>][] = [
  // Hàn Thiết đang cầm búa nên gật đầu thay vì ôm quyền (tests/forge.test.ts).
  ...people.filter((id) => id !== 'han_thiet').map((id) => [id, id, {}] as [string, HumanModelId, Partial<typeof small>]),
  ...(['nam_lang_tieu', 'nu_lang_tieu'] as const).flatMap((id) => [[`${id} nhỏ nhất`, id, small], [`${id} lớn nhất`, id, big]] as [string, HumanModelId, typeof small][]),
];

describe('Dùng lại clip chào ôm quyền', () => {
  it('chỉ xoay khớp có trong bộ xương chung, bắt đầu và kết thúc đúng tư thế đứng thở', async () => {
    const clips = await realClips();
    const clip = clips.find((c) => c.name === SALUTE)!;
    const base = clips.find((c) => c.name === 'Breathing Idle')!;
    expect(clip.duration).toBeCloseTo(SALUTE_TIME);
    expect(clip.tracks.map((t) => t.name).sort()).toEqual(base.tracks.map((t) => t.name).sort());
    for (const t of clip.tracks) {
      const from = base.tracks.find((k) => k.name === t.name)!.values.slice(0, t.getValueSize());
      for (const at of [0, t.values.length - from.length]) from.forEach((v, i) => expect(Math.abs(t.values[at + i]), t.name).toBeCloseTo(Math.abs(v), 2));
    }
    // Thiếu clip nền thì không dựng, game dùng động tác gật đầu có sẵn.
    expect(saluteClip([])).toBeNull();
  });

  it.each(cases)('%s: hai bàn tay chạm nhau trước ngực, chân đứng yên, vũ khí không lệch chỗ đeo', async (_, id, body) => {
    const c = await realPerson(id, body);
    const scale = (c as unknown as { body: THREE.Object3D }).body.scale;
    const bone = (n: string) => c.root.getObjectByName(n)!;
    const at = (n: string) => bone(n).getWorldPosition(new THREE.Vector3());
    const feet = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
    const { worn, hand } = (() => {
      const out: { worn: THREE.Object3D[]; hand: THREE.Object3D | null } = { worn: [], hand: null };
      c.root.traverse((o) => {
        if (o.name === 'weapon') out.hand = o;
        else if (o.parent instanceof THREE.Bone && !(o instanceof THREE.Bone) && o.visible) out.worn.push(o);
      });
      return out;
    })();
    let t = 0;
    const run = (sec: number, talking: boolean) => {
      for (let i = 0; i < sec * 60; i++, t += 1 / 60) c.update(1 / 60, { ...still, talking }, t);
      c.root.updateMatrixWorld(true);
    };
    run(1, false);
    const stand = feet.map(at);
    const fit = worn.map((o) => o.matrix.clone());
    run(0.9, true);
    // Bàn tay mở áp ngoài nắm đấm: khoảng cách hai đốt giữa gần bằng bề dày bàn tay.
    const gap = at('LeftHandMiddle1').distanceTo(at('RightHandMiddle1'));
    expect(gap, `cách ${gap.toFixed(3)} m`).toBeGreaterThan(0.055);
    expect(gap, `cách ${gap.toFixed(3)} m`).toBeLessThan(0.095);
    const [chest, mid] = [at('Spine2'), at('LeftHandMiddle1').add(at('RightHandMiddle1')).multiplyScalar(0.5)];
    expect(Math.abs(mid.x)).toBeLessThan(0.03);
    expect((mid.z - chest.z) / scale.z).toBeGreaterThan(0.25);
    expect(Math.abs(mid.y - chest.y) / scale.y).toBeLessThan(0.2);
    // Tay không duỗi hết tầm và khuỷu không gập ngược.
    const reach = at('LeftArm').distanceTo(at('LeftHand')) / (at('LeftArm').distanceTo(at('LeftForeArm')) + at('LeftForeArm').distanceTo(at('LeftHand')));
    expect(reach).toBeGreaterThan(0.55);
    expect(reach).toBeLessThan(0.95);
    expect(at('LeftForeArm').x).toBeGreaterThan(at('LeftHand').x);
    feet.forEach((n, i) => expect(at(n).distanceTo(stand[i]), n).toBeLessThan(0.02));
    worn.forEach((o, i) => o.matrix.elements.forEach((v, k) => expect(v, o.name).toBeCloseTo(fit[i].elements[k], 4)));
    if (hand) expect((hand as THREE.Object3D).visible, 'không cầm vũ khí khi chào').toBe(false);
    run(1.2, false);
    feet.forEach((n, i) => expect(at(n).distanceTo(stand[i]), `${n} sau khi chào`).toBeLessThan(0.02));
  }, 30_000);

  // Q2: một lượt gặp đủ bốn chặng, đo từng khung để chỗ nối không giật.
  it.each(['van_hac', 'nam_lang_tieu'] as const)('%s: nghỉ → chào → hội thoại → nghỉ liền mạch, chỉ chào một lần', async (id) => {
    const c = await realPerson(id);
    const bones: THREE.Bone[] = [];
    c.root.traverse((o) => void (o instanceof THREE.Bone && /Spine|Neck|Head$|Shoulder|Arm|Hand$|Hips|Leg|Foot$/.test(o.name) && bones.push(o)));
    const at = (n: string) => c.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    const last = new Map<THREE.Bone, THREE.Quaternion>();
    const fps = 60, hands: number[] = [];
    let t = 0, fastest = 0, who = '';
    const run = (sec: number, talking: boolean) => {
      for (let i = 0; i < sec * fps; i++, t += 1 / fps) {
        c.update(1 / fps, { ...still, talking }, t);
        c.root.updateMatrixWorld(true);
        for (const b of bones) {
          const q = last.get(b);
          if (q && t > 1) {
            const turn = q.angleTo(b.quaternion) * fps;
            if (turn > fastest) [fastest, who] = [turn, `${b.name} lúc ${t.toFixed(2)}`];
          }
          last.set(b, b.quaternion.clone());
        }
        if (talking) hands.push(at('LeftHand').distanceTo(at('RightHand')));
      }
    };
    run(2, false);
    run(7, true);
    run(2, false);
    // Khớp nhanh nhất khi đưa tay lên chào; giật khung sẽ vọt lên vài chục rad/s.
    expect(fastest, who).toBeLessThan(9);
    const joined = hands.map((d) => d < 0.2);
    expect(joined.some(Boolean)).toBe(true);
    // Sau khi hạ tay để nói thì không ôm quyền lại trong cùng lượt.
    const end = joined.lastIndexOf(true) / fps;
    expect(end).toBeGreaterThan(0.8);
    expect(end).toBeLessThan(SALUTE_TIME + 0.4);
    c.dispose();
  }, 30_000);

  it('quái và thú không dùng chung được: thiếu khớp tay, chân của người', async () => {
    const clip = saluteClip((await loadGlb('dong_tac_nguoi')).animations)!;
    const names = [...new Set(clip.tracks.map((t) => t.name.split('.')[0]))];
    const fits: string[] = [];
    for (const id of [...Object.keys(MONSTER_MODELS), ...Object.keys(BEAST_MODELS)]) {
      const { scene } = await loadGlb(id);
      if (names.every((n) => scene.getObjectByName(n))) fits.push(id);
    }
    expect(fits).toEqual([]);
  });
});
