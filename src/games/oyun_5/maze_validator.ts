import {
  ALL_FACE_IDS,
  computePortalMapping,
  dirToDelta,
  edgeIndexToCoord
} from './cube_math';
import { buildMazeGraph, nodeId } from './maze_graph';
import { solveMaze, verifySolutionPath } from './maze_solver';
import type {
  EdgeConnection,
  FaceDef,
  FaceId,
  FacePosition,
  SealId,
  ValidationResult
} from './types';
import { ALL_DIRS } from './cube_math';

export interface ValidateMazeInput {
  seed: number;
  gridSize: number;
  faces: Record<FaceId, FaceDef>;
  startPosition: FacePosition;
  targetPosition: FacePosition;
  sealPositions: Record<SealId, FacePosition>;
  edgeConnections: readonly EdgeConnection[];
  allowedRotations: number;
}

/**
 * Independent maze validation module checking all structural, portal, connectivity,
 * reachability, rotation-budget, and replay constraints.
 */
export function validateMaze(input: ValidateMazeInput): ValidationResult {
  const {
    seed,
    gridSize,
    faces,
    startPosition,
    targetPosition,
    sealPositions,
    edgeConnections,
    allowedRotations
  } = input;

  const errors: string[] = [];

  // 1. All 6 faces present & grid dimensions valid
  const faceCount = ALL_FACE_IDS.filter((id) => Boolean(faces[id])).length;
  if (faceCount !== 6) {
    errors.push(`Expected 6 faces, found ${faceCount}`);
  }

  const inBounds = (p: FacePosition) =>
    p.row >= 0 && p.row < gridSize && p.col >= 0 && p.col < gridSize;
  const isWalk = (p: FacePosition) =>
    Boolean(faces[p.faceId]) && inBounds(p) && faces[p.faceId].rows[p.row]?.[p.col] === '.';

  let walkableCellCount = 0;
  let deadEndCount = 0;

  for (const fid of ALL_FACE_IDS) {
    const face = faces[fid];
    if (!face) continue;
    if (face.rows.length !== gridSize) {
      errors.push(`${fid} row count ${face.rows.length} !== ${gridSize}`);
      continue;
    }
    for (let r = 0; r < gridSize; r++) {
      if (face.rows[r].length !== gridSize) {
        errors.push(`${fid} row ${r} width ${face.rows[r].length} !== ${gridSize}`);
      }
      for (let c = 0; c < gridSize; c++) {
        if (face.rows[r][c] === '.') {
          walkableCellCount++;
          // Intra-face degree for dead-end count (border portals don't count as dead ends)
          let deg = 0;
          for (const d of ALL_DIRS) {
            const delta = dirToDelta(d);
            const nr = r + delta.row;
            const nc = c + delta.col;
            if (nr >= 0 && nr < gridSize && nc >= 0 && nc < gridSize && face.rows[nr][nc] === '.') {
              deg++;
            }
          }
          const onActivePortal = edgeConnections.some((conn) => {
            if (!conn.active) return false;
            const ca = edgeIndexToCoord(conn.dirA, conn.indexA, gridSize);
            const cb = edgeIndexToCoord(conn.dirB, conn.indexB, gridSize);
            return (
              (conn.faceA === fid && ca.row === r && ca.col === c) ||
              (conn.faceB === fid && cb.row === r && cb.col === c)
            );
          });
          if (deg === 1 && !onActivePortal) {
            deadEndCount++;
          }
        }
      }
    }
  }

  // 2. Start & target & seals validity
  if (!isWalk(startPosition)) {
    errors.push(`Start position ${nodeId(startPosition)} is not walkable`);
  }
  if (!isWalk(targetPosition)) {
    errors.push(`Target position ${nodeId(targetPosition)} is not walkable`);
  }
  if (nodeId(startPosition) === nodeId(targetPosition)) {
    errors.push('Start position cannot overlap target position');
  }

  const portalCells = new Set<string>();
  let activeEdgeCount = 0;

  for (const conn of edgeConnections) {
    if (!conn.active) continue;
    activeEdgeCount++;

    // Reject corner portals (index 0 or gridSize - 1)
    if (
      conn.indexA <= 0 ||
      conn.indexA >= gridSize - 1 ||
      conn.indexB <= 0 ||
      conn.indexB >= gridSize - 1
    ) {
      errors.push(`Corner portal not allowed on ${conn.id} (${conn.indexA}/${conn.indexB})`);
    }

    // Verify mathematical bidirectional match with cube_math
    const forward = computePortalMapping(conn.faceA, conn.dirA, conn.indexA, gridSize);
    if (
      forward.toFace !== conn.faceB ||
      forward.toEdge !== conn.dirB ||
      forward.toIndex !== conn.indexB
    ) {
      errors.push(
        `Portal mismatch on ${conn.id}: expected ${forward.toFace}.${forward.toEdge}[${forward.toIndex}], got ${conn.faceB}.${conn.dirB}[${conn.indexB}]`
      );
    }

    const back = computePortalMapping(conn.faceB, conn.dirB, conn.indexB, gridSize);
    if (
      back.toFace !== conn.faceA ||
      back.toEdge !== conn.dirA ||
      back.toIndex !== conn.indexA
    ) {
      errors.push(`Portal reverse mismatch on ${conn.id}`);
    }

    const ca = edgeIndexToCoord(conn.dirA, conn.indexA, gridSize);
    const cb = edgeIndexToCoord(conn.dirB, conn.indexB, gridSize);
    const pA: FacePosition = { faceId: conn.faceA, row: ca.row, col: ca.col };
    const pB: FacePosition = { faceId: conn.faceB, row: cb.row, col: cb.col };
    if (!isWalk(pA) || !isWalk(pB)) {
      errors.push(`Portal ${conn.id} opens into VOID/wall`);
    }
    portalCells.add(nodeId(pA));
    portalCells.add(nodeId(pB));
  }

  // Also ensure NO open border cell lacks a matching active edgeConnection (zero stray void exits!)
  for (const fid of ALL_FACE_IDS) {
    const face = faces[fid];
    if (!face) continue;
    for (const dir of ALL_DIRS) {
      for (let i = 0; i < gridSize; i++) {
        const c = edgeIndexToCoord(dir, i, gridSize);
        if (face.rows[c.row]?.[c.col] !== '.') continue;
        const matched = edgeConnections.some(
          (conn) =>
            conn.active &&
            ((conn.faceA === fid && conn.dirA === dir && conn.indexA === i) ||
              (conn.faceB === fid && conn.dirB === dir && conn.indexB === i))
        );
        if (!matched) {
          errors.push(`Unregistered open border cell at ${fid}.${dir}[${i}]`);
        }
      }
    }
  }

  if (portalCells.has(nodeId(startPosition))) {
    errors.push('Start position cannot sit directly on a portal cell');
  }

  for (const [sid, pos] of Object.entries(sealPositions) as [SealId, FacePosition][]) {
    if (!isWalk(pos)) {
      errors.push(`Seal ${sid} at ${nodeId(pos)} is not walkable`);
    }
    if (portalCells.has(nodeId(pos))) {
      errors.push(`Seal ${sid} at ${nodeId(pos)} overlaps a portal cell`);
    }
    if (nodeId(pos) === nodeId(startPosition)) {
      errors.push(`Seal ${sid} overlaps start position`);
    }
  }

  // 3. Global connectivity BFS (unlimited turns)
  const graph = buildMazeGraph(faces, gridSize, edgeConnections);
  const visited = new Set<string>();
  const reachedFaces = new Set<FaceId>();
  const startKey = nodeId(startPosition);
  if (graph.nodes.has(startKey)) {
    const queue = [startKey];
    visited.add(startKey);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const pos = graph.nodes.get(cur)!;
      reachedFaces.add(pos.faceId);
      for (const edge of graph.adjacency.get(cur) ?? []) {
        if (!visited.has(edge.toId)) {
          visited.add(edge.toId);
          queue.push(edge.toId);
        }
      }
    }
  }

  const connected = visited.size === walkableCellCount && walkableCellCount > 0;
  if (!connected) {
    errors.push(`Disconnected walkable area (${visited.size}/${walkableCellCount} reachable)`);
  }
  const allFacesReachable = reachedFaces.size === 6;
  if (!allFacesReachable) {
    errors.push(`Only ${reachedFaces.size}/6 faces reachable under unlimited turns`);
  }

  // 4. Solve & verify solution path step-by-step against real rules
  const solve = solveMaze(
    faces,
    gridSize,
    edgeConnections,
    startPosition,
    targetPosition,
    allowedRotations
  );
  if (!solve.reachable) {
    errors.push('Target is unreachable even with unlimited rotations');
  } else if (!solve.withinBudget) {
    errors.push(
      `Minimum rotations (${solve.minimumRotations}) exceeds allowed (${allowedRotations})`
    );
  } else {
    const replayErrors = verifySolutionPath(
      faces,
      gridSize,
      edgeConnections,
      startPosition,
      targetPosition,
      solve.solutionPath,
      allowedRotations
    );
    errors.push(...replayErrors);
  }

  return {
    valid: errors.length === 0,
    seed,
    gridSize,
    faceCount,
    walkableCellCount,
    activeEdgeCount,
    minimumRotations: solve.minimumRotations,
    allowedRotations,
    minWalkAtMinRotations: solve.minWalkAtMinRotations,
    minimumWalkingSteps: solve.minimumWalkingSteps,
    budgetUsedRotations: solve.budgetUsedRotations,
    deadEndCount,
    connected,
    allFacesReachable,
    targetReachable: solve.reachable && solve.withinBudget,
    errors
  };
}
