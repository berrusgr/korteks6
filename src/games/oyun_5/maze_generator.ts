import {
  ALL_DIRS,
  ALL_FACE_IDS,
  FACE_BASES,
  computePortalMapping,
  dirToDelta,
  edgeIndexToCoord
} from './cube_math';
import { CUBE_FACES } from './levels';
import { DEFAULT_MAZE_PROFILE, GENERATOR_VERSION, type GenerateMazeOptions } from './maze_config';
import {
  buildMazeCells,
  canonicalEdgeKey,
  listPhysicalEdgeSpecs,
  nodeId
} from './maze_graph';
import { SeededRng, computeMazeSignature, deriveAttemptSeed } from './maze_seed';
import { solveMaze } from './maze_solver';
import { validateMaze } from './maze_validator';
import type {
  EdgeConnection,
  FaceDef,
  FaceId,
  FacePosition,
  GridCoord,
  MazeData,
  SealId
} from './types';

const FACE_META: Record<FaceId, { seal: SealId; labelTr: string; sparkles?: boolean }> = {
  TOP: { seal: 'star', labelTr: 'Yıldız' },
  BOTTOM: { seal: 'moon', labelTr: 'Ay' },
  FRONT: { seal: 'drop', labelTr: 'Damla' },
  BACK: { seal: 'flame', labelTr: 'Alev' },
  RIGHT: { seal: 'leaf', labelTr: 'Yaprak', sparkles: true },
  LEFT: { seal: 'crystal', labelTr: 'Kristal' }
};

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function getOddCoords(gridSize: number): number[] {
  const arr: number[] = [];
  for (let i = 1; i <= gridSize - 2; i += 2) {
    arr.push(i);
  }
  return arr;
}

/** True if carving (r,c) would create an ugly 2x2 solid block of cream path tiles */
function wouldCreate2x2Block(grid: boolean[][], r: number, c: number, N: number): boolean {
  const isPath = (rr: number, cc: number) =>
    (rr === r && cc === c) || (rr >= 0 && rr < N && cc >= 0 && cc < N && grid[rr][cc]);
  for (const dr of [-1, 0]) {
    for (const dc of [-1, 0]) {
      const r0 = r + dr;
      const c0 = c + dc;
      if (r0 < 0 || c0 < 0 || r0 + 1 >= N || c0 + 1 >= N) continue;
      if (
        isPath(r0, c0) &&
        isPath(r0, c0 + 1) &&
        isPath(r0 + 1, c0) &&
        isPath(r0 + 1, c0 + 1)
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Carve a single crisp 1-tile-wide face maze via Recursive Backtracker + loops + dead-end shaping */
function carveFaceMaze(
  gridSize: number,
  rng: SeededRng,
  portalCells: GridCoord[],
  protectedCoords: GridCoord[],
  loopProbability: number,
  deadEndDensity: number
): string[] {
  const N = gridSize;
  const grid: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false));
  const odds = getOddCoords(N);

  // 1. Randomized Depth-First Search (Recursive Backtracker) on odd lattice
  const visited = new Set<string>();
  const key = (r: number, c: number) => `${r},${c}`;
  const startR = rng.pick(odds);
  const startC = rng.pick(odds);
  const stack: GridCoord[] = [{ row: startR, col: startC }];
  visited.add(key(startR, startC));
  grid[startR][startC] = true;

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const candidates: { row: number; col: number; midR: number; midC: number }[] = [];

    for (const dir of ALL_DIRS) {
      const d = dirToDelta(dir);
      const nr = cur.row + d.row * 2;
      const nc = cur.col + d.col * 2;
      if (nr < 1 || nr > N - 2 || nc < 1 || nc > N - 2) continue;
      if (visited.has(key(nr, nc))) continue;
      candidates.push({ row: nr, col: nc, midR: cur.row + d.row, midC: cur.col + d.col });
    }

    if (candidates.length === 0) {
      stack.pop();
      continue;
    }

    const next = rng.pick(candidates);
    grid[next.midR][next.midC] = true;
    grid[next.row][next.col] = true;
    visited.add(key(next.row, next.col));
    stack.push({ row: next.row, col: next.col });
  }

  // 2. Open active portal edge gates (odd indices align straight onto lattice!)
  for (const p of portalCells) {
    grid[p.row][p.col] = true;
    // Also guarantee adjacent inward cell is open (in case an even index is ever passed)
    if (p.row === 0 && p.row + 1 < N) grid[p.row + 1][p.col] = true;
    if (p.row === N - 1 && p.row - 1 >= 0) grid[p.row - 1][p.col] = true;
    if (p.col === 0 && p.col + 1 < N) grid[p.row][p.col + 1] = true;
    if (p.col === N - 1 && p.col - 1 >= 0) grid[p.row][p.col - 1] = true;
  }

  // Ensure protected cells (start/seal) are open
  for (const pc of protectedCoords) {
    grid[pc.row][pc.col] = true;
  }

  // 3. Controlled loop openings (alternative routes without 2x2 stone blobs)
  const loopWalls: GridCoord[] = [];
  for (const r of odds) {
    for (const c of odds) {
      if (c + 2 <= N - 2 && !grid[r][c + 1]) {
        loopWalls.push({ row: r, col: c + 1 });
      }
      if (r + 2 <= N - 2 && !grid[r + 1][c]) {
        loopWalls.push({ row: r + 1, col: c });
      }
    }
  }
  rng.shuffle(loopWalls);
  const openTarget = Math.round(loopWalls.length * Math.max(0, Math.min(1, loopProbability)));
  let opened = 0;
  for (const w of loopWalls) {
    if (opened >= openTarget) break;
    if (!wouldCreate2x2Block(grid, w.row, w.col, N)) {
      grid[w.row][w.col] = true;
      opened++;
    }
  }

  // 4. Controlled dead-end pruning (preserve all portals, start & seals!)
  const keepSet = new Set<string>();
  for (const p of portalCells) keepSet.add(key(p.row, p.col));
  for (const pc of protectedCoords) keepSet.add(key(pc.row, pc.col));

  const pruneFraction = Math.max(0, Math.min(1, 1 - deadEndDensity));
  if (pruneFraction > 0) {
    const getDeg = (r: number, c: number) => {
      let deg = 0;
      for (const d of ALL_DIRS) {
        const delta = dirToDelta(d);
        const nr = r + delta.row;
        const nc = c + delta.col;
        if (nr >= 0 && nr < N && nc >= 0 && nc < N && grid[nr][nc]) deg++;
      }
      return deg;
    };

    const leaves: GridCoord[] = [];
    for (let r = 1; r < N - 1; r++) {
      for (let c = 1; c < N - 1; c++) {
        if (grid[r][c] && !keepSet.has(key(r, c)) && getDeg(r, c) === 1) {
          leaves.push({ row: r, col: c });
        }
      }
    }
    rng.shuffle(leaves);
    const toPrune = Math.floor(leaves.length * pruneFraction);
    for (let i = 0; i < toPrune; i++) {
      let cur: GridCoord | null = leaves[i];
      // Trim up to 2 tiles along this leaf spur safely
      for (let s = 0; s < 2 && cur; s++) {
        if (keepSet.has(key(cur.row, cur.col))) break;
        if (!grid[cur.row][cur.col] || getDeg(cur.row, cur.col) !== 1) break;
        let nextNeighbor: GridCoord | null = null;
        for (const d of ALL_DIRS) {
          const delta = dirToDelta(d);
          const nr: number = cur.row + delta.row;
          const nc: number = cur.col + delta.col;
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && grid[nr][nc]) {
            nextNeighbor = { row: nr, col: nc };
            break;
          }
        }
        grid[cur.row][cur.col] = false;
        cur = nextNeighbor;
      }
    }
  }

  return grid.map((row) => row.map((v) => (v ? '.' : '#')).join(''));
}

/** Build the verified static Faz 1/2 fallback MazeData (used if maxAttempts exhausted) */
export function createStaticFallbackMaze(
  seed = 0,
  allowedRotations = DEFAULT_MAZE_PROFILE.allowedRotations,
  attempts = 0,
  generationTimeMs = 0
): MazeData {
  const gridSize = 9;
  const startPosition: FacePosition = { faceId: 'TOP', row: 4, col: 4 };
  const targetPosition: FacePosition = {
    faceId: 'RIGHT',
    row: CUBE_FACES.RIGHT.sealCoord.row,
    col: CUBE_FACES.RIGHT.sealCoord.col
  };
  const sealPositions = {} as Record<SealId, FacePosition>;
  for (const fid of ALL_FACE_IDS) {
    const f = CUBE_FACES[fid];
    sealPositions[f.seal] = { faceId: fid, row: f.sealCoord.row, col: f.sealCoord.col };
  }

  const edgeConnections: EdgeConnection[] = listPhysicalEdgeSpecs().map((spec) => {
    // Pick matching border walkable cell on the static faces
    let idxA = 4;
    for (let i = 1; i < gridSize - 1; i++) {
      const ca = edgeIndexToCoord(spec.dirA, i, gridSize);
      if (CUBE_FACES[spec.faceA].rows[ca.row][ca.col] === '.') {
        idxA = i;
        break;
      }
    }
    const m = computePortalMapping(spec.faceA, spec.dirA, idxA, gridSize);
    return {
      id: canonicalEdgeKey(spec.faceA, spec.dirA, m.toFace, m.toEdge),
      faceA: spec.faceA,
      dirA: spec.dirA,
      indexA: idxA,
      faceB: m.toFace,
      dirB: m.toEdge,
      indexB: m.toIndex,
      flipped: m.flipped,
      active: true
    };
  });

  const cells = buildMazeCells(CUBE_FACES, gridSize, startPosition, sealPositions, edgeConnections);
  const solve = solveMaze(
    CUBE_FACES,
    gridSize,
    edgeConnections,
    startPosition,
    targetPosition,
    allowedRotations
  );
  const validationResult = validateMaze({
    seed,
    gridSize,
    faces: CUBE_FACES,
    startPosition,
    targetPosition,
    sealPositions,
    edgeConnections,
    allowedRotations
  });

  const allRows: string[] = [];
  for (const fid of ALL_FACE_IDS) allRows.push(...CUBE_FACES[fid].rows);
  return {
    seed,
    generatorVersion: GENERATOR_VERSION,
    gridSize,
    faces: CUBE_FACES,
    cells,
    startPosition,
    targetPosition,
    sealPositions,
    edgeConnections,
    allowedRotations,
    minimumRotations: solve.minimumRotations,
    minWalkAtMinRotations: solve.minWalkAtMinRotations,
    minimumWalkingSteps: solve.minimumWalkingSteps,
    budgetUsedRotations: solve.budgetUsedRotations,
    solutionPath: solve.solutionPath,
    validationResult,
    attempts,
    usedFallback: true,
    generationTimeMs,
    signature: computeMazeSignature(allRows)
  };
}

function attemptSingleGeneration(
  baseSeed: number,
  attemptIdx: number,
  opts: Required<
    Pick<
      GenerateMazeOptions,
      | 'gridSize'
      | 'allowedRotations'
      | 'activeEdgeCount'
      | 'loopProbability'
      | 'deadEndDensity'
      | 'startFace'
      | 'targetFace'
      | 'requireDirectFirstMissionEdge'
    >
  > & {
    closedEdges: readonly string[];
    requireMinRotations?: number;
  }
): MazeData {
  const N = opts.gridSize;
  const rng = new SeededRng(deriveAttemptSeed(baseSeed, attemptIdx));
  const odds = getOddCoords(N);

  const closedSet = new Set<string>();
  for (const raw of opts.closedEdges) {
    const parts = raw.split('<->');
    if (parts.length === 2) {
      closedSet.add(parts.sort().join('<->'));
    } else if (raw.includes(':')) {
      const [fa, da] = raw.split(':') as [FaceId, (typeof ALL_DIRS)[number]];
      const m = computePortalMapping(fa, da, odds[0], N);
      closedSet.add(canonicalEdgeKey(fa, da, m.toFace, m.toEdge));
    }
  }

  // 1. Plan all 12 physical edges ONCE (strictly non-corner odd indices!)
  const physicalSpecs = listPhysicalEdgeSpecs();
  const firstMissionKey = canonicalEdgeKey('TOP', 'RIGHT', 'RIGHT', 'UP');

  // Decide which edges are active (respecting closedEdges & activeEdgeCount & first mission rule)
  const candidateKeys = physicalSpecs.map((spec) =>
    canonicalEdgeKey(spec.faceA, spec.dirA, spec.faceB, spec.dirB)
  );
  const activeKeySet = new Set<string>();

  // For multi-seal missions like zor-4 where start is TOP and star is first target,
  // start position is guaranteed NOT to overlap any seal (enforced below).
  // For closed-edge puzzles (orta-3, zor-1), pick primary active edges safely to stay connected!
  if (opts.requireDirectFirstMissionEdge && !closedSet.has(firstMissionKey)) {
    activeKeySet.add(firstMissionKey);
  }
  const remaining = candidateKeys.filter((k) => !closedSet.has(k) && !activeKeySet.has(k));
  rng.shuffle(remaining);
  for (const k of remaining) {
    if (activeKeySet.size >= opts.activeEdgeCount) break;
    activeKeySet.add(k);
  }

  const edgeConnections: EdgeConnection[] = physicalSpecs.map((spec) => {
    const key = canonicalEdgeKey(spec.faceA, spec.dirA, spec.faceB, spec.dirB);
    let idxA = rng.pick(odds);

    // For TOP.RIGHT <-> RIGHT.UP first mission, keep entry nicely in upper-left-center of Yaprak!
    if (key === firstMissionKey && N >= 7) {
      const targetUpperOpts = odds.filter((v) => v <= Math.floor(N / 2));
      const desiredToIdx = targetUpperOpts.length > 0 ? rng.pick(targetUpperOpts) : odds[0];
      const probe = computePortalMapping('RIGHT', 'UP', desiredToIdx, N);
      idxA = spec.faceA === 'TOP' ? probe.toIndex : desiredToIdx;
    }

    const m = computePortalMapping(spec.faceA, spec.dirA, idxA, N);
    return {
      id: key,
      faceA: spec.faceA,
      dirA: spec.dirA,
      indexA: idxA,
      faceB: m.toFace,
      dirB: m.toEdge,
      indexB: m.toIndex,
      flipped: m.flipped,
      active: activeKeySet.has(key)
    };
  });

  // Gather per-face active portal cells
  const facePortals = {} as Record<FaceId, GridCoord[]>;
  for (const fid of ALL_FACE_IDS) facePortals[fid] = [];
  for (const conn of edgeConnections) {
    if (!conn.active) continue;
    facePortals[conn.faceA].push(edgeIndexToCoord(conn.dirA, conn.indexA, N));
    facePortals[conn.faceB].push(edgeIndexToCoord(conn.dirB, conn.indexB, N));
  }

  // 2. Pick Start & Seal positions strictly on odd interior cells (never on portals or overlapping!)
  const interiorOdds = odds.length >= 3 ? odds : [1];
  const centerIdx = interiorOdds[Math.floor(interiorOdds.length / 2)];
  const startColCandidates = interiorOdds.filter((c) => Math.abs(c - centerIdx) <= 2);
  const startRowCandidates = interiorOdds.filter((r) => Math.abs(r - centerIdx) <= 2);
  const startPosition: FacePosition = {
    faceId: opts.startFace,
    row: rng.pick(startRowCandidates),
    col: rng.pick(startColCandidates)
  };

  const sealPositions = {} as Record<SealId, FacePosition>;
  const faces = {} as Record<FaceId, FaceDef>;

  for (const fid of ALL_FACE_IDS) {
    const meta = FACE_META[fid];
    let sealRow = rng.pick(odds);
    let sealCol = rng.pick(odds);

    // First mission: Star near top-right on TOP, Leaf in top-right quadrant on RIGHT!
    if (fid === 'TOP') {
      const rightCols = odds.filter((c) => c >= N - 4);
      const topRows = odds.filter((r) => r <= Math.floor(N / 2));
      const pool: GridCoord[] = [];
      for (const r of topRows) {
        for (const c of rightCols) {
          if (r === startPosition.row && c === startPosition.col) continue;
          pool.push({ row: r, col: c });
        }
      }
      if (pool.length > 0) {
        const picked = rng.pick(pool);
        sealRow = picked.row;
        sealCol = picked.col;
      }
    } else if (fid === 'RIGHT') {
      const rightCols = odds.filter((c) => c >= N - 3);
      const topRows = odds.filter((r) => r <= 3);
      const pool: GridCoord[] = [];
      for (const r of topRows) {
        for (const c of rightCols) {
          pool.push({ row: r, col: c });
        }
      }
      if (pool.length > 0) {
        const picked = rng.pick(pool);
        sealRow = picked.row;
        sealCol = picked.col;
      }
    } else {
      // Pick any interior odd cell not colliding with start
      const pool: GridCoord[] = [];
      for (const r of odds) {
        for (const c of odds) {
          if (fid === startPosition.faceId && r === startPosition.row && c === startPosition.col) continue;
          pool.push({ row: r, col: c });
        }
      }
      if (pool.length > 0) {
        const picked = rng.pick(pool);
        sealRow = picked.row;
        sealCol = picked.col;
      }
    }

    const sealPos: FacePosition = { faceId: fid, row: sealRow, col: sealCol };
    sealPositions[meta.seal] = sealPos;

    const protectedCoords: GridCoord[] = [{ row: sealRow, col: sealCol }];
    if (fid === startPosition.faceId) {
      protectedCoords.push({ row: startPosition.row, col: startPosition.col });
    }

    // 3-5. Carve face corridors, portals, loops & dead-end shaping
    const rows = carveFaceMaze(
      N,
      rng,
      facePortals[fid],
      protectedCoords,
      opts.loopProbability,
      opts.deadEndDensity
    );

    faces[fid] = {
      id: fid,
      seal: meta.seal,
      labelTr: meta.labelTr,
      basis: FACE_BASES[fid],
      rows,
      sealCoord: { col: sealCol, row: sealRow },
      sparkles: meta.sparkles,
      sprouts: [
        { col: 0, row: 0, scale: 1, rotDeg: -35 },
        { col: N - 1, row: 0, scale: 1, rotDeg: 35 },
        { col: 0, row: N - 1, scale: 1, rotDeg: -135 },
        { col: N - 1, row: N - 1, scale: 1, rotDeg: 135 }
      ]
    };
  }

  const targetSeal = FACE_META[opts.targetFace].seal;
  const targetPosition = sealPositions[targetSeal];

  const cells = buildMazeCells(faces, N, startPosition, sealPositions, edgeConnections);
  const solve = solveMaze(
    faces,
    N,
    edgeConnections,
    startPosition,
    targetPosition,
    opts.allowedRotations
  );
  const validationResult = validateMaze({
    seed: baseSeed,
    gridSize: N,
    faces,
    startPosition,
    targetPosition,
    sealPositions,
    edgeConnections,
    allowedRotations: opts.allowedRotations
  });

  // Optional exact minimum-rotation constraint (e.g. multi-face test puzzles)
  if (
    opts.requireMinRotations !== undefined &&
    validationResult.minimumRotations < opts.requireMinRotations
  ) {
    validationResult.valid = false;
    validationResult.errors.push(
      `minRotations (${validationResult.minimumRotations}) < required (${opts.requireMinRotations})`
    );
  }

  const allRows: string[] = [];
  for (const fid of ALL_FACE_IDS) allRows.push(...faces[fid].rows);
  return {
    seed: baseSeed,
    generatorVersion: GENERATOR_VERSION,
    gridSize: N,
    faces,
    cells,
    startPosition,
    targetPosition,
    sealPositions,
    edgeConnections,
    allowedRotations: opts.allowedRotations,
    minimumRotations: solve.minimumRotations,
    minWalkAtMinRotations: solve.minWalkAtMinRotations,
    minimumWalkingSteps: solve.minimumWalkingSteps,
    budgetUsedRotations: solve.budgetUsedRotations,
    solutionPath: solve.solutionPath,
    validationResult,
    attempts: attemptIdx + 1,
    usedFallback: false,
    generationTimeMs: 0,
    signature: computeMazeSignature(allRows)
  };
}

/**
 * Main deterministic cube maze generator.
 * Retries up to `maxAttempts` (default 20). Falls back safely to the verified static Faz 1/2 maze
 * if no valid maze is produced within the retry budget.
 */
export function generateMaze(options: GenerateMazeOptions = {}): MazeData {
  const t0 = nowMs();
  const seed = options.seed ?? 10482;
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAZE_PROFILE.maxAttempts;

  const resolved = {
    gridSize: options.gridSize ?? DEFAULT_MAZE_PROFILE.gridSize,
    allowedRotations: options.allowedRotations ?? DEFAULT_MAZE_PROFILE.allowedRotations,
    activeEdgeCount: options.activeEdgeCount ?? DEFAULT_MAZE_PROFILE.activeEdgeCount,
    loopProbability: options.loopProbability ?? DEFAULT_MAZE_PROFILE.loopProbability,
    deadEndDensity: options.deadEndDensity ?? DEFAULT_MAZE_PROFILE.deadEndDensity,
    startFace: options.startFace ?? DEFAULT_MAZE_PROFILE.startFace,
    targetFace: options.targetFace ?? DEFAULT_MAZE_PROFILE.targetFace,
    requireDirectFirstMissionEdge:
      options.requireDirectFirstMissionEdge ?? DEFAULT_MAZE_PROFILE.requireDirectFirstMissionEdge,
    closedEdges: options.closedEdges ?? [],
    requireMinRotations: options.requireMinRotations
  };

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = attemptSingleGeneration(seed, attempt, resolved);
    if (candidate.validationResult.valid) {
      candidate.generationTimeMs = Number((nowMs() - t0).toFixed(2));
      return candidate;
    }
  }

  return createStaticFallbackMaze(
    seed,
    resolved.allowedRotations,
    maxAttempts,
    Number((nowMs() - t0).toFixed(2))
  );
}

/** Helper to check if a generated maze matches a single face cell coordinate */
export function getNodeIdString(pos: FacePosition): string {
  return nodeId(pos);
}
