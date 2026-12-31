import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Địa chỉ quái V2 trên máy chủ dev và LAN: `/jade-local/quai/<id>.glb`. */
const PREFIX = '/jade-local/quai/';

/**
 * Quái V2 đã duyệt (`chosen.json` do `tools/reference/monster_glb.py` ghi): thông số cho trang và file được phép phục vụ.
 * Mỗi mẫu một dòng, chỉ những file có tên ở đây mới có địa chỉ; thiếu cả thư mục thì danh sách rỗng.
 */
export function monsterV2(folder = resolve('reference/reports/TruTienJade15/monster-v2/glb')): { list: Record<string, object>; files: Map<string, string> } {
  const files = new Map<string, string>(), list: Record<string, object> = {};
  let chosen: Record<string, { file: string; asset: object }> = {};
  try {
    chosen = JSON.parse(readFileSync(resolve(folder, 'chosen.json'), 'utf8'));
  } catch {
    return { list, files };
  }
  for (const [id, { file, asset }] of Object.entries(chosen)) {
    const path = resolve(folder, file + '.glb');
    if (!/^[a-z_]+$/.test(id) || !/^[a-z0-9_-]+$/.test(file) || !existsSync(path)) continue;
    const url = `${PREFIX}${id}.glb`;
    files.set(url, path);
    list[id] = { ...asset, url };
  }
  return { list, files };
}
