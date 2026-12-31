import { Loader, LoadingManager, Source, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OnceCache } from './assetCache';
import type { LoadedModel } from './gltfMonster';
import { assetUrl, imageTint, isPinned } from '../assetCatalog';

/** Số file tải cùng lúc. Trình duyệt cũng chỉ mở chừng này kết nối, giữ hàng ở đây để đồng hồ chờ không tính lúc xếp hàng. */
const SLOTS = 6;
/** Đang tải mà chừng này không nhận thêm byte nào thì coi như đứt. */
const IDLE_MS = 10_000;
/** Lần đầu lỗi thì nghỉ chút rồi thử thêm một lần trước khi dùng hình tạm. */
const RETRY_MS = 600;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** File không có trên máy chủ: thử lại ngay cũng vô ích, để đợt sau. */
export class MissingFile extends Error {}

let busy = 0;
const queue: (() => void)[] = [];
async function slot<T>(run: () => Promise<T>): Promise<T> {
  if (busy >= SLOTS) await new Promise<void>((r) => queue.push(r));
  else busy++;
  try {
    return await run();
  } finally {
    const next = queue.shift();
    if (next) next();
    else busy--;
  }
}

/** Tải trọn một file. `fresh`: bỏ qua bản trong cache, vì bản đó có thể chính là bản hỏng. */
export function fetchBytes(url: string, fresh = false, idleMs = IDLE_MS, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  return slot(async () => {
    signal?.throwIfAborted();
    const stop = new AbortController();
    const cut = () => stop.abort();
    signal?.addEventListener('abort', cut);
    let timer = setTimeout(() => stop.abort(), idleMs);
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), idleMs);
    };
    try {
      const res = await fetch(url, { signal: stop.signal, cache: fresh ? 'reload' : isPinned(url) ? 'force-cache' : 'default' });
      if (res.status === 404 || res.status === 410) throw new MissingFile(`HTTP ${res.status}`);
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const parts: Uint8Array[] = [];
      let size = 0;
      const reader = res.body.getReader();
      for (;;) {
        alive();
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        size += value.length;
      }
      const out = new Uint8Array(size);
      let at = 0;
      for (const p of parts) {
        out.set(p, at);
        at += p.length;
      }
      return out;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cut);
    }
  });
}

const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
/** Máy chủ tĩnh hay trả trang index.html thay cho 404, nên phải nhìn mấy byte đầu và độ dài ghi trong file. */
export function glbJson(b: Uint8Array<ArrayBuffer>): { images?: { uri?: string }[] } {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  if (b.length < 20 || text(b, 0, 4) !== 'glTF') throw new Error('không phải file GLB');
  if (v.getUint32(8, true) !== b.length) throw new Error('file GLB bị cắt');
  return JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + v.getUint32(12, true))));
}
export const isImage = (b: Uint8Array): boolean => text(b, 4, 4) === 'ftyp' || (text(b, 0, 4) === 'RIFF' && text(b, 8, 4) === 'WEBP');

async function twice<T>(run: (fresh: boolean) => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await run(false);
  } catch (e) {
    if (e instanceof MissingFile || signal?.aborted) throw e;
    await wait(RETRY_MS);
    signal?.throwIfAborted();
    return run(true);
  }
}

/** Ảnh BMP một điểm màu. */
export function flatImage(color: number): Blob {
  const v = new DataView(new ArrayBuffer(58));
  v.setUint16(0, 0x424d);
  for (const [at, n] of [[2, 58], [10, 54], [14, 40], [18, 1], [22, 1], [34, 4]]) v.setUint32(at, n, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  [color & 255, (color >> 8) & 255, color >> 16].forEach((c, i) => v.setUint8(54 + i, c));
  return new Blob([v.buffer], { type: 'image/bmp' });
}

const decode = async (b: Blob): Promise<Source<ImageBitmap>> => new Source(await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
/** Ảnh dùng chung (`anh/…`) theo địa chỉ: tải và giải mã một lần, mọi model dùng cùng một nguồn nên card hình cũng chỉ giữ một bản. */
export const images = new OnceCache<string, Source<ImageBitmap>>();
const sharedImage = (url: string) => images.get(url, () => twice(async (fresh) => {
  const b = await fetchBytes(url, fresh);
  if (!isImage(b)) throw new Error('không phải ảnh');
  return decode(new Blob([b], { type: url.endsWith('.avif') ? 'image/avif' : 'image/webp' }));
}));
export const imagesReady = async (urls: readonly string[]): Promise<boolean> => (await Promise.allSettled(urls.map(sharedImage))).every((r) => r.status === 'fulfilled');

/** Đưa nguồn ảnh có sẵn cho GLTFLoader thay vì để nó tải và giải mã lại cho từng file. */
class SharedTextures extends Loader<Texture> {
  constructor(private readonly at: ReadonlyMap<string, Source<ImageBitmap>>) { super(); }
  override load(url: string, done: (t: Texture) => void, _?: unknown, fail?: (e: unknown) => void): void {
    const source = this.at.get(url);
    if (!source) return void fail?.(new Error('thiếu ảnh'));
    const t = new Texture();
    t.source = source;
    t.needsUpdate = true;
    done(t);
  }
}

export interface FetchedModel extends LoadedModel {
  /** Ảnh chung chưa tải được, đang thay bằng ô màu trung bình. */
  missing: string[];
}

/** Tải và đọc một GLB cùng ảnh của nó. Thiếu ảnh thì vẫn trả model, chỉ báo trong `missing`. */
export function loadModel(url: string, signal?: AbortSignal): Promise<FetchedModel> {
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  return twice(async (fresh) => {
    const bytes = await fetchBytes(assetUrl(url), fresh, IDLE_MS, signal);
    const uris = [...new Set((glbJson(bytes).images ?? []).flatMap((i) => (i.uri ? [i.uri] : [])))];
    const missing: string[] = [], at = new Map<string, Source<ImageBitmap>>();
    await Promise.all(uris.map(async (uri) => {
      const full = base + uri;
      try {
        at.set(full, await sharedImage(full));
      } catch (e) {
        missing.push(full);
        console.warn('[model] Thiếu ảnh, dùng màu trung bình', { model: url, url: full, error: String(e) });
        at.set(full, await decode(flatImage(imageTint(uri.replace('anh/', '')))));
      }
    }));
    signal?.throwIfAborted();
    const manager = new LoadingManager();
    manager.addHandler(/^anh\//, new SharedTextures(at));
    manager.onError = () => console.warn('[model] Trình duyệt không đọc được một ảnh trong file', { url });
    const { scene, animations } = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, base);
    return { scene, animations, missing };
  }, signal);
}
