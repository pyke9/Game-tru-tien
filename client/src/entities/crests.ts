import * as THREE from 'three';

type Point = [number, number, number];
const designs = ['nguyet_lang', 'suong_lang', 'van_lang', 'nam_lang_tieu', 'nu_lang_tieu', 'van_hac', 'thanh_y', 'to_lam', 'nam_bich_thuy', 'nu_bich_thuy', 'nam_huyet_anh', 'nu_huyet_anh'];
const shapes = new Map<string, THREE.BufferGeometry>();
const idleVariants = new WeakMap<THREE.AnimationClip, Map<string, THREE.AnimationClip>>();

/** Gạc, sừng, cánh vượt quá đầu chừng này mét (cỡ 1): bảng tên và thanh máu phải nâng theo để không lẫn vào chúng. */
export const CREST_RISE: Readonly<Record<string, number>> = { suong_lang: .4, nguyet_lang: .32, van_lang: .35 };

// Chỉ thay rãnh xoay đầu của Idle. Mixer tự pha về tư thế chạy hoặc đánh.
export function wolfIdle(model: THREE.Object3D, id: string, source: THREE.AnimationClip) {
  if (source.name !== 'Idle' || !['suong_lang', 'nguyet_lang', 'van_lang'].includes(id)) return source;
  const variants = idleVariants.get(source) ?? new Map<string, THREE.AnimationClip>();
  const existing = variants.get(id);
  if (existing) return existing;
  const neck = model.getObjectByName('Head')?.parent;
  const head = source.tracks.find(t => t.name === 'Head.quaternion');
  if (!neck || !head || !source.duration) return source;
  const track = head.clone();
  const rest = neck.getWorldQuaternion(new THREE.Quaternion()).invert()
    .multiply(model.getWorldQuaternion(new THREE.Quaternion()));
  const inverse = rest.clone().invert();
  for (let i = 0; i < track.times.length; i++) {
    const t = track.times[i] / source.duration * Math.PI * 2;
    const beat = (1 - Math.cos(t)) / 2;
    const pose = id === 'suong_lang' ? new THREE.Euler(.22 * beat, .22 * Math.sin(t), 0)
      : id === 'nguyet_lang' ? new THREE.Euler(-.31 * beat, 0, .08 * beat)
      : new THREE.Euler(-.07 * beat, -.28 * beat, .17 * Math.sin(t));
    const original = new THREE.Quaternion().fromArray(head.values, i * 4);
    new THREE.Quaternion().setFromEuler(pose).premultiply(rest).multiply(inverse)
      .multiply(original).normalize().toArray(track.values, i * 4);
  }
  const clip = new THREE.AnimationClip(source.name, source.duration,
    source.tracks.map(t => t === head ? track : t), source.blendMode);
  variants.set(id, clip);
  idleVariants.set(source, variants);
  return clip;
}

// Một lưới màu đỉnh cho mỗi mẫu. Tọa độ tính từ khớp ở tư thế gốc, +Z hướng trước.
function makeShape(id: string) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const gold = 0xe9ae51, ivory = 0xffefc4, aqua = 0x55e6ce;
  // Tiết diện hình thoi dọc đường cong, cạnh sáng và sống nổi.
  function leaf(points: Point[], width: number, base: number, tip: number) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const n = points.length * 2;
    const axis = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), dir = curve.getTangent(t);
      const side = new THREE.Vector3().crossVectors(dir, axis).normalize();
      const ridge = new THREE.Vector3().crossVectors(dir, side);
      const w = width * Math.pow(Math.sin(Math.PI * (.12 + .88 * t)), .72);
      const offset = positions.length / 3;
      for (let j = 0; j < 4; j++) {
        const v = j % 2 ? ridge : side;
        positions.push(...p.clone().addScaledVector(v, w * [1, .48, -1, -.48][j]).toArray());
        colors.push(...new THREE.Color(base).lerp(new THREE.Color(tip), t)
          .multiplyScalar([1.2, .82, .66, 1][j]).toArray());
        if (i) {
          const a = offset + j, b = offset + (j + 1) % 4;
          indices.push(a - 4, b - 4, a, a, b - 4, b);
        }
      }
    }
  }
  for (const s of [-1, 1]) {
    if (id === 'nguyet_lang') {
      // Hai lưỡi trăng ôm hai bên thái dương.
      leaf([[s*.045,.02,.04],[s*.155,.09,.01],[s*.19,.22,-.04],[s*.105,.34,-.08]], .041, 0x542b90, 0xf2e4ff);
      leaf([[s*.06,.024,.056],[s*.132,.10,.03],[s*.152,.208,-.017]], .012, gold, ivory);
    } else if (id === 'suong_lang') {
      leaf([[s*.04,.03,.04],[s*.11,.13,-.025],[s*.15,.23,-.13],[s*.22,.3,-.17]], .036, 0x2064aa, 0xd6ffff);
      for (let j = 0; j < 3; j++) {
        const x = s*(.086+j*.034), y = .10+j*.055, z = -.01-j*.056;
        leaf([[x,y,z],[x+s*.047,y+.06,z+.02],[x+s*.055,y+.134,z+.08]], .021, 0x389ed1, 0xecffff);
      }
    } else if (id === 'van_lang') {
      for (let j = 0; j < 6; j++) {
        const h = .46 - j*.062, x = s*(.34+j*.033);
        leaf([[s*.085,.025,.09],[s*.21,h*.54,.01],[x,h,-.15],[x*1.13,h+.035,-.41+j*.032]],
          .052, j%2 ? 0x12726c : 0x249585, 0xeaffdf);
        leaf([[s*.105,.04,.1],[s*.21,h*.54,.036],[x,h,-.125]], .008, gold, ivory);
      }
    } else {
      // Nam đệ tử: ba phiến ngọc mảnh vuốt ngược theo mái tóc, ôm sát đầu.
      if (id === 'nam_bich_thuy' || id === 'nam_huyet_anh') {
        const red = id === 'nam_huyet_anh';
        for (let j=0; j<3; j++) {
          const y = .118+j*.024;
          leaf([[s*(.084-j*.003),y,.008-j*.014],[s*(.101-j*.003),y+.013,-.05],[s*(.104-j*.004),y+.032+j*.01,-.125-j*.012]],
            .0095-j*.0012, red ? 0x8f1730 : 0x146c74, red ? 0xff8f6d : 0xa9f5e6);
        }
        leaf([[s*.084,.112,.016],[s*.096,.138,-.006],[s*.093,.176,-.034]], .006, gold, ivory);
        continue;
      }
      // Trâm hình quạt giấy, cánh sen và phiến lá đỏ dùng chung điểm gắn đầu.
      if (id === 'to_lam' || id.endsWith('_bich_thuy') || id.endsWith('_huyet_anh')) {
        const fan = id === 'to_lam', red = id.endsWith('_huyet_anh');
        if (fan && s < 0) continue;
        const y = .16;
        const tone = red ? 0xb01b35 : fan ? 0x355ea2 : 0x197b83;
        const tip = red ? 0xff9876 : fan ? 0xffdf9e : 0xb7fff0;
        const count = fan ? 9 : red ? 3 : 5;
        for (let j=0; j<count; j++) {
          const a = -.16 + j * 1.48/(count-1);
          const len = fan ? .091 : .085-.012*Math.abs(j-(count-1)/2);
          const x = s*Math.cos(a)*len, h = Math.sin(a)*len;
          leaf([[s*.073,y,-.028],[s*.101+x*.55,y+h*.52,-.044],[s*.101+x,y+h,fan?-.05:-.09]],
            fan ? .009 : .014, tone, fan && j%2===0 ? gold : tip);
        }
        leaf([[s*.087,y+.012,-.015],[s*.109,y,-.012],[s*.115,y-.022,-.02]],.015,gold,ivory);
        leaf([[s*.108,y,-.02],[s*.123,y-.061,-.028],[s*.116,y-.102,-.031]],.003,gold,ivory);
        leaf([[s*.116,y-.084,-.031],[s*.116,y-.11,-.031],[s*.116,y-.14,-.031]],.01,tone,tip);
        continue;
      }
      const elder = id === 'van_hac', healer = id === 'thanh_y';
      const tint = elder ? 0xfff5d9 : healer ? 0xa5ffaf : aqua;
      if (healer && s < 0) continue;
      const y = id === 'nu_lang_tieu' || healer ? .165 : .155;
      leaf([[s*.047,y,-.05],[s*.11,y+.012,-.056],[s*.152,y+.022,-.07]], .009, gold, ivory);
      const count = healer ? 7 : elder ? 5 : 3;
      for (let j=0; j<count; j++) {
        const a = healer ? 2*Math.PI*j/count : .18+j*.32;
        const dx = s*Math.cos(a)*(elder ? .105 : healer ? .043 : .068);
        const dy = Math.sin(a)*(elder ? .12 : healer ? .043 : .085);
        leaf([[s*.096,y+.01,-.05],[s*.105+dx*.55,y+.015+dy*.55,-.06],
          [s*.108+dx,y+.012+dy,healer ? -.052 : -.12]], healer ? .013 : .015,
          elder ? 0xa37034 : 0x116875, tint);
      }
      leaf([[s*.107,y+.022,-.046],[s*.122,y+.01,-.035],[s*.121,y-.012,-.04]], .016,gold,ivory);
      if (healer || id === 'nu_lang_tieu') {
        leaf([[s*.12,y,-.05],[s*.13,y-.045,-.06],[s*.13,y-.09,-.07]], .003,gold,ivory);
        leaf([[s*.13,y-.075,-.07],[s*.13,y-.095,-.07],[s*.13,y-.12,-.07]], .009,0x158572,tint);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function attachCrest(model: THREE.Object3D, id: string) {
  if (!designs.includes(id)) return;
  const joint = id === 'van_lang' ? 'Chest' : 'Head';
  let bone: THREE.Bone | undefined;
  for (const o of model.getObjectsByProperty('name', joint)) if (o instanceof THREE.Bone) { bone = o; break; }
  if (!bone) return;
  let geometry = shapes.get(id);
  if (!geometry) shapes.set(id, geometry = makeShape(id));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .38, metalness: .22, side: THREE.DoubleSide,
  }));
  mesh.name = 'Crest_' + id;
  bone.updateWorldMatrix(true,false);
  const frame = new THREE.Group();
  frame.matrixAutoUpdate = false;
  frame.matrix.copy(bone.matrixWorld).invert().multiply(model.matrixWorld).setPosition(0,0,0);
  frame.matrixWorldNeedsUpdate = true;
  bone.add(frame);
  frame.add(mesh);
  return mesh;
}
