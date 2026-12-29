import { MONSTER_MODELS, type MonsterModelAsset } from '../assets';
import type { MonsterDef } from '../../../shared/data/monsters';
import { GltfMonster, modelProblems, type LoadedModel } from './gltfMonster';
import { HUMAN_CLIPS_URL, HUMAN_MODELS, SWORD_URL, type HumanModelId, type HumanSource } from './humanModels';

const loaded = new Map<string, { asset: MonsterModelAsset; model: LoadedModel }>();

/** Đăng ký model đã đọc xong; file không đạt thì bỏ qua để quái vẫn hiện bằng model dựng bằng code. */
export function registerMonsterModel(id: string, asset: MonsterModelAsset, model: LoadedModel): boolean {
  const problems = modelProblems(model);
  if (problems.length) {
    console.warn('[model] Bỏ qua model quái', { id, url: asset.url, problems });
    return false;
  }
  loaded.set(id, { asset, model });
  return true;
}

export function monsterFromFile(def: MonsterDef): GltfMonster | null {
  const m = loaded.get(def.id);
  return m ? new GltfMonster(def, m.asset, m.model) : null;
}

/** Người từ file GLB. `idle`: chưa ai gọi tải (kiểm thử); `loading`: đang tải, nhân vật hiện ra khi xong. */
const humans = { state: 'idle' as 'idle' | 'loading' | 'done', ready: new Map<HumanModelId, HumanSource>(), waiting: new Set<() => void>() };
export function humanSource(id: HumanModelId): HumanSource | 'loading' | null {
  return humans.ready.get(id) ?? (humans.state === 'loading' ? 'loading' : null);
}
/** Gọi `cb` một lần khi tải xong (kể cả khi lỗi); trả hàm hủy. */
export function onHumansLoaded(cb: () => void): () => void {
  humans.waiting.add(cb);
  return () => void humans.waiting.delete(cb);
}

/** Tải mọi model đã khai báo. Gọi lúc mở trang; lỗi một file không ảnh hưởng file khác. */
export async function preloadModels(list: Readonly<Record<string, MonsterModelAsset>> = MONSTER_MODELS): Promise<void> {
  const entries = Object.entries(list);
  humans.state = 'loading';
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loadHumans = async () => {
    try {
      const [clips, sword, ...people] = await Promise.all([HUMAN_CLIPS_URL, SWORD_URL, ...Object.values(HUMAN_MODELS).map((m) => m.url)].map((url) => loader.loadAsync(url)));
      Object.keys(HUMAN_MODELS).forEach((id, i) => humans.ready.set(id as HumanModelId, { scene: people[i].scene, clips: clips.animations, sword: sword.scene }));
    } catch (e) {
      console.warn('[model] Không tải được model người, dùng model dựng bằng code', { error: String(e) });
    }
    humans.state = 'done';
    for (const cb of [...humans.waiting]) cb();
    humans.waiting.clear();
  };
  await Promise.all([
    loadHumans(),
    ...entries.map(async ([id, asset]) => {
      try {
        registerMonsterModel(id, asset, await loader.loadAsync(asset.url));
      } catch (e) {
        console.warn('[model] Không tải được model quái', { id, url: asset.url, error: String(e) });
      }
    }),
  ]);
}
