import * as THREE from 'three';
import { GltfCharacter } from '../../client/src/entities/gltfCharacter';
import { registerWeaponModel } from '../../client/src/entities/handWeapon';
import { HAIR_FILES, OUTFIT_FILES, WEAPON_MODELS, type HumanLook, type HumanModelId } from '../../client/src/entities/humanModels';
import { defaultAppearance, type Appearance } from '../../shared/appearance';
import { getSect } from '../../shared/data/sects';
import { saluteClip } from '../../client/src/entities/motion/salute';
import { loadGlb } from './glb';

let weapons: Promise<void> | null = null;
async function loadWeapons(): Promise<void> {
  for (const w of WEAPON_MODELS) {
    const { scene } = await loadGlb(w.url.replace(/^.*\/|\.glb$/g, ''));
    for (const [shape, name] of Object.entries(w.parts)) registerWeaponModel(shape, scene.getObjectByName(name), w.worn?.[shape] ? scene.getObjectByName(w.worn[shape]) : undefined);
  }
}

/** Bộ động tác như trong game: clip trong file cộng clip tự dựng. */
export async function realClips(): Promise<THREE.AnimationClip[]> {
  const { animations } = await loadGlb('dong_tac_nguoi');
  return [...animations, saluteClip(animations)!];
}

/** Nhân vật dựng từ file GLB thật của dự án; cần `document` giả cho texture vẽ bằng canvas. */
export async function realPerson(id: HumanModelId, body: Partial<Pick<Appearance, 'height' | 'build'>> = {}, look: HumanLook = id): Promise<GltfCharacter> {
  await (weapons ??= loadWeapons());
  const sect = getSect(id.replace(/^n[amu]+_/, '')) ?? getSect('lang_tieu')!;
  return new GltfCharacter(sect, id, { scene: (await loadGlb(id)).scene, clips: await realClips(), sword: (await loadGlb('kiem')).scene, forge: id === 'han_thiet' ? (await loadGlb('de_ren')).scene : null, craft: id === 'ly_tuan_son' || id === 'ngoc_thao' || id === 'thanh_y' ? (await loadGlb('dao_cu_nghe')).scene : null, hair: HAIR_FILES[id] ? (await loadGlb(HAIR_FILES[id]!.replace(/^.*\/|\.glb$/g, ''))).scene : null, ...(await outfitsOf(id)) }, { ...defaultAppearance(sect.id), ...body }, look);
}

async function outfitsOf(id: string) {
  const url = OUTFIT_FILES[id];
  return url ? { outfits: (await loadGlb(url.replace(/^.*\/|\.glb$/g, ''))).scene, outfitSwords: (await loadGlb('kiem_bo')).scene } : {};
}

/** Khớp chính, bỏ ngón tay. */
export function mainBones(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const m = new Map<string, THREE.Object3D>();
  root.traverse((o) => void (o instanceof THREE.Bone && !/Hand(Thumb|Index|Middle|Ring|Pinky)|_End/.test(o.name) && m.set(o.name, o)));
  return m;
}
