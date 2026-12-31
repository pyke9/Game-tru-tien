// Ảnh kiểm tra bộ V2 đứng riêng, ghép như trong game. `mode`: đầu tóc theo thể hình, hoặc bảy bậc của một phái. Gọi bởi `v2-bench.mjs`.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const cache = new Map();
const load = (n) => cache.get(n) ?? cache.set(n, new GLTFLoader().loadAsync('/' + n + '.glb')).get(n);
async function figure(base, parts, weapon) {
  const g = await new GLTFLoader().loadAsync('/' + base + '.glb'), rig = g.scene, bones = {};
  rig.traverse((o) => { bones[o.name] = o; });
  for (const n of parts) {
    const p = await new GLTFLoader().loadAsync('/' + n + '.glb'), list = [];
    p.scene.traverse((o) => o.isSkinnedMesh && list.push(o));
    for (const m of list) { m.bind(new T.Skeleton(m.skeleton.bones.map((b) => bones[b.name]), m.skeleton.boneInverses), m.bindMatrix); bones.mirror.add(m); }
  }
  if (weapon) {
    for (const [hook, on] of [['grip', true], ['offhand', false]]) {
      const w = (await new GLTFLoader().loadAsync('/' + weapon + '.glb')).scene.getObjectByName('mirror');
      if (!bones[hook] || (!on && !w.userData.twin)) continue;
      const f = w.getObjectByName('folded'); if (f) f.visible = false;
      bones[hook].add(...w.children);
    }
  }
  rig.traverse((o) => { o.frustumCulled = false; });
  return { rig, bones, clips: g.animations, info: bones.mirror.userData };
}
const { mode, body, sect, sex, have, clip = 'Idle', yaws = [0.35], at = .3, looks } = window.JOB;
async function run() {
  const W = mode === 'npcs' ? 190 : mode === 'heads' ? 200 : 220, H = mode === 'heads' ? 240 : 400;
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H);
  const list = mode === 'npcs' ? have.filter((n) => n.startsWith(looks)).map((n) => ({ base: n, parts: [], tag: n }))
    : mode === 'heads'
    ? [...have.filter((n) => n.startsWith(body + '-face-')).map((n) => [n, `${body}-hair-1`]), ...have.filter((n) => n.startsWith(body + '-hair-')).map((n) => [`${body}-face-1`, n])].map((p) => ({ parts: [...p, `${sex}-${sect}-body-t0`], tag: p[0].endsWith('-1') ? p[1].split('-').at(-1) : p[0].split('-').at(-1) }))
    : (looks ?? ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'u']).map((l) => ({ tag: l, parts: [`${body}-face-1`, l === 't0' ? `${body}-hair-1` : `${sex}-${sect}-head-${l}`, `${sex}-${sect}-body-${l}`, `${sex}-${sect}-feet-${l}`], weapon: `${sex}-${sect}-weapon-${l === 'u' ? 't7' : l}` }));
  const shots = [];
  for (const it of list) {
    const f = await figure(it.base ?? `${sex}-${sect}-base`, it.parts, it.weapon), mixer = new T.AnimationMixer(f.rig);
    const s = new T.Scene().add(f.rig, new T.HemisphereLight(0xf4faff, 0xccc4ba, 2.2)), sun = new T.DirectionalLight(0xffeed4, 2);
    sun.position.set(3, 5, 5); s.add(sun); s.background = new T.Color(0x5b6d7e);
    for (const c0 of [].concat(clip)) for (const yaw of yaws) {
      const c = f.clips.find((x) => x.name === c0);
      mixer.stopAllAction(); mixer.clipAction(c).play(); mixer.setTime(c.duration * (at === 'hit' ? f.info.contact[c0] ?? .5 : at));
      f.rig.updateMatrixWorld(true);
      const near = mode === 'heads', p = near ? f.bones.Bip01_Head.getWorldPosition(new T.Vector3()) : new T.Vector3(0, .95, 0), d = near ? 1.25 : 4.6;
      const cam = new T.PerspectiveCamera(near ? 26 : 30, W / H, .01, 50);
      cam.position.set(p.x + Math.sin(yaw) * d, p.y + (near ? .08 : .3), p.z + Math.cos(yaw) * d); cam.lookAt(p.x, p.y + .03, p.z);
      r.render(s, cam);
      shots.push([`${it.tag} ${[].concat(clip).length > 1 ? c0 : ''}`, r.domElement.toDataURL('image/png')]);
    }
    f.rig.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
  }
  return { shots, W, H };
}
run().catch((e) => ({ error: e.stack })).then((d) => fetch('/result', { method: 'POST', body: JSON.stringify(d) }));
