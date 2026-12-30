import { AssetLease } from './assetCache';
import { mergeJoints } from '../world/mergeStatic';
import { Inlay, relief } from './ornament';
import * as THREE from 'three';
import type { MonsterDef } from '../../../shared/data/monsters';
import type { MonsterView as MonsterModelApi } from './modelApi';
import { ATTACK_PHASES, advanceAttack, attackDuration, attackWeights, type AttackPhases } from './attackTiming';
import { KNOCK_DUR, knockOffset } from '../fx/hitFeedback';

/**
 * Quái dựng bằng code, có khớp: lợn rừng, sói (và Lang Vương: gai lưng, sừng, mắt đỏ, hào quang),
 * mộc linh (thân gỗ bay lơ lửng, tán lá, lõi phát sáng), thạch khôi (người đá, khe rune phát sáng, pha lê).
 * Hoạt cảnh: thở, đi/chạy (chân hai khớp), tấn công riêng từng loại, trúng đòn, chết.
 */

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  baseHip: number;
  baseKnee: number;
  offset: number;
}

/** Hàm nhiễu rẻ theo vị trí, cho cùng giá trị ở các đỉnh trùng nhau (không bị nứt đường nối). */
const noise3 = (x: number, y: number, z: number, s: number) =>
  Math.sin(x * 7.1 + s) * Math.sin(y * 9.3 + s * 1.7) * Math.sin(z * 8.2 + s * 0.6) +
  0.5 * Math.sin(x * 17.3 + y * 13.1 + s) * Math.sin(z * 15.7 - s);

/** Làm méo khối theo pháp tuyến cho dáng hữu cơ / đá. */
function lumpy<T extends THREE.BufferGeometry>(geo: T, amt: number, seed: number): T {
  const P = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const len = v.length() || 1;
    const k = 1 + noise3(v.x, v.y, v.z, seed) * amt;
    v.multiplyScalar(k * (len > 0 ? 1 : 0));
    P.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const texCache = new Map<string, THREE.CanvasTexture>();

/** Texture lông / vỏ cây / đá vẽ bằng canvas. */
function surfaceTexture(kind: 'fur' | 'bark' | 'rock', color: number): THREE.CanvasTexture {
  const key = `${kind}-${color}`;
  const hit = texCache.get(key);
  if (hit) return hit;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  // Canvas vẽ trong không gian sRGB: phải đổi từ màu tuyến tính của THREE.Color, nếu không màu bị tối.
  const base = new THREE.Color(color);
  const rgb = { r: 0, g: 0, b: 0 };
  const css = (k: number, a = 1) => {
    base.clone().multiplyScalar(k).getRGB(rgb, THREE.SRGBColorSpace);
    return `rgba(${(Math.min(1, rgb.r) * 255) | 0},${(Math.min(1, rgb.g) * 255) | 0},${(Math.min(1, rgb.b) * 255) | 0},${a})`;
  };
  x.fillStyle = css(1);
  x.fillRect(0, 0, S, S);
  let seed = (color % 997) + 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (kind === 'fur') {
    for (let i = 0; i < 2600; i++) {
      const px = rnd() * S;
      const py = rnd() * S;
      const len = 6 + rnd() * 12;
      x.strokeStyle = css(0.55 + rnd() * 0.9, 0.55);
      x.lineWidth = 1 + rnd();
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + (rnd() - 0.5) * 4, py + len);
      x.stroke();
    }
  } else if (kind === 'bark') {
    for (let i = 0; i < 40; i++) {
      const px = rnd() * S;
      x.strokeStyle = css(0.45 + rnd() * 0.3, 0.9);
      x.lineWidth = 2 + rnd() * 4;
      x.beginPath();
      x.moveTo(px, 0);
      for (let y = 0; y <= S; y += 16) x.lineTo(px + Math.sin(y * 0.05 + i) * 6, y);
      x.stroke();
    }
    for (let i = 0; i < 300; i++) {
      x.fillStyle = css(1.25, 0.25);
      x.fillRect(rnd() * S, rnd() * S, 2, 6);
    }
  } else {
    for (let i = 0; i < 900; i++) {
      x.fillStyle = css(0.7 + rnd() * 0.6, 0.5);
      const r = 1 + rnd() * 5;
      x.beginPath();
      x.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = css(0.4, 0.8);
    x.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      let px = rnd() * S;
      let py = rnd() * S;
      x.beginPath();
      x.moveTo(px, py);
      for (let k = 0; k < 6; k++) {
        px += (rnd() - 0.5) * 40;
        py += (rnd() - 0.5) * 40;
        x.lineTo(px, py);
      }
      x.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  texCache.set(key, tex);
  return tex;
}

export class MonsterModel implements MonsterModelApi {
  readonly root = new THREE.Group();
  /** Chiều cao đỉnh đầu, để đặt bảng tên. */
  readonly height: number;
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private tail: THREE.Group[] = [];
  private legs: Leg[] = [];
  private arms: THREE.Group[] = [];
  private forearms: THREE.Group[] = [];
  private orbiters: THREE.Object3D[] = [];
  private roots: THREE.Object3D[] = [];
  private glows: THREE.MeshStandardMaterial[] = [];
  private aura: THREE.Mesh | null = null;
  private materials: THREE.MeshStandardMaterial[] = [];
  private emissiveBase = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private phase = Math.random() * 10;
  /** Thời gian đã chạy của đòn (giây, thời gian model); âm = không đánh. */
  private attackE = -1;
  private attackScale = 1;
  private chargeLeft = 0;
  private chargeDuration = 1;
  private hitT = 0;
  private deadBlend = 0;
  private flashing = false;
  private boss: boolean;
  /** Đẩy thân khi trúng đòn (4.10). */
  private knockDirX = 0;
  private knockDirZ = 0;
  private knockT = Infinity;

  private readonly lease=new AssetLease();
  private orbit?: THREE.Mesh;

  private adorn() {
    const {id,shape,color,worldBoss,boss}=this.def;
    const tint=new THREE.Color(color).lerp(new THREE.Color(0xfff5de),.32).getHex();
    const gold=0xeac477;
    const mat=this.mat({vertexColors:true,roughness:.41,metalness:boss?.46:.12});
    const detail=Inlay.mesh(this.lease,'beast/'+id,mat,b=>{
      for(const sign of [-1,1]){
        if(shape==='wolf'){
          for(let i=0;i<4;i++) b.gem([sign*(.16+i*.012),.04-i*.045,-.044],[.043,.106,.05],i%2?tint:color,sign*.7,.45);
          if(worldBoss){
            b.line([[sign*.1,.12,-.04],[sign*.28,.31,-.14],[sign*.43,.39,-.32],[sign*.55,.65,-.4]],.052,0x86dfff,.04);
            for(let i=0;i<2;i++) b.gem([sign*(.29+i*.12),.42+i*.09,-.17-i*.13],[.034,.16,.035],0xdbffff,sign*.24,-.32);
          }
        } else if(shape==='boar'){
          for(let i=0;i<(worldBoss?6:3);i++) b.gem([sign*.15,.31,-.13*i+.25],[.1,worldBoss?.34:.17,.11],worldBoss && i%2?0xffad33:tint,-sign*.48,-.56);
          if(worldBoss) b.line([[sign*.26,.04,.31],[sign*.49,.28,.4],[sign*.46,.54,.46]],.09,gold,.05);
        } else if(shape==='spirit'){
          for(let i=0;i<(worldBoss?6:3);i++){
            const a=.45+i*.36;
            b.gem([sign*(.22+.32*Math.sin(a)),.37+.32*Math.cos(a),-.21],[.065,worldBoss?.48:.31,.07],i%2?tint:color,-sign*a,-.25);
          }
        } else if(shape==='serpent'){
          // Cổ bạnh hai bên và gai sau gáy.
          for(let i=0;i<4;i++) b.gem([sign*(.11+.05*Math.sin(i*.9)),.62+i*.14,-.15+i*.03],[.1,.1,.03],i%2?tint:color,sign*.5);
        } else if(shape==='spider'){
          // Hoa văn sáng dọc lưng bụng.
          for(let i=0;i<3;i++) b.gem([sign*(.05+i*.045),.855-i*.012,-.34-i*.09],[.05,.02,.07],i%2?tint:0x8fe6ff,sign*-.3);
        } else if(shape==='golem'){
          for(let i=0;i<(worldBoss?4:2);i++){
            const x=sign*(.43+i*.13),h=(worldBoss?.56:.29)-i*.05;
            b.gem([x,.75,-.18],[.134,h,.14],i%2?color:tint,-sign*.26);
            b.ring([x,.83,-.18],.115,.019,gold,true);
          }
        }
      }
    });
    (shape==='wolf'?this.head:this.torso).add(detail);
    if(worldBoss){
      this.orbit=Inlay.mesh(this.lease,'orbit/'+id,mat,b=>{
        const radius=shape==='spirit'?1.13:shape==='golem'?1.22:.72;
        b.ring([0,0,0],radius,.012,tint);
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6;
          b.gem([radius*Math.sin(a),radius*Math.cos(a),0],[.038,i%3?.061:.15,.036],i%3?tint:gold,-a);
        }
      });
      this.orbit.position.set(0,.45,-.46);
      this.torso.add(this.orbit);
    }
  }

  constructor(readonly def: MonsterDef) {
    this.boss = !!def.boss;
    this.root.add(this.body);
    this.body.add(this.torso);
    switch (def.shape) {
      case 'boar':
        this.height = this.buildBoar();
        break;
      case 'wolf':
        this.height = this.buildWolf();
        break;
      case 'spirit':
        this.height = this.buildSpirit();
        break;
      case 'serpent':
        this.height = this.buildSerpent();
        break;
      case 'spider':
        this.height = this.buildSpider();
        break;
      case 'golem':
      default:
        this.height = this.buildGolem();
        break;
    }
    if (def.boss && def.shape !== 'wolf') this.buildAura(def.color, 1.5);
    this.adorn();
    mergeJoints(this.root);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && !this.materials.includes(o.material)) {
        this.materials.push(o.material);
      }
    });
    for (const m of this.materials) this.emissiveBase.set(m, m.emissive.clone());
    this.body.scale.setScalar(def.scale);
    this.height *= def.scale;
  }

  // ======================= Dựng hình =======================

  private mat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const pattern=({wolf:'fur',boar:'scale',golem:'stone',spirit:'silk',serpent:'scale',spider:'fur'} as const)[this.def.shape];
    return new THREE.MeshStandardMaterial({ roughness: 0.85, ...(p.map?relief(this.lease,pattern,.42):{}), ...p });
  }

  private add(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Chân hai khớp; trả về độ cao hông để bàn chân chạm đất ở tư thế gốc. */
  private quadLeg(x: number, z: number, up: number, low: number, r: number, m: THREE.Material, paw: THREE.Material, hind: boolean, offset: number): number {
    const stagger = this.def.id === 'tich_lang' ? Math.sign(x) * .13 : 0;
    const baseHip = (hind ? -0.35 : 0.08) + stagger;
    const baseKnee = hind ? 0.62 : -0.12;
    const hip = new THREE.Group();
    this.add(hip, new THREE.SphereGeometry(r * 1.25, 10, 8), m);
    this.add(hip, new THREE.CylinderGeometry(r * 1.15, r * 0.75, up, 10).translate(0, -up / 2, 0), m);
    const knee = new THREE.Group();
    knee.position.y = -up;
    hip.add(knee);
    this.add(knee, new THREE.SphereGeometry(r * 0.78, 8, 6), m);
    this.add(knee, new THREE.CylinderGeometry(r * 0.7, r * 0.5, low, 8).translate(0, -low / 2, 0), m);
    this.add(knee, new THREE.SphereGeometry(r * 0.85, 10, 6).scale(1, 0.55, 1.45), paw, 0, -low, r * 0.4);
    if(this.def.id==='tich_lang') for(const toe of [-1,0,1]){
      this.add(knee,new THREE.ConeGeometry(.014,.062,7).rotateX(1.78),paw,toe*.031,-low-.012,r*1.75);
    }
    this.torso.add(hip);
    hip.position.set(x, 0, z - stagger * .23);
    this.legs.push({ hip, knee, baseHip, baseKnee, offset });
    return up * Math.cos(baseHip) + low * Math.cos(baseHip + baseKnee) + r * 0.45;
  }

  private buildTail(parent: THREE.Object3D, n: number, len: number, r: number, m: THREE.Material, bushy: boolean): void {
    let p: THREE.Object3D = parent;
    for (let i = 0; i < n; i++) {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0 : -len;
      const k = this.def.id==='tich_lang' ? 1.35 : bushy ? 1 + Math.sin(((i + 0.5) / n) * Math.PI) * 0.8 : 1 - i / (n + 1);
      this.add(seg, lumpy(new THREE.SphereGeometry(r * k, 12, 9).scale(1, len / r / 1.6, 1), 0.12, i).translate(0, -len / 2, 0), m);
      p.add(seg);
      this.tail.push(seg);
      p = seg;
    }
  }

  private buildWolf(): number {
    const boss = this.boss;
    const tich = this.def.id === 'tich_lang';
    const col = new THREE.Color(tich ? 0x34435c : this.def.color);
    const fur = this.mat({ map: surfaceTexture('fur', col.getHex()), roughness: 0.95 });
    const dark = this.mat({ color: col.clone().multiplyScalar(0.5), roughness: 0.9 });
    const light = this.mat({ map: surfaceTexture('fur', col.clone().lerp(new THREE.Color(0xe8e2d4), 0.55).getHex()), roughness: 0.95 });
    const eyeCol = tich ? 0xe69a33 : boss ? 0xff2a1a : 0xffc93a;
    const eye = this.mat({ color: eyeCol, emissive: eyeCol, emissiveIntensity: tich ? .22 : 3 });
    const bone = this.mat({ color: 0xece2cc, roughness: 0.5 });
    const nose = this.mat({ color: 0x141012, roughness: 0.3 });
    if (!tich) this.glows.push(eye);
    const detail = tich ? this.mat({vertexColors:true,roughness:.65}) : null;
    if (detail) {
      const silver = this.mat({color:0xc2cbd8,metalness:.48,roughness:.36});
      this.head.add(Inlay.mesh(this.lease,'tich-crest',detail,b=>{
        b.gem([0,.147,.134],[.04,.087,.026],0xd3dce7,0,-.84);
        for(const side of [-1,1]){
          b.line([[0,.09,.183],[side*.062,.155,.127],[side*.095,.198,.056]],.018,0x9caac0,.08);
          b.line([[side*.13,.078,.145],[side*.124,.019,.161],[side*.102,-.028,.171]],.005,0x985e58,.1);
        }
      }));
      this.torso.add(Inlay.mesh(this.lease,'tich-mane',detail,b=>{
        for(let i=0;i<11;i++){
          const z=.61-i*.099, y=.38-.16*i/10+.028*Math.sin(i*2.4);
          for(const side of [-1,1]){
            b.line([[side*.06,y-.14,z],[side*.07,y+.02,z-.08],[side*.091,y+.06,z-.29]],.091,i%2?0x35435a:0x27354b,.025);
            for(let j=0;j<2;j++){
              const x=side*(.085+j*.044);
              b.line([[x,y-.158,z],[x*1.28,y-.04-j*.054,z-.12],[x*1.34,y-.02-j*.084,z-.32]],.063,j?0x35435a:0x475671,.01);
            }
          }
        }
        for(const side of [-1,1]) for(let i=0;i<3;i++){
          const z=.06-i*.055;
          b.line([[side*.16,.135,z],[side*.178,.065,z-.075],[side*.146,-.023,z-.125]],.008,0x985e58,.08);
        }
      }));
      this.neck.add(Inlay.mesh(this.lease,'tich-ruff',detail,b=>{
        for(const side of [-1,1]) for(let i=0;i<6;i++){
          const y=.27-i*.05;
          b.line([[side*.117,y,.058],[side*.21,y-.052,-.06],[side*.272,y-.11,-.29]],.086,i%2?0x414e66:0x303b51,.015);
          b.line([[side*.087,y,.125],[side*.111,y-.12,.17],[side*.09,y-.31,.18]],.074,i%2?0x8a94a6:0x737f91,.02);
        }
      }));
      for(const side of [-1,1]){
        for(let j=0;j<2;j++){
          const plate = new THREE.SphereGeometry(.18,24,12,0,Math.PI*2,0,1.42).scale(1,.47,1.22);
          const shell=this.add(this.torso,plate,silver,side*(.217+j*.022),.207-j*.067,.365-j*.035);
          shell.rotation.z=-side*.91;
          shell.add(Inlay.mesh(this.lease,'wolf-filigree',detail,b=>{
            for(const radius of [.125,.166]){
              const y=.18*.47*Math.sqrt(1-(radius/.18)**2)+.004;
              b.line(Array.from({length:25},(_,k)=>[radius*Math.cos(k*Math.PI/12),y,radius*1.22*Math.sin(k*Math.PI/12)]),.005,0x35435a);
            }
            b.gem([0,.085,0],[.041,.022,.131],0x637087);
          }));
        }
      }
    }

    // Thân thon dài: ngực sâu, eo thắt, hông nhỏ, bụng sáng màu
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.29, 18, 14).scale(0.82, 1.02, 1.25), 0.05, 1), fur, 0, 0.03, 0.28);
    this.add(this.torso, lumpy(new THREE.CapsuleGeometry(0.19, 0.4, 6, 14).rotateX(Math.PI / 2).scale(0.85, 0.9, 1), 0.04, 4), fur, 0, 0.05, -0.05);
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.22, 16, 12).scale(0.85, 0.95, 1.3), 0.05, 2), fur, 0, 0.06, -0.36);
    this.add(this.torso, new THREE.SphereGeometry(0.2, 12, 10).scale(0.7, 0.55, 1.7), light, 0, -0.1, 0.08);
    // Bờm: khối lông quanh cổ + chùm lông nhọn hướng ra sau
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.27, 14, 12).scale(0.95, 1.05, 0.85), 0.1, 3), fur, 0, 0.13, 0.48);
    const maneN = tich ? 0 : boss ? 18 : 11;
    for (let i = 0; i < maneN; i++) {
      const a = -1.2 + (i / (maneN - 1)) * 2.4;
      const tuft = this.add(this.torso, new THREE.ConeGeometry(0.06, 0.3 + (i % 3) * 0.07, 5).translate(0, 0.15, 0), i % 2 ? fur : dark, Math.sin(a) * 0.22, 0.16 + Math.cos(a) * 0.22, 0.42);
      tuft.rotation.set(-1.25, 0, -a * 0.9);
    }
    if (boss) {
      // Gai xương dọc sống lưng + giáp xương vai
      for (let i = 0; i < 9; i++) {
        const s = this.add(this.torso, new THREE.ConeGeometry(0.05, 0.22 + Math.sin((i / 8) * Math.PI) * 0.22, 5), bone, 0, 0.36 - i * 0.012, 0.5 - i * 0.12);
        s.rotation.x = -0.5;
      }
      for (const sx of [-1, 1]) this.add(this.torso, new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1.2), bone, sx * 0.25, 0.18, 0.4).rotation.z = sx * -0.6;
    }

    // Cổ + đầu: sọ, mõm dài, hàm dưới bản lề, răng nanh, tai, mắt phát sáng
    this.neck.position.set(0, tich ? .095 : .16, tich ? .51 : .6);
    this.neck.rotation.x = -0.45;
    this.torso.add(this.neck);
    this.add(this.neck, new THREE.CylinderGeometry(0.17, 0.23, 0.36, 12).translate(0, 0.14, 0), fur);
    this.head.position.set(0, 0.34, 0.02);
    this.neck.add(this.head);
    this.head.rotation.x = 0.45;
    this.add(this.head, lumpy(new THREE.SphereGeometry(0.19, 16, 12).scale(1, 0.92, 1.12), 0.04, 3), fur, 0, 0.02, 0);
    this.add(this.head, new THREE.CylinderGeometry(0.075, 0.12, 0.3, 10).rotateX(Math.PI / 2).scale(1, 0.8, 1), fur, 0, -0.02, 0.27);
    this.add(this.head, new THREE.SphereGeometry(0.042, 8, 6).scale(1.2, 0.8, 1), nose, 0, 0.0, 0.42);
    for (const sx of [-1, 1]) {
      this.add(this.head, new THREE.SphereGeometry(0.03, 8, 6).scale(1.2, 0.7, 1), eye, sx * 0.085, 0.07, 0.15).castShadow = false;
      // Gờ lông mày đè lên mắt cho dữ
      this.add(this.head, new THREE.BoxGeometry(0.08, 0.025, 0.06), dark, sx * 0.08, 0.105, 0.15).rotation.z = sx * -0.35;
      const ear = this.add(this.head, new THREE.ConeGeometry(tich ? .084 : .065, tich ? .235 : .2, 6).scale(1, 1, tich ? .86 : .5), dark, sx * 0.11, 0.2, -0.04);
      ear.rotation.set(-0.2, 0, sx * -0.25);
      this.add(this.head, new THREE.ConeGeometry(0.012, 0.06, 4).rotateX(Math.PI), bone, sx * 0.05, -0.08, 0.36);
      // Lông má
      const cheek = this.add(this.head, new THREE.ConeGeometry(0.06, 0.18, 4), light, sx * 0.17, -0.05, 0.02);
      cheek.rotation.set(-1.4, 0, sx * 1.2);
      if (boss) {
        const horn = this.add(this.head, new THREE.ConeGeometry(0.045, 0.38, 6).translate(0, 0.19, 0), bone, sx * 0.1, 0.16, -0.06);
        horn.rotation.set(-0.9, 0, sx * -0.35);
      }
    }
    this.jaw.position.set(0, -0.07, 0.12);
    this.head.add(this.jaw);
    this.add(this.jaw, new THREE.CylinderGeometry(0.05, 0.08, 0.27, 8).rotateX(Math.PI / 2).scale(1, 0.55, 1), light, 0, -0.02, 0.13);
    for (const sx of [-1, 1]) this.add(this.jaw, new THREE.ConeGeometry(0.011, 0.05, 4), bone, sx * 0.04, 0.025, 0.22);

    // Đuôi xù nhiều đốt
    const tailRoot = new THREE.Group();
    tailRoot.position.set(0, 0.16, -0.62);
    tailRoot.rotation.x = tich ? .72 : .95;
    this.torso.add(tailRoot);
    this.buildTail(tailRoot, 4, 0.17, 0.08, fur, true);

    if(detail) this.tail.forEach((seg,i)=>{
      seg.add(Inlay.mesh(this.lease,'tich-tail-'+i,detail,b=>{
        for(let j=0;j<8;j++){
          const x=Math.cos(j*.7854),z=Math.sin(j*.7854);
          const r=i === 3 ? .082 : .121;
          b.line([[x*.045,.04,z*.045],[x*r,-.112,z*r],[x*r*.93,-.286,z*r*.93]],.061,j%2?0x414d63:0x2c374e,.018);
        }
      }));
    });
    const hipY = Math.max(
      this.quadLeg(-0.15, 0.36, 0.32, 0.36, 0.08, fur, dark, false, 0),
      this.quadLeg(0.15, 0.36, 0.32, 0.36, 0.08, fur, dark, false, Math.PI),
    );
    this.quadLeg(-0.14, -0.4, 0.34, 0.4, 0.095, fur, dark, true, Math.PI);
    this.quadLeg(0.14, -0.4, 0.34, 0.4, 0.095, fur, dark, true, 0);
    this.torso.position.y = hipY - 0.04;

    if (boss) this.buildAura(0x8a1aff, 1.2);
    return this.torso.position.y + 0.75;
  }

  private buildBoar(): number {
    const col = new THREE.Color(this.def.color);
    const hide = this.mat({ map: surfaceTexture('fur', this.def.color), roughness: 0.95 });
    const dark = this.mat({ color: col.clone().multiplyScalar(0.45), roughness: 0.9 });
    const skin = this.mat({ color: 0xc79a86, roughness: 0.7 });
    const tusk = this.mat({ color: 0xf4ead2, roughness: 0.4 });
    const hoof = this.mat({ color: 0x1e1814, roughness: 0.5 });
    const eye = this.mat({ color: 0x220a06, emissive: 0xff5a1a, emissiveIntensity: 0.6, roughness: 0.2 });

    // Thân: u vai to, mông nhỏ hơn
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.46, 18, 14).scale(1, 1.05, 1.1), 0.06, 5), hide, 0, 0.05, 0.22);
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.38, 16, 12).scale(1, 0.92, 1.15), 0.06, 6), hide, 0, -0.02, -0.35);
    // Bờm lông cứng dọc sống lưng
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      for (const sx of [-1, 0, 1]) {
        const b = this.add(this.torso, new THREE.ConeGeometry(0.03, 0.16 + Math.sin(t * Math.PI) * 0.14, 4), dark, sx * 0.05, 0.46 - t * 0.22 + Math.sin(t * Math.PI) * 0.06, 0.55 - t * 1.0);
        b.rotation.set(-0.6, 0, sx * 0.4);
      }
    }
    // Đầu thấp, mõm hếch, đĩa mũi, nanh cong
    this.neck.position.set(0, -0.02, 0.6);
    this.torso.add(this.neck);
    this.neck.add(this.head);
    this.add(this.head, lumpy(new THREE.SphereGeometry(0.28, 14, 12).scale(0.9, 0.95, 1.2), 0.05, 7), hide, 0, 0, 0.08);
    this.add(this.head, new THREE.CylinderGeometry(0.13, 0.2, 0.3, 12).rotateX(Math.PI / 2), hide, 0, -0.07, 0.36);
    this.add(this.head, new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14).rotateX(Math.PI / 2), skin, 0, -0.07, 0.52);
    for (const sx of [-1, 1]) {
      this.add(this.head, new THREE.SphereGeometry(0.025, 6, 6), dark, sx * 0.045, -0.06, 0.54);
      this.add(this.head, new THREE.SphereGeometry(0.03, 8, 6), eye, sx * 0.14, 0.08, 0.27);
      const ear = this.add(this.head, new THREE.ConeGeometry(0.08, 0.2, 5).scale(1, 1, 0.4), dark, sx * 0.17, 0.2, 0.02);
      ear.rotation.set(0.5, 0, sx * -0.9);
      const t = this.add(this.head, new THREE.TorusGeometry(0.11, 0.022, 6, 10, Math.PI * 0.6), tusk, sx * 0.13, -0.05, 0.44);
      t.rotation.set(0, sx > 0 ? Math.PI : 0, -0.4);
      t.rotation.y = sx > 0 ? -Math.PI / 2 : -Math.PI / 2;
      t.rotation.x = 0.2;
    }
    this.jaw.position.set(0, -0.16, 0.25);
    this.head.add(this.jaw);
    this.add(this.jaw, new THREE.BoxGeometry(0.16, 0.05, 0.2), hide, 0, 0, 0.08);
    // Đuôi xoắn
    const tailRoot = new THREE.Group();
    tailRoot.position.set(0, 0.1, -0.74);
    tailRoot.rotation.x = 2.4;
    this.torso.add(tailRoot);
    this.buildTail(tailRoot, 3, 0.09, 0.022, dark, false);

    const hipY = this.quadLeg(-0.22, 0.4, 0.24, 0.26, 0.085, hide, hoof, false, 0);
    this.quadLeg(0.22, 0.4, 0.24, 0.26, 0.085, hide, hoof, false, Math.PI);
    this.quadLeg(-0.2, -0.42, 0.24, 0.28, 0.09, hide, hoof, true, Math.PI);
    this.quadLeg(0.2, -0.42, 0.24, 0.28, 0.09, hide, hoof, true, 0);
    this.torso.position.y = hipY + 0.2;
    return this.torso.position.y + 0.7;
  }

  private buildSpirit(): number {
    const col = new THREE.Color(this.def.color);
    const bark = this.mat({ map: surfaceTexture('bark', 0x6b4a2e), roughness: 0.95 });
    const leaf = this.mat({ color: col, roughness: 0.7, flatShading: true });
    const leaf2 = this.mat({ color: col.clone().lerp(new THREE.Color(0xf2e06a), 0.35), roughness: 0.7, flatShading: true });
    const core = this.mat({ color: 0xe8ffd0, emissive: col, emissiveIntensity: 3 });
    const blossom = this.mat({ color: 0xffd4e6, emissive: 0xff8fc0, emissiveIntensity: 0.5 });
    this.glows.push(core);

    this.torso.position.y = 1.15;
    // Thân gỗ xoắn
    const prof = [[0.12, -0.5], [0.2, -0.3], [0.26, 0], [0.3, 0.3], [0.26, 0.55], [0.16, 0.75]].map(([r, y]) => new THREE.Vector2(r, y));
    const trunk = new THREE.LatheGeometry(prof, 16);
    const P = trunk.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i);
      const a = y * 1.6;
      const x = P.getX(i);
      const z = P.getZ(i);
      P.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
    }
    lumpy(trunk, 0.08, 9);
    this.add(this.torso, trunk, bark);
    // Lõi sáng ở ngực, nhìn qua khe gỗ
    this.add(this.torso, new THREE.IcosahedronGeometry(0.13, 1), core, 0, 0.25, 0.22).castShadow = false;
    for (let i = 0; i < 4; i++) {
      const rib = this.add(this.torso, new THREE.TorusGeometry(0.2, 0.025, 5, 12, Math.PI * 0.9), bark, 0, 0.1 + i * 0.09, 0.05);
      rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.05 + i * 0.1);
    }
    // Mặt nạ gỗ với hốc mắt phát sáng
    this.neck.position.y = 0.78;
    this.torso.add(this.neck);
    this.neck.add(this.head);
    this.add(this.head, lumpy(new THREE.SphereGeometry(0.2, 14, 12).scale(0.95, 1.15, 0.9), 0.06, 10), bark, 0, 0.1, 0.02);
    for (const sx of [-1, 1]) {
      this.add(this.head, new THREE.SphereGeometry(0.035, 8, 6).scale(1.4, 0.8, 0.5), core, sx * 0.075, 0.13, 0.18).castShadow = false;
      const horn = this.add(this.head, new THREE.ConeGeometry(0.03, 0.4, 5).translate(0, 0.2, 0), bark, sx * 0.1, 0.25, -0.02);
      horn.rotation.z = sx * -0.5;
      const twig = this.add(this.head, new THREE.ConeGeometry(0.015, 0.18, 4).translate(0, 0.09, 0), bark, sx * 0.17, 0.42, -0.02);
      twig.rotation.z = sx * -1.2;
    }
    this.add(this.head, new THREE.BoxGeometry(0.1, 0.02, 0.02), core, 0, 0.02, 0.19).castShadow = false;
    // Tán lá + hoa trên đầu và vai
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = i % 2 ? 0.22 : 0.3;
      const cl = this.add(this.head, lumpy(new THREE.IcosahedronGeometry(0.15 + (i % 3) * 0.03, 1), 0.15, i), i % 3 ? leaf : leaf2, Math.cos(a) * r, 0.33 + Math.sin(i * 2.3) * 0.06, Math.sin(a) * r - 0.06);
      cl.scale.y = 0.75;
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      this.add(this.head, new THREE.SphereGeometry(0.035, 6, 5), blossom, Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.3 - 0.04);
    }
    // Tay cành cây hai khớp, ngón như nhánh con
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.27, 0.55, 0);
      arm.rotation.z = sx * 0.5;
      this.torso.add(arm);
      this.add(arm, lumpy(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 7, 3).translate(0, -0.25, 0), 0.12, sx), bark);
      this.add(arm, lumpy(new THREE.IcosahedronGeometry(0.12, 1), 0.2, sx + 3), leaf, 0, 0.04, -0.02);
      const fore = new THREE.Group();
      fore.position.y = -0.5;
      fore.rotation.x = -0.6;
      arm.add(fore);
      this.add(fore, lumpy(new THREE.CylinderGeometry(0.045, 0.035, 0.45, 7, 3).translate(0, -0.22, 0), 0.12, sx + 7), bark);
      for (let k = 0; k < 4; k++) {
        const fing = this.add(fore, new THREE.ConeGeometry(0.014, 0.18, 4).translate(0, -0.09, 0), bark, 0, -0.44, 0);
        fing.rotation.set(0.3 - k * 0.1, 0, (k - 1.5) * 0.35);
      }
      this.arms.push(arm);
      this.forearms.push(fore);
    }
    // Rễ treo lơ lửng bên dưới, lay động
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = new THREE.Group();
      r.position.set(Math.cos(a) * 0.1, -0.45, Math.sin(a) * 0.1);
      r.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
      this.torso.add(r);
      this.add(r, lumpy(new THREE.ConeGeometry(0.05, 0.6 + (i % 3) * 0.15, 6, 4).rotateX(Math.PI).translate(0, -0.3, 0), 0.15, i + 20), bark);
      this.roots.push(r);
    }
    // Lá bay quanh người + đom đóm
    const firefly = this.mat({ color: 0xf8ffb0, emissive: 0xe8ff70, emissiveIntensity: 3 });
    for (let i = 0; i < 6; i++) {
      const o = new THREE.Group();
      o.position.y = 0.2 + (i % 3) * 0.25;
      o.rotation.y = (i / 6) * Math.PI * 2;
      const isLeaf = i % 2 === 0;
      const m = this.add(o, isLeaf ? new THREE.SphereGeometry(0.06, 6, 4).scale(1, 0.2, 1.8) : new THREE.SphereGeometry(0.025, 6, 4), isLeaf ? leaf2 : firefly, 0.7 + (i % 3) * 0.1, 0, 0);
      m.castShadow = false;
      this.torso.add(o);
      this.orbiters.push(o);
    }
    return 2.35;
  }

  private buildGolem(): number {
    const col = new THREE.Color(this.def.color);
    const rock = this.mat({ map: surfaceTexture('rock', this.def.color), flatShading: true, roughness: 0.95 });
    const rockDark = this.mat({ map: surfaceTexture('rock', col.clone().multiplyScalar(0.65).getHex()), flatShading: true, roughness: 0.95 });
    const moss = this.mat({ color: 0x4f7a3a, flatShading: true, roughness: 1 });
    const rune = this.mat({ color: 0xffc070, emissive: 0xff7a1a, emissiveIntensity: 2.6 });
    const crystal = this.mat({ color: 0x9ae6ff, emissive: 0x2aa8ff, emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.1, flatShading: true });
    this.glows.push(rune, crystal);

    this.torso.position.y = 1.25;
    // Thân đá khổng lồ hơi gù
    this.add(this.torso, lumpy(new THREE.IcosahedronGeometry(0.62, 1).scale(1.15, 0.95, 0.85), 0.12, 31), rock, 0, 0.35, 0);
    this.add(this.torso, lumpy(new THREE.IcosahedronGeometry(0.42, 1).scale(1.1, 0.8, 0.9), 0.12, 32), rockDark, 0, -0.15, 0.02);
    // Khe rune phát sáng trên ngực
    const lines: [number, number, number, number][] = [[0, 0.5, 0.0, 0.32], [-0.12, 0.42, 0.6, 0.22], [0.12, 0.42, -0.6, 0.22], [0, 0.2, 0, 0.18], [-0.2, 0.28, 1.1, 0.16], [0.2, 0.28, -1.1, 0.16]];
    for (const [x, y, rz, l] of lines) this.add(this.torso, new THREE.BoxGeometry(0.03, l, 0.03), rune, x, y, 0.52 - Math.abs(x) * 0.25).rotation.z = rz;
    this.add(this.torso, new THREE.IcosahedronGeometry(0.09, 0), rune, 0, 0.36, 0.53);
    // Rêu phủ vai và lưng, pha lê mọc sau lưng
    for (const [x, y, z, s] of [[0.4, 0.75, -0.1, 0.22], [-0.35, 0.78, 0.05, 0.18], [0, 0.82, -0.3, 0.25]]) {
      this.add(this.torso, lumpy(new THREE.IcosahedronGeometry(s, 1).scale(1.2, 0.4, 1.2), 0.2, x * 10), moss, x, y, z);
    }
    for (let i = 0; i < 6; i++) {
      const c = this.add(this.torso, new THREE.OctahedronGeometry(0.1 + (i % 3) * 0.05, 0).scale(0.6, 2.2, 0.6), crystal, -0.25 + i * 0.1, 0.65 + (i % 2) * 0.1, -0.45);
      c.rotation.set(-0.6 + (i % 3) * 0.2, 0, (i - 2.5) * 0.25);
    }
    // Đầu nhỏ lún giữa hai vai, khe mắt sáng
    this.neck.position.set(0, 0.78, 0.25);
    this.torso.add(this.neck);
    this.neck.add(this.head);
    this.add(this.head, lumpy(new THREE.IcosahedronGeometry(0.24, 1).scale(1.1, 0.85, 1), 0.12, 40), rock, 0, 0.05, 0);
    this.add(this.head, new THREE.BoxGeometry(0.34, 0.07, 0.15), rockDark, 0, 0.13, 0.13);
    for (const sx of [-1, 1]) this.add(this.head, new THREE.BoxGeometry(0.08, 0.025, 0.02), rune, sx * 0.08, 0.06, 0.22);
    // Tay: vai tảng đá, cẳng tay to dần thành nắm đấm
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.78, 0.55, 0);
      this.torso.add(arm);
      this.add(arm, lumpy(new THREE.IcosahedronGeometry(0.3, 1), 0.15, 50 + sx), rock);
      this.add(arm, lumpy(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 1.8, 1), 0.15, 52 + sx), rockDark, 0, -0.38, 0);
      this.add(arm, new THREE.BoxGeometry(0.025, 0.3, 0.025), rune, sx * 0.05, -0.38, 0.19);
      const fore = new THREE.Group();
      fore.position.y = -0.7;
      arm.add(fore);
      this.add(fore, lumpy(new THREE.IcosahedronGeometry(0.24, 1).scale(1, 1.6, 1), 0.15, 54 + sx), rock, 0, -0.25, 0);
      this.add(fore, lumpy(new THREE.IcosahedronGeometry(0.3, 1), 0.18, 56 + sx), rockDark, 0, -0.6, 0.02);
      this.add(fore, new THREE.OctahedronGeometry(0.08, 0).scale(0.6, 1.8, 0.6), crystal, sx * 0.1, -0.2, -0.18).rotation.x = -0.6;
      this.arms.push(arm);
      this.forearms.push(fore);
    }
    // Chân ngắn chắc
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.32, -0.35, 0);
      this.torso.add(hip);
      this.add(hip, lumpy(new THREE.IcosahedronGeometry(0.25, 1).scale(1, 1.5, 1), 0.15, 60 + sx), rockDark, 0, -0.22, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.45;
      hip.add(knee);
      this.add(knee, lumpy(new THREE.IcosahedronGeometry(0.27, 1).scale(1, 1.1, 1.25), 0.15, 62 + sx), rock, 0, -0.25, 0.06);
      this.legs.push({ hip, knee, baseHip: 0, baseKnee: 0, offset: sx > 0 ? 0 : Math.PI });
    }
    return 2.55;
  }

  /** Hào quang tối dưới chân boss. */
  /** Hình tạm khi chưa tải được file: thân hai khúc, tám chân gập gối. */
  private buildSpider(): number {
    const skin = this.mat({ map: surfaceTexture('fur', this.def.color), roughness: 0.8 });
    const pale = this.mat({ color: 0xd8e2ee, roughness: 0.6 });
    const eye = this.mat({ color: 0xff4a78, emissive: 0xff2a58, emissiveIntensity: 1 });
    this.head.position.set(0, 0.5, 0.15);
    this.torso.add(this.head);
    this.add(this.head, lumpy(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.7, 1.3), 0.04, 3), skin);
    this.add(this.torso, lumpy(new THREE.SphereGeometry(0.27, 16, 12).scale(1, 0.9, 1.3), 0.05, 5), skin, 0, 0.62, -0.42);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) this.add(this.head, new THREE.SphereGeometry(0.025, 8, 6), eye, s * (0.04 + i * 0.05), 0.05, 0.2 - i * 0.03).castShadow = false;
      for (let i = 0; i < 4; i++) {
        const a = [0.75, 1.3, 1.85, 2.45][i], out = new THREE.Vector3(Math.sin(a) * s, 0, Math.cos(a)), hip = new THREE.Vector3(0, 0.5, 0.05).addScaledVector(out, 0.12);
        const knee = hip.clone().addScaledVector(out, 0.35).setY(0.85), foot = hip.clone().addScaledVector(out, 0.8).setY(0.02);
        this.add(this.torso, new THREE.TubeGeometry(new THREE.LineCurve3(hip, knee), 4, 0.035, 7), skin);
        this.add(this.torso, new THREE.TubeGeometry(new THREE.LineCurve3(knee, foot), 4, 0.024, 7), i % 2 ? pale : skin);
      }
    }
    return 0.99;
  }

  /** Hình tạm khi chưa tải được file: cổ ngóc, thân nối đốt nằm trên đất. */
  private buildSerpent(): number {
    const skin = this.mat({ map: surfaceTexture('fur', this.def.color), roughness: 0.55 });
    const pale = this.mat({ color: 0xe9d6a4, roughness: 0.6 });
    const eye = this.mat({ color: 0xffc53d, emissive: 0xffa520, emissiveIntensity: 1 });
    const rise = [[0, 0.13, 0], [0, 0.32, -0.12], [0, 0.62, -0.16], [0, 0.95, -0.04], [0, 1.24, 0.12]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.add(this.torso, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rise), 18, 0.13, 10), skin);
    this.head.position.set(0, 1.3, 0.2);
    this.torso.add(this.head);
    this.add(this.head, lumpy(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.7, 1.4), 0.05, 3), skin);
    for (const s of [-1, 1]) {
      this.add(this.head, new THREE.SphereGeometry(0.03, 8, 6), eye, s * 0.12, 0.05, 0.12).castShadow = false;
      this.add(this.head, new THREE.ConeGeometry(0.03, 0.3, 7).rotateX(-2), pale, s * 0.1, 0.13, -0.18);
    }
    let parent: THREE.Object3D = this.torso;
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      g.position.set(0, i ? 0 : 0.13, i ? -0.24 : 0);
      const r = 0.13 * (1 - 0.055 * i);
      this.add(g, new THREE.CapsuleGeometry(r, 0.2, 4, 10).rotateX(Math.PI / 2), skin, 0, 0, -0.12);
      parent.add(g);
      this.tail.push(g);
      parent = g;
    }
    return 1.57;
  }

  private buildAura(color: number, radius: number): void {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.2)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,0.8)';
    x.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      x.beginPath();
      x.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
      x.lineTo(64 + Math.cos(a + 0.3) * 50, 64 + Math.sin(a + 0.3) * 50);
      x.stroke();
    }
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.aura = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), mat);
    this.aura.position.y = 0.04;
    this.body.add(this.aura);
  }

  // ======================= Điều khiển =======================

  /** Đòn cận chiến: lấy đà → ra đòn → thu đòn theo `ATTACK_PHASES.monster` (4.3, 4.13). */
  playAttack(): void {
    this.chargeLeft = 0;
    this.attackE = 0;
    this.attackScale = 1;
  }

  charge(duration: number): void {
    this.attackE = -1;
    this.chargeDuration = Math.max(0.01, duration);
    this.chargeLeft = Math.max(0, duration);
  }

  attackTiming(): { elapsed: number; phases: Readonly<AttackPhases> } | null {
    return this.attackE >= 0 ? { elapsed: this.attackE, phases: ATTACK_PHASES.monster } : null;
  }

  flashHit(): void {
    this.hitT = 0.15;
  }

  /** Hit_Feedback đẩy thân theo hướng (4.10); về 0 sau KNOCK_DUR giây. */
  knock(dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ);
    if (!(len > 1e-4)) return;
    const yaw = this.root.parent?.rotation.y ?? 0;
    const scale = len * this.body.scale.x;
    this.knockDirX = (dirX * Math.cos(yaw) - dirZ * Math.sin(yaw)) / scale;
    this.knockDirZ = (dirZ * Math.cos(yaw) + dirX * Math.sin(yaw)) / scale;
    this.knockT = 0;
  }
  /** Tua phần còn lại của lấy đà và ra đòn theo `scheduleImpact` (4.4). */
  setTimeScale(s: number): void {
    if (this.attackE >= 0 && s > 0 && Number.isFinite(s)) this.attackScale = s;
  }

  update(dt: number, speed: number, dead: boolean, time: number): void {
    if (dt <= 0) return;
    this.hitT = Math.max(0, this.hitT - dt);
    // Đẩy thân khi trúng đòn (4.10); dt = 0 (dừng hình) không cộng.
    if (this.knockT < KNOCK_DUR && dt > 0) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const kOff = this.knockT < KNOCK_DUR ? knockOffset(this.knockT) : 0;
    this.torso.position.x = this.knockDirX * kOff;
    this.torso.position.z = this.knockDirZ * kOff;
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const m of this.materials) {
        if (flashing) m.emissive.setRGB(0.8, 0.1, 0.1);
        else m.emissive.copy(this.emissiveBase.get(m)!);
      }
    }

    this.deadBlend += ((dead ? 1 : 0) - this.deadBlend) * (1 - Math.exp(-5 * dt));
    const d = this.deadBlend;
    const shape = this.def.shape;
    // Chết: quái bốn chân ngã nghiêng, mộc linh rơi xuống, thạch khôi đổ sập về trước
    if (shape === 'golem') this.body.rotation.x = d * 1.35;
    else this.body.rotation.z = (Math.PI / 2) * d;
    if (this.aura) this.aura.visible = d < 0.5;
    for (const g of this.glows) g.emissiveIntensity = (this.emissiveBase.get(g) ? 1 : 1) * (shape === 'golem' ? 2.6 : 3) * (1 - d * 0.9);
    if (dead && d > 0.95) return;

    const run = Math.min(1, speed / 4);
    this.phase += dt * (2.6 + speed * 1.7);
    const ph = this.phase;
    let wind = 0;
    let strike = 0;
    let charge = 0;
    if (this.chargeLeft > 0) {
      this.chargeLeft = Math.max(0, this.chargeLeft - dt);
      charge = 1 - this.chargeLeft / this.chargeDuration;
      // Tư thế gom lực đi qua `wind`; dip/glow được cộng sau pose theo hình ở cuối update.
      wind = 0.45 + charge * 0.55;
    }
    if (this.attackE >= 0) {
      const aph = ATTACK_PHASES.monster;
      this.attackE = advanceAttack(this.attackE, dt, aph, this.attackScale);
      if (this.attackE >= attackDuration(aph)) {
        this.attackE = -1;
        this.attackScale = 1;
      } else {
        // Khung trúng (strike = 1) ở cuối pha ra đòn.
        const w = attackWeights(this.attackE, aph);
        wind = w.wind;
        strike = w.hit;
      }
    }
    if(this.orbit){
      this.orbit.visible=!dead;
      this.orbit.rotation.z+=dt*(.24+wind*2.4);
      this.orbit.scale.setScalar(1-.13*wind+.19*strike);
    }
    if(!dead) this.body.rotation.z=.11*Math.sin(this.hitT*Math.PI/.15);
    const breathe = Math.sin(time * 2.2 + this.phase * 0.05);

    if (shape === 'wolf' || shape === 'boar') {
      // Dáng đi chéo (trot), khớp gối co lên khi nhấc chân
      for (const L of this.legs) {
        // Four separate footfalls at a walk, diagonal pairs at a trot.
        const delay = shape === 'wolf' && L.baseHip < 0
          ? Math.PI*.5*(1-THREE.MathUtils.smoothstep(speed,1.8,4)) : 0;
        const s = Math.sin(ph + L.offset + delay);
        const c = Math.cos(ph + L.offset + delay);
        L.hip.rotation.x = L.baseHip + s * 0.55 * run - (L.baseHip < 0 ? strike * 0.3 : -strike * 0.25);
        L.knee.rotation.x = L.baseKnee + (L.baseHip < 0 ? 1 : -1) * Math.max(0, c) * 0.7 * run;
      }
      this.torso.position.z = 0;
      this.body.position.y = Math.abs(Math.sin(ph)) * 0.05 * run + breathe * 0.008;
      this.torso.rotation.x = Math.sin(ph * 2) * 0.03 * run;
      const sniff = (1 - run) * (Math.sin(time * 0.6) > 0.6 ? 0.35 : 0);
      if (shape === 'wolf') {
        this.neck.rotation.x = (this.def.id === 'tich_lang' ? .48 : -.45) + sniff - wind * 0.3 + strike * 0.5;
        this.head.rotation.x = (this.def.id === 'tich_lang' ? -.30 : .45) - wind * 0.4 + strike * -0.2;
        this.head.rotation.y = Math.sin(time * 0.5) * 0.3 * (1 - run);
        this.jaw.rotation.x = this.def.id === 'tich_lang'
          ? -.045 + wind*.83
          : 0.06 + wind * 0.3 + strike * 0.7 + (1 - run) * Math.max(0, breathe) * 0.08;
        this.body.position.z = strike * 0.6 - wind * 0.15;
        this.torso.rotation.x += -wind * 0.15 + strike * 0.1;
      } else {
        this.neck.rotation.x = sniff * 0.7 + wind * 0.4 - strike * 0.7;
        this.jaw.rotation.x = strike * 0.3;
        this.body.position.z = strike * 0.7 - wind * 0.2;
        this.torso.rotation.x += wind * 0.12 - strike * 0.1;
      }
      // Đuôi vẫy
      this.tail.forEach((t, i) => {
        t.rotation.z = Math.sin(time * (shape === 'boar' ? 9 : 3) + i * 0.7) * (0.15 + run * 0.1);
        t.rotation.x = i === 0 ? -run * 0.3 : 0.12;
      });
      if (this.aura) {
        this.aura.rotation.y = time * 0.6;
        this.aura.scale.setScalar(1 + Math.sin(time * 3) * 0.06);
      }
    } else if (shape === 'spirit') {
      this.body.position.y = 0.25 + Math.sin(time * 1.8 + this.phase * 0.1) * 0.14 - d * 0.6;
      this.torso.rotation.x = run * 0.25 + strike * 0.2;
      this.torso.rotation.y = Math.sin(time * 0.7) * 0.15;
      this.orbiters.forEach((o, i) => {
        o.rotation.y = time * (1.2 + (i % 3) * 0.3) + (i / 6) * Math.PI * 2;
        o.children[0].position.y = Math.sin(time * 2 + i) * 0.15;
      });
      this.roots.forEach((r, i) => (r.rotation.x = Math.sin(time * 2 + i) * 0.18 + run * 0.4));
      this.arms.forEach((a, i) => {
        const sx = i === 0 ? -1 : 1;
        a.rotation.z = sx * (0.5 + Math.sin(time * 1.5 + i) * 0.08 + wind * 0.9 - strike * 0.3);
        a.rotation.x = -wind * 1.0 - strike * 1.4;
      });
      this.forearms.forEach((f) => (f.rotation.x = -0.6 - wind * 0.4 + strike * 0.4));
      this.head.rotation.y = Math.sin(time * 0.4) * 0.3;
      this.glows[0].emissiveIntensity = 3 * (1 - d) * (1 + wind * 1.5 + strike);
    } else if (shape === 'spider') {
      this.torso.position.y = Math.abs(Math.sin(ph)) * 0.05 * run + breathe * 0.01;
      this.torso.rotation.x = -wind * 0.3 + strike * 0.25;
    } else if (shape === 'serpent') {
      this.tail.forEach((g, i) => (g.rotation.y = Math.sin(ph * 0.9 - i * 0.75) * (0.16 + 0.16 * run) * (i ? 1 : 0.5)));
      this.torso.rotation.x = -wind * 0.18 + strike * 0.3;
      this.head.rotation.x = wind * 0.3 + breathe * 0.03;
    } else {
      // Thạch khôi: bước nặng nề, đung đưa thân, đòn đập hai tay xuống đất
      for (const L of this.legs) {
        const s = Math.sin(ph * 0.8 + L.offset);
        L.hip.rotation.x = -s * 0.45 * run - Math.max(0, Math.cos(ph * 0.8 + L.offset)) * 0.3 * run;
        L.knee.rotation.x = Math.max(0, Math.cos(ph * 0.8 + L.offset)) * 0.6 * run;
      }
      this.body.position.y = -Math.abs(Math.sin(ph * 0.8)) * 0.06 * run + breathe * 0.01;
      this.torso.rotation.z = Math.sin(ph * 0.8) * 0.07 * run;
      this.torso.rotation.x = 0.12 + strike * 0.35 - wind * 0.15;
      this.arms.forEach((a, i) => {
        const swing = Math.sin(ph * 0.8 + (i ? 0 : Math.PI)) * 0.4 * run;
        a.rotation.x = swing - wind * 2.6 - strike * 0.3 + (1 - run) * Math.sin(time * 1.2 + i) * 0.04;
        a.rotation.z = (i === 0 ? -1 : 1) * (0.12 - wind * 0.1);
      });
      this.forearms.forEach((f) => (f.rotation.x = -0.25 - wind * 0.6 - strike * 0.6));
      this.head.rotation.y = Math.sin(time * 0.3) * 0.2;
      this.glows[0].emissiveIntensity = 2.6 * (1 - d) * (0.8 + Math.sin(time * 3) * 0.25 + strike * 1.5);
    }
    if (charge > 0) {
      this.body.position.y -= Math.sin(charge * Math.PI) * 0.08;
      this.head.rotation.x -= charge * 0.18;
      for (const g of this.glows) g.emissiveIntensity *= 1 + charge * 1.4;
    }
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if(!this.lease.holds(o.geometry)) o.geometry.dispose();
        if (o.material instanceof THREE.MeshBasicMaterial) { o.material.map?.dispose(); o.material.dispose(); }
      }
    });
    this.lease.releaseAll();
    for (const m of this.materials) m.dispose();
  }
}
