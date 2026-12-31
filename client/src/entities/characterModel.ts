import { Regalia } from './regalia';
import { jadeFinish } from './surfaceFinish';
import { adorn, brocade, lapel, mantle, type Style } from './xianxia';
import { relief } from './ornament';
import * as THREE from "three";
import { defaultAppearance, type Appearance } from "../../../shared/appearance";
import { FACES, HAIRS } from "../../../shared/data/appearance";
import type { SectDef } from "../../../shared/data/sects";
import type { Look, NpcStyle } from "./characterLooks";
import { AssetLease } from "./assetCache";
import { buildQueue } from "./buildQueue";
import {
  add,
  buildHair, lockGeometry,
  geometryCache,
  markSwing,
  type HairMode,
  type Mats,
  type SwingTag,
} from "./characterParts";
import { buildWeapon } from "./weaponModel";
import type { HairShape } from "../../../shared/data/appearance";
import { SHELTER_WIND, type Wind } from "../../../shared/wind";
import {
  BODY_COLLIDERS,
  COL_LEG,
  makeColliders,
  pushOut,
  type BodyBone,
  type CapsuleCollider,
  type Collider,
  type Vec3,
} from "./clothCollide";
import { PendulumChain, SWING_PARAMS, swayAngle, type SwingKind } from "./motion/pendulum";
import { WIND_MS, gust, sceneWind } from "./windState";
import type { CharacterView, GearVis, Lod } from "./modelApi";
import type { Gender } from "../../../shared/data/appearance";
import { VISUAL_SLOTS, type VisualDef, type VisualSlot } from "../../../shared/data/visuals";
import { GEAR_FIELD, diffGear, slotVisual } from "./gear";
import {
  GearKit,
  buildBodyGear,
  buildFeetGear,
  buildGearWeapon,
  buildHat,
  ringGlowTexture,
  type RobeSkin,
} from "./gearParts";
import {
  faceAtlas,
  fabricTexture,
  irisTexture,
  paintingTexture,
} from "./characterTextures";
import {
  ATLAS,
  EYE_SOCKET,
  FACE_UV,
  SKULL,
  chinPinch, skullPoint,
  exprIndex,
  faceFeatures,
  irisWindow,
  pxToUv,
  skullFrame,
  type Expression,
} from "./faceLayout";
import { npcLook, resolveLook } from "./lookResolver";
import { EnhanceGlow } from "./enhanceGlow";
import {
  PAIN_TIME,
  activeExpression,
  blinkingAt,
  type ExprLayer,
} from "./motion/expression";
import { AnimBlender, ZERO_POSE, type AnimState, type Pose } from "./animBlender";
import { KNOCK_DUR, knockOffset } from "../fx/hitFeedback";
import { slopeLean, stanceOffset, strideLen } from "./gait";
import { getHeightfield } from "../../../shared/terrain";
import { SECT_IDLE, nextFidget } from "./motion/idle";
import { floorAt } from "../../../shared/structures";
import { pickTransition, transitionProgress, flyWeaponBezier, FLY_ON, FLY_OFF } from "./motion/transitions";
import { stanceAt, weaponHold } from "./motion/stance";
import { LOOK, lookAngles, pickLookTarget, stepAngle, type LookCandidates } from "./motion/lookAt";
import { createTorsoState, torsoTwist, TORSO_MAX, type TorsoState } from "./motion/torso";
import { FOOT_IK, MOTION_TIERS, solveFeet } from "./motion/footIk";
import {
  ATTACK_PHASES,
  advanceAttack,
  attackDuration,
  attackWeights,
  impactAt,
  phasesFor,
  type AttackPhases,
} from "./attackTiming";

export type { NpcStyle } from "./characterLooks";
export type { Pose } from "./animBlender";

/**
 * Nhân vật dựng hoàn toàn bằng code, có khung khớp thật: hông → cột sống → vai → khuỷu → cổ tay, hông → đùi → gối.
 * Ngoại hình (tóc/mũ, vũ khí, phụ kiện, hoa văn vải) theo môn phái hoặc kiểu NPC — xem characterLooks.ts.
 * Vải (vạt áo, dải lụa, áo choàng) biến dạng mỗi khung hình theo chân và tốc độ.
 * Hoạt cảnh: đứng thở, chạy, nhảy, ngự kiếm, vận công, đòn đánh riêng theo loại vũ khí, ngã khi trọng thương.
 */

export interface AnimInput {
  level?: number;
  meditation?: boolean;
  talking?: boolean;
  /** Đang nói hay đang nghe trong lúc `talking`; bỏ trống là nói suốt. */
  speech?: 'speak' | 'listen';
  seated?: number;
  seatHeight?: number;
  /** Làm việc tại chỗ (thợ rèn gõ đe). */
  working?: boolean;
  /** Trời tối, tay trái giơ đèn lồng (đội trưởng tuần sơn). */
  lantern?: boolean;
  /** Đang xoay người tại chỗ một góc lớn (NPC quay về người chơi). */
  turning?: boolean;
  /** Tốc độ ngang, m/s. */
  speed: number;
  flying: boolean;
  grounded: boolean;
  vy: number;
  dead?: boolean;
  casting?: boolean;
  /** Trạng thái giao tranh từ snapshot server; hủy fidget và giữ thủ thế. */
  combat?: boolean;
  stealth?: boolean;
}

/** Vũ khí ở trên tay bao lâu sau đòn cuối rồi mới cất ra sau lưng. */
const DRAWN_TIME = 3;
const HIPS_Y = 0.95;

/** Viền sáng ở rìa (fresnel) cho nhân vật nổi khỏi nền. */
function addRim(m: THREE.MeshStandardMaterial, rim: THREE.Color): void {
  // Nối sau shader riêng (nếu có) của vật liệu, ví dụ atlas mặt.
  const prev = m.onBeforeCompile;
  const prevKey = (m.userData.shaderKey as string | undefined) ?? "";
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uRim = { value: rim };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        { float rimF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          totalEmissiveRadiance += uRim * rimF * rimF * rimF; }`,
      );
  };
  m.customProgramCacheKey = () => `char-rim${prevKey}`;
}

const sameAppearance = (a: Appearance, b: Appearance) =>
  a.gender === b.gender &&
  a.face === b.face &&
  a.hair === b.hair &&
  a.hairColor === b.hairColor &&
  a.skin === b.skin &&
  a.eye === b.eye &&
  a.height === b.height &&
  a.build === b.build;

/** Hệ số nhỏ đầu và hẹp vai/thân của nhân vật nữ (mức nhẹ để mặc định Bích Thủy giữ dáng cũ). */
const FEMALE = { head: 0.97, shoulder: 0.96, torso: 0.96 } as const;

/** Một mắt: khung hốc mắt gắn trên sọ, trục quay và đĩa con ngươi. */
interface Eye {
  side: -1 | 1;
  socket: THREE.Group;
  pivot: THREE.Group;
  disc: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  /** m mỗi px atlas theo trục ngang, dọc tại hốc mắt. */
  mx: number;
  my: number;
  cx: number;
  cy: number;
}

/** Vật liệu đĩa con ngươi: cắt (discard) phần nằm ngoài khe mắt đang mở, đo trong mặt phẳng hốc mắt. */
function makeIrisMat(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const u = {
    uOff: { value: new THREE.Vector2() },
    uMask: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTilt: { value: 0 },
  };
  m.userData.eyeU = u;
  m.userData.shaderKey = "|iris";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec2 uOff;\nvarying vec2 vEyeP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEyeP = transformed.xy + uOff;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform vec4 uMask;\nuniform float uTilt;\nvarying vec2 vEyeP;",
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        { vec2 e = vEyeP - uMask.xy; float c = cos(uTilt), s = sin(uTilt);
          e = vec2(c * e.x + s * e.y, -s * e.x + c * e.y) / uMask.zw;
          if (dot(e, e) > 1.0) discard; }`,
      );
  };
  m.customProgramCacheKey = () => "char-iris";
  return m;
}

/** Khối va chạm để đẩy vải ra (2.14): ma trận thế giới của lưới vải và nghịch đảo của nó. */
interface ClothCollide {
  cols: readonly Collider[];
  margin: number;
  mask: number;
}

const _rv = new THREE.Vector3();
const _rp: Vec3 = { x: 0, y: 0, z: 0 };
const _rInv = new THREE.Matrix4();

/**
 * Dải vải treo (dải lụa, đuôi khăn, áo choàng): cong ra sau theo `flow`, gợn sóng theo thời gian,
 * thêm lực gió và quán tính `(wx, wz)` (đơn vị như `flow`, trong tọa độ cha của lưới).
 */
class Ribbon {
  readonly mesh: THREE.Mesh;
  private base: Float32Array;
  private rows: number;
  /** Vải đang ở dáng phẳng gốc (mức giản lược). */
  private flat = true;
  constructor(
    width: number,
    private len: number,
    mat: THREE.Material,
    readonly phase: number,
    private sway = 1,
    private minFlow = 0,
    segs = 12,
  ) {
    const g = new THREE.PlaneGeometry(width, len, 2, segs).translate(
      0,
      -len / 2,
      0,
    );
    this.rows = segs + 1;
    this.base = (g.attributes.position.array as Float32Array).slice();
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = true;
  }
  update(time: number, flow: number, wx = 0, wz = 0, col: ClothCollide | null = null): void {
    const P = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const a = P.array as Float32Array;
    const b = this.base;
    const f = Math.max(flow, this.minFlow);
    // Gió thổi về -z (sau lưng) làm vải bay ra sau như khi chạy; thổi về trước thì hạ bớt độ bay.
    const fb = THREE.MathUtils.clamp(f - wz, -0.5, 1.8);
    const side = THREE.MathUtils.clamp(wx, -1.2, 1.2) * 0.45;
    for (let i = 0; i < P.count; i++) {
      const s = -b[i * 3 + 1];
      const t = s / this.len;
      const wave = Math.sin(time * 3.2 + t * 5 + this.phase);
      const phi = fb * 1.1 * (0.3 + 0.7 * t) + wave * 0.12 * t * (0.4 + f);
      a[i * 3] =
        b[i * 3] +
        Math.sin(time * 2.1 + t * 3.5 + this.phase) * 0.05 * t * this.sway +
        side * s * t;
      a[i * 3 + 1] = -Math.cos(phi) * s;
      a[i * 3 + 2] = b[i * 3 + 2] - Math.sin(phi) * s;
    }
    if (col) this.collide(a, col);
    P.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.flat = false;
  }

  /**
   * Đẩy điểm giữa mỗi hàng (trừ hàng gắn thân) ra ngoài khối va chạm trong tọa độ thế giới, cả hàng dời theo.
   * Phần đẩy truyền xuống hàng dưới (giảm dần) để vải phủ qua thân thay vì gập gãy.
   */
  private collide(a: Float32Array, col: ClothCollide): void {
    const M = this.mesh.matrixWorld;
    _rInv.copy(M).invert();
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let r = 1; r < this.rows; r++) {
      const c = (r * 3 + 1) * 3;
      const lx = a[c] + cx;
      const ly = a[c + 1] + cy;
      const lz = a[c + 2] + cz;
      _rv.set(lx, ly, lz).applyMatrix4(M);
      _rp.x = _rv.x;
      _rp.y = _rv.y;
      _rp.z = _rv.z;
      pushOut(_rp, col.cols, col.margin, col.mask);
      _rv.set(_rp.x, _rp.y, _rp.z).applyMatrix4(_rInv);
      const dx = _rv.x - a[c];
      const dy = _rv.y - a[c + 1];
      const dz = _rv.z - a[c + 2];
      for (let k = 0; k < 3; k++) {
        const j = (r * 3 + k) * 3;
        a[j] += dx;
        a[j + 1] += dy;
        a[j + 2] += dz;
      }
      cx = dx * 0.85;
      cy = dy * 0.85;
      cz = dz * 0.85;
    }
  }

  /** Trả lưới về dáng phẳng gốc (khi chuyển sang mức giản lược). */
  restFlat(): void {
    if (this.flat) return;
    const P = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    (P.array as Float32Array).set(this.base);
    P.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.flat = true;
  }
}

/** Độ dài và độ cong ra sau (m) của chuỗi tóc sau gáy theo kiểu tóc, khớp hình học `buildHair`. */
const HAIR_SWING: Partial<Record<HairShape, { len: number; back: number }>> = {
  long: { len: 0.72, back: 0.1 },
  halfUp: { len: 0.6, back: 0.09 },
  ponytail: { len: 0.5, back: 0.18 },
  braid: { len: 0.55, back: 0.1 },
  elder: { len: 0.48, back: 0.08 },
  wild: { len: 0.42, back: 0.08 },
  twinBuns: { len: 0.32, back: 0.06 },
  topknot: { len: 0.3, back: 0.08 },
  scholar: { len: 0.25, back: 0.08 },
};

/** Một phụ kiện lay theo gió: object có nhãn `SwingTag` và chuỗi con lắc của nó. */
interface Swing {
  obj: THREE.Object3D;
  kind: SwingKind;
  hingeX: boolean;
  /** Hướng xoay nghỉ của object trong cha. */
  restQ: THREE.Quaternion;
  /** Hướng nghỉ đơn vị từ gốc tới ngọn, trong tọa độ của object ở dáng nghỉ. */
  restDir: THREE.Vector3;
  chain: PendulumChain;
  phase: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _anchor: Vec3 = { x: 0, y: 0, z: 0 };
const _rest: Vec3 = { x: 0, y: 0, z: 0 };
const _air: Vec3 = { x: 0, y: 0, z: 0 };
const _dir: Vec3 = { x: 0, y: 0, z: 0 };
const _sp: Vec3 = { x: 0, y: 0, z: 0 };
const LEG_DOWN = new THREE.Vector3(0, -1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
/** Gió và quán tính đổi ra đơn vị `flow` của vải (≈ 9 m/s cho 1). */
const FLOW_PER_MS = 1 / 9;
/** Ngưỡng `run` (0..1) vào/ra trạng thái chạy, có trễ để tốc độ dao động quanh ngưỡng không trộn lại liên tục. */
const RUN_ENTER = 0.1;
const RUN_EXIT = 0.03;

/**
 * Khối proxy (mức `proxy`, Yêu cầu 15.5): 2 lưới thân và đầu. Hình học và vật liệu dùng chung cho mọi model,
 * vật liệu theo màu, không bao giờ dispose (số màu nhỏ, cố định theo phái).
 */
const PROXY_BODY = new THREE.CylinderGeometry(0.2, 0.3, 1.45, 8).translate(0, 0.73, 0);
const PROXY_HEAD = new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.62, 0);
const proxyMats = new Map<string, THREE.MeshLambertMaterial>();
function proxyMat(color: THREE.ColorRepresentation): THREE.MeshLambertMaterial {
  const k = new THREE.Color(color).getHexString();
  let m = proxyMats.get(k);
  if (!m) proxyMats.set(k, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
}

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
}

/** Phần hình đang gắn của một ô trang bị. */
interface GearPart {
  visId: string;
  gender: Gender;
  kit: GearKit;
  /** Nhóm đã gắn vào cây đối tượng (mũ, áo, giày); vũ khí giữ ở `backWeapon`/`handWeapons`. */
  mounts: THREE.Object3D[];
  skin?: RobeSkin;
}

export class CharacterModel implements CharacterView {
  readonly root = new THREE.Group();
  private _look: Look;
  private readonly sect: SectDef;
  private readonly regalia: Regalia;
  private meditate = 0;
  /** Appearance đang dựng; null với NPC dùng ngoại hình gốc `NPC_LOOKS`. */
  private ap: Appearance | null = null;
  private body = new THREE.Group();
  private hips = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private hairBack = new THREE.Group();
  /** Phần đầu dựng lại khi đổi mặt/tóc (sọ, mũi, tai, tóc, râu, mắt); vật liệu giữ nguyên. */
  private headParts: THREE.Group | null = null;
  private headLease = new AssetLease();
  private faceLease = new AssetLease();
  private irisLease = new AssetLease();
  private eyes: Eye[] = [];
  private irisMats: THREE.MeshStandardMaterial[] = [];
  private maskMat: THREE.MeshStandardMaterial | null = null;
  private torso!: THREE.Mesh;
  private expr: Expression = "neutral";
  /** Lớp Expression đang treo (4.19); `until` theo `exprClock`. */
  private exprLayers: ExprLayer[] = [];
  /** Đồng hồ riêng của Expression, cộng `dt` trong update (giây). */
  private exprClock = 0;
  /** Seed lịch chớp mắt (4.18); Avatar/NpcView đặt theo id nhân vật. */
  private blinkSeed = (Math.random() * 0x7fffffff) | 0;
  /** Nét ép tay (Showroom); null = chọn tự động theo lớp và chớp mắt. */
  private exprOverride: Expression | null = null;
  private eyeYaw = 0;
  private eyePitch = 0;
  private hatWorn = false;
  /** Uniform của shader mặt: ô Expression, màu da ngoài vùng atlas, vùng UV của ô. */
  private faceU = {
    uExpr: { value: 0 },
    uSkin: { value: new THREE.Color() },
    uFaceRect: {
      value: new THREE.Vector4(
        FACE_UV.u0,
        FACE_UV.v0,
        FACE_UV.u1 - FACE_UV.u0,
        FACE_UV.v1 - FACE_UV.v0,
      ),
    },
  };
  private armL!: Limb;
  private armR!: Limb;
  private legL: Limb;
  private legR: Limb;
  /** Vạt áo ngoài + lớp áo trong, cùng biến dạng theo chân. */
  private skirts: { mesh: THREE.Mesh; base: Float32Array }[] = [];
  private skirtLen = 1;
  private panels: THREE.Mesh[] = [];
  private ribbons: Ribbon[] = [];
  private orbs: THREE.Group | null = null;
  private floaters: THREE.Object3D[] = [];
  private updateStyle?: ReturnType<typeof adorn>;
  private style?: Style;
  private backWeapon!: THREE.Group;
  private handWeapons: THREE.Group[] = [];
  /** Vũ khí đang cầm trên tay (lần gọi `setDrawn` gần nhất), để bộ vũ khí mới thay vào giữ đúng trạng thái. */
  private drawnOn = false;
  // ---- Equipment_Visual (2.4 đến 2.8)
  /** `GearVis` nhận gần nhất; null = chưa nhận, giữ ngoại hình gốc. */
  private gearVis: GearVis | null = null;
  /** Phần hình đang hiển thị của từng ô (không có = trang phục cơ bản của phái). */
  private gearParts: Partial<Record<VisualSlot, GearPart>> = {};
  /** Mã lượt dựng mỗi ô: job cũ trong BuildQueue thấy mã đổi thì bỏ. */
  private gearToken: Record<VisualSlot, number> = { weapon: 0, head: 0, body: 0, feet: 0 };
  /** Ủng vải mặc định trên hai chân (ẩn khi ô giày có hình). */
  private bootBase: THREE.Mesh[] = [];
  /** Texture và màu áo phái gốc (khôi phục khi tháo áo). */
  private baseSkin!: RobeSkin;
  /** Vật liệu gốc của model (không giải phóng khi gỡ phần trang bị). */
  private baseMats = new Set<THREE.Material>();
  private rim!: THREE.Color;
  private ringSprite: THREE.Sprite | null = null;
  private castGlow: THREE.Mesh;
  private sword = new THREE.Group();
  private swordTrail: THREE.Mesh;
  /** Enhance_Glow (Yêu cầu 3): nhóm glow con của từng bản vũ khí và phi kiếm, vệt vung trong `root`. */
  private glow!: EnhanceGlow;
  /** Vật liệu lưỡi phi kiếm (nhận emissive của Enhance_Glow khi làm vật ngự, 3.9). */
  private swordBladeMat!: THREE.MeshStandardMaterial;
  private M: Mats;
  /** Anim_Blender (4.1, 4.2): giữ tư thế đã trộn; `cur` trỏ vào `blender.pose`. */
  private blender = new AnimBlender();
  private cur: Pose = this.blender.pose;
  private tgt: Pose = { ...ZERO_POSE };
  /** Server vừa dịch chuyển nhân vật trên 4 m: khung kế tiếp nhảy thẳng tới tư thế đích. */
  private snapNext = false;
  private phase = 0;
  private flyBlend = 0;
  private readonly leftTarget = new THREE.Vector3();
  private readonly rightTarget = new THREE.Vector3();
  private readonly hipInverse = new THREE.Matrix4();
  private readonly backPose = new THREE.Matrix4();
  private readonly relativePose = new THREE.Matrix4();
  private readonly flightEnd = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  /** Thời gian đã chạy của đòn hiện tại (giây, thời gian model); âm = không đánh. */
  private attackE = -1;
  /** Hệ số tua phần đòn trước khung trúng, đặt bởi `setTimeScale` theo `scheduleImpact` (4.4). */
  private attackScale = 1;
  private attackPh: Readonly<AttackPhases> = ATTACK_PHASES.npc;
  private attackN = 0;
  private drawnT = 0;
  private deadBlend = 0;
  private hitT = 0;
  /** Đẩy thân trên khi trúng đòn (4.10): hướng và đồng hồ `KNOCK_DUR`. */
  private knockDirX = 0;
  private knockDirZ = 0;
  private knockT = Infinity;
  private stealthOn = false;
  private flashing = false;
  private materials: THREE.MeshStandardMaterial[] = [];
  private emissiveBase = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private opacityBase = new Map<
    THREE.MeshStandardMaterial,
    { o: number; t: boolean }
  >();
  private npcTimer = 2 + Math.random() * 3;
  // ---- Idle fidget (4.14, 4.15) ----
  /** Đồng hồ idle, chỉ cộng khi không chạy/không chiến đấu. */
  private idleClock = 0;
  /** Lần fidget tiếp theo (nextFidget lần thứ k). */
  private fidgetK = 0;
  /** Lịch fidget tới: thời điểm bắt đầu (`idleClock`) và chỉ số fidget trong bộ của phái. */
  private nextFidgetAt = 0;
  private curFidget: { index: number; started: number; dur: number } | null = null;
  // ---- Stance (4.16) ----
  /** Lần gần nhất rời giao tranh (giây đồng hồ thế giới); +Infinity = chưa từng. */
  private lastCombatAt = Number.POSITIVE_INFINITY;
  private wasInCombat = false;
  // ---- Look_At + Torso (4.17, 4.20) ----
  private lookCands: LookCandidates | null = null;
  private lookHeadYaw = 0;
  private lookHeadPitch = 0;
  private torsoState: TorsoState = createTorsoState();
  private groundHeight: ((x: number, z: number) => number) | null = null;
  /** Texture và hình học dùng chung lấy từ RefCache; dispose() trả lại thay vì giải phóng thẳng. */
  private assets = new AssetLease();
  /** Mức chi tiết đang hiển thị và mức được yêu cầu (khác nhau khi khối proxy còn chờ dựng trong BuildQueue). */
  private lod: Lod = "full";
  private wantLod: Lod = "full";
  private proxy: THREE.Group | null = null;
  private proxyQueued = false;
  private disposed = false;
  private proxyColors: [THREE.ColorRepresentation, THREE.ColorRepresentation];
  // ---- Gió, quán tính, chống xuyên (2.11, 2.14, 2.15)
  /** Gió riêng của model; null = gió cảnh (`sceneWind`). */
  private windOwn: Wind | null = null;
  private sheltered = false;
  private windPhase = Math.random() * Math.PI * 2;
  /** Khối va chạm thân trong tọa độ thế giới, cập nhật mỗi khung hình ở mức đầy đủ. */
  private colliders: Collider[] = makeColliders(BODY_COLLIDERS);
  /** Viên nang đùi, cẳng chân trong tọa độ của vạt áo (con của hông) để đẩy vạt áo. */
  private legCols: CapsuleCollider[] = makeColliders(
    BODY_COLLIDERS.filter((c) => c.mask === COL_LEG),
  ) as CapsuleCollider[];
  private swings: Swing[] = [];
  private built = false;
  /** Vận tốc thân (m/s, thế giới, đã làm mượt) và vị trí trước của root. */
  private bodyVel = { x: 0, y: 0, z: 0 };
  private bodyAcc = { x: 0, y: 0, z: 0 };
  private lastRoot = new THREE.Vector3();
  private hasLastRoot = false;
  /** Độ lệch quán tính của vải (thế giới, ngang, đơn vị `flow`): lò xo tắt dần kéo theo gia tốc thân. */
  private lag = { x: 0, z: 0, vx: 0, vz: 0 };

  /**
   * `ap` bỏ trống: người chơi dùng Default_Appearance của phái; NPC giữ ngoại hình gốc của kiểu NPC.
   */
  constructor(
    sect: SectDef,
    private npcStyle?: NpcStyle,
    ap?: Appearance,
  ) {
    if (!ap && !npcStyle) ap = defaultAppearance(sect.id);
    if (!npcStyle && sect.id === "lang_tieu") {
      const palette = ap?.gender === "female"
        ? { color: 0xdceafa, accent: 0x89bce8 }
        : { color: 0x194747, accent: 0xd6b57b };
      sect = { ...sect, ...palette };
    }
    if (npcStyle === 'elder') this.style = 'elder';
    else if (npcStyle === 'healer') this.style = 'alchemist';
    else if (npcStyle) this.style = npcStyle;
    else if (sect.id === 'lang_tieu') this.style = ap?.gender === 'female' ? 'ice' : 'hero';
    else if (!npcStyle && sect.id === 'huyet_anh') {
      this.style = 'demon';
      sect = { ...sect, color: 0x201922, accent: 0xb51432 };
    }
    this.sect = sect;
    this.ap = ap ? { ...ap } : null;
    this._look = ap ? resolveLook(sect, ap, npcStyle) : npcLook(npcStyle!);
    const L = this._look;
    this.proxyColors = [sect.color, L.skin];
    const accent = new THREE.Color(sect.accent);
    const base = new THREE.Color(sect.color);
    const std = (p: THREE.MeshStandardMaterialParameters) =>
      new THREE.MeshStandardMaterial({ roughness: 0.8, ...p });
    const lease = this.assets;
    const silk = relief(lease,"silk",0.29);
    const hide = relief(lease,"hide",0.30);
    const fabric = this.style ? brocade(this.style, sect.color, lease) : fabricTexture(sect.color, sect.accent, L.motif, 0.14, lease);
    const innerCol =
      L.inner ??
      new THREE.Color(sect.accent)
        .lerp(new THREE.Color(0xffffff), 0.65)
        .getHex();
    this.M = {
      robe: std({ ...silk, map: fabric, side: THREE.DoubleSide, roughness: 0.85 }),
      robeDark: std({ ...silk,
        color: base.clone().multiplyScalar(0.55),
        roughness: 0.85,
        side: THREE.DoubleSide,
      }),
      inner: std({
        map: fabricTexture(innerCol, sect.accent, "plain", 0.08, lease),
        side: THREE.DoubleSide,
      }),
      trim: std({ ...silk,
        map: fabricTexture(
          sect.accent,
          sect.color,
          L.motif === "plain" ? "plain" : "cloud",
          0.2,
          lease,
        ),
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
      skin: std({ color: L.skin, roughness: 0.65 }),
      face: this.makeFaceMat(),
      hair: std({ ...relief(lease,"hair",0.17),
        color: L.hairColor,
        roughness: 0.45,
        metalness: 0.05,
        side: THREE.DoubleSide,
      }),
      boot: std({ ...hide, color: 0x2a221d, roughness: 0.7 }),
      pants: std({
        color: base
          .clone()
          .multiplyScalar(0.35)
          .lerp(new THREE.Color(0x1d1a18), 0.5),
        roughness: 0.85,
      }),
      gold: std({ color: 0xd4a648, metalness: 0.64, roughness: 0.27 }),
      steel: std({
        color: 0xe2e8f0,
        metalness: 0.72,
        roughness: 0.18,
        emissive: accent.clone().multiplyScalar(0.12),
      }),
      wood: std({ ...relief(lease,"grain",0.26), color: 0x5b3a22, roughness: 0.7 }),
      jade: new THREE.MeshPhysicalMaterial(jadeFinish),
      glow: std({ color: accent, emissive: accent, emissiveIntensity: 2.2 }),
      leather: std({ ...hide, color: 0x4a2f1f, roughness: 0.75 }),
    };
    const M = this.M;

    this.root.add(this.body);
    this.hips.position.y = HIPS_Y;
    this.body.add(this.hips);
    this.chest.position.y = 0.04;
    this.hips.add(this.chest);

    this.legL = this.buildLeg(-1);
    this.legR = this.buildLeg(1);
    this.buildSkirt();
    this.buildTorso();
    this.armL = this.buildArm(-1);
    this.armR = this.buildArm(1);
    this.head.position.y = 0.66;
    this.chest.add(this.head);
    if (L.extras.includes("mask"))
      this.maskMat = new THREE.MeshStandardMaterial({
        color: 0x1a1214,
        roughness: 0.6,
        side: THREE.DoubleSide,
      });
    this.irisMats = [makeIrisMat(), makeIrisMat()];
    this.applyColors();
    this.applyBody();
    this.rebuildHead();
    this.buildExtras(sect);
    if (this.style) {
      const geo = mantle(this.style, this.skirtLen);
      const coat = new THREE.Mesh(geo, [M.robe, M.trim]);
      coat.position.y = .06;
      this.hips.add(coat);
      this.skirts.push({ mesh: coat, base: geo.attributes.position.array.slice() as Float32Array });
      if (this.style !== 'smith' && this.style !== 'granny' && this.style !== 'guard')
        this.updateStyle = adorn(this.style, this.body, this.head, this.armR.end, this.hips);
      if (this.style === 'ice' || this.style === 'hero') {
        const ice = this.style === 'ice';
        M.steel.color.setHex(ice ? 0xc5efff : 0xbc8949);
        M.steel.emissive.setHex(ice ? 0x439ae7 : 0x193f30);
      }
    }

    // Vũ khí: một bản đeo sau lưng, một (hoặc hai) bản cầm tay khi ra chiêu.
    this.installWeapons(() => buildWeapon(L.weapon, M, sect.accent, lease));

    // Quầng sáng trên tay khi vận công
    this.castGlow = add(
      this.armR.end,
      new THREE.SphereGeometry(0.07, 12, 10),
      M.glow,
      0,
      -0.09,
      0.03,
    );
    this.castGlow.visible = false;
    this.castGlow.castShadow = false;

    // Phi kiếm dưới chân
    this.swordTrail = this.buildFlyingSword(sect);
    if (L.weapon !== "none") {
      for (const part of this.sword.children) part.visible = part === this.swordTrail;
    }
    this.sword.visible = false;
    this.root.add(this.sword);

    this.rim = new THREE.Color(0xffe2b8)
      .lerp(accent, 0.3)
      .multiplyScalar(0.28);
    // Đăng ký mọi vật liệu: cả vật liệu chưa có mesh dùng (phần đầu dựng lại sau có thể dùng tới).
    for (const m of Object.values(M)) {
      this.registerMat(m);
      this.baseMats.add(m);
    }
    if (this.maskMat) this.registerMat(this.maskMat);
    for (const m of this.irisMats) this.registerMat(m);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !Array.isArray(o.material)) this.registerMat(o.material);
    });
    this.regalia = new Regalia(this.chest,this.root,sect,npcStyle);
    this.baseSkin = {
      robe: M.robe.map!,
      trim: M.trim.map!,
      inner: M.inner.map!,
      dark: M.robeDark.color.getHex(),
    };
    this.swordBladeMat = (this.sword.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    this.glow = new EnhanceGlow(sect.glow, this.rim, this.root, (m, c) => {
      this.emissiveBase.get(m)?.copy(c);
      if (!this.flashing) m.emissive.copy(c);
    });
    this.attachGlow();
    this.built = true;
    this.collectSwings();
  }

  get look(): Look {
    return this._look;
  }

  /** Vật liệu mặt: chọn ô atlas theo `uExpr`, ngoài vùng `FACE_UV` tô màu da phẳng. */
  private makeFaceMat(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    const u = this.faceU;
    m.userData.shaderKey = "|face";
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uExpr;\nuniform vec3 uSkin;\nuniform vec4 uFaceRect;",
        )
        .replace(
          "#include <map_fragment>",
          `#ifdef USE_MAP
            vec2 fuv = (vMapUv - uFaceRect.xy) / uFaceRect.zw;
            float inF = step(0.0, fuv.x) * step(fuv.x, 1.0) * step(0.0, fuv.y) * step(fuv.y, 1.0);
            vec2 cell = vec2(mod(uExpr, ${ATLAS.cols}.0), floor((uExpr + 0.5) / ${ATLAS.cols}.0));
            vec2 cuv = clamp(fuv, 0.004, 0.996);
            vec2 auv = vec2((cell.x + cuv.x) / ${ATLAS.cols}.0, (${ATLAS.rows}.0 - 1.0 - cell.y + cuv.y) / ${ATLAS.rows}.0);
            vec4 faceTex = texture2D(map, auv);
            diffuseColor.rgb *= mix(uSkin, faceTex.rgb, inF);
          #endif`,
        );
    };
    m.customProgramCacheKey = () => "char-face";
    return m;
  }

  /** Màu tóc, da, atlas mặt, con ngươi theo Look hiện tại. Không dựng lại hình học. */
  private applyColors(): void {
    const L = this._look;
    const M = this.M;
    M.hair.color.setHex(L.hairColor);
    M.skin.color.setHex(L.skin);
    this.faceU.uSkin.value.setHex(L.skin);
    this.proxyColors[1] = L.skin;
    const face = FACES[L.gender][L.face] ?? FACES[L.gender][0];
    const faceLease = new AssetLease();
    M.face.map = faceAtlas(
      face,
      L.gender,
      L.skin,
      {
        brow: L.hairColor,
        soft: L.soft,
        lips: L.lips,
        wrinkles: L.wrinkles,
        markColor: L.mark,
        beard: L.extras.includes("beard") ? L.hairColor : undefined,
      },
      faceLease,
    );
    // Lấy texture mới trước rồi mới trả texture cũ: cùng khóa thì không bị dispose rồi vẽ lại.
    this.faceLease.releaseAll();
    this.faceLease = faceLease;
    const irisLease = new AssetLease();
    const iris = irisTexture(L.eye, irisLease);
    for (const m of this.irisMats) m.map = iris;
    this.irisLease.releaseAll();
    this.irisLease = irisLease;
  }

  /**
   * Chiều cao, vóc dáng (1.12, 1.13): `body.scale = (build, height, build)`; đầu bù ngược để giữ tỉ lệ
   * (chỉ to theo chiều cao). Nữ hẹp vai và thân nhẹ.
   */
  private applyBody(): void {
    const L = this._look;
    const b = L.build;
    const H = L.height;
    const fem = L.gender === "female";
    this.body.scale.set(b, H, b);
    const g = fem ? FEMALE.head : 1;
    this.head.scale.set((H * g) / b, g, (H * g) / b);
    if (this.torso) this.torso.scale.set(fem ? FEMALE.torso : 1, 1, 1);
    const sh = 0.2 * (fem ? FEMALE.shoulder : 1);
    this.armL.upper.position.x = -sh;
    this.armR.upper.position.x = sh;
  }

  // ======================= Dựng hình =======================

  private buildLeg(side: number): Limb {
    const M = this.M;
    const upper = new THREE.Group();
    upper.position.set(side * 0.095, 0, 0);
    this.hips.add(upper);
    add(
      upper,
      new THREE.CylinderGeometry(0.078, 0.06, 0.44, 12).translate(0, -0.22, 0),
      M.pants,
    );
    const lower = new THREE.Group();
    lower.position.y = -0.44;
    upper.add(lower);
    add(lower, new THREE.SphereGeometry(0.06, 10, 8), M.pants);
    add(
      lower,
      new THREE.CylinderGeometry(0.058, 0.046, 0.2, 12).translate(0, -0.1, 0),
      M.pants,
    );
    // Ủng cao cổ có viền và dây quấn (giày vải mặc định; ô giày có hình thì ẩn đi, 2.5).
    const boot = this.bootBase;
    boot.push(
      add(
        lower,
        new THREE.CylinderGeometry(0.062, 0.052, 0.27, 12).translate(0, -0.3, 0),
        M.boot,
      ),
    );
    boot.push(
      add(
        lower,
        new THREE.TorusGeometry(0.062, 0.012, 6, 16).rotateX(Math.PI / 2),
        M.trim,
        0,
        -0.17,
        0,
      ),
    );
    for (let i = 0; i < 3; i++)
      boot.push(
        add(
          lower,
          new THREE.TorusGeometry(0.057 - i * 0.002, 0.005, 4, 14).rotateX(
            Math.PI / 2 + 0.25,
          ),
          M.leather,
          0,
          -0.24 - i * 0.06,
          0,
        ),
      );
    const end = new THREE.Group();
    end.position.y = -0.44;
    lower.add(end);
    boot.push(
      add(
        end,
        new THREE.BoxGeometry(0.09, 0.06, 0.2).translate(0, -0.025, 0.045),
        M.boot,
      ),
    );
    boot.push(
      add(
        end,
        new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10, 1, false, 0, Math.PI)
          .rotateY(-Math.PI / 2)
          .translate(0, -0.025, 0.145),
        M.boot,
      ),
    );
    // Mũi ủng cong lên
    boot.push(
      add(
        end,
        new THREE.ConeGeometry(0.02, 0.06, 6).rotateX(-0.9),
        M.trim,
        0,
        0.0,
        0.18,
      ),
    );
    boot.push(
      add(
        end,
        new THREE.BoxGeometry(0.095, 0.015, 0.215).translate(0, -0.055, 0.045),
        M.leather,
      ),
    );
    return { upper, lower, end };
  }

  private buildSkirt(): void {
    const L = this.look;
    const len = 0.9 * L.skirt + 0.02;
    this.skirtLen = len;
    // Vóc dáng áp bằng body.scale (applyBody), hình học dựng ở vóc dáng 1.
    const rTop = 0.165;
    const rHem = 0.25 + 0.1 * L.skirt;
    const pts: THREE.Vector2[] = [];
    const N = 10;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push(
        new THREE.Vector2(rTop + (rHem - rTop) * Math.pow(t, 0.85), -t * len),
      );
    }
    const geo = new THREE.LatheGeometry(pts, 48).scale(1, 1, 0.82);
    if (this.style) {
      const {position:p, uv} = geo.attributes;
      for(let i=0;i<p.count;i++){
        const t=uv.getY(i), a=uv.getX(i)*Math.PI*2;
        const fold=1+.068*t*Math.sin(14*a+2*t);
        p.setXYZ(i,p.getX(i)*fold,p.getY(i)+.027*t*Math.sin(6*a),p.getZ(i)*fold);
        uv.setXY(i,uv.getX(i)*6+.5,1-t);
      }
      geo.computeVertexNormals();
    }
    this.skirts.push({
      mesh: add(this.hips, geo, this.M.robe, 0, 0.06, 0),
      base: (geo.attributes.position.array as Float32Array).slice(),
    });
    // Lớp áo trong lộ ra ở gấu (ngắn hơn, màu áo trong)
    const inner = new THREE.LatheGeometry(
      pts.map((p) => new THREE.Vector2(p.x * 0.93, p.y * 1.04)),
      24,
    ).scale(1, 1, 0.82);
    if (L.skirt > 0.8)
      this.skirts.push({
        mesh: add(this.hips, inner, this.M.inner, 0, 0.06, 0),
        base: (inner.attributes.position.array as Float32Array).slice(),
      });
    // Hai vạt trước / sau theo màu viền
    const flare = Math.atan(((rHem - rTop) * 0.82) / len);
    for (const side of [1, -1]) {
      const g = new THREE.PlaneGeometry(
        0.15,
        len * 0.86,
        1,
        6,
      ).translate(0, (-len * 0.86) / 2, 0);
      const p = add(
        this.hips,
        g,
        this.style ? this.M.robe : this.M.trim,
        0,
        0.02,
        side * (rTop * 0.82 + 0.012),
      );
      p.userData.flare = flare * side;
      p.userData.side = side;
      this.panels.push(p);
    }
  }

  private buildTorso(): void {
    const M = this.M;
    const b = 1; // vóc dáng áp bằng body.scale
    const prof = [
      [0.15, 0],
      [0.163, 0.1],
      [0.185, 0.26],
      [0.198, 0.38],
      [0.19, 0.46],
      [0.15, 0.52],
      [0.085, 0.57],
      [0.055, 0.6],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    this.torso = add(
      this.chest,
      new THREE.LatheGeometry(prof, 28).scale(b, 1, 0.74),
      M.robe,
    );
    // Cổ áo giao lĩnh (vạt chéo) + áo trong
    if (this.style) {
      const uv=this.torso.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*8,.63+.36*uv.getY(i));
    }
    for (const side of [-1,1]) {
      const layer = side > 0 ? .012 : 0;
      add(this.chest,lapel(side,.074,layer),M.trim);
      add(this.chest,lapel(side,.059,layer+.003),M.inner);
      add(this.chest,lapel(side,.033,layer+.006),M.robeDark);
    }
    // Đai lưng + khóa ngọc
    add(
      this.chest,
      new THREE.CylinderGeometry(0.168, 0.168, 0.085, 24).scale(b, 1, 0.78),
      M.leather,
      0,
      0.04,
      0,
    );
    add(
      this.chest,
      new THREE.CylinderGeometry(0.172, 0.172, 0.022, 24).scale(b, 1, 0.78),
      M.gold,
      0,
      0.075,
      0,
    );
    add(
      this.chest,
      new THREE.BoxGeometry(0.075, 0.065, 0.025),
      M.gold,
      0,
      0.04,
      0.133,
    );
    add(
      this.chest,
      new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12).rotateX(Math.PI / 2),
      M.jade,
      0,
      0.04,
      0.147,
    );
    // Cổ
    add(
      this.chest,
      new THREE.CylinderGeometry(0.045, 0.05, 0.12, 10),
      M.skin,
      0,
      0.62,
      0.005,
    );
  }

  private buildArm(side: number): Limb {
    const M = this.M;
    const L = this.look;
    const upper = new THREE.Group();
    upper.position.set(side * 0.2, 0.48, 0);
    this.chest.add(upper);
    add(
      upper,
      new THREE.SphereGeometry(0.068, 12, 10).scale(1.05, 0.85, 0.95),
      M.robe,
    );
    add(
      upper,
      new THREE.CylinderGeometry(0.062, 0.056, 0.28, 12).translate(0, -0.14, 0),
      M.robe,
    );
    if (this.style) for (const part of upper.children) {
      if (!(part instanceof THREE.Mesh)) continue;
      const uv=part.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*5,.63+.36*uv.getY(i));
    }
    if (this.style) {
      // Overlapping silk shoulder flaps with a filigree edge.
      for (const i of [0,1]) {
        const flap = new THREE.SphereGeometry(.098-i*.006,24,12,0,Math.PI*2,0,1.75);
        flap.scale(1.04, .85, .98);
        const uv=flap.attributes.uv;
        for(let k=0;k<uv.count;k++) uv.setX(k,uv.getX(k)*4);
        add(upper,flap,i ? M.robe : M.trim,side*.013,.001+i*.012,0).rotation.z=-side*.24;
      }
    }
    const lower = new THREE.Group();
    lower.position.y = -0.28;
    upper.add(lower);
    add(lower, new THREE.SphereGeometry(0.054, 10, 8), M.robe);
    // Tay áo rộng xòe kiểu cổ phục, viền thêu ở cổ tay áo
    const slen = 0.29;
    // Tay áo dẹt theo chiều ngang, rủ dài về phía sau như ống tay áo cổ phục
    const sleeveGeo = (r0: number, r1: number, l: number, seg: number) => {
      const g = new THREE.CylinderGeometry(r0, r1, l, seg, 4, true).translate(
        0,
        -l / 2,
        0,
      );
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const t = -P.getY(i) / l;
        P.setX(i, P.getX(i) * 0.8);
        P.setZ(i, P.getZ(i) * (1 + t * 0.35) - t * t * (r1 - 0.05) * 0.9);
        P.setY(i, P.getY(i) - Math.max(0, -P.getZ(i)) * t * 0.5);
      }
      g.computeVertexNormals();
      return g;
    };
    const slenLong = slen + (L.sleeve - 0.075) * 1.4;
    const sleeve = sleeveGeo(.062, L.sleeve * (this.style ? 1.22 : 1), slenLong, 32);
    if(this.style) {
      const uv = sleeve.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*4);
    }
    add(lower, sleeve, M.robe);
    add(lower, sleeveGeo(0.05, L.sleeve * 0.9, slenLong * 0.97, 14), M.inner);
    add(
      lower,
      new THREE.CylinderGeometry(0.032, 0.036, 0.16, 8).translate(0, -0.2, 0),
      M.skin,
    );
    const end = new THREE.Group();
    end.position.y = -0.29;
    lower.add(end);
    // Bàn tay: lòng bàn tay + ngón khép + ngón cái
    add(
      end,
      new THREE.BoxGeometry(0.062, 0.075, 0.03).translate(0, -0.035, 0),
      M.skin,
    );
    const fingers = add(
      end,
      new THREE.BoxGeometry(0.058, 0.055, 0.026).translate(0, -0.027, 0),
      M.skin,
      0,
      -0.07,
      0.004,
    );
    fingers.rotation.x = -0.7;
    const thumb = add(
      end,
      new THREE.CapsuleGeometry(0.012, 0.03, 3, 6),
      M.skin,
      -side * 0.034,
      -0.035,
      0.018,
    );
    thumb.rotation.z = -side * 0.5;
    thumb.rotation.x = -0.4;
    return { upper, lower, end };
  }

  /**
   * Dựng lại phần đầu (1.12, 1.17): sọ theo cằm của khuôn mặt, mũi, tai, tóc (theo mũ), râu, mặt nạ, hốc mắt.
   * Phần cũ gỡ ra, hình học riêng dispose, hình học dùng chung trả về RefCache. Vật liệu giữ nguyên.
   */
  private rebuildHead(): void {
    const old = this.headParts;
    const oldLease = this.headLease;
    this.headLease = new AssetLease();
    this.eyes = [];
    this.hairBack = new THREE.Group();
    const parts = new THREE.Group();
    this.buildHeadParts(parts);
    this.head.add(parts);
    this.headParts = parts;
    if (old) {
      this.head.remove(old);
      old.traverse((o) => {
        if (o instanceof THREE.Mesh && !oldLease.holds(o.geometry))
          o.geometry.dispose();
      });
    }
    oldLease.releaseAll();
    this.applyExpression(this.expr);
    this.setEyeLook(this.eyeYaw, this.eyePitch);
    if (this.built) this.collectSwings();
  }

  /**
   * Gom mọi object có nhãn `SwingTag` (tóc sau gáy, tua, bầu rượu, cờ hồn, trang bị) thành danh sách chuỗi con lắc.
   * Object đã có chuỗi giữ nguyên trạng thái; object mới lấy hướng xoay hiện tại làm dáng nghỉ.
   */
  private collectSwings(): void {
    const old = new Map(this.swings.map((s) => [s.obj, s]));
    const list: Swing[] = [];
    this.root.traverse((o) => {
      const tag = o.userData.swing as SwingTag | undefined;
      if (!tag) return;
      const prev = old.get(o);
      if (prev) {
        list.push(prev);
        return;
      }
      const back = tag.back ?? 0;
      list.push({
        obj: o,
        kind: tag.kind,
        hingeX: !!tag.hingeX,
        restQ: o.quaternion.clone(),
        restDir: new THREE.Vector3(0, -tag.len, -back).normalize(),
        chain: new PendulumChain(Math.hypot(tag.len, back), SWING_PARAMS[tag.kind]),
        phase: list.length * 1.7 + this.windPhase,
      });
    });
    this.swings = list;
  }

  /** Cách dựng tóc khi có/không đội mũ (1.17): theo `HairDef.underHat` của kiểu tóc hiện tại. */
  private hairMode(): HairMode {
    if (!this.hatWorn) return "full";
    const L = this._look;
    const defs = HAIRS[L.gender];
    const def = (this.ap && defs[this.ap.hair]?.shape === L.hair
      ? defs[this.ap.hair]
      : defs.find((h) => h.shape === L.hair)) ?? null;
    return def?.underHat ?? "tuck";
  }

  private buildHeadParts(head: THREE.Group): void {
    const M = this.M;
    const L = this._look;
    const lease = this.headLease;
    const face = FACES[L.gender][L.face] ?? FACES[L.gender][0];
    const fem = L.gender === "female";
    const geo = (key: string, make: () => THREE.BufferGeometry) =>
      lease.acquire(geometryCache, key, make);
    // Tâm sọ: gốc của tóc và hốc mắt
    const holder = new THREE.Group();
    holder.position.y = SKULL.cy;
    head.add(holder);
    // Đầu: nửa dưới vuốt thon về cằm theo `jaw` của khuôn mặt, má đầy hơn ở mặt trước
    const pinch = chinPinch(face.jaw);
    const skull = geo(`skull-${pinch.toFixed(3)}`, () => {
      const g = new THREE.SphereGeometry(SKULL.r, 80, 64);
      const {position, uv} = g.attributes;
      for(let i=0;i<position.count;i++)
        position.setXYZ(i,...skullPoint(uv.getX(i),uv.getY(i),face.jaw));
      g.computeVertexNormals();
      return g;
    });
    add(holder, skull, M.face);
    // Mũi, tai (nữ nhỏ hơn)

    for (const s of [-1, 1])
      add(
        head,
        geo(`ear-${L.gender}`, () =>
          new THREE.SphereGeometry(fem ? 0.027 : 0.03, 8, 8).scale(0.45, 1, 0.75),
        ),
        M.skin,
        s * 0.13,
        0.1,
        -0.005,
      );
    // Hốc mắt và đĩa con ngươi (1.19)
    const hood = L.hair === "hood" && this.hairMode() === "full";
    const feats = faceFeatures(face, L.gender, "neutral");
    feats.eyes.forEach((e, i) => {
      const { u, v } = pxToUv(e.cx, e.cy);
      const F = skullFrame(u, v, face.jaw);
      const mx = (F.du * (FACE_UV.u1 - FACE_UV.u0)) / ATLAS.cell;
      const my = (F.dv * (FACE_UV.v1 - FACE_UV.v0)) / ATLAS.cell;
      const socket = new THREE.Group();
      socket.position.set(F.p[0], F.p[1], F.p[2]);
      socket.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(
          new THREE.Vector3(...F.t),
          new THREE.Vector3(...F.b),
          new THREE.Vector3(...F.n),
        ),
      );
      holder.add(socket);
      const pivot = new THREE.Group();
      pivot.position.z = -EYE_SOCKET.rs;
      socket.add(pivot);
      const mat = this.irisMats[i];
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(feats.iris * mx, 24),
        mat,
      );
      disc.position.z = EYE_SOCKET.rs + EYE_SOCKET.lift;
      disc.castShadow = false;
      pivot.add(disc);
      socket.visible = !hood;
      this.eyes.push({ side: e.side, socket, pivot, disc, mat, mx, my, cx: e.cx, cy: e.cy });
    });
    const hair = L.hair === 'topknot' && this.sect.id === 'lang_tieu' && !this.npcStyle
      ? (fem ? 'long' : 'ponytail') : L.hair;
    buildHair(holder, this.hairBack, { ...L, hair }, M, lease, this.hairMode());
    // Tóc sau gáy lay theo gió và quán tính (2.11).
    if (this.hairBack.parent && this.hairBack.children.length > 0)
      markSwing(this.hairBack, { kind: "hair", ...(HAIR_SWING[hair] ?? { len: 0.3, back: 0.06 }) });
    if (L.extras.includes("beard")) {
      for(let j=-4;j<=4;j++){
        const f=j/4;
        add(head,lockGeometry([[.059*f,.026+.024*f*f,.132-.027*f*f],
          [.061*f,-.019,.141-.02*f*f],[.045*f,-.11,.167],[.031*f+.012,-.29+.11*f*f,.192]],.024,.82),M.hair);
      }
      for(const d of [-1,1]) add(head,lockGeometry([[0,.058,.153],[d*.031,.053,.149],
        [d*.044,.022,.141],[d*.055,-.115,.17]],.011),M.hair);
    }
    if (this.maskMat) {
      const mat = this.maskMat;
      add(
        head,
        new THREE.SphereGeometry(
          0.152,
          20,
          8,
          Math.PI / 2 - 1.0,
          2.0,
          Math.PI * 0.53,
          Math.PI * 0.3,
        ).scale(0.92, 1.05, 1),
        mat,
        0,
        0.11,
        0.004,
      );
      add(
        head,
        new THREE.BoxGeometry(0.2, 0.012, 0.02),
        this.M.trim,
        0,
        0.085,
        0.13,
      );
    }
    if (hood) {
      // Hai đốm mắt phát sáng trong bóng mũ trùm (thay con ngươi)
      for (const s of [-1, 1])
        add(
          head,
          new THREE.SphereGeometry(0.011, 6, 6),
          M.glow,
          s * 0.037,
          0.11,
          0.138,
        ).castShadow = false;
    }
  }

  /**
   * Đặt bộ vũ khí từ hàm dựng `make` (mỗi lần gọi một bản): một bản sau lưng (song đao thêm bản thứ hai),
   * một hoặc hai bản cầm tay. Chỗ đeo và tư thế cầm theo loại vũ khí của Look.
   */
  private installWeapons(make: () => THREE.Group): void {
    const L = this.look;
    this.backWeapon = make();
    this.mountBack(this.backWeapon, make);
    this.backWeapon.updateMatrix();
    this.backPose.copy(this.backWeapon.matrix);
    this.handWeapons = [];
    const grip = (limb: Limb, w: THREE.Group) => {
      w.rotation.x = Math.PI / 2;
      w.position.set(0, -0.07, 0.015);
      limb.end.name = limb === this.armR ? 'hand.R' : 'hand.L';
      w.name = 'weapon';
      limb.end.add(w);
      w.visible = false;
      this.handWeapons.push(w);
    };
    if (L.weapon !== "none") grip(this.armR, make());
    if (L.weapon === "daggers") grip(this.armL, make());
    if (L.weapon === "talisman") {
      // Pháp ấn lơ lửng trên lòng bàn tay
      this.handWeapons[0].position.set(0, -0.16, 0.12);
      this.handWeapons[0].rotation.set(0, 0, 0);
    }
  }

  /** Gỡ bộ vũ khí đang đeo khỏi cây đối tượng; trả các nhóm đã gỡ để giải phóng. */
  private uninstallWeapons(): THREE.Object3D[] {
    const back = this.backWeapon;
    const out: THREE.Object3D[] = [back, ...this.handWeapons];
    const pair = back.userData.pair as THREE.Object3D | undefined;
    if (pair) out.push(pair);
    for (const o of out) o.parent?.remove(o);
    this.floaters = this.floaters.filter((f) => f !== back);
    this.handWeapons = [];
    return out;
  }

  private mountBack(w: THREE.Group, make: () => THREE.Group): void {
    const L = this.look;
    switch (L.weapon) {
      case "sword":
        if (this.style === 'ice') {
          w.position.set(-.46, .77, -.28);
          w.rotation.z = 2.96;
          break;
        }
        w.position.set(0.12, 0.62, -0.17);
        w.rotation.set(0, 0, 2.55);
        break;
      case "staff":
      case "banner":
        w.position.set(-0.05, 0.1, -0.18);
        w.rotation.set(0, 0, -0.42);
        break;
      case "talisman":
        w.position.set(0, 0.32, -0.3);
        w.rotation.set(0, Math.PI, 0);
        this.floaters.push(w);
        break;
      case "fan":
        w.position.set(0.15, -0.04, 0.06);
        w.rotation.set(0.2, 0, 2.9);
        w.scale.setScalar(0.5);
        break;
      case "daggers": {
        w.position.set(0.1, -0.02, -0.15);
        w.rotation.set(0, 0, 2.1);
        const w2 = make();
        w2.position.set(-0.1, -0.02, -0.15);
        w2.rotation.set(0, 0, -2.1);
        this.chest.add(w2);
        w.userData.pair = w2;
        break;
      }
      case "hammer":
        w.position.set(0.19, -0.05, 0.02);
        w.rotation.set(0, 0, Math.PI - 0.15);
        break;
      case "none":
        break;
    }
    this.chest.add(w);
  }

  private buildExtras(sect: SectDef): void {
    const M = this.M;
    const L = this.look;
    const ex = new Set(L.extras);
    const b = 1; // vóc dáng áp bằng body.scale
    if (ex.has("sash")) {
      // Hai đuôi đai lụa phía trước + dải lụa choàng sau vai bay theo gió
      const silk = new THREE.MeshStandardMaterial({
        color: new THREE.Color(sect.accent).lerp(
          new THREE.Color(0xffffff),
          0.35,
        ),
        side: THREE.DoubleSide,
        roughness: 0.5,
        transparent: true,
        opacity: 0.92,
      });
      for (const s of [-1, 1]) {
        const r = new Ribbon(0.045, 0.5, silk, s * 1.3, 0.6);
        r.mesh.position.set(s * 0.06, 0.02, 0.135);
        this.chest.add(r.mesh);
        this.ribbons.push(r);
        const shawl = new Ribbon(0.07, 1.05, silk, s * 2.1, 1.2, 0.35);
        shawl.mesh.position.set(s * 0.19 * b, 0.48, -0.08);
        this.chest.add(shawl.mesh);
        this.ribbons.push(shawl);
      }
    }
    if (ex.has("cape")) {
      const r = new Ribbon(0.44 * b, 1.05, M.robeDark, 0.4, 0.35, 0.24, 10);
      r.mesh.position.set(0, 0.52, -0.13);
      this.chest.add(r.mesh);
      this.ribbons.push(r);
      for (const s of [-1, 1])
        add(
          this.chest,
          new THREE.SphereGeometry(0.03, 8, 6),
          M.gold,
          s * 0.15 * b,
          0.5,
          -0.07,
        );
    }
    if (ex.has("scarf")) {
      add(
        this.chest,
        new THREE.TorusGeometry(0.075, 0.035, 8, 18)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.9),
        M.trim,
        0,
        0.57,
        0,
      );
      for (const s of [-1, 1]) {
        const r = new Ribbon(0.08, 0.75 + s * 0.12, M.trim, s, 1, 0.3);
        r.mesh.position.set(s * 0.05, 0.56, -0.08);
        this.chest.add(r.mesh);
        this.ribbons.push(r);
      }
    }
    if (ex.has("beads")) {
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const big = i === 0;
        add(
          this.chest,
          new THREE.SphereGeometry(big ? 0.032 : 0.02, 8, 6),
          big ? M.gold : M.wood,
          Math.sin(a) * 0.13 * b,
          0.47 - (1 + Math.cos(a)) * 0.09,
          Math.cos(a) * 0.11 + 0.02,
        );
      }
    }
    if (ex.has("kasaya")) {
      // Cà sa vắt chéo từ vai trái xuống hông phải
      for (const z of [0.142, -0.142]) {
        const band = add(
          this.chest,
          new THREE.BoxGeometry(0.11, 0.62, 0.012),
          M.trim,
          0.02,
          0.28,
          z,
        );
        band.rotation.z = z > 0 ? 0.62 : -0.62;
      }
      add(
        this.chest,
        new THREE.TorusGeometry(0.03, 0.008, 6, 12),
        M.gold,
        -0.1,
        0.4,
        0.15,
      );
    }
    if (ex.has("talismans")) {
      const paper = new THREE.MeshStandardMaterial({
        map: paintingTexture("glyph", 0xe8c050, this.assets),
        side: THREE.DoubleSide,
        roughness: 0.9,
      });
      for (let i = 0; i < 3; i++) {
        const r = new Ribbon(0.05, 0.18, paper, i * 1.7, 0.6, 0.05, 3);
        r.mesh.position.set(-0.12 + i * 0.03, 0.0, 0.1 - i * 0.04);
        this.chest.add(r.mesh);
        this.ribbons.push(r);
      }
      for (let i = 0; i < 4; i++) {
        const t = add(
          this.chest,
          new THREE.PlaneGeometry(0.07, 0.19),
          paper,
          0,
          0,
          0,
        );
        t.userData.slot = i;
        this.floaters.push(t);
      }
    }
    if (ex.has("orbs")) {
      this.orbs = new THREE.Group();
      this.orbs.position.y = 1.1;
      const soul = new THREE.MeshStandardMaterial({
        color: 0x9be36a,
        emissive: 0x7bd84a,
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0.85,
      });
      for (let i = 0; i < 3; i++) {
        const o = add(this.orbs, new THREE.SphereGeometry(0.06, 12, 10), soul);
        o.castShadow = false;
        const a = (i / 3) * Math.PI * 2;
        o.position.set(
          Math.cos(a) * 0.55,
          Math.sin(i * 2) * 0.15,
          Math.sin(a) * 0.55,
        );
        for (let k = 1; k <= 3; k++) {
          const tail = add(
            this.orbs,
            new THREE.SphereGeometry(0.045 - k * 0.011, 8, 6),
            soul,
          );
          tail.castShadow = false;
          const ak = a - k * 0.18;
          tail.position.set(
            Math.cos(ak) * 0.55,
            o.position.y,
            Math.sin(ak) * 0.55,
          );
        }
      }
      this.root.add(this.orbs);
    }
    if (ex.has("shoulderPads")) {
      for (const limb of [this.armL, this.armR]) {
        for (let i = 0; i < 3; i++) {
          const p = add(
            limb.upper,
            new THREE.SphereGeometry(
              0.1 - i * 0.012,
              14,
              8,
              0,
              Math.PI * 2,
              0,
              Math.PI * 0.45,
            ).scale(1.05, 0.7, 1),
            i === 0 ? M.steel : M.leather,
            0,
            0.03 - i * 0.045,
            0,
          );
          p.rotation.z = (limb === this.armL ? 1 : -1) * 0.15;
        }
      }
    }
    if (ex.has("apron")) {
      add(
        this.hips,
        new THREE.BoxGeometry(0.3 * b, 0.62, 0.015).translate(0, -0.31, 0),
        M.leather,
        0,
        0.1,
        0.17 * b,
      );
      add(
        this.chest,
        new THREE.BoxGeometry(0.24 * b, 0.32, 0.015),
        M.leather,
        0,
        0.32,
        0.15,
      );
    }
    if (ex.has("pendant")) {
      // Ngọc bội và tua treo ở đai: khớp ở đầu dây, lay theo gió.
      const pv = new THREE.Group();
      pv.position.set(0.09, 0.03, 0.12);
      this.chest.add(pv);
      add(pv, new THREE.CylinderGeometry(0.004, 0.004, 0.1, 4), M.trim, 0, -0.05, 0);
      add(pv, new THREE.TorusGeometry(0.025, 0.012, 8, 14), M.jade, 0, -0.115, 0);
      add(pv, new THREE.ConeGeometry(0.016, 0.1, 8), M.trim, 0, -0.19, 0).rotation.x = Math.PI;
      markSwing(pv, { kind: "tassel", len: 0.22 });
    }
    if (ex.has("gourd")) {
      // Bầu rượu treo ở hông, khớp ở dây buộc trên miệng bầu.
      const pv = new THREE.Group();
      pv.position.set(-0.17 * b, 0.03, 0.05);
      this.chest.add(pv);
      markSwing(pv, { kind: "charm", len: 0.18 });
      const g = new THREE.Group();
      g.position.set(0, -0.05, 0);
      g.rotation.z = 0.25;
      pv.add(g);
      add(g, new THREE.SphereGeometry(0.06, 12, 10), M.wood, 0, -0.1, 0);
      add(g, new THREE.SphereGeometry(0.042, 12, 10), M.wood, 0, -0.02, 0);
      add(
        g,
        new THREE.CylinderGeometry(0.012, 0.016, 0.04, 8),
        M.trim,
        0,
        0.03,
        0,
      );
      add(
        g,
        new THREE.TorusGeometry(0.04, 0.006, 4, 12).rotateX(Math.PI / 2),
        M.trim,
        0,
        -0.055,
        0,
      );
    }
  }

  private buildFlyingSword(sect: SectDef): THREE.Mesh {
    const accent = new THREE.Color(sect.accent);
    const col = new THREE.Color(sect.color).lerp(
      new THREE.Color(0xffffff),
      0.45,
    );
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xe8f0ff,
      emissive: col,
      emissiveIntensity: 1.1,
      metalness: 0.85,
      roughness: 0.15,
    });
    const shape = new THREE.Shape();
    shape.moveTo(-0.13, -1.05);
    shape.lineTo(0.13, -1.05);
    shape.lineTo(0.13, 0.85);
    shape.lineTo(0, 1.35);
    shape.lineTo(-0.13, 0.85);
    shape.closePath();
    const blade = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.03,
      bevelSegments: 1,
    })
      .translate(0, 0, -0.0125)
      .rotateX(-Math.PI / 2);
    add(this.sword, blade, bladeMat);
    add(
      this.sword,
      new THREE.BoxGeometry(0.035, 0.03, 2.0).translate(0, 0.03, 0.1),
      this.M.gold,
    );
    add(
      this.sword,
      new THREE.BoxGeometry(0.6, 0.08, 0.1),
      this.M.gold,
      0,
      0,
      -1.1,
    );
    for (const s of [-1, 1])
      add(
        this.sword,
        new THREE.SphereGeometry(0.05, 8, 6),
        this.M.jade,
        s * 0.32,
        0,
        -1.1,
      );
    add(
      this.sword,
      new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8).rotateX(Math.PI / 2),
      this.M.leather,
      0,
      0,
      -1.37,
    );
    add(
      this.sword,
      new THREE.SphereGeometry(0.06, 8, 6),
      this.M.gold,
      0,
      0,
      -1.62,
    );
    // Vệt sáng kéo sau
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 128;
    const x = c.getContext("2d")!;
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(c);
    const trailMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: accent.clone().lerp(col, 0.5),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const trail = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 3)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, -2.6),
      trailMat,
    );
    this.sword.add(trail);
    this.sword.position.y = -0.05;
    return trail;
  }

  // ======================= Điều khiển =======================

  /**
   * Vung vũ khí (đánh thường / ra chiêu): lấy đà → ra đòn → thu đòn theo `ATTACK_PHASES` của loại vũ khí (4.3).
   * Enhance_Glow bùng sáng khi vào pha ra đòn (3.10).
   */
  playAttack(variant?: 1 | 2): void {
    this.attackPh = phasesFor(this.look.weapon);
    this.attackE = 0;
    this.attackScale = 1;
    this.attackN = variant ?? (this.attackN % 2 + 1);
    this.drawnT = DRAWN_TIME;
  }

  /** Đòn đang chạy: thời gian đã qua và bảng pha, cho `scheduleImpact`; `null` khi không đánh. */
  attackTiming(): { elapsed: number; phases: Readonly<AttackPhases> } | null {
    return this.attackE >= 0 ? { elapsed: this.attackE, phases: this.attackPh } : null;
  }

  /** Chớp đỏ khi trúng đòn. */
  flashHit(): void {
    this.hitT = 0.15;
    this.pushExpression("pain", PAIN_TIME);
  }

  /**
   * Treo một lớp Expression trong `dur` giây (Infinity = tới khi `clearExpression`). Cùng nét thì gia hạn
   * thay vì thêm lớp mới. Nét hiện ra là lớp còn hạn có ưu tiên cao nhất (4.19).
   */
  pushExpression(e: Expression, dur: number): void {
    const until = this.exprClock + dur;
    const l = this.exprLayers.find((x) => x.e === e);
    if (l) l.until = Math.max(l.until, until);
    else this.exprLayers.push({ e, until });
  }

  /** Gỡ lớp Expression `e` (ví dụ `focus` khi hết vận công). */
  clearExpression(e: Expression): void {
    this.exprLayers = this.exprLayers.filter((x) => x.e !== e);
  }

  /** Seed lịch chớp mắt theo id nhân vật để các nhân vật không chớp đồng loạt (4.18). */
  setBlinkSeed(seed: number): void {
    this.blinkSeed = seed | 0;
  }

  /** Mỗi khung: gỡ lớp hết hạn, thêm `blink` theo lịch, đổi ô atlas khi nét thay đổi. */
  private updateExpression(dt: number, dead: boolean): void {
    this.exprClock += dt;
    const now = this.exprClock;
    if (dead) this.pushExpression("down", Infinity);
    else if (this.exprLayers.some((x) => x.e === "down"))
      this.clearExpression("down");
    if (this.exprLayers.some((x) => x.until <= now))
      this.exprLayers = this.exprLayers.filter((x) => x.until > now);
    let e = this.exprOverride ?? activeExpression(this.exprLayers, now);
    if (e === "neutral" && blinkingAt(this.blinkSeed, now)) e = "blink";
    if (e !== this.expr) this.applyExpression(e);
  }

  // Các hàm của CharacterView chưa có hiệu ứng; các task sau điền (ngoại hình, trang bị, phát sáng, phản hồi trúng đòn).
  /**
   * Đổi ngoại hình (1.12): chiều cao, vóc dáng chỉ đổi `body.scale`; màu chỉ đổi vật liệu và texture
   * (atlas lấy từ RefCache nên đổi qua lại không vẽ lại); chỉ dựng lại phần đầu khi đổi giới tính,
   * khuôn mặt hoặc kiểu tóc.
   */
  setAppearance(ap: Appearance): void {
    const prev = this.ap;
    if (prev && sameAppearance(prev, ap)) return;
    this.ap = { ...ap };
    this._look = resolveLook(this.sect, ap, this.npcStyle);
    this.applyColors();
    this.applyBody();
    if (
      !prev ||
      prev.gender !== ap.gender ||
      prev.face !== ap.face ||
      prev.hair !== ap.hair
    )
      this.rebuildHead();
    // Mũ và áo có biến thể theo giới tính (2.6).
    if (prev && prev.gender !== ap.gender)
      for (const s of ["head", "body"] as const) if (this.gearParts[s]) this.queueGear(s);
  }

  /**
   * Ép nét mặt bằng tay (Showroom). `null` hoặc `neutral` trả về chọn tự động theo lớp Expression
   * và lịch chớp mắt.
   */
  setExpression(e: Expression | null): void {
    this.exprOverride = e === "neutral" ? null : e;
    this.applyExpression(e ?? "neutral");
  }

  /** Đổi nét mặt (1.18): chọn ô atlas qua `uExpr`, khe mắt cắt con ngươi theo Expression. */
  private applyExpression(e: Expression): void {
    this.expr = e;
    this.faceU.uExpr.value = exprIndex(e);
    const L = this._look;
    const face = FACES[L.gender][L.face] ?? FACES[L.gender][0];
    const feats = faceFeatures(face, L.gender, e);
    for (const eye of this.eyes) {
      const fe = feats.eyes.find((f) => f.side === eye.side)!;
      const w = irisWindow(fe);
      eye.disc.visible = w !== null;
      if (!w) continue;
      const u = eye.mat.userData.eyeU as {
        uMask: { value: THREE.Vector4 };
        uTilt: { value: number };
      };
      u.uMask.value.set(
        (w.cx - eye.cx) * eye.mx,
        -(w.cy - eye.cy) * eye.my,
        w.rx * eye.mx,
        w.ry * eye.my,
      );
      u.uTilt.value = eye.side * w.tilt;
    }
  }

  /**
   * Xoay con ngươi quanh tâm hốc mắt (1.19, cho Look_At ở 4.17): `yaw` dương nhìn sang +X của mặt,
   * `pitch` dương nhìn xuống; mỗi góc kẹp trong ±15°. Đĩa luôn song song mặt da nên không chìm vào sọ.
   */
  setEyeLook(yaw: number, pitch: number): void {
    const M = EYE_SOCKET.maxTurn;
    this.eyeYaw = THREE.MathUtils.clamp(yaw, -M, M);
    this.eyePitch = THREE.MathUtils.clamp(pitch, -M, M);
    const d = EYE_SOCKET.rs + EYE_SOCKET.lift;
    for (const eye of this.eyes) {
      eye.pivot.rotation.set(this.eyePitch, this.eyeYaw, 0);
      eye.disc.rotation.set(-this.eyePitch, -this.eyeYaw, 0, "YXZ");
      const u = eye.mat.userData.eyeU as { uOff: { value: THREE.Vector2 } };
      u.uOff.value.set(
        d * Math.sin(this.eyeYaw),
        -d * Math.sin(this.eyePitch) * Math.cos(this.eyeYaw),
      );
    }
  }

  /** Có mũ trên đầu (ô mũ có hình, task trang bị gọi): tóc theo `HairDef.underHat` (1.17). */
  setHatWorn(on: boolean): void {
    if (on === this.hatWorn) return;
    this.hatWorn = on;
    this.rebuildHead();
  }

  // ======================= Equipment_Visual (2.4 đến 2.8) =======================

  /**
   * Đổi hình trang bị theo `pvis` (2.4): chỉ các ô `diffGear` báo đổi được dựng lại, mỗi ô một job trong
   * BuildQueue; phần cũ chỉ gỡ khi phần mới đã dựng xong nên không có khung hình trống. Lần nhận đầu tiên
   * dựng cả ô vũ khí trống (vũ khí bậc 1 sau lưng, 2.5). Nhẫn `epic` (2.7) bật đốm sáng ở tay phải ngay.
   */
  setGear(v: GearVis): void {
    const first = this.gearVis === null;
    const changed = diffGear(this.gearVis, v);
    if (first && !changed.includes("weapon")) changed.push("weapon");
    this.gearVis = { ...v };
    this.setRingGlow(v.ring === 1);
    this.setGlow(v.e);
    for (const s of changed) this.queueGear(s);
  }

  private queueGear(slot: VisualSlot): void {
    if (slot === "weapon" && (this.look.weapon === "none" || this.look.weapon === "hammer")) return;
    const token = ++this.gearToken[slot];
    buildQueue.push(() => {
      if (this.disposed || token !== this.gearToken[slot]) return;
      this.buildGearSlot(slot);
    });
  }

  /** Dựng phần hình mới của ô `slot` rồi thay phần cũ trong cùng một lần gọi. */
  private buildGearSlot(slot: VisualSlot): void {
    const id = this.gearVis?.[GEAR_FIELD[slot]] ?? null;
    const { vis, fallback } = slotVisual(slot, id, this.sect.id);
    if (fallback && vis)
      console.warn(
        `Equipment_Visual: không có hình "${id}" cho ô ${slot} trong Visual_Catalog, dùng hình bậc gần nhất "${vis.id}"`,
      );
    const gender = this._look.gender;
    const cur = this.gearParts[slot];
    if (vis && cur && cur.visId === vis.id && cur.gender === gender) return;
    if (!vis && !cur) return;
    const kit = vis ? new GearKit(this.M, this.sect.accent) : null;
    let next: GearPart | undefined;
    if (vis && kit) {
      try {
        next = this.makeGearPart(slot, vis, gender, kit);
      } catch (e) {
        this.releaseKit(kit);
        throw e;
      }
    }
    // Phần mới đã xong: gỡ phần cũ, gắn phần mới.
    if (slot === "weapon") {
      // Nhóm glow gỡ khỏi bộ cũ trước để không bị giải phóng cùng; gắn lại vào bộ mới ở cuối hàm.
      this.glow.detach();
      const old = this.uninstallWeapons();
      const oldLease = cur?.kit.lease ?? null;
      if (next && kit) this.installWeapons(() => buildGearWeapon(vis!, kit));
      this.setDrawn(this.drawnOn);
      this.disposeObjects(old, oldLease);
      if (cur) this.releaseKit(cur.kit);
    } else {
      if (cur) this.detachGear(slot, cur);
      if (next) this.attachGear(slot, next);
    }
    if (next) {
      for (const m of next.kit.mats) this.registerMat(m, slot === "weapon" ? this.glow.rim : this.rim);
      this.gearParts[slot] = next;
    } else delete this.gearParts[slot];
    if (slot === "weapon") this.attachGlow();
    if (slot === "head") this.setHatWorn(!!next);
    this.collectSwings();
  }

  private makeGearPart(slot: VisualSlot, vis: VisualDef, gender: Gender, kit: GearKit): GearPart {
    const part: GearPart = { visId: vis.id, gender, kit, mounts: [] };
    const mount = (parent: THREE.Object3D, o: THREE.Object3D) => {
      o.userData.gearParent = parent;
      part.mounts.push(o);
    };
    switch (slot) {
      case "weapon":
        // Các bản vũ khí dựng ngay lúc thay (cùng job, cùng `kit`) trong `buildGearSlot`.
        break;
      case "head": {
        const hat = buildHat(vis, gender, kit);
        hat.position.y = SKULL.cy;
        mount(this.head, hat);
        break;
      }
      case "body": {
        const b = buildBodyGear(vis, gender, this.sect.color, this.sect.accent, kit);
        // Phủ thân theo độ hẹp thân nữ của `torso` (vóc dáng, chiều cao đã có trong body.scale).
        b.chest.scale.x = this.torso.scale.x;
        mount(this.chest, b.chest);
        mount(this.armL.upper, b.armL);
        mount(this.armR.upper, b.armR);
        const front = this.panels.find((p) => p.userData.side === 1);
        const back = this.panels.find((p) => p.userData.side === -1);
        if (front) mount(front, b.panelF);
        if (back) mount(back, b.panelB);
        part.skin = b.skin;
        break;
      }
      case "feet":
        for (const leg of [this.legL, this.legR]) {
          const f = buildFeetGear(vis, kit);
          mount(leg.lower, f.shin);
          mount(leg.end, f.foot);
        }
        break;
    }
    return part;
  }

  private attachGear(slot: VisualSlot, part: GearPart): void {
    for (const o of part.mounts) (o.userData.gearParent as THREE.Object3D).add(o);
    if (slot === "body" && part.skin) this.applySkin(part.skin);
    if (slot === "feet") for (const m of this.bootBase) m.visible = false;
  }

  private detachGear(slot: VisualSlot, part: GearPart): void {
    for (const o of part.mounts) o.parent?.remove(o);
    if (slot === "body") this.applySkin(this.baseSkin);
    if (slot === "feet") for (const m of this.bootBase) m.visible = true;
    this.disposeObjects(part.mounts, part.kit.lease);
    this.releaseKit(part.kit);
  }

  /** Áo: đổi texture thân áo, viền, áo trong; vạt áo và tay áo giữ lưới cũ nên vẫn biến dạng theo vải. */
  private applySkin(s: RobeSkin): void {
    const M = this.M;
    M.robe.map = s.robe;
    M.trim.map = s.trim;
    M.inner.map = s.inner ?? this.baseSkin.inner;
    M.robeDark.color.setHex(s.dark);
    if (s !== this.baseSkin) M.robeDark.color.multiplyScalar(0.75);
  }

  /** Nhẫn `epic` (2.7): đốm sáng nhỏ ở bàn tay phải. */
  private setRingGlow(on: boolean): void {
    if (on === !!this.ringSprite) return;
    if (on) {
      const mat = new THREE.SpriteMaterial({
        map: ringGlowTexture(this.assets),
        color: 0xd9b8ff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
      const s = new THREE.Sprite(mat);
      s.position.set(0.012, -0.06, 0.02);
      s.scale.setScalar(0.09);
      s.visible = !this.stealthOn;
      this.armR.end.add(s);
      this.ringSprite = s;
    } else {
      const s = this.ringSprite!;
      s.parent?.remove(s);
      s.material.dispose();
      this.ringSprite = null;
    }
  }

  /**
   * Giải phóng các nhóm đã gỡ: hình học riêng dispose, hình học dùng chung (của `lease`, của model) giữ lại;
   * vật liệu riêng (không thuộc bộ vật liệu gốc) bỏ đăng ký và dispose.
   */
  private disposeObjects(objs: readonly THREE.Object3D[], lease: AssetLease | null): void {
    const mats = new Set<THREE.Material>();
    for (const root of objs)
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const g = o.geometry as THREE.BufferGeometry;
          if (!lease?.holds(g) && !this.assets.holds(g) && !this.headLease.holds(g)) g.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            if (!this.baseMats.has(m)) mats.add(m);
        } else if (o instanceof THREE.Sprite) mats.add(o.material);
      });
    for (const m of mats) {
      this.unregisterMat(m);
      m.dispose();
    }
  }

  /** Trả vật liệu và tham chiếu bộ đệm của một bộ dựng. */
  private releaseKit(kit: GearKit): void {
    for (const m of kit.mats) {
      this.unregisterMat(m);
      m.dispose();
    }
    kit.lease.releaseAll();
  }

  /** Đăng ký vật liệu cho viền sáng, chớp trúng đòn và tàng hình; vật liệu mới nhận trạng thái hiện tại. */
  private registerMat(m: THREE.Material, rim: THREE.Color = this.rim): void {
    if (!(m instanceof THREE.MeshStandardMaterial) || this.materials.includes(m)) return;
    this.materials.push(m);
    this.emissiveBase.set(m, m.emissive.clone());
    this.opacityBase.set(m, { o: m.opacity, t: m.transparent });
    if (m !== this.M.glow && !this.irisMats.includes(m)) addRim(m, rim);
    if (this.stealthOn) {
      m.transparent = true;
      m.opacity = 0.3;
    }
    if (this.flashing) m.emissive.setRGB(0.8, 0.06, 0.04);
  }

  private unregisterMat(m: THREE.Material): void {
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    const i = this.materials.indexOf(m);
    if (i >= 0) this.materials.splice(i, 1);
    this.emissiveBase.delete(m);
    this.opacityBase.delete(m);
  }

  /** Ô đang hiển thị hình gì (Showroom, debug): id hình hoặc null = trang phục cơ bản. */
  gearShown(slot: VisualSlot): string | null {
    return this.gearParts[slot]?.visId ?? null;
  }

  // ======================= Enhance_Glow (Yêu cầu 3) =======================

  /**
   * Đổi mốc Enhance_Glow theo cấp cường hóa vũ khí `e` (3.2 đến 3.4). Áp ngay trong khung hình nhận `pvis` (3.5):
   * viền và emissive đổi trên vật liệu đang có, hạt và hào quang đổi ở `update` kế tiếp.
   */
  setGlow(e: number): void {
    this.glow.setLevel(e);
  }

  /** Bùng sáng khi vào pha phóng (3.10): emissive nhân `releaseFlash`, trả về mức của mốc sau 0,3 giây. */
  flashGlow(): void {
    this.glow.flash();
  }

  /** Hiệu ứng lên mốc Enhance_Glow mới trên model (3.8). */
  glowUp(): void {
    this.glow.burst();
  }

  /**
   * Gắn nhóm glow vào bộ vũ khí hiện tại (con của từng bản vũ khí nên đi theo tay, lưng, 3.9) và phi kiếm;
   * vật liệu nhận emissive là vật liệu riêng của vũ khí trang bị cùng lưỡi phi kiếm.
   */
  private attachGlow(): void {
    const copies: THREE.Object3D[] = [];
    if (this.look.weapon !== "none") {
      copies.push(this.backWeapon, ...this.handWeapons);
      const pair = this.backWeapon.userData.pair as THREE.Object3D | undefined;
      if (pair) copies.push(pair);
    }
    this.glow.attach(copies, this.sword, [this.swordTrail]);
    const mats = [...(this.gearParts.weapon?.kit.mats ?? []), this.swordBladeMat];
    this.glow.setTargets(mats, (m) => this.emissiveBase.get(m) ?? m.emissive);
  }

  /**
   * Gió tác động lên model (2.11, 2.13): `null` dùng gió cảnh `sceneWind` do game đặt mỗi khung hình.
   * `sheltered` (đứng dưới mái, `isSheltered` của 5.15) nhân sức gió với `SHELTER_WIND`.
   */
  setWind(w: Wind | null, sheltered = false): void {
    this.windOwn = w ? { ...w } : null;
    this.sheltered = sheltered;
  }

  /**
   * Đổi mức chi tiết (Yêu cầu 15.5, 15.6). `reduced` bỏ biến dạng vải CPU (Ribbon, vạt áo) và mô phỏng gió,
   * thay bằng dao động sin theo sức gió, không tính va chạm (2.15); `proxy` thay thân
   * bằng khối 2 lưới màu phái. Khối proxy dựng qua BuildQueue lần đầu; tới khi xong vẫn giữ mức cũ,
   * nên không có khung hình trống.
   */
  setLod(l: Lod): void {
    if (l === this.wantLod) return;
    this.wantLod = l;
    if (l === "proxy" && !this.proxy) {
      if (!this.proxyQueued) {
        this.proxyQueued = true;
        buildQueue.push(() => {
          this.proxyQueued = false;
          if (this.disposed) return;
          this.buildProxy();
          this.applyLod(this.wantLod);
        });
      }
      return;
    }
    this.applyLod(l);
  }

  private buildProxy(): void {
    const g = new THREE.Group();
    const [bodyCol, headCol] = this.proxyColors;
    for (const [geo, col] of [
      [PROXY_BODY, bodyCol],
      [PROXY_HEAD, headCol],
    ] as const) {
      const m = new THREE.Mesh(geo, proxyMat(col));
      m.castShadow = true;
      g.add(m);
    }
    g.visible = false;
    this.proxy = g;
    this.root.add(g);
  }

  private applyLod(l: Lod): void {
    if (l !== this.lod) {
      if (l !== "full") {
        this.curFidget = null;
        this.nextFidgetAt = 0;
        this.idleClock = 0;
        this.setEyeLook(0, 0);
        if (this.expr !== "neutral") this.applyExpression("neutral");
        // Giản lược: vải về dáng phẳng gốc rồi chỉ lay bằng xoay cả mảnh (2.15).
        for (const r of this.ribbons) r.restFlat();
        for (const sk of this.skirts) {
          const P = sk.mesh.geometry.attributes.position as THREE.BufferAttribute;
          (P.array as Float32Array).set(sk.base);
          P.needsUpdate = true;
          sk.mesh.geometry.computeVertexNormals();
        }
      } else {
        for (const r of this.ribbons) r.mesh.rotation.set(0, 0, 0);
      }
      for (const s of this.swings) s.chain.invalidate();
    }
    this.lod = l;
    const p = l === "proxy";
    this.body.visible = !p;
    if (this.proxy) this.proxy.visible = p && !this.stealthOn;
    if (p) this.sword.visible = false;
  }
  /** Đẩy thân trên theo hướng (dirX, dirZ) khi trúng đòn (4.10); bù về 0 trong KNOCK_DUR giây. */
  knock(dirX: number, dirZ: number): void {
    const len = Math.hypot(dirX, dirZ);
    if (!(len > 1e-4)) return;
    const yaw = (this.root.parent?.rotation.y ?? 0) + this.hips.rotation.y;
    const scale = len * this._look.build;
    this.knockDirX = (dirX * Math.cos(yaw) - dirZ * Math.sin(yaw)) / scale;
    this.knockDirZ = (dirZ * Math.cos(yaw) + dirX * Math.sin(yaw)) / scale;
    this.knockT = 0;
  }
  /** Tua phần còn lại của lấy đà và ra đòn `s` lần cho khung trúng khớp lúc hiện số sát thương (4.4); thu đòn chạy thường. */
  setTimeScale(s: number): void {
    if (this.attackE >= 0 && s > 0 && Number.isFinite(s)) this.attackScale = s;
  }

  /**
   * Giải phóng hình học và vật liệu riêng của model; texture và hình học dùng chung (RefCache)
   * chỉ được trả tham chiếu, bộ đệm tự dispose khi không còn model nào giữ.
   */
  dispose(): void {
    this.disposed = true;
    // Nhóm glow và vệt vung dùng vật liệu chung: gỡ và giải phóng riêng trước.
    this.regalia.dispose();
    this.glow.dispose();
    // Phần trang bị giữ hình học dùng chung qua lease riêng: gỡ và trả trước.
    for (const slot of VISUAL_SLOTS) {
      const part = this.gearParts[slot];
      if (!part) continue;
      if (slot === "weapon") {
        this.disposeObjects(this.uninstallWeapons(), part.kit.lease);
        this.releaseKit(part.kit);
      } else this.detachGear(slot, part);
      delete this.gearParts[slot];
    }
    this.setRingGlow(false);
    // Khối proxy dùng hình học và vật liệu chung: gỡ ra trước để không bị dispose.
    if (this.proxy) this.root.remove(this.proxy);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (!this.assets.holds(o.geometry) && !this.headLease.holds(o.geometry))
          o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(
          (m) => m.dispose(),
        );
      }
    });
    for (const m of this.materials) m.dispose();
    this.assets.releaseAll();
    this.headLease.releaseAll();
    this.faceLease.releaseAll();
    this.irisLease.releaseAll();
  }

  private setStealth(on: boolean): void {
    if (on === this.stealthOn) return;
    this.stealthOn = on;
    if (this.ringSprite) this.ringSprite.visible = !on;
    for (const m of this.materials) {
      const b = this.opacityBase.get(m)!;
      m.transparent = on || b.t;
      m.opacity = on ? 0.3 : b.o;
      m.needsUpdate = true;
    }
  }

  private setDrawn(on: boolean): void {
    this.drawnOn = on;
    for (const w of this.handWeapons) w.visible = on;
    this.backWeapon.visible = !on || this.look.weapon === "talisman";
    const pair = this.backWeapon.userData.pair as THREE.Object3D | undefined;
    if (pair) pair.visible = !on;
  }

  update(dt: number, a: AnimInput, time: number): void {
    this.setStealth(!!a.stealth);
    const rest = a.meditation && a.grounded && !a.flying && !a.casting && !a.combat && !a.dead && !a.seated && a.speed<0.05 && this.attackE<0;
    this.meditate = THREE.MathUtils.damp(this.meditate,rest?1:0,rest?4:9,dt);
    this.regalia.update(dt,time,a.level ?? 1,this.lod==="full" && !a.stealth && !a.dead,
      !!a.casting || this.meditate>.2,a.grounded && !a.flying && !a.seated);
    if (dt <= 0 && !this.snapNext) return;
    this.hitT = Math.max(0, this.hitT - dt);
    // Đẩy thân trên tiến đồng hồ; dt = 0 (dừng hình) không cộng.
    if (this.knockT < KNOCK_DUR && dt > 0) this.knockT = Math.min(KNOCK_DUR, this.knockT + dt);
    const flashing = this.hitT > 0;
    if (flashing !== this.flashing) {
      this.flashing = flashing;
      for (const m of this.materials) {
        if (flashing) m.emissive.setRGB(0.8, 0.06, 0.04);
        else m.emissive.copy(this.emissiveBase.get(m)!);
      }
    }

    // NPC thỉnh thoảng làm động tác riêng (thợ rèn quai búa).
    if (this.npcStyle === "smith" && !a.talking && !a.dead) {
      this.npcTimer -= dt;
      if (this.npcTimer <= 0) {
        this.npcTimer = 2.2 + Math.random() * 2;
        this.playAttack();
      }
    }

    if (MOTION_TIERS[this.lod].expression) this.updateExpression(dt, !!a.dead);
    else this.exprClock += dt;

    this.deadBlend +=
      ((a.dead ? 1 : 0) - this.deadBlend) * (1 - Math.exp(-5 * dt));
    const flying = a.flying && !a.dead;
    const clip = pickTransition((this.flyBlend > 0 && !flying) || this.flyBlend >= 1 ? "fly" : "walk", flying ? "fly" : "walk", false);
    if (clip === "flyOn") this.flyBlend = transitionProgress(clip, this.flyBlend * FLY_ON + dt);
    if (clip === "flyOff") this.flyBlend = 1 - transitionProgress(clip, (1 - this.flyBlend) * FLY_OFF + dt);
    const anchor = this.root.parent instanceof THREE.Group ? this.root.parent : this.root;
    const facing = this.lookCands?.forwardYaw ?? anchor.rotation.y;
    if (this.lod === "proxy") {
      // Khối đơn giản: chỉ giữ ngã khi trọng thương và ẩn khi tàng hình, bỏ toàn bộ tư thế.
      this.root.rotation.x = (-Math.PI / 2) * this.deadBlend;
      this.root.position.y = 0.2 * this.deadBlend + (a.seatHeight ?? 0);
      if (this.proxy) this.proxy.visible = !this.stealthOn;
      this.glow.update(dt, { lod: "proxy", stealth: this.stealthOn, swinging: false, hand: null });
      return;
    }
    this.drawnT = Math.max(0, this.drawnT - dt);
    const drawn =
      (this.drawnT > 0 || !!a.casting || this.npcStyle === "smith") &&
      !a.dead &&
      this.look.weapon !== "none";

    const run = a.flying ? 0 : Math.min(1, a.speed / 6.5);
    const air = !a.grounded && !a.flying ? 1 : 0;
    // Nhịp bước tỉ lệ nghịch với sải chân (4.11), theo công thức thiết kế `speed · dt / stride`.
    const stride = strideLen(this._look.height);
    const walkIdle = 3.2 * 0.4; // đứng yên vẫn khẽ dao động như cũ
    const walkRun = stride > 0 ? a.speed / stride : 0;
    this.phase += dt * (run > 0.05 ? walkRun : walkIdle);
    const ph = this.phase * Math.PI; // One step advances half a cycle.
    const T = this.tgt;
    Object.assign(T, ZERO_POSE);

    // ---- Đứng: thở, tay hơi dang, đầu nhìn quanh chậm
    const breathe = Math.sin(time * 1.9);
    T.bob = breathe * 0.008;
    T.chestX = breathe * 0.015;
    T.shLZ = -0.1 - breathe * 0.015;
    T.shRZ = 0.1 + breathe * 0.015;
    T.elbL = -0.18;
    T.elbR = -0.18;
    T.kneeL = 0.06;
    T.kneeR = 0.04;
    T.legLZ = -0.04;
    T.legRZ = 0.05;
    T.headY = Math.sin(time * 0.37) * 0.25 * (1 - run);
    T.headX = Math.sin(time * 0.53) * 0.05;
    if (this.npcStyle) this.npcIdle(T, time);
    // Tư thế chờ của phái / NPC (4.14) và fidget (4.15): chỉ áp khi đứng yên, không đang đánh / vận công,
    // tắt ở LOD 'reduced'.
    const idling = run <= 0.02 && !a.flying && !air && !a.casting && !a.combat && !a.dead && this.attackE < 0;
    if (idling && MOTION_TIERS[this.lod].basePose) {
      this.idleClock += dt;
      // Áp base của phái (nếu người chơi) hoặc của NPC.
      const base = this.npcStyle ? undefined : SECT_IDLE[this.sect.id]?.base(time);
      if (base) {
        for (const k of Object.keys(base) as (keyof Pose)[]) T[k] += (base[k] as number) ?? 0;
      }
      // Fidget: lên lịch và nội suy theo u ∈ [0, 1].
      const fidgets = this.npcStyle || !MOTION_TIERS[this.lod].fidget ? null : SECT_IDLE[this.sect.id]?.fidgets ?? null;
      if (fidgets && fidgets.length > 0) {
        if (!this.nextFidgetAt) {
          this.nextFidgetAt = nextFidget(this.blinkSeed ^ 0x9d2c5680, this.fidgetK, fidgets.length).wait;
        }
        if (!this.curFidget && this.idleClock >= this.nextFidgetAt) {
          const n = nextFidget(this.blinkSeed ^ 0x9d2c5680, this.fidgetK, fidgets.length);
          this.curFidget = { index: n.index, started: this.idleClock, dur: fidgets[n.index].dur };
        }
        if (this.curFidget) {
          const u = (this.idleClock - this.curFidget.started) / this.curFidget.dur;
          if (u >= 1) {
            this.fidgetK++;
            this.nextFidgetAt =
              this.idleClock +
              nextFidget(this.blinkSeed ^ 0x9d2c5680, this.fidgetK, fidgets.length).wait;
            this.curFidget = null;
          } else {
            const d = fidgets[this.curFidget.index].pose(u, time);
            for (const k of Object.keys(d) as (keyof Pose)[]) T[k] += (d[k] as number) ?? 0;
          }
        }
      }
    } else {
      // Rời idle: huỷ fidget đang chạy; AnimBlender sẽ trộn mượt sang trạng thái mới (4.15).
      this.curFidget = null;
      this.idleClock = 0;
      this.nextFidgetAt = 0;
    }
    // Trạng thái combat (4.16): theo dõi để quyết định thủ thế.
    const inCombatNow = this.attackE >= 0 || !!a.casting || !!a.combat;
    if (inCombatNow && !this.wasInCombat) this.wasInCombat = true;
    if (!inCombatNow && this.wasInCombat) {
      this.lastCombatAt = time;
      this.wasInCombat = false;
    } else if (inCombatNow) {
      this.lastCombatAt = Number.POSITIVE_INFINITY;
    }
    const stance = stanceAt(time, this.lastCombatAt, inCombatNow);
    const sheathing = !stance.stance && stance.sheathing < 1;
    const weaponInHand = drawn || stance.stance || (sheathing && stance.sheathing < 0.5);
    const hold = weaponHold(stance, this.flyBlend > 0);
    this.setDrawn(hold !== "fly" && weaponInHand);
    if (drawn || stance.stance) this.readyStance(T);
    if (sheathing) {
      // Cất vũ khí trong 0,4 giây: tay phải vòng ra sau, vũ khí đổi tay → lưng ở giữa clip.
      const reach = Math.sin(stance.sheathing * Math.PI);
      T.shRX = THREE.MathUtils.lerp(T.shRX, -1.55, reach);
      T.shRZ = THREE.MathUtils.lerp(T.shRZ, 0.65, reach);
      T.elbR = THREE.MathUtils.lerp(T.elbR, -1.1, reach);
      T.wristR = THREE.MathUtils.lerp(T.wristR, 0.45, reach);
      T.twist += 0.18 * reach;
    }

    // ---- Chạy
    if (run > 0.02) {
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const k = run;
      T.legLX = THREE.MathUtils.lerp(T.legLX, -s * 0.8, k);
      T.legRX = THREE.MathUtils.lerp(T.legRX, s * 0.8, k);
      T.kneeL = THREE.MathUtils.lerp(T.kneeL, 0.15 + Math.max(0, c) * 1.25, k);
      T.kneeR = THREE.MathUtils.lerp(T.kneeR, 0.15 + Math.max(0, -c) * 1.25, k);
      T.lean = 0.16 * k;
      T.bob = Math.abs(Math.cos(ph)) * 0.07 * k - 0.03 * k;
      T.twist = s * 0.12 * k;
      T.roll = c * 0.03 * k;
      T.headY *= 1 - k;
      if (!drawn) {
        T.shLX = s * 0.75 * k;
        T.shRX = -s * 0.75 * k;
        T.elbL = -0.5 - Math.max(0, -s) * 0.4;
        T.elbR = -0.5 - Math.max(0, s) * 0.4;
        T.shLZ = -0.15;
        T.shRZ = 0.15;
      } else {
        T.shLX = s * 0.6 * k;
        T.elbL = -0.7;
      }
    }

    // Nghiêng theo dốc địa hình khi đi/đứng trên mặt đất (không áp khi ngự kiếm hoặc nhảy), 4.12.
    if (a.grounded && !a.flying && !a.dead) {
      const p = anchor.position;
      // Lấy mẫu cách 0,5 m theo hướng nhân vật.
      const yaw = facing;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const probe = 0.5;
      const front = this.heightAt(p.x + fx * probe, p.z + fz * probe);
      const back = this.heightAt(p.x - fx * probe, p.z - fz * probe);
      if (Number.isFinite(front) && Number.isFinite(back)) {
        const tan = (front - back) / (2 * probe);
        T.lean += slopeLean(tan);
      }
    }

    // ---- Nhảy / rơi
    if (air) {
      const up = THREE.MathUtils.clamp(a.vy / 9, -1, 1);
      T.legLX = -0.7 + up * 0.25;
      T.kneeL = 1.1;
      T.legRX = 0.25;
      T.kneeR = 0.6 - up * 0.3;
      T.shLX = -0.4 - up * 0.6;
      T.shRX = drawn ? T.shRX : -0.4 - up * 0.6;
      T.shLZ = -0.6;
      T.shRZ = drawn ? T.shRZ : 0.6;
      T.lean = 0.1;
      T.bob = 0.05;
    }

    // ---- Ngự kiếm: chân trước chân sau, tay dang ra sau như cánh, tà áo bay
    const f = this.flyBlend;
    if (f > 0.01) {
      const lean = Math.min(1, a.speed / 16) * 0.3;
      const fl: Partial<Pose> = {
        legLX: -0.28,
        kneeL: 0.35,
        legRX: 0.3,
        kneeR: 0.4,
        legLZ: -0.06,
        legRZ: 0.06,
        shLX: 0.45,
        shLZ: -0.55,
        elbL: -0.2,
        shRX: drawn ? T.shRX : 0.45,
        shRZ: drawn ? T.shRZ : 0.55,
        elbR: drawn ? T.elbR : -0.2,
        lean,
        twist: -0.25,
        headY: 0.25,
        bob: 0.12 + Math.sin(time * 2.2) * 0.06,
      };
      for (const key of Object.keys(fl) as (keyof Pose)[])
        T[key] = THREE.MathUtils.lerp(T[key], fl[key]!, f);
    }

    // ---- Vận công: hai tay đưa trước, rung nhẹ
    if (a.casting) {
      const wob = Math.sin(time * 11) * 0.07;
      T.shLX = -1.25 + wob;
      T.shRX = -1.25 - wob;
      T.shLZ = 0.28;
      T.shRZ = 0.12;
      T.elbL = -0.35;
      T.elbR = -0.35;
      T.wristR = 0;
      T.lean = Math.max(T.lean, 0.05);
      T.chestX = -0.08;
    }
    this.castGlow.visible = !!a.casting;
    if (a.casting)
      this.castGlow.scale.setScalar(0.8 + Math.sin(time * 14) * 0.25);

    // ---- Đòn đánh
    let rate = 12;
    if (this.attackE >= 0) {
      const ph = this.attackPh;
      const prev = this.attackE;
      this.attackE = advanceAttack(prev, dt, ph, this.attackScale);
      if (prev < ph.windup && this.attackE >= ph.windup) this.flashGlow();
      if (this.attackE >= attackDuration(ph)) {
        this.attackE = -1;
        this.attackScale = 1;
      } else {
        this.attackPose(T, this.attackE, ph);
        rate = 40;
      }
    }

    // ---- Trọng thương: ngã ngửa
    const d = this.deadBlend;
    if (d > 0.01) {
      const dp: Partial<Pose> = {
        shLX: -0.4,
        shLZ: -1.1,
        shRX: -0.4,
        shRZ: 1.1,
        elbL: -0.3,
        elbR: -0.3,
        legLX: -0.1,
        kneeL: 0.3,
        legRX: 0.05,
        kneeR: 0.1,
        headX: -0.3,
        headY: 0.4,
      };
      for (const key of Object.keys(dp) as (keyof Pose)[])
        T[key] = THREE.MathUtils.lerp(T[key], dp[key]!, d);
    }
    this.root.rotation.x = (-Math.PI / 2) * d;
    this.root.position.y = 0.2 * d + (a.seatHeight ?? 0);

    // LOD tier (4.25): quyết định tầng motion nào chạy. Cần trước Anim_Blender để Foot_IK trộn mượt.
    const tier = MOTION_TIERS[this.lod];

    // Anim_Blender: trộn sang trạng thái mới theo BLEND_TIME, bám tư thế đích, giới hạn 15°/khung (4.1, 4.2).
    if (a.talking && this.npcStyle && this.attackE<0) {
      T.headX += .1+.08*Math.sin(time*5);
      T.headY *= .2;
      T.shLX = -.65-.18*Math.sin(time*3);
      T.elbL = -.84+.21*Math.sin(time*3.4);
      T.shLZ = -.25;
    }
    const calm=this.meditate;
    if (calm>.001) {
      T.bob = THREE.MathUtils.lerp(T.bob,-.75+.018*Math.sin(time*1.8),calm);
      T.legLX=T.legRX=-1.56*calm;
      T.legLZ=-1.12*calm;
      T.legRZ=1.12*calm;
      T.kneeL=T.kneeR=0;
      T.shLX=T.shRX=-.44*calm;
      T.elbL=T.elbR=-1.45*calm;
      T.shLZ=.32*calm;
      T.shRZ=-.32*calm;
      T.headX=.12*calm;
      T.headY*=1-calm;
    }
    this.blender.setState(this.animState(a, run, air > 0));
    if (this.snapNext) {
      this.snapNext = false;
      this.blender.snap(T);
    } else this.blender.step(T, dt, rate);
    const C = this.cur;
    const seat = a.seated ?? 0;
    const bend = (from:number,to:number) => THREE.MathUtils.lerp(from,to,seat);
    this.applyPose(seat ? {...C,
      legLX:bend(C.legLX,-1.14), legRX:bend(C.legRX,-1.14),
      legLZ:bend(C.legLZ,-0.92), legRZ:bend(C.legRZ,0.92),
      kneeL:bend(C.kneeL,1.28), kneeR:bend(C.kneeR,1.28),
      shLX:bend(C.shLX,-0.72), shRX:bend(C.shRX,-0.72),
    } : C);

    // Look_At + Torso (4.17, 4.20): chỉ áp ở LOD 'full', không đổi root.rotation.y.
    if (tier.lookAt && this.lookCands && !a.dead) {
      const pick = pickLookTarget(this.lookCands);
      // Quay chest theo pick: twist thêm, không đổi root.rotation.y.
      const targetBodyYaw = pick && pick === this.lookCands.target
        ? Math.atan2(pick.x - this.lookCands.self.x, pick.z - this.lookCands.self.z)
        : facing;
      const tw = torsoTwist(
        facing,
        targetBodyYaw,
        this.torsoState,
        dt,
      );
      this.torsoState = tw.next;
      this.chest.rotation.y = THREE.MathUtils.clamp(this.chest.rotation.y + tw.chest, -TORSO_MAX, TORSO_MAX);
      this.hips.rotation.y = tw.hip;
      const want = lookAngles(facing + tw.hip + this.chest.rotation.y, this.lookCands.self, pick);
      this.lookHeadYaw = stepAngle(this.lookHeadYaw, want.headYaw, dt, LOOK.maxSpeed);
      this.lookHeadPitch = stepAngle(this.lookHeadPitch, want.headPitch, dt, LOOK.maxSpeed);
      // Cộng vào head rotation (đã do applyPose đặt) để quay thêm, không ghi đè nét gật đầu/nghiêng.
      this.head.rotation.y += this.lookHeadYaw;
      this.head.rotation.x += this.lookHeadPitch;
      this.setEyeLook(want.eyeYaw, want.eyePitch);
    } else {
      // Rời LOD full hoặc chết: về 0 từ từ để không snap.
      this.lookHeadYaw = stepAngle(this.lookHeadYaw, 0, dt, LOOK.maxSpeed);
      this.lookHeadPitch = stepAngle(this.lookHeadPitch, 0, dt, LOOK.maxSpeed);
      this.torsoState.hipOffset *= Math.exp(-dt / 0.15);
      this.hips.rotation.y = this.torsoState.hipOffset;
    }

    // Vải, tóc, phụ kiện
    this.legL.lower.rotation.z=2.54*calm;
    this.legR.lower.rotation.z=-2.54*calm;
    for(const ribbon of this.ribbons) ribbon.mesh.scale.y=1-calm*(ribbon.mesh.position.y<.1?.8:.32);
    if (calm<.01 && !seat && tier.footIk && a.grounded && !a.flying && !a.dead && this.attackE < 0 && f === 0) {
      this.plantFeet(anchor.position, facing, run, stride);
    }

    const flow = THREE.MathUtils.clamp(
      0.12 +
        run * 0.55 +
        f * (0.9 + Math.min(1, a.speed / 16) * 0.5) +
        air * 0.45,
      0,
      1.6,
    );
    // Gió của Zone (2.11) cộng giật nhẹ; dưới mái che nhân SHELTER_WIND (2.13).
    const w = this.windOwn ?? sceneWind;
    const strength =
      THREE.MathUtils.clamp(w.strength * (this.sheltered ? SHELTER_WIND : 1), 0, 1) *
      gust(time, this.windPhase);
    // Mức đầy đủ: mô phỏng gió, quán tính và chống xuyên; mức giản lược: chỉ dao động sin (2.15, 15.6).
    if (tier.clothSim === "full") this.updateCloth(dt, a, time, flow, f, w, strength);
    else if (tier.clothSim === "sway") this.swayCloth(time, flow, strength);
    this.updateFloaters(time, dt);
    if (this.ringSprite) this.ringSprite.scale.setScalar(0.085 * (1 + 0.18 * Math.sin(time * 3.1)));

    // Phi kiếm
    this.sword.visible = f > 0;
    this.sword.position.y = C.bob - 0.04;
    this.sword.rotation.x = C.lean * 0.4;
    this.updateFlightWeapon(f, C.bob);
    this.swordTrail.scale.z = 0.3 + Math.min(1, a.speed / 14);
    (this.swordTrail.material as THREE.MeshBasicMaterial).opacity =
      0.3 + 0.5 * Math.min(1, a.speed / 14);

    // Enhance_Glow: ẩn khi tàng hình (3.6), vệt vung trong pha ra đòn của vũ khí cầm tay (3.4).
    this.glow.update(dt, {
      lod: this.lod,
      stealth: this.stealthOn,
      swinging:
        drawn &&
        this.attackE >= this.attackPh.windup &&
        this.attackE <= impactAt(this.attackPh) + this.attackPh.recover * 0.3,
      hand: drawn ? (this.handWeapons[0] ?? null) : null,
    });
  }

  /** Dịch chuyển tức thời do server (lệch trên 4 m): khung kế tiếp bỏ trộn, nhảy thẳng tới tư thế đích. */
  snapPose(): void {
    this.snapNext = true;
  }

  /** Mục tiêu nhìn hiện tại cho Look_At (4.17). Game truyền mỗi khung; null = không có ứng viên. */
  setLookCandidates(c: LookCandidates | null): void {
    this.lookCands = c;
  }

  triggerFidget(): void {
    this.curFidget = null;
    this.nextFidgetAt = -1;
  }

  setGroundHeight(fn: ((x: number, z: number) => number) | null): void {
    this.groundHeight = fn;
  }

  /** Solve after blending so the planted ankle compensates for body lean and bob. */
  private plantFeet(p: THREE.Vector3, yaw: number, run: number, stride: number): void {
    const { height, build } = this._look;
    const standing = run < 0.05;
    const left = Math.round(this.phase) % 2 === 1;
    const step = standing ? 0 : this.phase - Math.round(this.phase);
    const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(step), 0.18, 0.36);
    if (weight <= 0) return;
    const offset = stanceOffset(step, stride);
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const spacing = 0.095 * build;
    const x = p.x + sx * offset, z = p.z + cz * offset;
    const l = this.leftTarget.set(x - cz * spacing, 0, z + sx * spacing);
    const r = this.rightTarget.set(x + cz * spacing, 0, z - sx * spacing);
    l.y = this.heightAt(l.x, l.z);
    r.y = this.heightAt(r.x, r.z);
    if (!Number.isFinite(l.y + r.y) || Math.abs(l.y - r.y) > FOOT_IK.maxStep) return;
    // Account for the boot sole and horizontal reach when lowering the pelvis.
    const sole = 0.055 * height;
    const reach = Math.sqrt(Math.max(0, 0.88 ** 2 - (offset / build) ** 2)) * height;
    const pelvis = { x: p.x, y: p.y + this.body.position.y + HIPS_Y * height - sole, z: p.z };
    const res = solveFeet({ pelvis, leftFoot: l, rightFoot: r, groundL: l.y, groundR: r.y,
      thigh: reach / 2, shin: reach / 2, forwardYaw: yaw, phase: left ? 0 : 0.5, standing });
    this.hips.updateWorldMatrix(true, false);
    this.hipInverse.copy(this.hips.matrixWorld).invert();
    // A leaning body moves the hip forward. Solve the extra vertical drop in
    // hip space, including non-uniform build/height scaling.
    const drop = Math.max(res.pelvisDrop,
      res.left ? this.requiredDrop(this.legL, l, sole) : 0,
      res.right ? this.requiredDrop(this.legR, r, sole) : 0);
    this.body.position.y -= Math.min(drop, FOOT_IK.maxPelvisDrop) * weight;
    this.hips.updateWorldMatrix(true, false);
    this.hipInverse.copy(this.hips.matrixWorld).invert();
    if (res.left) this.plantLeg(this.legL, l, sole, weight);
    if (res.right) this.plantLeg(this.legR, r, sole, weight);
  }

  private requiredDrop(leg: Limb, target: THREE.Vector3, sole: number): number {
    _v1.copy(target);
    _v1.y += sole;
    _v1.applyMatrix4(this.hipInverse).sub(leg.upper.position);
    const c = _v1.lengthSq() - 0.88 ** 2;
    if (c <= 0) return 0;
    _v2.setFromMatrixColumn(this.hipInverse, 1);
    const b = _v1.dot(_v2), a = _v2.lengthSq();
    const discriminant = b * b - a * c;
    return discriminant > 0 ? Math.max(0, (-b - Math.sqrt(discriminant)) / a) : 0;
  }

  private plantLeg(leg: Limb, target: THREE.Vector3, sole: number, weight: number): void {
    target.y += sole;
    target.applyMatrix4(this.hipInverse).sub(leg.upper.position);
    const length = target.length();
    if (length < 0.01 || length > 0.88 + FOOT_IK.tolerance) return;
    const bend = Math.acos(Math.min(1, length / 0.88));
    _q1.setFromUnitVectors(LEG_DOWN, target.normalize());
    _q1.multiply(_q2.setFromAxisAngle(AXIS_X, -bend));
    leg.upper.quaternion.slerp(_q1, weight);
    leg.lower.rotation.x = THREE.MathUtils.lerp(leg.lower.rotation.x, 2 * bend, weight);
    _q1.copy(this.body.quaternion).multiply(this.hips.quaternion)
      .multiply(leg.upper.quaternion).multiply(leg.lower.quaternion).invert();
    leg.end.quaternion.slerp(_q1, weight);
  }

  private updateFlightWeapon(f: number, bob: number): void {
    if (this.look.weapon === "none") return;
    const w = this.backWeapon;
    if (f <= 0) {
      if (w.parent === this.sword) {
        this.chest.add(w);
        this.backPose.decompose(w.position, w.quaternion, w.scale);
      }
      return;
    }
    if (w.parent !== this.sword) this.sword.add(w);
    const pair = w.userData.pair as THREE.Object3D | undefined;
    if (pair) pair.visible = false;
    w.visible = true;
    this.chest.updateWorldMatrix(true, false);
    this.sword.updateWorldMatrix(true, false);
    this.relativePose.copy(this.sword.matrixWorld).invert()
      .multiply(this.chest.matrixWorld).multiply(this.backPose)
      .decompose(w.position, w.quaternion, w.scale);
    const { x, y, z } = w.position;
    w.position.set(...flyWeaponBezier([x, y, z], [1.2, 1.8 - bob, 0.3], [0, 0, -0.35], f));
    w.quaternion.slerp(this.flightEnd, f);
    w.scale.lerp(_v1.setScalar(this.look.weapon === "fan" ? 1.8 : 1.15), f);
    this.swordTrail.visible = f > 0.8;
  }

  private heightAt(x: number, z: number): number {
    if (this.groundHeight) return this.groundHeight(x, z);
    const hf = getHeightfield();
    const feetY = this.root.parent instanceof THREE.Group ? this.root.parent.position.y : this.root.position.y;
    return Math.max(hf.heightAt(x, z), floorAt(hf, x, z, feetY));
  }

  /** Anim_State hiện tại suy từ đầu vào; `run` có trễ ngưỡng `RUN_ENTER`/`RUN_EXIT`. */
  private animState(a: AnimInput, run: number, air: boolean): AnimState {
    if (a.dead) return "dead";
    if (this.attackE >= 0) return "attack";
    if (a.casting) return "cast";
    if (a.flying) return "fly";
    if (air) return a.vy > 0 ? "jump" : "fall";
    const wasRun = this.blender.state === "run";
    return run > (wasRun ? RUN_EXIT : RUN_ENTER) ? "run" : "idle";
  }

  /** Tư thế đứng riêng của NPC. */
  private npcIdle(T: Pose, time: number): void {
    switch (this.npcStyle) {
      case "elder":
      case "granny":
        // Chắp tay sau lưng; bà lão còng lưng
        T.shLX = 0.35;
        T.shRX = 0.35;
        T.shLZ = 0.25;
        T.shRZ = -0.25;
        T.elbL = -0.9;
        T.elbR = -0.9;
        if (this.npcStyle === "elder") {
          const brush=Math.pow(Math.max(0,Math.sin(time*.73)),4);
          T.shRX -= .4 + brush*.35;
          T.elbR += .35 - brush*.3;
          T.shRZ+=brush*.23;
          T.headX+=brush*.13;
        }
        if (this.npcStyle === "granny") {
          T.chestX = 0.32;
          T.headX = -0.3;
          T.lean = 0.05;
        }
        break;
      case "guard":
        // Khoanh tay
        T.shLX = -0.55;
        T.shRX = -0.55;
        T.shLZ = 0.3;
        T.shRZ = -0.3;
        T.elbL = -1.85;
        T.elbR = -1.85;
        T.headY = Math.sin(time * 0.3) * 0.4;
        break;
      case "healer":
        // Hai tay chắp trước bụng
        T.shLX = -0.35;
        T.shRX = -0.35;
        T.shLZ = 0.35;
        T.shRZ = -0.35;
        T.elbL = -1.15;
        T.elbR = -1.15;
        break;
      case "smith":
        T.shLZ = -0.25;
        T.elbL = -0.5;
        break;
    }
  }

  /** Tư thế thủ thế khi đang cầm vũ khí. */
  private readyStance(T: Pose): void {
    switch (this.look.weapon) {
      case "sword":
        T.shRX = -0.25;
        T.elbR = -0.55;
        T.wristR = 0.85;
        T.shRZ = 0.1;
        T.shLX = -0.5;
        T.elbL = -1.2;
        T.shLZ = 0.2;
        break;
      case "staff":
      case "banner":
      case "hammer":
        T.shRX = -0.2;
        T.elbR = this.npcStyle === 'smith' ? -.85 : -1.35;
        T.wristR = 0;
        T.shRZ = this.npcStyle === 'smith' ? .43 : .15;
        break;
      case "fan":
        T.shRX = -0.55;
        T.elbR = -1.5;
        T.shRZ = -0.15;
        T.wristR = 0.2;
        T.shLX = 0.25;
        T.elbL = -0.8;
        T.shLZ = 0.35;
        break;
      case "talisman":
        T.shRX = -0.6;
        T.elbR = -1.0;
        T.shRZ = -0.05;
        break;
      case "daggers":
        T.shRX = -0.4;
        T.elbR = -1.3;
        T.wristR = 0.9;
        T.shRZ = 0.2;
        T.shLX = -0.4;
        T.elbL = -1.3;
        T.wristL = 0.9;
        T.shLZ = -0.2;
        T.kneeL = 0.3;
        T.kneeR = 0.3;
        T.legLX = -0.2;
        T.legRX = 0.15;
        T.bob = -0.04;
        T.lean = 0.12;
        break;
      default:
        break;
    }
  }

  /** Đòn đánh theo loại vũ khí tại `e` giây của đòn; khung trúng (tư thế ra đòn trọn) ở cuối pha ra đòn. */
  private attackPose(T: Pose, e: number, ph: Readonly<AttackPhases>): void {
    const { wind, hit, follow } = attackWeights(e, ph);
    const mix = (key: keyof Pose, w: number, s: number) => {
      T[key] = T[key] * (1 - wind - hit) + w * wind + s * hit;
    };
    const alt = this.attackN === 2;
    if (alt && !this.npcStyle && this.look.weapon !== 'sword') {
      // Reverse sweep with a forward step. Keep the equipped weapon's impact timing.
      mix("shRX",-2.15,-1.32);
      mix("shRZ",-.65,1.06);
      mix("elbR",-1.28,-.14);
      mix("wristR",-.72,.45);
      mix("shLX",-.48,-1.04);
      mix("shLZ",.24,-.72);
      mix("twist",-.64,.73);
      mix("lean",-.08,.24);
      mix("legRX",-.18,-.5);
      mix("kneeR",.15,.46);
      return;
    }
    switch (this.look.weapon) {
      case "sword":
        if (alt) {
          // Chém chéo từ trên vai xuống
          mix("shRX", -2.7, -0.9);
          mix("shRZ", 0.5, -0.5);
          mix("elbR", -0.8, -0.1);
          mix("wristR", -0.5, 0.9);
          mix("twist", 0.45, -0.5);
          mix("lean", -0.05, 0.25);
          mix("legLX", -0.2, -0.5);
          mix("kneeL", 0.2, 0.5);
        } else {
          // Quét ngang
          mix("shRX", -1.4, -1.4);
          mix("shRZ", 1.2, -0.9);
          mix("elbR", -1.2, -0.05);
          mix("wristR", 0.3, 0.6);
          mix("twist", 0.7, -0.8);
          mix("lean", 0, 0.15);
        }
        mix("shLX", -0.3, 0.4);
        mix("shLZ", -0.4, -0.8);
        break;
      case "staff":
      case "banner":
      case "hammer":
        // Giơ cao rồi giáng xuống bằng hai tay
        mix("shRX", -2.9, -1.0);
        mix("elbR", -0.6, -0.2);
        mix("wristR", -0.8, 0.4);
        mix("shRZ", 0, 0);
        mix("shLX", -2.7, -1.1);
        mix("elbL", -0.7, -0.3);
        mix("shLZ", 0.3, 0.45);
        mix("lean", -0.15, 0.35);
        mix("chestX", -0.1, 0.15);
        mix("kneeL", 0.1, 0.45);
        mix("kneeR", 0.1, 0.45);
        mix("legLX", -0.1, -0.35);
        mix("bob", 0, -0.06);
        break;
      case "fan":
        // Phẩy quạt vòng cung
        mix("shRX", -1.0, -1.5);
        mix("shRZ", -1.0, 1.1);
        mix("elbR", -1.6, -0.2);
        mix("wristR", -0.5, 0.4);
        mix("twist", -0.6, 0.7);
        mix("shLX", 0.3, -0.4);
        mix("shLZ", -0.6, -0.9);
        break;
      case "talisman":
        // Đẩy chưởng ấn về trước
        mix("shRX", -0.6, -1.6);
        mix("elbR", -1.7, -0.05);
        mix("shRZ", 0.1, -0.15);
        mix("shLX", -1.0, -0.4);
        mix("elbL", -1.6, -1.6);
        mix("shLZ", 0.5, 0.6);
        mix("twist", 0.35, -0.35);
        mix("lean", -0.05, 0.2);
        mix("legLX", 0, -0.45);
        mix("kneeL", 0.1, 0.4);
        break;
      case "daggers": {
        // Hai nhát đâm liên tiếp phải rồi trái
        const p2 = follow;
        mix("shRX", -0.7, -1.6);
        mix("elbR", -1.8, -0.1);
        mix("wristR", 0.9, 1.4);
        T.shLX = THREE.MathUtils.lerp(T.shLX, -1.6, p2);
        T.elbL = THREE.MathUtils.lerp(T.elbL, -0.1, p2);
        T.wristL = THREE.MathUtils.lerp(T.wristL, 1.4, p2);
        mix("twist", 0.4, -0.45);
        mix("lean", 0.1, 0.3);
        T.twist += p2 * 0.8;
        mix("legLX", -0.3, -0.6);
        mix("kneeL", 0.4, 0.6);
        break;
      }
      case "none":
        // Chưởng tay không
        mix("shRX", -0.6, -1.5);
        mix("elbR", -1.7, 0);
        mix("twist", 0.3, -0.3);
        break;
    }
  }

  private applyPose(C: Pose): void {
    this.body.position.y = C.bob;
    this.body.rotation.set(C.lean, 0, C.roll);
    this.chest.rotation.set(C.chestX, C.twist, 0);
    // Hit_Feedback đẩy thân trên trong local XZ của body, không đụng vị trí root (4.10).
    if (this.knockT < KNOCK_DUR) {
      const k = knockOffset(this.knockT);
      this.chest.position.set(this.knockDirX * k, 0.04, this.knockDirZ * k);
    } else if (this.chest.position.x !== 0 || this.chest.position.z !== 0) {
      this.chest.position.set(0, 0.04, 0);
    }
    this.head.rotation.set(
      C.headX - C.chestX * 0.6 - C.lean * 0.7,
      C.headY - C.twist * 0.6,
      0,
    );
    this.legL.upper.rotation.set(C.legLX, 0, C.legLZ);
    this.legL.lower.rotation.x = C.kneeL;
    this.legL.end.rotation.set(-(C.legLX + C.kneeL) * 0.6, 0, 0);
    this.legR.upper.rotation.set(C.legRX, 0, C.legRZ);
    this.legR.lower.rotation.x = C.kneeR;
    this.legR.end.rotation.set(-(C.legRX + C.kneeR) * 0.6, 0, 0);
    this.armL.upper.rotation.set(C.shLX, 0, C.shLZ);
    this.armL.lower.rotation.x = C.elbL;
    this.armL.end.rotation.x = C.wristL;
    this.armR.upper.rotation.set(C.shRX, 0, C.shRZ);
    this.armR.lower.rotation.x = C.elbR;
    this.armR.end.rotation.x = C.wristR;
  }

  /**
   * Vạt áo bám theo đùi: phần trước/sau mỗi bên lệch theo góc chân, xòe khi chạy, bay ra sau khi ngự kiếm,
   * gấu lệch theo gió và quán tính `(wx, wz)` (tọa độ hông, đơn vị `flow`). `collide`: đẩy đỉnh ra khỏi
   * viên nang đùi và cẳng chân (2.14).
   */
  private deformSkirt(flow: number, fly: number, wx = 0, wz = 0, collide = false): void {
    const aL = this.cur.legLX;
    const aR = this.cur.legRX;
    const len = this.skirtLen;
    const flare = 1 + Math.max(0, flow - 0.12) * 0.12;
    const back = Math.max(0, flow - 0.4) * 0.35 + fly * 0.2;
    const sx = THREE.MathUtils.clamp(wx, -1.2, 1.2) * 0.3 * len;
    const sz = THREE.MathUtils.clamp(wz, -1.2, 1.2) * 0.3 * len;
    const lift = (Math.abs(sx) + Math.abs(sz)) * 0.2;
    const cols = this.legCols;
    const sp = _sp;
    for (const sk of this.skirts) {
      const P = sk.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const a = P.array as Float32Array;
      const b = sk.base;
      for (let i = 0; i < P.count; i++) {
        const x = b[i * 3];
        const y = b[i * 3 + 1];
        const z = b[i * 3 + 2];
        const t = -y / len;
        const wR = THREE.MathUtils.clamp(0.5 + x * 3.5, 0, 1);
        const ang = aL * (1 - wR) + aR * wR;
        const depth = -y + 0.06;
        const g = t * t;
        sp.x = x * (1 + (flare - 1) * g) + sx * g;
        sp.y = y + (1 - Math.cos(ang)) * depth * 0.6 + back * g * 0.25 + lift * g;
        sp.z =
          z * (1 + (flare - 1) * g) -
          Math.sin(ang) * depth * 0.85 -
          back * g * len * 0.5 +
          sz * g;
        const fold=.034*Math.sin(12*Math.atan2(x,z))*t;
        sp.x+=x*fold;
        sp.z+=z*fold;
        if(this.meditate>.001){
          const k=this.meditate;
          sp.x=THREE.MathUtils.lerp(sp.x,x*(1+fold+1.16*t),k);
          sp.y=THREE.MathUtils.lerp(sp.y,-.18*t,k);
          sp.z=THREE.MathUtils.lerp(sp.z,z*(1+fold+.85*t)+.21*t,k);
        }
        if (collide && this.meditate<.01 && t > 0.12) pushOut(sp, cols, 0.012);
        a[i * 3] = sp.x;
        a[i * 3 + 1] = sp.y;
        a[i * 3 + 2] = sp.z;
      }
      P.needsUpdate = true;
      sk.mesh.geometry.computeVertexNormals();
    }
    const avg = (aL + aR) / 2;
    for (const p of this.panels) {
      const side = p.userData.side as number;
      const lead = side > 0 ? Math.min(aL, aR) : Math.max(aL, aR);
      // Gió lật vạt ra xa thân, không lật vào trong quá 0,08 rad.
      let wr = -THREE.MathUtils.clamp(wz, -1.2, 1.2) * 0.35;
      wr = side > 0 ? Math.min(wr, 0.08) : Math.max(wr, -0.08);
      p.rotation.x =
        -(p.userData.flare as number) + (lead * 0.8 + avg * 0.2) + back * 0.6 + wr;
      p.rotation.z = THREE.MathUtils.clamp(wx, -1.2, 1.2) * 0.3;
    }
  }

  // ======================= Gió, quán tính, chống xuyên =======================

  /** Mức đầy đủ (2.11, 2.14): chuỗi con lắc, dải vải và vạt áo nhận gió, quán tính và bị đẩy khỏi thân. */
  private updateCloth(
    dt: number,
    a: AnimInput,
    time: number,
    flow: number,
    fly: number,
    w: Wind,
    strength: number,
  ): void {
    this.root.updateWorldMatrix(true, true);
    this.trackBody(dt);
    this.updateColliders();
    const ws = strength * WIND_MS;
    const wx = w.dirX * ws;
    const wz = w.dirZ * ws;
    // Không khí so với thân: gió trừ vận tốc theo hoạt cảnh (chạy về trước, nhảy lên xuống).
    const e = this.root.matrixWorld.elements;
    const fl = Math.hypot(e[8], e[10]) || 1;
    _air.x = wx - (e[8] / fl) * a.speed;
    _air.y = !a.grounded && !a.flying ? -a.vy : 0;
    _air.z = wz - (e[10] / fl) * a.speed;
    for (const s of this.swings) this.stepSwing(s, dt);

    // Dải vải và vạt áo: lực gió (chạy đã có trong `flow`) cộng độ lệch quán tính, đổi về tọa độ cha.
    const gx = wx * FLOW_PER_MS + this.lag.x;
    const gz = wz * FLOW_PER_MS + this.lag.z;
    this.chest.matrixWorld.decompose(_v2, _q1, _v1);
    _v1.set(gx, 0, gz).applyQuaternion(_q1.invert());
    for (const r of this.ribbons) r.update(time, flow, _v1.x, _v1.z, this.ribbonCol);
    this.hips.matrixWorld.decompose(_v2, _q1, _v1);
    _v1.set(gx, 0, gz).applyQuaternion(_q1.invert());
    this.updateLegCols();
    this.deformSkirt(flow, fly, _v1.x, _v1.z, true);
  }

  private ribbonCol: ClothCollide = { cols: this.colliders, margin: 0.012, mask: 0xff };

  /** Vận tốc, gia tốc thân từ vị trí thế giới của root; lò xo quán tính của vải kéo theo gia tốc. */
  private trackBody(dt: number): void {
    const e = this.root.matrixWorld.elements;
    const v = this.bodyVel;
    const acc = this.bodyAcc;
    const L = this.lag;
    dt = Math.min(dt, 0.05);
    if (!this.hasLastRoot || dt <= 0) {
      this.lastRoot.set(e[12], e[13], e[14]);
      this.hasLastRoot = true;
      return;
    }
    const dx = e[12] - this.lastRoot.x;
    const dy = e[13] - this.lastRoot.y;
    const dz = e[14] - this.lastRoot.z;
    this.lastRoot.set(e[12], e[13], e[14]);
    if (Math.hypot(dx, dy, dz) > 3) {
      // Dịch chuyển tức thời: không tính là gia tốc.
      v.x = v.y = v.z = 0;
      acc.x = acc.y = acc.z = 0;
      L.x = L.z = L.vx = L.vz = 0;
      return;
    }
    const k = 1 - Math.exp(-12 * dt);
    const nx = v.x + (dx / dt - v.x) * k;
    const ny = v.y + (dy / dt - v.y) * k;
    const nz = v.z + (dz / dt - v.z) * k;
    acc.x = (nx - v.x) / dt;
    acc.y = (ny - v.y) / dt;
    acc.z = (nz - v.z) / dt;
    const al = Math.hypot(acc.x, acc.y, acc.z);
    if (al > 40) {
      acc.x *= 40 / al;
      acc.y *= 40 / al;
      acc.z *= 40 / al;
    }
    v.x = nx;
    v.y = ny;
    v.z = nz;
    // Lò xo tắt dần ω = 7 rad/s, ζ = 0,55: tăng tốc 20 m/s² lệch ≈ 0,4 đơn vị flow ngược chiều.
    const om = 7;
    const ze = 0.55;
    L.vx += (-om * om * L.x - 2 * ze * om * L.vx - acc.x) * dt;
    L.vz += (-om * om * L.z - 2 * ze * om * L.vz - acc.z) * dt;
    L.x = THREE.MathUtils.clamp(L.x + L.vx * dt, -0.7, 0.7);
    L.z = THREE.MathUtils.clamp(L.z + L.vz * dt, -0.7, 0.7);
  }

  private boneObj(b: BodyBone): THREE.Object3D {
    switch (b) {
      case "chest":
        return this.chest;
      case "head":
        return this.head;
      case "thighL":
        return this.legL.upper;
      case "thighR":
        return this.legR.upper;
      case "shinL":
        return this.legL.lower;
      case "shinR":
        return this.legR.lower;
    }
  }

  /** `BODY_COLLIDERS` theo xương ra tọa độ thế giới; bán kính nhân tỉ lệ ngang của xương (vóc dáng). */
  private updateColliders(): void {
    BODY_COLLIDERS.forEach((d, i) => {
      const m = this.boneObj(d.bone).matrixWorld;
      const me = m.elements;
      const c = this.colliders[i];
      c.r = d.r * Math.hypot(me[0], me[1], me[2]);
      if (c.kind === "sphere") {
        _v1.set(d.a.x, d.a.y, d.a.z).applyMatrix4(m);
        c.c.x = _v1.x;
        c.c.y = _v1.y;
        c.c.z = _v1.z;
      } else {
        const b = d.b ?? d.a;
        _v1.set(d.a.x, d.a.y, d.a.z).applyMatrix4(m);
        c.a.x = _v1.x;
        c.a.y = _v1.y;
        c.a.z = _v1.z;
        _v1.set(b.x, b.y, b.z).applyMatrix4(m);
        c.b.x = _v1.x;
        c.b.y = _v1.y;
        c.b.z = _v1.z;
      }
    });
  }

  /** Viên nang chân trong tọa độ vạt áo (con của hông, lệch y 0,06). */
  private updateLegCols(): void {
    let i = 0;
    for (const d of BODY_COLLIDERS) {
      if (d.mask !== COL_LEG) continue;
      const limb = d.bone === "thighL" || d.bone === "shinL" ? this.legL : this.legR;
      const m =
        d.bone === "thighL" || d.bone === "thighR"
          ? limb.upper.matrix
          : _m1.multiplyMatrices(limb.upper.matrix, limb.lower.matrix);
      const c = this.legCols[i++];
      const b = d.b ?? d.a;
      _v1.set(d.a.x, d.a.y, d.a.z).applyMatrix4(m);
      c.a.x = _v1.x;
      c.a.y = _v1.y - 0.06;
      c.a.z = _v1.z;
      _v1.set(b.x, b.y, b.z).applyMatrix4(m);
      c.b.x = _v1.x;
      c.b.y = _v1.y - 0.06;
      c.b.z = _v1.z;
    }
  }

  private shown(o: THREE.Object3D): boolean {
    for (let p: THREE.Object3D | null = o; p && p !== this.root; p = p.parent)
      if (!p.visible) return false;
    return true;
  }

  /** Một bước chuỗi con lắc rồi xoay object theo hướng gốc → ngọn (2.11, 2.14). */
  private stepSwing(s: Swing, dt: number): void {
    const o = s.obj;
    if (!o.parent || !this.shown(o)) {
      s.chain.invalidate();
      return;
    }
    // Hướng nghỉ của object trong thế giới = xoay của cha · xoay nghỉ.
    o.parent.matrixWorld.decompose(_v2, _q1, _v1);
    _q1.multiply(s.restQ);
    _v2.copy(s.restDir).applyQuaternion(_q1);
    _rest.x = _v2.x;
    _rest.y = _v2.y;
    _rest.z = _v2.z;
    _v1.setFromMatrixPosition(o.matrixWorld);
    _anchor.x = _v1.x;
    _anchor.y = _v1.y;
    _anchor.z = _v1.z;
    s.chain.step(dt, _anchor, _rest, this.bodyVel, _air, this.colliders);
    s.chain.tipDir(_dir);
    // Hướng ngọn trong khung nghỉ của object.
    _v2.set(_dir.x, _dir.y, _dir.z).applyQuaternion(_q1.invert());
    if (s.hingeX) _v2.x = 0;
    if (_v2.lengthSq() < 1e-8) _v2.copy(s.restDir);
    _v2.normalize();
    _q2.setFromUnitVectors(s.restDir, _v2);
    // Keep the ponytail behind the skull during knockdown and recovery.
    if (o === this.hairBack) {
      const angle = 2 * Math.acos(Math.min(1, Math.abs(_q2.w)));
      if (angle > .48) _q2.slerp(_q1.identity(), 1 - .48 / angle);
    }
    o.quaternion.copy(s.restQ).multiply(_q2);
  }

  /** Mức giản lược (2.15): không mô phỏng, không `pushOut`; mỗi phụ kiện lay `strength · A · sin(ωt + pha)`. */
  private swayCloth(time: number, flow: number, strength: number): void {
    const fb = Math.min(flow, 1.2);
    for (const s of this.swings) {
      const a = swayAngle(s.kind, strength, time, s.phase);
      const bias = s.kind === "hair" ? fb * 0.45 : s.kind === "banner" ? fb * 0.5 : 0;
      _q1.setFromAxisAngle(AXIS_X, bias + a);
      if (!s.hingeX) {
        _q2.setFromAxisAngle(AXIS_Z, 0.4 * swayAngle(s.kind, strength, time * 0.83, s.phase + 1.3));
        _q1.multiply(_q2);
      }
      s.obj.quaternion.copy(s.restQ).multiply(_q1);
    }
    for (const r of this.ribbons) {
      const behind = r.mesh.position.z < 0;
      r.mesh.rotation.x =
        (behind ? Math.min(flow, 1) * 0.55 : 0) + strength * 0.35 * Math.sin(2.4 * time + r.phase);
      r.mesh.rotation.z = strength * 0.2 * Math.sin(1.7 * time + r.phase * 1.3);
    }
    for (const p of this.panels) {
      const side = p.userData.side as number;
      p.rotation.x = -(p.userData.flare as number) + strength * 0.3 * Math.sin(2.2 * time + side);
      p.rotation.z = 0;
    }
  }

  private updateFloaters(time: number, dt: number): void {
    this.updateStyle?.(time, this.lod === 'full', this.drawnOn);
    if (this.style === 'ice' && this.backWeapon.parent === this.chest)
      this.backWeapon.position.y = .77 + .035 * Math.sin(time * 1.8);
    if (this.orbs) this.orbs.rotation.y += dt * 1.6;
    for (const o of this.floaters) {
      if (o.parent === this.sword) continue;
      const slot = o.userData.slot as number | undefined;
      if (slot === undefined) {
        // Pháp ấn sau lưng xoay chậm, lơ lửng
        o.position.y = 0.32 + Math.sin(time * 1.7) * 0.04;
        o.rotation.z = time * 0.6;
      } else {
        // Bùa giấy xòe hình quạt sau lưng
        const a = (slot - 1.5) * 0.5;
        o.position.set(
          Math.sin(a) * 0.32,
          0.5 + Math.cos(a) * 0.2 + Math.sin(time * 2 + slot) * 0.03,
          -0.26,
        );
        o.rotation.set(0.15, Math.PI, -a + Math.sin(time * 1.5 + slot) * 0.08);
      }
    }
  }
}
