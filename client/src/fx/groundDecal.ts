export type DecalShape =
  | { kind: 'circle'; r: number }
  | { kind: 'cone'; r: number; angle: number }
  | { kind: 'line'; len: number; width: number };

export interface DecalPoint {
  x: number;
  /** World z, named y to match the conventional Box2 shape. */
  y: number;
}

export interface DecalBounds {
  min: DecalPoint;
  max: DecalPoint;
}

const HEIGHT_OFFSET = 0.04;
const MAX_DIVISIONS = 256;
const TAU = Math.PI * 2;

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function divisions(length: number, step: number, minimum = 1): number {
  const safeStep = Number.isFinite(step) && step > 0 ? step : Math.max(length, 0.1);
  return Math.max(minimum, Math.min(MAX_DIVISIONS, Math.ceil(length / safeStep)));
}

/** Builds terrain-following, non-indexed triangles without depending on Three.js. */
export function decalVertices(
  shape: DecalShape,
  cx: number,
  cz: number,
  yaw: number,
  heightAt: (x: number, z: number) => number,
  step: number,
): { pos: Float32Array; bounds: DecalBounds } {
  cx = Number.isFinite(cx) ? cx : 0;
  cz = Number.isFinite(cz) ? cz : 0;
  yaw = Number.isFinite(yaw) ? yaw : 0;
  const vertices: number[] = [];
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;

  const point = (localX: number, localZ: number): [number, number] => {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    return [cx + localX * cos + localZ * sin, cz - localX * sin + localZ * cos];
  };
  const push = (localX: number, localZ: number): void => {
    const [x, z] = point(localX, localZ);
    let y = heightAt(x, z);
    if (!Number.isFinite(y)) y = 0;
    vertices.push(x, y + HEIGHT_OFFSET, z);
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  };
  const triangle = (a: [number, number], b: [number, number], c: [number, number]): void => {
    push(...a);
    push(...b);
    push(...c);
  };

  if (shape.kind === 'line') {
    const length = nonNegative(shape.len);
    const width = nonNegative(shape.width);
    const along = divisions(length, step);
    const across = divisions(width, step);
    for (let iz = 0; iz < along; iz++) {
      const z0 = (length * iz) / along;
      const z1 = (length * (iz + 1)) / along;
      for (let ix = 0; ix < across; ix++) {
        const x0 = -width / 2 + (width * ix) / across;
        const x1 = -width / 2 + (width * (ix + 1)) / across;
        triangle([x0, z0], [x1, z0], [x1, z1]);
        triangle([x0, z0], [x1, z1], [x0, z1]);
      }
    }
  } else {
    const radius = nonNegative(shape.r);
    const angle = shape.kind === 'circle' ? TAU : Math.min(TAU, nonNegative(shape.angle));
    const rings = divisions(radius, step);
    const arcSegments = divisions(radius * angle, step, shape.kind === 'circle' ? 12 : 1);
    const start = shape.kind === 'circle' ? 0 : -angle / 2;
    for (let ring = 0; ring < rings; ring++) {
      const inner = (radius * ring) / rings;
      const outer = (radius * (ring + 1)) / rings;
      for (let segment = 0; segment < arcSegments; segment++) {
        const a0 = start + (angle * segment) / arcSegments;
        const a1 = start + (angle * (segment + 1)) / arcSegments;
        const i0: [number, number] = [Math.sin(a0) * inner, Math.cos(a0) * inner];
        const o0: [number, number] = [Math.sin(a0) * outer, Math.cos(a0) * outer];
        const o1: [number, number] = [Math.sin(a1) * outer, Math.cos(a1) * outer];
        triangle(i0, o0, o1);
        if (ring > 0) {
          const i1: [number, number] = [Math.sin(a1) * inner, Math.cos(a1) * inner];
          triangle(i0, o1, i1);
        }
      }
    }
  }

  if (vertices.length === 0) {
    push(0, 0);
    minX = maxX = cx;
    minZ = maxZ = cz;
  }
  return { pos: new Float32Array(vertices), bounds: { min: { x: minX, y: minZ }, max: { x: maxX, y: maxZ } } };
}

/** Lưới phủ đủ vùng đã nới `pad` mét mỗi phía; phần thừa do shader cắt theo đúng mép. */
export function paddedCover(shape: DecalShape, pad: number): { shape: DecalShape; back: number } {
  if (shape.kind === 'line') return { shape: { kind: 'line', len: shape.len + pad * 2, width: shape.width + pad * 2 }, back: pad };
  // Mép quạt nới song song chứ không nới góc, nên phủ bằng hình tròn.
  return { shape: { kind: 'circle', r: shape.r + pad }, back: 0 };
}

export function decalFill(nowMs: number, startMs: number, atMs: number): number {
  if (!Number.isFinite(nowMs) || !Number.isFinite(startMs) || !Number.isFinite(atMs)) return 0;
  if (atMs <= startMs) return nowMs >= atMs ? 1 : 0;
  return Math.max(0, Math.min(1, (nowMs - startMs) / (atMs - startMs)));
}

export function decalColor(hostile: boolean, sectColor: number): number {
  if (hostile) return 0xff5a2a;
  return Number.isFinite(sectColor) ? Math.max(0, Math.min(0xffffff, Math.trunc(sectColor))) : 0xffffff;
}
