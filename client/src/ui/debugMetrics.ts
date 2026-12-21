import * as THREE from 'three';

export interface TextureEstimate {
  known: number;
  total: number;
  bytes: number;
}

/**
 * Ước tính bộ nhớ texture bằng kích thước ảnh RGBA và mip 1,33. Texture của render target/shadow
 * không nằm trong material được bù bằng kích thước 512² bảo thủ; đây là estimate, không phải GPU heap.
 */
export function estimateTextureMemory(
  scene: THREE.Scene,
  totalTextures: number,
  cached: readonly THREE.Texture[] = [],
): TextureEstimate {
  const textures = new Set<THREE.Texture>();
  for (const texture of cached) textures.add(texture);
  const addMaterial = (material: THREE.Material): void => {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    if (material instanceof THREE.ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) {
        const value = uniform.value as unknown;
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  };
  if (scene.background instanceof THREE.Texture) textures.add(scene.background);
  if (scene.environment instanceof THREE.Texture) textures.add(scene.environment);
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points || object instanceof THREE.Sprite)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) addMaterial(material);
  });

  let bytes = 0;
  let known = 0;
  for (const texture of textures) {
    const image = texture.image as { width?: number; height?: number } | undefined;
    const width = Number(image?.width);
    const height = Number(image?.height);
    if (!(width > 0 && height > 0)) continue;
    known++;
    bytes += width * height * 4 * (texture.generateMipmaps ? 1.33 : 1);
  }
  const total = Math.max(textures.size, totalTextures);
  bytes += Math.max(0, total - known) * 512 * 512 * 4 * 1.33;
  return { known, total, bytes };
}
