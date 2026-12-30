import {
  ALL_DIRS,
  ALL_FACE_IDS,
  FACE_BASES,
  computePortalMapping,
  edgeIndexToCoord
} from './cube_math';
import type { Dir, FaceDef, FaceId } from './types';

/**
 * 6 handcrafted 9x9 mazes matching references/kup/cube-overview.png & cube-face.png.
 * Every face has bidirectional portals aligned EXACTLY across every shared edge:
 *
 * Shared Edge Portal Pairs (computed from FACE_BASES):
 * - TOP RIGHT  (row=5)  <-> RIGHT UP    (col=3)  [flipped: N-1-5 = 3]   <-- FIRST TRANSITION!
 * - TOP DOWN   (col=4)  <-> FRONT UP    (col=4)  [direct]
 * - TOP LEFT   (row=4)  <-> LEFT UP     (col=4)  [direct]
 * - TOP UP     (col=4)  <-> BACK UP     (col=4)  [flipped: N-1-4 = 4]
 * - FRONT RIGHT(row=4)  <-> RIGHT LEFT  (row=4)  [direct]
 * - FRONT LEFT (row=4)  <-> LEFT RIGHT  (row=4)  [direct]
 * - FRONT DOWN (col=4)  <-> BOTTOM UP   (col=4)  [direct]
 * - RIGHT RIGHT(row=5)  <-> BACK LEFT   (row=5)  [direct]
 * - RIGHT DOWN (col=4)  <-> BOTTOM RIGHT(row=4)  [direct]
 * - BACK RIGHT (row=4)  <-> LEFT LEFT   (row=4)  [direct]
 * - BACK DOWN  (col=4)  <-> BOTTOM DOWN (col=4)  [flipped: N-1-4 = 4]
 * - LEFT DOWN  (col=4)  <-> BOTTOM LEFT (row=4)  [flipped: N-1-4 = 4]
 *
 * Note: RIGHT (leaf) also matches cube-face.png closely:
 *   - Top entry at col=3, row=0
 *   - Leaf seal at col=7, row=2 (with two golden sparkles!)
 *   - Left vertical corridor descending col=1, rows=1..5
 *   - Center dead-end branch col=5, rows=1..3
 *   - Bottom horizontal branch & right edge corridor connected cleanly to portals
 */
export const CUBE_FACES: Record<FaceId, FaceDef> = {
  TOP: {
    id: 'TOP',
    seal: 'star',
    labelTr: 'Yıldız',
    basis: FACE_BASES.TOP,
    sealCoord: { col: 7, row: 2 },
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -35 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 40 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    // TOP.RIGHT[5] -> RIGHT.UP[3] (FIRST TRANSITION!)
    // TOP.UP[4]    -> BACK.UP[4]
    // TOP.DOWN[4]  -> FRONT.UP[4]
    // TOP.LEFT[4]  -> LEFT.UP[4]
    //        012345678
    rows: [
      /* 0 */ '####.####',
      /* 1 */ '#.......#',
      /* 2 */ '#.#.#.#.#',
      /* 3 */ '#.#.#.#.#',
      /* 4 */ '........#',
      /* 5 */ '#.#.#....',
      /* 6 */ '#...#.###',
      /* 7 */ '###...###',
      /* 8 */ '####.####'
    ]
  },

  RIGHT: {
    id: 'RIGHT',
    seal: 'leaf',
    labelTr: 'Yaprak',
    basis: FACE_BASES.RIGHT,
    sealCoord: { col: 7, row: 2 },
    sparkles: true,
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -30 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 35 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    // Closely mirrors references/kup/cube-face.png!
    // Entry from TOP(8,5) lands at col=3, row=0. Leaf seal sits at col=7, row=2.
    // Includes left vertical path, center dead-end branch (col=5, rows=1..3),
    // bottom horizontal corridor & connected right edge exit (row=5, col=8).
    //        012345678
    rows: [
      /* 0 */ '###.#####',
      /* 1 */ '#...#.###',
      /* 2 */ '#.###.#.#',
      /* 3 */ '#.#...#.#',
      /* 4 */ '..#.###.#',
      /* 5 */ '#........',
      /* 6 */ '#######.#',
      /* 7 */ '#.......#',
      /* 8 */ '####.####'
    ]
  },

  FRONT: {
    id: 'FRONT',
    seal: 'drop',
    labelTr: 'Damla',
    basis: FACE_BASES.FRONT,
    sealCoord: { col: 2, row: 2 },
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -35 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 35 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    //        012345678
    rows: [
      /* 0 */ '####.####',
      /* 1 */ '#.#.....#',
      /* 2 */ '#...#.#.#',
      /* 3 */ '###.#.#.#',
      /* 4 */ '.........',
      /* 5 */ '#.#.#.#.#',
      /* 6 */ '#.#.#...#',
      /* 7 */ '#.....###',
      /* 8 */ '####.####'
    ]
  },

  BACK: {
    id: 'BACK',
    seal: 'flame',
    labelTr: 'Alev',
    basis: FACE_BASES.BACK,
    sealCoord: { col: 6, row: 2 },
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -35 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 35 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    // BACK.LEFT[5] -> RIGHT.RIGHT[5]
    // BACK.RIGHT[4] -> LEFT.LEFT[4]
    //        012345678
    rows: [
      /* 0 */ '####.####',
      /* 1 */ '#.......#',
      /* 2 */ '#.#.#...#',
      /* 3 */ '#.#...#.#',
      /* 4 */ '#.###.#..',
      /* 5 */ '........#',
      /* 6 */ '###.#.###',
      /* 7 */ '#.......#',
      /* 8 */ '####.####'
    ]
  },

  LEFT: {
    id: 'LEFT',
    seal: 'crystal',
    labelTr: 'Kristal',
    basis: FACE_BASES.LEFT,
    sealCoord: { col: 4, row: 2 },
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -35 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 35 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    //        012345678
    rows: [
      /* 0 */ '####.####',
      /* 1 */ '#.#...#.#',
      /* 2 */ '#.#...#.#',
      /* 3 */ '#...#...#',
      /* 4 */ '.........',
      /* 5 */ '#.#.#.#.#',
      /* 6 */ '#.#...#.#',
      /* 7 */ '#.....###',
      /* 8 */ '####.####'
    ]
  },

  BOTTOM: {
    id: 'BOTTOM',
    seal: 'moon',
    labelTr: 'Hilal',
    basis: FACE_BASES.BOTTOM,
    sealCoord: { col: 2, row: 6 },
    sprouts: [
      { col: 0, row: 0, scale: 1.0, rotDeg: -35 },
      { col: 8, row: 0, scale: 1.0, rotDeg: 35 },
      { col: 0, row: 8, scale: 1.0, rotDeg: -135 },
      { col: 8, row: 8, scale: 1.0, rotDeg: 135 }
    ],
    //        012345678
    rows: [
      /* 0 */ '####.####',
      /* 1 */ '#.......#',
      /* 2 */ '#.#.#.#.#',
      /* 3 */ '#.#...#.#',
      /* 4 */ '.........',
      /* 5 */ '#.#.#.#.#',
      /* 6 */ '#...#...#',
      /* 7 */ '###...###',
      /* 8 */ '####.####'
    ]
  }
};

export function isWalkable(faceId: FaceId, col: number, row: number): boolean {
  const rows = CUBE_FACES[faceId].rows;
  if (row < 0 || row >= rows.length || col < 0 || col >= rows[0].length) return false;
  return rows[row][col] === '.';
}

/** Find all walkable border cells along a given edge of a face */
export function getEdgePortals(faceId: FaceId, dir: Dir): number[] {
  const n = CUBE_FACES[faceId].rows.length;
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const coord = edgeIndexToCoord(dir, i, n);
    if (isWalkable(faceId, coord.col, coord.row)) {
      indices.push(i);
    }
  }
  return indices;
}

/**
 * Pick the portal index on `faceId`'s `dir` edge that has a matching walkable portal
 * on the adjacent face (preferring nearest to `preferredIndex`).
 */
export function findBestValidPortalIndex(
  faceId: FaceId,
  dir: Dir,
  preferredIndex: number
): number | null {
  const n = CUBE_FACES[faceId].rows.length;
  const candidates = getEdgePortals(faceId, dir);
  let best: number | null = null;
  let bestDist = Infinity;

  for (const idx of candidates) {
    const mapping = computePortalMapping(faceId, dir, idx, n);
    const dest = edgeIndexToCoord(mapping.toEdge, mapping.toIndex, n);
    if (!isWalkable(mapping.toFace, dest.col, dest.row)) continue;
    const dist = Math.abs(idx - preferredIndex);
    if (dist < bestDist) {
      bestDist = dist;
      best = idx;
    }
  }
  return best;
}

/** Check whether ALL 6 faces have bidirectional matching portals on all 4 edges */
export function validateAllFacePortals(): string[] {
  const errors: string[] = [];
  for (const faceId of ALL_FACE_IDS) {
    const face = CUBE_FACES[faceId];
    const n = face.rows.length;
    for (const dir of ALL_DIRS) {
      const portals = getEdgePortals(faceId, dir);
      if (portals.length === 0) {
        errors.push(`${faceId}.${dir} has no walkable portal!`);
        continue;
      }
      for (const idx of portals) {
        const m = computePortalMapping(faceId, dir, idx, n);
        const dest = edgeIndexToCoord(m.toEdge, m.toIndex, n);
        if (!isWalkable(m.toFace, dest.col, dest.row)) {
          errors.push(
            `Mismatch: ${faceId}.${dir}[${idx}] -> ${m.toFace}.${m.toEdge}[${m.toIndex}] is wall!`
          );
        }
      }
    }
    const sc = face.sealCoord;
    if (!isWalkable(faceId, sc.col, sc.row)) {
      errors.push(`${faceId} sealCoord (${sc.col},${sc.row}) is not walkable!`);
    }
  }
  return errors;
}
