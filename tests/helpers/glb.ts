import { readFileSync } from 'node:fs';
import type * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Đọc file GLB thật của game trong Node: giữ lưới, xương, động tác; bỏ ảnh vì Node không giải mã được. */
export async function loadGlb(name: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const file = readFileSync(name.endsWith('.glb') ? name : `client/public/models/${name}.glb`);
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + size).toString());
  delete json.images;
  delete json.textures;
  json.materials = json.materials?.map((m: { name: string; extras?: object }) => ({ name: m.name, extras: m.extras }));
  const head = Buffer.from(JSON.stringify(json));
  const text = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]);
  const out = Buffer.concat([file.subarray(0, 20), text, file.subarray(20 + size)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12);
  const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length) as ArrayBuffer, '');
  return { scene, animations };
}
