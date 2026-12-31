// Dựng quái bằng đúng lớp của game rồi chụp từng ô. Gọi bởi `monster-view.mjs`.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MONSTER_MODELS, type MonsterModelAsset } from '../../client/src/assets';
import { GltfMonster, type LoadedModel } from '../../client/src/entities/gltfMonster';
import { unifyRig } from '../../client/src/entities/rig';
import { MONSTERS, getMonster } from '../../shared/data/monsters';
import { getHeightfield } from '../../shared/terrain';

interface Shot { view: 'truoc' | 'nghieng' | 'cheo' | 'bong' | 'choi'; yaw?: number; dist?: number; anim?: string; at?: number; /** Clip gốc theo tên, xem ở tỉ lệ `at` (0 đến 1). */ clip?: string }
interface Row { id: string; v2?: string; tag?: string; shots?: Shot[] }
const job = (window as unknown as { JOB: { rows: Row[]; shots: Shot[]; W: number; H: number; assets: Record<string, MonsterModelAsset> } }).JOB;
const cache = new Map<string, Promise<LoadedModel>>();
const load = (url: string) => {
  let p = cache.get(url);
  if (!p) cache.set(url, (p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then((g) => (unifyRig(g.scene), g))));
  return p;
};

async function run() {
  const { W, H } = job, r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H);
  r.shadowMap.enabled = true;
  r.toneMapping = T.ACESFilmicToneMapping;
  const black = new T.MeshBasicMaterial({ color: 0 }), shots: [string, string][] = [];
  const rows = job.rows.length ? job.rows : Object.keys(MONSTER_MODELS).map((id) => ({ id }) as Row);
  // Rắn và nhện bám địa hình thật nên sân chụp nằm đúng độ cao quảng trường.
  const floor = getHeightfield().heightAt(0, 0);
  for (const row of rows) {
    const def = getMonster(row.id) ?? MONSTERS[0], asset = row.v2 ? { ...MONSTER_MODELS[row.id], serpent: undefined, spider: undefined, ...job.assets[row.v2], url: `/v2/${row.v2}.glb` } : MONSTER_MODELS[row.id];
    const m = new GltfMonster(def, asset, await load(asset.url));
    const s = new T.Scene(), sun = new T.DirectionalLight(0xfff1d6, 2.4);
    sun.position.set(4, 9, 6);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    const ground = new T.Mesh(new T.CircleGeometry(60, 40).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x6f8450, roughness: 1 }));
    ground.receiveShadow = true;
    m.root.position.y = ground.position.y = floor;
    sun.position.y += floor;
    sun.target.position.y = floor;
    s.add(sun.target, new T.HemisphereLight(0xdfefff, 0x5a5a42, 1.5), sun, ground, m.root);
    for (const q of row.shots ?? job.shots) {
      // Chạy một nhịp đủ lâu cho chuyển động ổn định rồi mới chụp.
      const speed = q.anim === 'Walk' ? (asset.gait?.Walk ?? 1) * 1.5 : q.anim === 'Run' ? def.moveSpeed : 0;
      const step = (sec: number, v: number, dead = false) => { for (let t = 0; t < sec; t += 1 / 60) m.update(1 / 60, v, dead); };
      step(0.6, speed);
      if (q.clip) {
        const raw = m as unknown as { pose(n: string, t: number): void; mixer: T.AnimationMixer };
        raw.pose(q.clip, q.at ?? 0);
        raw.mixer.update(1);
      } else if (q.anim === 'Attack') { m.playAttack(); step(q.at ?? 0.2, 0); }
      else if (q.anim === 'Charge') { m.charge(1); step(q.at ?? 0.9, 0); }
      else if (q.anim === 'Hit') { m.flashHit(); step(q.at ?? 0.18, 0); }
      else if (q.anim === 'Death') step(q.at ?? 2.5, 0, true);
      else step(q.at ?? 0.01, speed);
      m.root.rotation.y = q.view === 'truoc' ? 0 : q.view === 'nghieng' || q.view === 'bong' ? -Math.PI / 2 : (q.yaw ?? -0.7);
      s.updateMatrixWorld(true);
      const size = asset.height * def.scale, cam = new T.PerspectiveCamera(q.view === 'choi' ? 60 : 26, W / H, 0.05, 200);
      if (q.view === 'choi') {
        // Cùng góc nhìn 60° và độ cúi 0,32 của game; ô ảnh là phần giữa của khung cao 900 điểm ảnh, giữ đúng cỡ.
        const d = q.dist ?? 5;
        cam.position.set(0, floor + size * 0.5 + Math.sin(0.32) * d, Math.cos(0.32) * d);
        cam.setViewOffset(1600, 900, 800 - W / 2, 450 - H / 2, W, H);
        cam.aspect = 16 / 9;
        cam.updateProjectionMatrix();
      } else {
        const long = Math.max(size, new T.Box3().setFromObject(m.root).getSize(new T.Vector3()).length() * 0.62);
        cam.position.set(0, floor + size * 0.62, long * 2.35);
      }
      cam.lookAt(0, floor + (size * 0.5) + (asset.hover ?? 0) * def.scale, 0);
      s.background = new T.Color(q.view === 'bong' ? 0xffffff : 0x9fc4d8);
      ground.visible = q.view !== 'bong';
      s.overrideMaterial = q.view === 'bong' ? black : null;
      r.render(s, cam);
      const tri = r.info.render.triangles;
      shots.push([`${row.tag ?? row.v2 ?? row.id} ${q.clip ? `${q.clip} ${q.at ?? 0}` : (q.anim ?? q.view)}${q.dist ? ` ${q.dist} m` : ''}${q.view === 'bong' ? ` ${tri} tg` : ''}`, r.domElement.toDataURL('image/png')]);
    }
    m.dispose();
  }
  return { shots, W, H, cols: (job.rows[0]?.shots ?? job.shots).length };
}
run().catch((e: Error) => ({ error: e.stack })).then((d) => fetch('/result', { method: 'POST', body: JSON.stringify(d) }));
