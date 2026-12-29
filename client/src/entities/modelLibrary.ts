import { MONSTER_MODELS, type MonsterModelAsset } from '../assets';
import type { MonsterDef } from '../../../shared/data/monsters';
import { GltfMonster, modelProblems, type LoadedModel } from './gltfMonster';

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

/** Tải mọi model đã khai báo. Gọi lúc mở trang; lỗi một file không ảnh hưởng file khác. */
export async function preloadModels(list: Readonly<Record<string, MonsterModelAsset>> = MONSTER_MODELS): Promise<void> {
  const entries = Object.entries(list);
  if (!entries.length) return;
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(
    entries.map(async ([id, asset]) => {
      try {
        registerMonsterModel(id, asset, await loader.loadAsync(asset.url));
      } catch (e) {
        console.warn('[model] Không tải được model quái', { id, url: asset.url, error: String(e) });
      }
    }),
  );
}
