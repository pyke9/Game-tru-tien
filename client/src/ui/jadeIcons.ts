import { getVisual, ITEM_VISUALS } from '../../../shared/data/visuals';
import type { ItemDef } from '../../../shared/data/items';
import type { Gender } from '../../../shared/data/appearance';
import { jadeMode, wardrobeParts } from '../entities/jadeMode';

/**
 * Ảnh trang bị và chiêu khớp với bộ hình V2, chỉ có ở máy chủ dev (xem `jadeMode.ts`).
 * Ảnh phủ lên biểu tượng của game: thiếu hoặc tải lỗi thì gỡ ảnh, biểu tượng cũ nằm sẵn bên dưới.
 */
declare const __JADE_ICONS__: string[];
const all: ReadonlySet<string> = new Set(typeof __JADE_ICONS__ === 'undefined' ? [] : __JADE_ICONS__);

let wearer: { sect: string; sex: Gender } = { sect: 'lang_tieu', sex: 'male' };
/** Người đang chơi: cùng một món, nam nữ và mỗi phái mặc lên khác nhau nên ảnh cũng khác. */
export function setWearer(sect: string, sex: Gender): void {
  wearer = { sect, sex };
}

/** Tên ảnh của món, theo đúng mẫu mặc trên người; null khi chưa có ảnh đã duyệt. */
export function itemPhoto(def: Pick<ItemDef, 'id' | 'slot' | 'sectId'>, who = wearer, have = all, parts = wardrobeParts()): string | null {
  const vis = getVisual(ITEM_VISUALS[def.id] ?? '');
  if (!vis || !def.slot) return have.has(`item-${def.id}`) ? `item-${def.id}` : null;
  const at = `${who.sex}-${def.sectId ?? who.sect}-${def.slot}-`;
  const own = /_t\d$/.test(vis.id) ? [] : [`${at}u`];
  for (let t: number = vis.tier; t >= 0; t--) own.push(`${at}t${t}`);
  // Ảnh phải là của mảnh sẽ hiện trên người; mảnh ấy chưa có ảnh thì không mượn ảnh bậc khác.
  const worn = own.find((n) => parts.includes(n));
  return worn && have.has(worn) ? worn : null;
}
export const skillPhoto = (id: string, have = all): string | null => (have.has(`skill-${id}`) ? `skill-${id}` : null);

/** Thẻ ảnh đè lên biểu tượng; chuỗi rỗng khi không có ảnh hoặc đang tắt V2. */
export function photo(name: string | null): string {
  if (!name || jadeMode() !== 2) return '';
  return `<img class="ph" src="/jade-local/v2/icon/${name}.png" alt="" draggable="false">`;
}
if (typeof document !== 'undefined' && all.size) {
  document.addEventListener('error', (e) => e.target instanceof HTMLImageElement && e.target.classList.contains('ph') && e.target.remove(), true);
}
