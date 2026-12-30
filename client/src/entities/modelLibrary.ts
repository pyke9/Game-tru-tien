import { Texture, type Mesh, type Object3D } from 'three';
import { BEAST_MODELS, MONSTER_MODELS, type BeastModelAsset, type MonsterModelAsset } from '../assets';
import type { MonsterDef } from '../../../shared/data/monsters';
import { GltfMonster, modelProblems, type LoadedModel } from './gltfMonster';
import { unifyRig } from './rig';
import { registerWeaponModel } from './handWeapon';
import { saluteClip } from './motion/salute';
import { HUMAN_CLIPS_URL, HUMAN_MODELS, SWORD_URL, FORGE_URL, OUTFIT_FILES, OUTFIT_SWORDS_URL, WEAPON_MODELS, type HumanModelId, type HumanSource } from './humanModels';

const loaded = new Map<string, { asset: MonsterModelAsset; model: LoadedModel }>();

/** Đăng ký model đã đọc xong; file không đạt thì bỏ qua để quái vẫn hiện bằng model dựng bằng code. */
export function registerMonsterModel(id: string, asset: MonsterModelAsset, model: LoadedModel): boolean {
  const problems = modelProblems(model);
  if (problems.length) {
    console.warn('[model] Bỏ qua model quái', { id, url: asset.url, problems });
    return false;
  }
  unifyRig(model.scene);
  loaded.set(id, { asset, model });
  return true;
}

export function monsterFromFile(def: MonsterDef): GltfMonster | null {
  const m = loaded.get(def.id);
  return m ? new GltfMonster(def, m.asset, m.model) : null;
}

/** Quái đang tải: `cb` chạy một lần khi file của loài đó xong (kể cả lỗi); trả hàm hủy. */
const monsterWait = new Map<string, Set<() => void>>();
export const monsterLoading = (id: string): MonsterModelAsset | null => (monsterWait.has(id) ? (MONSTER_MODELS[id] ?? null) : null);
export function onMonsterLoaded(id: string, cb: () => void): () => void {
  monsterWait.get(id)?.add(cb);
  return () => void monsterWait.get(id)?.delete(cb);
}
function monsterDone(id: string): void {
  const list = monsterWait.get(id);
  monsterWait.delete(id);
  for (const cb of list ?? []) cb();
}

/** Thú cưỡi, linh thú từ file GLB; trong lúc tải thì chưa hiện gì, tải lỗi mới dùng model dựng bằng code. */
const beasts = { loading: false, ready: new Map<string, { asset: BeastModelAsset; model: LoadedModel }>() };
export const beastsLoading = (): boolean => beasts.loading;
export function beastFromFile(id: string): { view: GltfMonster; asset: BeastModelAsset } | null {
  const b = beasts.ready.get(id);
  return b ? { view: new GltfMonster({ id, scale: 1, noElement: true }, b.asset, b.model), asset: b.asset } : null;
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

/** Ảnh chung của nhiều file (`anh/…`, tách ra lúc nén): dùng lại một nguồn để card hình chỉ giữ một bản. */
const sharedImages = new Map<string, Texture['source']>();
export function shareImages(root: Object3D): void {
  root.traverse((o) => {
    const mat = (o as Mesh).material;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) for (const v of Object.values(m)) {
      if (!(v instanceof Texture) || !v.name.startsWith('anh/')) continue;
      const first = sharedImages.get(v.name);
      if (!first) sharedImages.set(v.name, v.source);
      else if (v.source !== first) { (v.source.data as ImageBitmap | null)?.close?.(); v.source = first; v.needsUpdate = true; }
    }
  });
}

/** Tải mọi model đã khai báo. Gọi lúc mở trang; lỗi một file không ảnh hưởng file khác. */
export async function preloadModels(list: Readonly<Record<string, MonsterModelAsset>> = MONSTER_MODELS): Promise<void> {
  const entries = Object.entries(list);
  humans.state = 'loading';
  beasts.loading = true;
  for (const [id] of entries) monsterWait.set(id, new Set());
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const loader = {
    async loadAsync(url: string) {
      const file = await gltf.loadAsync(url);
      shareImages(file.scene);
      return file;
    },
  };
  const loadHumans = async () => {
    try {
      const people = Object.entries(HUMAN_MODELS).map(async ([id, m]) => {
        try {
          const { scene } = await loader.loadAsync(m.url);
          unifyRig(scene);
          return { id: id as HumanModelId, scene };
        } catch (e) {
          console.warn('[model] Không tải được một model người', { id, url: m.url, error: String(e) });
          return null;
        }
      });
      const arms = WEAPON_MODELS.map(async ({ url, parts, worn }) => {
        try {
          const { scene } = await loader.loadAsync(url);
          for (const [shape, name] of Object.entries(parts)) registerWeaponModel(shape, scene.getObjectByName(name), worn?.[shape] ? scene.getObjectByName(worn[shape]) : undefined);
        } catch (e) {
          console.warn('[model] Không tải được vũ khí, dùng hình dựng bằng code', { url, error: String(e) });
        }
      });
      // Thiếu đe thì thợ rèn vẫn đứng cầm búa cũ, không ảnh hưởng ai khác.
      const forge = loader.loadAsync(FORGE_URL).then((f) => f.scene, (e: unknown) => (console.warn('[model] Không tải được đe rèn', { url: FORGE_URL, error: String(e) }), null));
      const extra = (url: string) => loader.loadAsync(url).then((f) => (unifyRig(f.scene), f.scene), (e: unknown) => (console.warn('[model] Không tải được trang phục, dùng đồ gốc', { url, error: String(e) }), null));
      const outfits = new Map(Object.entries(OUTFIT_FILES).map(([id, url]) => [id, extra(url!)]));
      const swords = extra(OUTFIT_SWORDS_URL);
      const [clips, sword] = await Promise.all([HUMAN_CLIPS_URL, SWORD_URL].map((url) => loader.loadAsync(url)));
      await Promise.all(arms);
      const anvil = await forge;
      const outfitSwords = await swords;
      const salute = saluteClip(clips.animations);
      const moves = salute ? [...clips.animations, salute] : clips.animations;
      for (const p of await Promise.all(people)) if (p) humans.ready.set(p.id, { scene: p.scene, clips: moves, sword: sword.scene, forge: p.id === 'han_thiet' ? anvil : null, outfits: (await outfits.get(p.id)) ?? null, outfitSwords: outfits.has(p.id) ? outfitSwords : null });
    } catch (e) {
      console.warn('[model] Không tải được model người, dùng model dựng bằng code', { error: String(e) });
    }
    humans.state = 'done';
    for (const cb of [...humans.waiting]) cb();
    humans.waiting.clear();
  };
  const loadBeasts = async () => {
    await Promise.all(Object.entries(BEAST_MODELS).map(async ([id, asset]) => {
      try {
        const model = await loader.loadAsync(asset.url);
        const problems = modelProblems(model, ['Idle', 'Run']);
        if (problems.length) throw new Error(problems.join(', '));
        unifyRig(model.scene);
        beasts.ready.set(id, { asset, model });
      } catch (e) {
        console.warn('[model] Không dùng được model thú', { id, url: asset.url, error: String(e) });
      }
    }));
    beasts.loading = false;
  };
  await Promise.all([
    loadHumans(),
    loadBeasts(),
    ...entries.map(async ([id, asset]) => {
      try {
        registerMonsterModel(id, asset, await loader.loadAsync(asset.url));
      } catch (e) {
        console.warn('[model] Không tải được model quái', { id, url: asset.url, error: String(e) });
      }
      monsterDone(id);
    }),
  ]);
}
