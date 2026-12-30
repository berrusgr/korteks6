import type {
  CubeOrientation,
  Dir,
  FaceBasis,
  FaceId,
  GridCoord,
  IntVec3,
  PortalMapping
} from './types';
import { KUP_CONFIG } from './config';

/**
 * Orthonormal right-handed local bases (right x up = normal).
 *
 * CRITICAL ALIGNMENT FOR FIRST TRANSITION (TOP/star -> RIGHT/leaf):
 * - At identity orientation, camera OVERVIEW looks from (+1, +1, +1):
 *   TOP (+Y, star) on top, FRONT (+Z, drop) on screen-left, RIGHT (+X, leaf) on screen-right.
 * - TOP right = +X (so TOP's local RIGHT edge meets RIGHT's +X face).
 * - RIGHT up = +Y (so the shared edge with TOP IS RIGHT's local TOP edge, row = 0!).
 * - RIGHT right = -Z (so FRONT/drop is on the left, BACK/flame on the right, Leaf seal top-right!).
 */
export const FACE_BASES: Record<FaceId, FaceBasis> = {
  TOP: { right: [1, 0, 0], up: [0, 0, -1], normal: [0, 1, 0] },
  BOTTOM: { right: [1, 0, 0], up: [0, 0, 1], normal: [0, -1, 0] },
  FRONT: { right: [1, 0, 0], up: [0, 1, 0], normal: [0, 0, 1] },
  BACK: { right: [-1, 0, 0], up: [0, 1, 0], normal: [0, 0, -1] },
  RIGHT: { right: [0, 0, -1], up: [0, 1, 0], normal: [1, 0, 0] },
  LEFT: { right: [0, 0, 1], up: [0, 1, 0], normal: [-1, 0, 0] }
};

export const ALL_FACE_IDS: readonly FaceId[] = ['TOP', 'BOTTOM', 'FRONT', 'BACK', 'RIGHT', 'LEFT'];
export const ALL_DIRS: readonly Dir[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

export const IDENTITY_ORIENTATION: CubeOrientation = {
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1]
};

export function dot3(a: IntVec3, b: IntVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a: IntVec3, b: IntVec3): IntVec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

export function neg3(v: IntVec3): IntVec3 {
  return [-v[0], -v[1], -v[2]];
}

export function eq3(a: IntVec3, b: IntVec3): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

/** Rotate an integer unit vector by +90° (or -90°) around a principal world axis */
export function rotateVec90(v: IntVec3, axis: IntVec3, sign: 1 | -1): IntVec3 {
  // Rodrigues formula for exact ±90°: v' = (axis · v) * axis + sign * (axis × v)
  const d = dot3(axis, v);
  const c = cross3(axis, v);
  return [
    d * axis[0] + sign * c[0],
    d * axis[1] + sign * c[1],
    d * axis[2] + sign * c[2]
  ];
}

export function rotateOrientation90(
  ori: CubeOrientation,
  worldAxis: IntVec3,
  sign: 1 | -1
): CubeOrientation {
  return {
    x: rotateVec90(ori.x, worldAxis, sign),
    y: rotateVec90(ori.y, worldAxis, sign),
    z: rotateVec90(ori.z, worldAxis, sign)
  };
}

/** Apply discrete orientation to a cube-local integer vector -> world integer vector */
export function applyOrientation(ori: CubeOrientation, local: IntVec3): IntVec3 {
  return [
    ori.x[0] * local[0] + ori.y[0] * local[1] + ori.z[0] * local[2],
    ori.x[1] * local[0] + ori.y[1] * local[1] + ori.z[1] * local[2],
    ori.x[2] * local[0] + ori.y[2] * local[1] + ori.z[2] * local[2]
  ];
}

export function orientationKey(ori: CubeOrientation): string {
  return `${ori.x.join(',')}|${ori.y.join(',')}|${ori.z.join(',')}`;
}

export function isValidOrientation(ori: CubeOrientation): boolean {
  const c = cross3(ori.x, ori.y);
  return (
    dot3(ori.x, ori.x) === 1 &&
    dot3(ori.y, ori.y) === 1 &&
    dot3(ori.z, ori.z) === 1 &&
    dot3(ori.x, ori.y) === 0 &&
    eq3(c, ori.z)
  );
}

/** Find FaceId whose local normal equals the given cube-local unit vector */
export function findFaceByNormal(n: IntVec3): FaceId {
  for (const id of ALL_FACE_IDS) {
    if (eq3(FACE_BASES[id].normal, n)) return id;
  }
  throw new Error(`No face for normal ${n.join(',')}`);
}

/** Outward 3D direction along a face edge in cube-local space */
export function getEdgeLocalVec(face: FaceId, dir: Dir): IntVec3 {
  const b = FACE_BASES[face];
  switch (dir) {
    case 'UP':
      return b.up;
    case 'DOWN':
      return neg3(b.up);
    case 'RIGHT':
      return b.right;
    case 'LEFT':
      return neg3(b.right);
  }
}

/** Tangent axis along which cell index `i` (0..N-1) increases on that edge */
export function getEdgeTangentVec(face: FaceId, dir: Dir): IntVec3 {
  const b = FACE_BASES[face];
  // UP/DOWN edges vary by column (+right). LEFT/RIGHT edges vary by row (-up).
  return dir === 'UP' || dir === 'DOWN' ? b.right : neg3(b.up);
}

/** Which local edge of `face` points along cube-local unit vector `vec` */
export function getDirFromLocalVec(face: FaceId, vec: IntVec3): Dir {
  for (const d of ALL_DIRS) {
    if (eq3(getEdgeLocalVec(face, d), vec)) return d;
  }
  throw new Error(`Vector ${vec.join(',')} not tangent to face ${face}`);
}

/**
 * Pure geometric portal transition derived strictly from local face bases.
 * Crossing edge `fromDir` at cell index `fromIndex` (row for L/R, col for U/D)
 * arrives on the adjacent face whose outward normal equals `edgeDirVec`.
 */
export function computePortalMapping(
  fromFace: FaceId,
  fromDir: Dir,
  fromIndex: number,
  gridSize: number = KUP_CONFIG.gridSize
): PortalMapping {
  const fromBasis = FACE_BASES[fromFace];
  const exitVec = getEdgeLocalVec(fromFace, fromDir);
  const toFace = findFaceByNormal(exitVec);
  const toEdge = getDirFromLocalVec(toFace, fromBasis.normal);

  const fromTangent = getEdgeTangentVec(fromFace, fromDir);
  const toTangent = getEdgeTangentVec(toFace, toEdge);
  const alignment = dot3(fromTangent, toTangent);
  const flipped = alignment < 0;
  const toIndex = flipped ? gridSize - 1 - fromIndex : fromIndex;

  return {
    fromFace,
    fromDir,
    fromIndex,
    toFace,
    toEdge,
    toIndex,
    flipped
  };
}

/** Convert (edge, index) to exact grid coordinate (col, row) on the face border */
export function edgeIndexToCoord(
  edge: Dir,
  index: number,
  gridSize: number = KUP_CONFIG.gridSize
): GridCoord {
  switch (edge) {
    case 'UP':
      return { col: index, row: 0 };
    case 'DOWN':
      return { col: index, row: gridSize - 1 };
    case 'LEFT':
      return { col: 0, row: index };
    case 'RIGHT':
      return { col: gridSize - 1, row: index };
  }
}

/** Convert a grid coordinate on the face border to its index along `edge` */
export function coordToEdgeIndex(coord: GridCoord, edge: Dir): number {
  return edge === 'UP' || edge === 'DOWN' ? coord.col : coord.row;
}

/**
 * Compute the exact world-space rotation axis and angle sign (+1/-1 for +90°/-90°)
 * that rotates the cube around the shared edge between `fromFace` (currently facing +Y)
 * and `toFace` so that `toFace` rolls cleanly up to the +Y top position!
 */
export function computeWorldRollAxis(
  ori: CubeOrientation,
  fromFace: FaceId,
  fromDir: Dir
): { axis: IntVec3; sign: 1 | -1 } {
  const localExit = getEdgeLocalVec(fromFace, fromDir);
  const worldExit = applyOrientation(ori, localExit);
  const worldFromNormal = applyOrientation(ori, FACE_BASES[fromFace].normal);
  // Rotate worldExit -> worldFromNormal around axis = worldExit × worldFromNormal
  const axis = cross3(worldExit, worldFromNormal);
  return { axis, sign: 1 };
}

/** Opposite direction on the same face */
export function oppositeDir(dir: Dir): Dir {
  switch (dir) {
    case 'UP':
      return 'DOWN';
    case 'DOWN':
      return 'UP';
    case 'LEFT':
      return 'RIGHT';
    case 'RIGHT':
      return 'LEFT';
  }
}

/** Convert a grid cell (col, row) + surface height `lift` into cube-local 3D coords */
export function cellToLocalPos(
  face: FaceId,
  col: number,
  row: number,
  lift: number = 0,
  gridSize: number = KUP_CONFIG.gridSize,
  halfSize: number = KUP_CONFIG.cubeHalfSize
): [number, number, number] {
  const b = FACE_BASES[face];
  const cellSize = (halfSize * 2) / gridSize;
  const u = -halfSize + (col + 0.5) * cellSize;
  const v = halfSize - (row + 0.5) * cellSize;
  const w = halfSize + lift;
  return [
    b.right[0] * u + b.up[0] * v + b.normal[0] * w,
    b.right[1] * u + b.up[1] * v + b.normal[1] * w,
    b.right[2] * u + b.up[2] * v + b.normal[2] * w
  ];
}

/** Convert edge center (just outside the cell, right on the cube seam) into cube-local 3D coords */
export function edgeSeamLocalPos(
  face: FaceId,
  edge: Dir,
  index: number,
  lift: number = 0,
  gridSize: number = KUP_CONFIG.gridSize,
  halfSize: number = KUP_CONFIG.cubeHalfSize
): [number, number, number] {
  const b = FACE_BASES[face];
  const cellSize = (halfSize * 2) / gridSize;
  const coord = edgeIndexToCoord(edge, index, gridSize);
  let u = -halfSize + (coord.col + 0.5) * cellSize;
  let v = halfSize - (coord.row + 0.5) * cellSize;
  if (edge === 'UP') v = halfSize;
  if (edge === 'DOWN') v = -halfSize;
  if (edge === 'LEFT') u = -halfSize;
  if (edge === 'RIGHT') u = halfSize;
  const w = halfSize + lift;
  return [
    b.right[0] * u + b.up[0] * v + b.normal[0] * w,
    b.right[1] * u + b.up[1] * v + b.normal[1] * w,
    b.right[2] * u + b.up[2] * v + b.normal[2] * w
  ];
}

/** Returns column/row step vector for moving inside a face */
export function dirToDelta(dir: Dir): GridCoord {
  switch (dir) {
    case 'UP':
      return { col: 0, row: -1 };
    case 'DOWN':
      return { col: 0, row: 1 };
    case 'LEFT':
      return { col: -1, row: 0 };
    case 'RIGHT':
      return { col: 1, row: 0 };
  }
}

/** BFS shortest walkable path between two cells on the same face */
export function findWalkPathOnFace(
  rows: readonly string[],
  start: GridCoord,
  goal: GridCoord
): GridCoord[] | null {
  const h = rows.length;
  const w = rows[0].length;
  if (start.col === goal.col && start.row === goal.row) return [start];

  const key = (c: GridCoord) => `${c.col},${c.row}`;
  const queue: GridCoord[] = [start];
  const visited = new Set<string>([key(start)]);
  const parent = new Map<string, GridCoord>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const dir of ALL_DIRS) {
      const d = dirToDelta(dir);
      const next: GridCoord = { col: cur.col + d.col, row: cur.row + d.row };
      if (next.row < 0 || next.row >= h || next.col < 0 || next.col >= w) continue;
      if (rows[next.row][next.col] !== '.') continue;
      const k = key(next);
      if (visited.has(k)) continue;
      visited.add(k);
      parent.set(k, cur);
      if (next.col === goal.col && next.row === goal.row) {
        const path: GridCoord[] = [next];
        let step: GridCoord | undefined = cur;
        while (step) {
          path.push(step);
          if (step.col === start.col && step.row === start.row) break;
          step = parent.get(key(step));
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/** Enumerate all 24 valid discrete orientations via BFS for testing/validation */
export function enumerateAll24Orientations(): CubeOrientation[] {
  const seen = new Set<string>();
  const result: CubeOrientation[] = [];
  const queue: CubeOrientation[] = [IDENTITY_ORIENTATION];
  seen.add(orientationKey(IDENTITY_ORIENTATION));

  const axes: IntVec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    result.push(cur);
    for (const axis of axes) {
      for (const sign of [1, -1] as const) {
        const next = rotateOrientation90(cur, axis, sign);
        const k = orientationKey(next);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push(next);
        }
      }
    }
  }
  return result;
}
