/**
 * Dùng bộ tháo rời khi máy chủ dev có dữ liệu. Chỉ ?jade=0 tắt bộ này.
 */
import type { MonsterModelAsset } from '../assets';
import type { SpawnZone } from '../../../shared/data/monsters';
import { NEW_ZONES } from '../../../shared/data/newBeasts';

declare const __JADE_V2__: string[];
declare const __QUAI_V2__: Record<string, MonsterModelAsset>;

const parts = (): readonly string[] => (typeof __JADE_V2__ === 'undefined' ? [] : __JADE_V2__);

export function jadeMode(): 0 | 2 {
  const ask = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('jade');
  return ask !== '0' && parts().length ? 2 : 0;
}
/**
 * Món chỉ để ngắm thử trên người, không phải vật phẩm và không đụng tới trang bị: `?mac=dao|han|to` (thời trang),
 * `?matna=1`, `?canh=1|2`, `?kiem=1|2` (phi kiếm). Bộ thử hiện trên mọi người chơi trong máy đang xem.
 */
export function trial(key: 'mac' | 'matna' | 'canh' | 'kiem'): string | null {
  const v = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(key);
  return v && /^[a-z0-9]+$/.test(v) ? v : null;
}
/** Các mảnh V2 được dùng trong lượt chơi này. */
export const wardrobeParts = (): readonly string[] => (jadeMode() === 2 ? parts() : []);
export const partKey = (name: string): string => `do:${name}`;
export const partUrl = (name: string): string => `/jade-local/v2/${name}.glb`;
/** Quái V2 đã duyệt trên máy chủ dev và LAN, theo id. `?quai=0` về hết mẫu cũ, `?quai=hac_lang,da_tru` chỉ bật các con ấy; không dính tới `?jade`. */
const served = (): Readonly<Record<string, MonsterModelAsset>> => (typeof __QUAI_V2__ === 'undefined' ? {} : __QUAI_V2__);
/** Bãi của loài mới đang mở trên máy chủ này; tắt hình V2 thì bãi vẫn ở đó. */
export const newZones = (): readonly SpawnZone[] => NEW_ZONES.filter((z) => z.monsterId in served());
export function monsterV2(list: Readonly<Record<string, MonsterModelAsset>> = served(), search = typeof location === 'undefined' ? '' : location.search): Readonly<Record<string, MonsterModelAsset>> {
  const ask = new URLSearchParams(search).get('quai');
  if (ask === null) return list;
  const on = ask.split(',');
  return Object.fromEntries(Object.entries(list).filter(([id]) => on.includes(id)));
}
