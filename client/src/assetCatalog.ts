/**
 * Danh mục phiên bản tài nguyên (I6). Bản build đổi tên mọi file trong `client/public` theo nội dung và ghi
 * danh mục vào ngay trang HTML (`tools/assetCatalog.ts`), nên trang cũ luôn hỏi đúng file cũ, trang mới hỏi file mới.
 * Chạy dev hoặc kiểm thử thì không có danh mục: dùng nguyên địa chỉ gốc.
 */
export interface AssetCatalog {
  /** Đường dẫn gốc → mã nội dung. */
  files: Readonly<Record<string, string>>;
  /** Màu trung bình của ảnh dùng chung, dùng khi ảnh tải lỗi. */
  tints: Readonly<Record<string, number>>;
}
export const CATALOG_ID = 'asset-catalog';

/** `/models/kiem.glb` + mã → `/models/kiem.<mã>.glb`. */
export const versioned = (path: string, hash: string): string => path.replace(/(\.\w+)$/, `.${hash}$1`);

let catalog: AssetCatalog | null = null;
function read(): AssetCatalog {
  try {
    return { files: {}, tints: {}, ...JSON.parse(document.getElementById(CATALOG_ID)!.textContent!) };
  } catch {
    return { files: {}, tints: {} };
  }
}
const get = () => (catalog ??= read());

/** Địa chỉ thật của một file trong `client/public`. */
export function assetUrl(path: string): string {
  const { files } = get();
  return Object.hasOwn(files, path) ? versioned(path, files[path]) : path;
}
/** Tên file có mã nội dung thì không bao giờ đổi ruột: dùng bản trong cache, khỏi hỏi lại máy chủ. */
export const isPinned = (url: string): boolean => /\/anh\/[0-9a-f]{12}\.\w+$|\.[0-9a-f]{10}\.\w+$/.test(url);
export const imageTint = (file: string): number => get().tints[file] ?? 0x808080;
