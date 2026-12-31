import type { AnimationClip, Object3D } from 'three';
import { BEAST_MODELS, MONSTER_MODELS, STAND_IN, type BeastModelAsset, type MonsterModelAsset } from '../assets';
import type { MonsterDef } from '../../../shared/data/monsters';
import { GltfMonster, registerPackArmor, modelProblems, type LoadedModel } from './gltfMonster';
import { unifyRig } from './rig';
import { registerWeaponModel } from './handWeapon';
import { saluteClip } from './motion/salute';
import { loadModel, imagesReady, type FetchedModel } from './modelFetch';
import { monsterV2, partKey, partUrl, wardrobeParts } from './jadeMode';
import { ModelQueue, type Hold, type ModelHealth, type ModelState } from './modelQueue';
import { HUMAN_CLIPS_URL, HUMAN_MODELS, SWORD_URL, FORGE_URL, CRAFT_URL, HAIR_FILES, OUTFIT_FILES, OUTFIT_SWORDS_URL, WEAPON_MODELS, type HumanModelId, type HumanSource, type HumanSpec } from './humanModels';

/** Người cần đạo cụ nghề: Tố Lam dùng chung file người với Ngọc Thảo. */
const CRAFTERS = new Set<string>(['ngoc_thao', 'thanh_y', 'ly_tuan_son']);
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

/** Bộ sừng, gai của con đầu đàn theo loài; tải khi có đầu đàn trong cảnh. */
export const PACK_ARMOR: Readonly<Record<string, string>> = { nham_lang: '/models/giap_dau_dan.glb' };

const beasts = new Map<string, { asset: BeastModelAsset; model: LoadedModel }>();
export function beastFromFile(id: string): { view: GltfMonster; asset: BeastModelAsset } | null {
  const b = beasts.get(id);
  return b ? { view: new GltfMonster({ id, scale: 1, noElement: true }, b.asset, b.model), asset: b.asset } : null;
}
/** Mảnh trang phục V2 (chỉ có ở bản dev). */
const wardrobe = new Map<string, LoadedModel>();
export const wardrobePart = (name: string): LoadedModel | null => wardrobe.get(name) ?? null;
const humans = new Map<HumanModelId, HumanSource>();
export const humanSource = (id: HumanModelId): HumanSource | null => humans.get(id) ?? null;

/** Khóa trong hàng tải: `nguoi:<id>`, `quai:<id>`, `thu:<id>` (thú cưỡi, linh thú). */
let compose: (key: string) => void = () => {};
let queue = new ModelQueue();
/** Chưa gọi `startModels` (kiểm thử, phòng trưng bày) thì luôn là null: dùng hình dựng bằng code. */
export const modelState = (key: string): ModelState => queue.state(key);
export const holdModel = (key: string, dist?: number, cb?: () => void): Hold => queue.hold(key, dist, cb);
export const onModelHealth = (cb: (h: ModelHealth) => void): (() => void) => queue.onHealth(cb);
export const retryModels = (): void => queue.retry();

/**
 * Khai báo mọi model; file chỉ tải khi có ai trong cảnh cần (`holdModel`), gần camera trước.
 * Lỗi một file không ảnh hưởng file khác, file lỗi được thử lại ngầm.
 */
export function startModels(list: Readonly<Record<string, MonsterModelAsset>> = MONSTER_MODELS, load: (url: string, signal?: AbortSignal) => Promise<FetchedModel> = loadModel, v2: Readonly<Record<string, MonsterModelAsset>> = monsterV2()): ModelQueue {
  queue.stop();
  humans.clear();
  beasts.clear();
  loaded.clear();
  wardrobe.clear();
  const q = (queue = new ModelQueue((key) => compose(key)));
  const file = (url: string, use: (m: LoadedModel) => void) => {
    // Ảnh còn thiếu của lần đọc trước: chờ ảnh về đủ mới đọc lại file, khỏi dựng lại vô ích.
    let missing: string[] = [];
    q.add(url, {
      async run(signal) {
        if (missing.length && !(await imagesReady(missing))) throw new Error('vẫn thiếu ảnh');
        const m = await load(url, signal);
        use(m);
        missing = m.missing;
        return missing.length ? 'part' : 'full';
      },
    });
    return url;
  };

  const scenes = new Map<string, Object3D>();
  const keep = (url: string, rig = true) => file(url, (m) => {
    if (rig) unifyRig(m.scene);
    scenes.set(url, m.scene);
  });
  let clips: AnimationClip[] | null = null;
  file(HUMAN_CLIPS_URL, (m) => {
    const salute = saluteClip(m.animations);
    clips = salute ? [...m.animations, salute] : [...m.animations];
  });
  keep(SWORD_URL, false);
  keep(OUTFIT_SWORDS_URL);
  keep(FORGE_URL, false);
  keep(CRAFT_URL, false);
  for (const { url, parts, worn } of WEAPON_MODELS) file(url, ({ scene }) => {
    for (const [shape, name] of Object.entries(parts)) registerWeaponModel(shape, scene.getObjectByName(name), worn?.[shape] ? scene.getObjectByName(worn[shape]) : undefined);
  });

  for (const [id, m] of Object.entries(HUMAN_MODELS) as [HumanModelId, HumanSpec][]) {
    const outfit = OUTFIT_FILES[id];
    const files = [HUMAN_CLIPS_URL, keep(m.url)];
    if (m.sword) files.push(SWORD_URL);
    if (outfit) files.push(keep(outfit), OUTFIT_SWORDS_URL);
    if (!m.npc) files.push(...WEAPON_MODELS.filter((w) => id.endsWith(w.sect)).map((w) => w.url));
    if (id === 'han_thiet') files.push(FORGE_URL);
    if (CRAFTERS.has(id)) files.push(CRAFT_URL);
    const hair = HAIR_FILES[id];
    if (hair) files.push(keep(hair));
    q.need(`nguoi:${id}`, files);
  }
  for (const [id, asset] of Object.entries(BEAST_MODELS)) q.need(`thu:${id}`, [file(asset.url, (model) => {
    const problems = modelProblems(model, ['Idle', 'Run']);
    if (problems.length) throw new Error(problems.join(', '));
    unifyRig(model.scene);
    beasts.set(id, { asset, model });
  })]);
  for (const n of wardrobeParts()) q.need(partKey(n), [file(partUrl(n), (m) => void wardrobe.set(n, m))]);
  for (const [id, url] of Object.entries(PACK_ARMOR)) q.need(`giap:${id}`, [file(url, ({ scene }) => registerPackArmor(id, scene))]);
  const borrowed = Object.entries(STAND_IN).flatMap(([id, from]) => (list[from] ? [[id, list[from]] as const] : []));
  for (const [id, asset] of [...Object.entries(list), ...borrowed]) {
    const next = v2[id];
    if (!next) {
      q.need(`quai:${id}`, [file(asset.url, (model) => {
        if (!registerMonsterModel(id, asset, model)) throw new Error('model quái không đạt');
      })]);
      continue;
    }
    // Có bản V2 thì thử trước; thiếu file, thiếu ảnh hoặc hỏng clip thì dùng ngay mẫu cũ trong cùng lượt tải.
    q.add(next.url, {
      async run(signal) {
        try {
          const m = await load(next.url, signal);
          if (!m.missing.length && registerMonsterModel(id, next, m)) return 'full';
        } catch (e) {
          if (signal?.aborted) throw e;
          console.warn('[model] Không đọc được quái V2, dùng mẫu cũ', { id, url: next.url, error: String(e) });
        }
        const m = await load(asset.url, signal);
        if (!registerMonsterModel(id, asset, m)) throw new Error('model quái không đạt');
        return 'full';
      },
    });
    q.need(`quai:${id}`, [next.url]);
  }

  compose = (key) => {
    if (!key.startsWith('nguoi:')) return;
    const id = key.slice(6) as HumanModelId, outfit = OUTFIT_FILES[id], outfits = (outfit && scenes.get(outfit)) || null;
    const scene = scenes.get(HUMAN_MODELS[id].url);
    // Thiếu đe thì thợ rèn vẫn đứng cầm búa cũ, thiếu áo mới thì mặc đồ gốc.
    if (scene && clips) humans.set(id, { scene, clips, sword: scenes.get(SWORD_URL) ?? null, forge: id === 'han_thiet' ? (scenes.get(FORGE_URL) ?? null) : null, craft: CRAFTERS.has(id) ? (scenes.get(CRAFT_URL) ?? null) : null, hair: scenes.get(HAIR_FILES[id] ?? '') ?? null, outfits, outfitSwords: outfits && (scenes.get(OUTFIT_SWORDS_URL) ?? null) });
  };
  return q;
}

if (typeof window !== 'undefined') window.addEventListener?.('online', retryModels);
