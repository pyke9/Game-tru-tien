import type { MonsterModelAsset } from '../../client/src/assets';
import { loadGlb } from './glb';

type Library = typeof import('../../client/src/entities/modelLibrary');
type Load = NonNullable<Parameters<Library['startModels']>[1]>;
export const base = (url: string) => url.replace(/^.*\/|\.glb$/g, '');
/** Đọc GLB thật trên đĩa thay cho mạng. */
export const fromDisk: Load = async (url) => ({ ...(await loadGlb(base(url))), missing: [] });

/** Bật hàng tải và chờ xong các khóa cần dùng. */
export async function loadModels(lib: Library, keys: readonly string[], list?: Readonly<Record<string, MonsterModelAsset>>, load: Load = fromDisk) {
  const q = lib.startModels(list, load);
  const holds = keys.map((k) => lib.holdModel(k));
  while (q.active) await new Promise<void>((r) => setImmediate(r));
  holds.forEach((h) => h.drop());
  return q;
}
