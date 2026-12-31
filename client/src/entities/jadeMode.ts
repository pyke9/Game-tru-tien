/**
 * Dùng bộ tháo rời khi máy chủ dev có dữ liệu. Chỉ ?jade=0 tắt bộ này.
 */
declare const __JADE_V2__: string[];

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
