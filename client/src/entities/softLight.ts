import * as THREE from 'three';

/** Mức nhân ánh sáng môi trường cho người và quái, để không chìm vào bóng tối của cảnh. */
const FILL = 2.1;

/** Nhuộm vải: phần nền sang `base`, phần thêu và viền vàng sang `trim`; `amount` 0 là giữ màu gốc. */
export interface Dye {
  base: THREE.Color;
  trim: THREE.Color;
  amount: { value: number };
  /** Độ sáng trung bình của nền vải trong ảnh gốc, để giữ nếp đậm nhạt. */
  level: number;
}

export interface SoftOptions {
  /** Viền sáng nhẹ quanh mép. */
  rim?: THREE.Color;
  dye?: Dye;
  /** Màu tròng mắt (ảnh mắt có tròng ở giữa). */
  iris?: THREE.Color;
  /** Da và mắt: tán bớt nắng gắt để mặt không hằn bóng dưới mắt, mũi, má. */
  skin?: boolean;
  face?: THREE.Vector4;
  /** Tóc: nâng nhẹ màu đen để còn thấy sợi. */
  hair?: boolean;
  flutter?: 'hair' | 'hem';
  motion?: THREE.Vector4;
}

/** Phần nắng trên da được trải đều thay vì theo hướng chiếu. */
const SKIN_SPREAD = 0.74;

/** Tăng ánh sáng môi trường (không đụng nắng trực tiếp, nên đêm vẫn tối), kèm viền sáng, nhuộm vải, màu mắt nếu có. */
export function softLight(m: THREE.MeshStandardMaterial, { rim, dye, iris, skin, hair, flutter, motion, face }: SoftOptions = {}): void {
  const eye = skin && m.name === 'Eye' && !!m.map;
  if (hair && m.alphaTest >= .4) m.alphaToCoverage = true;
  // Cảnh không có bản đồ phản chiếu: kim loại thật sẽ ra đen, nên giữ phần lớn màu ở ánh sáng khuếch tán.
  m.metalness = Math.min(m.metalness, 0.3);
  m.onBeforeCompile = (sh) => {
    if (flutter && motion) {
      sh.uniforms.uGarmentMotion = { value: motion };
      // Anchor the scalp and waist using post-skinning height.
      const weight = flutter === 'hair' ? '0.72 * (1.0 - smoothstep(0.62, 0.91, relY))'
        : '1.0 - smoothstep(0.10, 0.48, relY)';
      sh.vertexShader = 'uniform vec4 uGarmentMotion;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        float relY = ((modelMatrix * vec4(transformed, 1.0)).y - uGarmentMotion.y) * uGarmentMotion.w;
        vec2 swayXZ = uGarmentMotion.xz * (${weight});
        gl_Position += projectionMatrix * viewMatrix * vec4(swayXZ.x, 0.0, swayXZ.y, 0.0);
      `);
    }
    let head = '';
    let paint = '';
    let glow = '';
    if (rim) {
      sh.uniforms.uRim = { value: rim };
      head += 'uniform vec3 uRim;\n';
      glow = '{ float f = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += uRim * f * f * f; }';
    }
    if (dye) {
      Object.assign(sh.uniforms, { uDyeBase: { value: dye.base }, uDyeTrim: { value: dye.trim }, uDyeAmount: dye.amount });
      head += 'uniform vec3 uDyeBase;\nuniform vec3 uDyeTrim;\nuniform float uDyeAmount;\n';
      // Vàng thêu: đỏ trội hơn lam. Vải lót trắng giữ nguyên.
      paint += `{ vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
    float gold = smoothstep(0.25, 0.6, (c.r - c.b) / max(max(c.r, c.b), 0.004)) * smoothstep(0.02, 0.07, l);
    vec3 cloth = uDyeBase * clamp(l / ${dye.level.toFixed(4)}, 0.35, 2.2);
    vec3 to = mix(cloth, uDyeTrim * clamp(l / 0.3, 0.3, 1.5), gold);
    diffuseColor.rgb = mix(c, to, uDyeAmount * (1.0 - smoothstep(0.5, 0.65, l) * (1.0 - gold))); }\n`;
    }
    if (iris) {
      sh.uniforms.uIris = { value: iris };
      head += 'uniform vec3 uIris;\n';
      paint += `{ float r = distance(vMapUv, vec2(0.5)); float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = mix(uIris * clamp(l / 0.045, 0.0, 2.4), diffuseColor.rgb, smoothstep(0.215, 0.235, r)); }\n`;
    }
    if (face) {
      // Tính theo vị trí gốc so với mắt để màu má bám mặt khi nói và quay đầu.
      sh.uniforms.uFace = { value: face };
      head += 'varying vec2 vComplexion;\n';
      sh.vertexShader = 'uniform vec4 uFace; varying vec2 vComplexion;\n' + sh.vertexShader
        .replace('#include <skinning_vertex>', `
          vec3 pFace = position - uFace.xyz;
          float frontFaceWeight = smoothstep(-.045, -.004, pFace.z);
          vec2 cheek = (vec2(abs(pFace.x),pFace.y) - vec2(.044,-.031)) / vec2(.033,.024);
          float jaw = (1. - smoothstep(.0,.046,abs(pFace.y+.068))) * smoothstep(.026,.054,abs(pFace.x));
          transformed.x += sign(pFace.x) * uFace.w * jaw * frontFaceWeight;
          vComplexion = frontFaceWeight * vec2(exp(-dot(cheek,cheek)), smoothstep(.02,.07,pFace.y));
          #include <skinning_vertex>`);
      paint += `diffuseColor.rgb *= vec3(1.) + vComplexion.x * vec3(.018,-.043,-.031) - vComplexion.y * vec3(.09,.12,.13);\n`;
    }
    if (eye) {
      // Giữ lòng trắng, làm rõ đồng tử và hai điểm phản chiếu, kể cả sau khi nhuộm.
      paint += `{
        vec2 uvEye = vMapUv - .5;
        float radiusEye = length(uvEye);
        float glint = 1. - smoothstep(.016,.042,length(uvEye - vec2(.048,-.059)));
        float lower = 1. - smoothstep(.01,.034,length(uvEye + vec2(.043,-.075)));
        diffuseColor.rgb *= .34 + .66 * smoothstep(.057,.094,radiusEye);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.,.97,.87),.91*glint+.34*lower);
      }\n`;
    }
    if (hair) {
      paint += 'diffuseColor.rgb += vec3(0.115, 0.092, 0.085) * sampledDiffuseColor.rgb * sampledDiffuseColor.rgb;\n';
      glow += `
        #if NUM_DIR_LIGHTS > 0
          vec3 halfHair = normalize(normalize(vViewPosition) + directionalLights[0].direction);
          float sheen = pow(max(0.,dot(normal,halfHair)), 12.);
          totalEmissiveRadiance += directionalLights[0].color * vec3(.017,.018,.023) * sheen;
        #endif
      `;
    }
    // Màu nắng lấy từ chính đèn mặt trời nên đêm và hoàng hôn vẫn đúng tông.
    const even = skin
      ? `\n#if NUM_DIR_LIGHTS > 0\n  reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * directionalLights[0].color * RECIPROCAL_PI * vec3(0.65, 0.61, 0.6), ${SKIN_SPREAD.toFixed(2)});\n#endif`
      : '';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${head}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${paint}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= ${FILL.toFixed(2)};${even}`);
  };
  m.customProgramCacheKey = () => `soft-light${flutter ?? ''}${rim ? '-rim' : ''}${dye ? `-dye${dye.level}` : ''}${iris ? '-iris' : ''}${skin ? '-skin' : ''}${hair ? '-hair' : ''}${eye ? '-eye' : ''}${face ? '-face' : ''}`;
}
