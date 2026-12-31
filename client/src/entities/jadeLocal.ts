import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { AnimInput } from './characterModel';

declare const __JADE_MODELS__: string[];
const models = new Map<string, Promise<GLTF>>();
const roles: Record<string, string> = {
  nam_lang_tieu: 'male', nu_lang_tieu: 'female', ly_tuan_son: 'guard', thanh_y: 'healer',
};

export function localJade(id: string, root: T.Group, height: number) {
  const role = roles[id];
  if (!role || typeof __JADE_MODELS__ === 'undefined' || !__JADE_MODELS__.includes(role)
      || typeof location === 'undefined' || new URLSearchParams(location.search).get('jade') === '0') return;
  const group = new T.Group();
  group.name = 'jade-' + role;
  group.visible = false;
  const mixer = new T.AnimationMixer(group);
  const actions = new Map<string, T.AnimationAction>();
  let current: T.AnimationAction | undefined;
  let disposed = false;
  if (!models.has(role)) models.set(role, new GLTFLoader().loadAsync('/jade-local/' + role + '.glb'));
  const ready = models.get(role)!.then(g => {
    if (disposed) return;
    const rig = clone(g.scene);
    rig.traverse(o => {
      if (o instanceof T.Mesh) {
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
    group.add(rig);
    for (const clip of g.animations) actions.set(clip.name, mixer.clipAction(clip));
    const head = rig.getObjectByName('Bone_eye');
    actions.get('站立')?.play();
    mixer.update(0);
    const eyeHeight = head?.getWorldPosition(new T.Vector3()).y ?? 0;
    mixer.stopAllAction();
    group.scale.setScalar(eyeHeight > 1 ? (height - .11) / eyeHeight : 1);
    root.add(group);
  }).catch(error => {
    models.delete(role);
    actions.clear();
    console.warn('Không tải được model Thanh Vân', error);
  });
  return {
    ready,
    update(dt: number, a: AnimInput, body: T.Group, attack: number, combo: boolean, hurt: boolean) {
      const name = a.dead ? '死亡' : attack >= 0 ? (combo ? '普通攻击2' : '普通攻击1')
        : a.casting ? (combo ? '技能攻击2' : '技能攻击1') : hurt ? '受伤'
        : a.speed > 2.8 ? '奔跑' : a.speed > .1 ? '行走' : a.talking && a.speech !== 'listen' ? '交谈'
        : a.combat ? '战斗站立' : a.working ? '休闲' : '站立';
      const action = actions.get(name);
      // Keep the original rig for states without a matching clip or prop.
      if (!action || a.seated || a.meditation || a.stealth) {
        group.visible = false;
        body.visible = true;
        mixer.stopAllAction();
        current = undefined;
        return;
      }
      group.visible = true;
      body.visible = false;
      group.position.copy(body.position);
      group.rotation.copy(body.rotation);
      if (action !== current) {
        const old = current;
        old?.fadeOut(.12);
        current = action.reset().play();
        if (old) current.fadeIn(.12);
        if (a.dead || name === '受伤') {
          action.setLoop(T.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
      }
      action.paused = attack >= 0 && !a.dead;
      if (action.paused) action.time = Math.min(.999, attack) * action.getClip().duration;
      mixer.update(dt);
    },
    dispose() {
      disposed = true;
      mixer.stopAllAction();
      mixer.uncacheRoot(group);
      group.traverse(o => { if (o instanceof T.SkinnedMesh) o.skeleton.dispose(); });
      group.removeFromParent();
    },
  };
}
