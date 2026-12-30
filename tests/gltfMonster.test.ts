import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { BEAST_MODELS, MONSTER_MODELS, PORTRAITS } from '../client/src/assets';
import { ATTACK_PHASES, attackDuration } from '../client/src/entities/attackTiming';
import { GltfMonster, modelProblems, type LoadedModel } from '../client/src/entities/gltfMonster';
import { monsterFromFile, registerMonsterModel } from '../client/src/entities/modelLibrary';
import { getMonster } from '../shared/data/monsters';
import { getMount } from '../shared/data/mounts';
import { getNpc } from '../shared/data/npcs';
import { getPet } from '../shared/data/spiritPets';

/** Model giả: khối cao 4 m, đáy ở y = 1, tay tên "arm" xoay theo từng clip. */
function fake(clips = ['Idle', 'Walk', 'Attack']): LoadedModel {
  const scene = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1).translate(0, 3, 0), new THREE.MeshStandardMaterial());
  const arm = new THREE.Object3D();
  arm.name = 'arm';
  scene.add(box, arm);
  const animations = clips.map((n) => new THREE.AnimationClip(n, 2, [new THREE.NumberKeyframeTrack('arm.position[x]', [0, 1, 2], n === 'Attack' ? [0, 10, 0] : [0, 0, 0])]));
  return { scene, animations };
}
const def = getMonster('thach_khoi')!;
const asset = { url: '/x.glb', height: 2 };

describe('Model quái từ file GLB', () => {
  it('co về đúng chiều cao và đặt chân chạm đất', () => {
    const m = new GltfMonster(def, asset, fake());
    const box = new THREE.Box3().setFromObject(m.root);
    expect(box.min.y).toBeCloseTo(0, 4);
    expect(box.max.y).toBeCloseTo(2 * def.scale, 4);
    expect(m.height).toBeCloseTo(2 * def.scale, 4);
  });
  it('khung trúng của clip rơi vào cuối pha ra đòn, đánh xong thì hết trạng thái đòn', () => {
    const m = new GltfMonster(def, asset, fake());
    const arm = m.root.getObjectByName('arm')!;
    m.playAttack();
    let peakAt = 0;
    let peak = -1;
    for (let t = 0.005; t < attackDuration(ATTACK_PHASES.monster); t += 0.005) {
      m.update(0.005, 0, false);
      if (arm.position.x > peak) [peak, peakAt] = [arm.position.x, t];
    }
    expect(peak).toBeGreaterThan(9);
    expect(peakAt).toBeCloseTo(ATTACK_PHASES.monster.windup + ATTACK_PHASES.monster.strike, 1);
    m.update(0.05, 0, false);
    expect(m.attackTiming()).toBeNull();
  });
  it('chớp đỏ một con không lan sang con khác', () => {
    const src = fake();
    const [a, b] = [new GltfMonster(def, asset, src), new GltfMonster(def, asset, src)];
    const red = (m: GltfMonster) => {
      let r = 0;
      m.root.traverse((o) => void (o instanceof THREE.Mesh && o.name !== 'ShadowCaster' && (r = (o.material as THREE.MeshStandardMaterial).emissive.r)));
      return r;
    };
    a.flashHit();
    a.update(0.01, 0, false);
    expect(red(a)).toBeGreaterThan(0.5);
    expect(red(b)).toBe(0);
    a.update(0.2, 0, false);
    expect(red(a)).toBe(0);
  });
  it('file thiếu clip bắt buộc bị bỏ qua, quái vẫn dùng model dựng bằng code', () => {
    expect(modelProblems(fake(['Idle']))).toEqual(['thiếu clip Attack']);
    expect(registerMonsterModel(def.id, asset, fake(['Idle']))).toBe(false);
    expect(monsterFromFile(def)).toBeNull();
    expect(registerMonsterModel(def.id, asset, fake())).toBe(true);
    expect(monsterFromFile(def)).toBeInstanceOf(GltfMonster);
  });
  it('mỗi file quái có đủ động tác, bản nhẹ dưới nửa số tam giác, và ghi nguồn', () => {
    const credits = readFileSync('CREDITS.md', 'utf8');
    for (const [id, a] of Object.entries({ ...MONSTER_MODELS, ...BEAST_MODELS })) {
      const file = readFileSync(`client/public${a.url}`);
      const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString('utf8'));
      const clips = json.animations.map((x: { name: string }) => x.name);
      for (const c of id in MONSTER_MODELS ? ['Idle', 'Walk', 'Run', 'Attack', 'Charge', 'Death'] : BEAST_MODELS[id].flies ? ['Idle', 'Run'] : ['Idle', 'Walk', 'Run']) expect(clips, `${id} ${c}`).toContain(c);
      const tris = (suffix: string) => {
        const node = json.nodes.find((n: { name?: string }) => n.name === id + suffix);
        return json.meshes[node.mesh].primitives.reduce((n: number, p: { indices: number }) => n + json.accessors[p.indices].count / 3, 0);
      };
      expect(tris('_LOD0'), id).toBeLessThan(40000);
      expect(tris('_LOD1'), id).toBeLessThan(tris('_LOD0') * 0.5);
      expect(json.asset.copyright, id).toMatch(/CC BY 4\.0|original work for this project/);
      expect(credits, id).toContain(`\`${a.url.split('/').pop()}\``);
    }
  });
  it('đổi mức chi tiết chỉ hiện một lưới; file không có bản nhẹ thì giữ nguyên', () => {
    const src = fake();
    const near = new THREE.Group();
    near.name = 'x_LOD0';
    const far = new THREE.Group();
    far.name = 'x_LOD1';
    src.scene.add(near, far);
    const m = new GltfMonster(def, asset, src);
    const shown = () => ['x_LOD0', 'x_LOD1'].map((n) => m.root.getObjectByName(n)!.visible);
    expect(shown()).toEqual([true, false]);
    m.setLod('reduced');
    expect(shown()).toEqual([false, true]);
    m.setLod('full');
    expect(shown()).toEqual([true, false]);
    expect(() => new GltfMonster(def, asset, fake()).setLod('proxy')).not.toThrow();
  });
  it('mọi file đã khai báo đều có thật và trỏ tới id đúng', () => {
    for (const [id, url] of Object.entries(PORTRAITS)) {
      expect(getNpc(id), id).toBeTruthy();
      expect(existsSync(`client/public${url}`), url).toBe(true);
    }
    for (const [id, a] of Object.entries(MONSTER_MODELS)) {
      expect(getMonster(id), id).toBeTruthy();
      expect(existsSync(`client/public${a.url}`), a.url).toBe(true);
    }
    for (const [id, a] of Object.entries(BEAST_MODELS)) {
      expect(getMount(id) ?? getPet(id), id).toBeTruthy();
      expect(a.seat !== undefined, id).toBe(!!getMount(id));
    }
  });
});
