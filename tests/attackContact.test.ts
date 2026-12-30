import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { ATTACK_PHASES, attackDuration, impactAt, impactDue, scheduleImpact } from '../client/src/entities/attackTiming';
import { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { registerWeaponModel } from '../client/src/entities/handWeapon';
import { WEAPON_MODELS, type HumanModelId } from '../client/src/entities/humanModels';
import { defaultAppearance } from '../shared/appearance';
import { getMonster } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { isDash } from '../shared/telegraph';
import { loadGlb } from './helpers/glb';

// D2: hình ra đòn phải khớp lúc hiện sát thương trong hai khung hình ở 60 FPS. Đo trên file GLB thật.
const FRAME = 1 / 60;
const still = { speed: 0, flying: false, grounded: true, vy: 0 };
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

/** Đỉnh xa bàn tay nhất của vũ khí đang cầm. */
function weaponTip(hand: THREE.Object3D): () => THREE.Vector3 {
  hand.updateWorldMatrix(true, true);
  const grip = hand.parent!.getWorldPosition(new THREE.Vector3());
  let best: { mesh: THREE.Mesh; at: THREE.Vector3; far: number } | null = null;
  hand.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name.startsWith('enhance')) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < (p?.count ?? 0); i++) {
      const at = new THREE.Vector3().fromBufferAttribute(p, i);
      const far = at.clone().applyMatrix4(o.matrixWorld).distanceTo(grip);
      if (!best || far > best.far) best = { mesh: o, at, far };
    }
  });
  const { mesh, at } = best!;
  return () => at.clone().applyMatrix4(mesh.matrixWorld);
}

describe('Khung trúng đòn', () => {
  it('vũ khí sáu phái quét qua trước mặt đúng lúc hiện sát thương, sai không quá hai khung', async () => {
    for (const w of WEAPON_MODELS) {
      const { scene } = await loadGlb(w.url.replace(/^.*\/|\.glb$/g, ''));
      for (const [shape, name] of Object.entries(w.parts)) registerWeaponModel(shape, scene.getObjectByName(name), w.worn?.[shape] ? scene.getObjectByName(w.worn[shape]) : undefined);
    }
    const [clips, sword] = [(await loadGlb('dong_tac_nguoi')).animations, (await loadGlb('kiem')).scene];
    for (const sect of SECTS) {
      const id = `nam_${sect.id}` as HumanModelId;
      const c = new GltfCharacter(sect, id, { scene: (await loadGlb(id)).scene, clips, sword }, defaultAppearance(sect.id));
      for (const combo of [1, 2] as const) {
        for (let i = 0; i < 90; i++) c.update(FRAME, still, i * FRAME);
        c.playAttack(combo);
        const { phases } = c.attackTiming()!;
        const weapon = (c as unknown as { handSword: THREE.Object3D }).handSword;
        // Bùa vung bằng nắm tay, cờ dài đâm chéo nên mũi không qua giữa thân: đo bằng bàn tay.
        const byHand = sect.id === 'thien_co' || (sect.id === 'u_minh' && combo === 1);
        const tip = byHand ? () => weapon.parent!.getWorldPosition(new THREE.Vector3()) : weaponTip(weapon);
        // `hit` tới cùng gói với `use`, như server đang gửi.
        const { delay, timeScale } = scheduleImpact(0, phases);
        c.setTimeScale(timeScale);
        const step = FRAME / 4;
        let last: THREE.Vector3 | null = null;
        let contact = Infinity;
        for (let t = 0; t < 0.4; t += step) {
          c.root.updateWorldMatrix(true, true);
          const p = tip();
          // Qua giữa thân, ở phía trước: chỗ kẻ địch đứng.
          if (last && t > delay / 2 && last.x < 0 && p.x >= 0 && p.z > (byHand ? 0.25 : 0.4)) contact = Math.min(contact, t);
          last = p;
          c.update(step, still, 2 + t);
        }
        if (process.env.SHOW) console.log(sect.id, combo, ((contact - delay) / FRAME).toFixed(2), 'khung');
        expect(Math.abs(contact - delay), `${sect.id} thế ${combo}: chạm ${contact.toFixed(3)} s, báo ${delay.toFixed(3)} s`).toBeLessThanOrEqual(2 * FRAME);
      }
      c.dispose();
    }
  });

  it('mọi loài quái ra đòn nhanh nhất ngay trước lúc hiện sát thương', async () => {
    for (const id of Object.keys(MONSTER_MODELS)) {
      const { scene, animations } = await loadGlb(id);
      const clip = animations.find((a) => a.name === 'Attack')!;
      const mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(clip).play();
      const bones: THREE.Object3D[] = [];
      scene.traverse((o) => void (o instanceof THREE.Bone && bones.push(o)));
      const at = (t: number) => {
        mixer.setTime(clip.duration * t);
        scene.updateWorldMatrix(true, true);
        return bones.map((b) => b.getWorldPosition(new THREE.Vector3()).z);
      };
      let fast = { t: 0, v: 0 };
      let last = at(0);
      for (let i = 1; i < 100; i++) {
        const now = at(i / 100);
        const v = Math.max(...now.map((z, k) => z - last[k]));
        if (v > fast.v) fast = { t: i / 100, v };
        last = now;
      }
      // Trúng ở 50% clip; hai khung là 7% clip.
      expect(fast.t, id).toBeGreaterThan(0.25);
      expect(fast.t, id).toBeLessThanOrEqual(0.57);
    }
  });
});

describe('Cú húc của Dã Trư', () => {
  const playing = (m: GltfMonster) => (m as unknown as { current: THREE.AnimationAction }).current.getClip().name;
  /** Tốc độ hiển thị được làm mượt như trong `game.ts`; thân dời chỗ sau `use` 4 tick. */
  async function dash(fps: number) {
    const m = new GltfMonster(getMonster('da_tru')!, MONSTER_MODELS.da_tru, await loadGlb('da_tru'));
    const dt = 1 / fps;
    const log: { t: number; clip: string }[] = [];
    let speed = 0;
    m.charge(1.2);
    for (let t = -1.2; t < 1.3; t += dt) {
      if (t >= 0 && t < dt) m.dash();
      const real = t > 0.133 && t < 0.633 ? 18 : 0;
      speed += (real - speed) * (1 - Math.exp(-10 * dt));
      m.update(dt, speed, false);
      log.push({ t, clip: playing(m) });
    }
    return log;
  }
  it.each([30, 60])('báo đòn, chạy suốt đường lao, dừng rồi thu đòn (%i FPS)', async (fps) => {
    const log = await dash(fps);
    const between = (a: number, b: number) => [...new Set(log.filter((x) => x.t > a && x.t < b).map((x) => x.clip))];
    expect(between(-1.1, 0.12)).toEqual(['Charge']);
    expect(between(0.24, 0.63)).toEqual(['Run']);
    expect(between(0.72, 0.85)).toEqual(['Attack']);
    expect(between(1.1, 1.3)).toEqual(['Idle']);
  });
  it('gói tin dừng giữa chừng thì không kẹt ở thế tụ lực', async () => {
    const m = new GltfMonster(getMonster('da_tru')!, MONSTER_MODELS.da_tru, await loadGlb('da_tru'));
    m.dash();
    for (let i = 0; i < 60; i++) m.update(FRAME, 0, false);
    expect(playing(m)).toBe('Idle');
    m.dash();
    m.update(FRAME, 0, true);
    expect(playing(m)).toBe('Death');
  });
  it('chỉ húc của Dã Trư, bầy sói đá và vồ của sói đầu đàn là cú lao', () => {
    expect(isDash('da_tru')).toBe(true);
    expect(isDash('hac_phong_vuong', 'line')).toBe(true);
    expect(isDash('hac_phong_vuong', 'circle')).toBe(false);
    expect(isDash('nham_giac_vuong', 'line')).toBe(true);
    expect(isDash('nham_giac_vuong', 'cone')).toBe(false);
    expect(isDash('thach_khoi', 'line')).toBe(false);
  });
  it('kết quả cú lao đợi tick đang vẽ, không theo giờ máy', () => {
    expect(impactDue({ tick: 100 }, 1e9, 99.9)).toBe(false);
    expect(impactDue({ tick: 100 }, 0, 100)).toBe(true);
    expect(impactDue({ at: 50 }, 49, 1e9)).toBe(false);
    expect(impactDue({ at: 50 }, 50, 0)).toBe(true);
  });
  it('bảng pha của quái không đổi', () => {
    expect(attackDuration(ATTACK_PHASES.monster)).toBeCloseTo(0.55);
    expect(impactAt(ATTACK_PHASES.monster)).toBeCloseTo(0.23);
  });
});
