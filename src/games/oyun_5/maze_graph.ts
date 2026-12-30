import {
  ALL_DIRS,
  ALL_FACE_IDS,
  computePortalMapping,
  dirToDelta,
  edgeIndexToCoord
} from './cube_math';
import type {
  Dir,
  EdgeConnection,
  FaceDef,
  FaceId,
  FacePosition,
  MazeCell,
  SealId
} from './types';

export interface GraphEdge {
  toId: string;
  to: FacePosition;
  kind: 'WALK' | 'ROTATE';
  dir: Dir;
}

export interface MazeGraph {
  nodes: Map<string, FacePosition>;
  adjacency: Map<string, GraphEdge[]>;
}

export function nodeId(pos: FacePosition): string {
  return `${pos.faceId}:${pos.row}:${pos.col}`;
}

/**
 * The 12 unique physical shared edges of the cube (each planned exactly ONCE).
 * Order pairs canonically by FaceId so physical adjacency is decoupled from active portals.
 */
export function listPhysicalEdgeSpecs(): { faceA: FaceId; dirA: Dir; faceB: FaceId; dirB: Dir }[] {
  const seen = new Set<string>();
  const specs: { faceA: FaceId; dirA: Dir; faceB: FaceId; dirB: Dir }[] = [];

  for (const faceA of ALL_FACE_IDS) {
    for (const dirA of ALL_DIRS) {
      const m = computePortalMapping(faceA, dirA, 1, 9);
      const pairKey = [
        `${faceA}:${dirA}`,
        `${m.toFace}:${m.toEdge}`
      ].sort().join('<->');
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      specs.push({ faceA, dirA, faceB: m.toFace, dirB: m.toEdge });
    }
  }
  return specs;
}

/** Canonical physical edge key for closing/matching edges regardless of direction order */
export function canonicalEdgeKey(faceA: FaceId, dirA: Dir, faceB: FaceId, dirB: Dir): string {
  return [`${faceA}:${dirA}`, `${faceB}:${dirB}`].sort().join('<->');
}

/** Check whether a face edge coordinate matches an active EdgeConnection */
export function isActivePortalAt(
  edgeConnections: readonly EdgeConnection[],
  faceId: FaceId,
  dir: Dir,
  index: number
): EdgeConnection | null {
  for (const conn of edgeConnections) {
    if (!conn.active) continue;
    if (conn.faceA === faceId && conn.dirA === dir && conn.indexA === index) return conn;
    if (conn.faceB === faceId && conn.dirB === dir && conn.indexB === index) return conn;
  }
  return null;
}

/** Build structured MazeCell[][] tables from face row grids, portals, start & seals */
export function buildMazeCells(
  faces: Record<FaceId, FaceDef>,
  gridSize: number,
  startPosition: FacePosition,
  sealPositions: Record<SealId, FacePosition>,
  edgeConnections: readonly EdgeConnection[]
): Record<FaceId, MazeCell[][]> {
  const sealByPos = new Map<string, SealId>();
  for (const [sid, pos] of Object.entries(sealPositions) as [SealId, FacePosition][]) {
    sealByPos.set(nodeId(pos), sid);
  }

  const exitKeys = new Set<string>();
  for (const conn of edgeConnections) {
    if (!conn.active) continue;
    const ca = edgeIndexToCoord(conn.dirA, conn.indexA, gridSize);
    const cb = edgeIndexToCoord(conn.dirB, conn.indexB, gridSize);
    exitKeys.add(nodeId({ faceId: conn.faceA, row: ca.row, col: ca.col }));
    exitKeys.add(nodeId({ faceId: conn.faceB, row: cb.row, col: cb.col }));
  }

  const result = {} as Record<FaceId, MazeCell[][]>;

  for (const faceId of ALL_FACE_IDS) {
    const face = faces[faceId];
    const grid: MazeCell[][] = [];
    for (let r = 0; r < gridSize; r++) {
      const rowCells: MazeCell[] = [];
      for (let c = 0; c < gridSize; c++) {
        const walkable = face.rows[r]?.[c] === '.';
        const id = nodeId({ faceId, row: r, col: c });
        const isStart =
          startPosition.faceId === faceId && startPosition.row === r && startPosition.col === c;
        const sealId = sealByPos.get(id) ?? null;
        const isSeal = sealId !== null;
        const isExit = walkable && exitKeys.has(id);

        let type: MazeCell['type'] = 'VOID';
        if (walkable) {
          if (isStart) type = 'START';
          else if (isSeal) type = 'SEAL';
          else if (isExit) type = 'EXIT';
          else type = 'PATH';
        }

        rowCells.push({
          faceId,
          row: r,
          col: c,
          type,
          walkable,
          isStart,
          isExit,
          isSeal,
          sealId,
          neighbors: []
        });
      }
      grid.push(rowCells);
    }
    result[faceId] = grid;
  }

  // Populate neighbor node IDs (same-face walkable neighbors + active portal edges)
  const graph = buildMazeGraph(faces, gridSize, edgeConnections);
  for (const faceId of ALL_FACE_IDS) {
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        const cell = result[faceId][r][c];
        const edges = graph.adjacency.get(nodeId({ faceId, row: r, col: c }));
        if (edges) {
          cell.neighbors = edges.map((e) => e.toId);
        }
      }
    }
  }

  return result;
}

/**
 * Build unified 3D cube graph across all 6 faces.
 * - Same-face walkable moves have kind='WALK' (cost: 0 rotations, 1 step).
 * - Active cross-face portal edges have kind='ROTATE' (cost: 1 rotation, 0 steps).
 */
export function buildMazeGraph(
  faces: Record<FaceId, FaceDef>,
  gridSize: number,
  edgeConnections: readonly EdgeConnection[]
): MazeGraph {
  const nodes = new Map<string, FacePosition>();
  const adjacency = new Map<string, GraphEdge[]>();

  const ensureNode = (pos: FacePosition): string => {
    const id = nodeId(pos);
    if (!nodes.has(id)) {
      nodes.set(id, pos);
      adjacency.set(id, []);
    }
    return id;
  };

  // Register all walkable cells & intra-face WALK edges
  for (const faceId of ALL_FACE_IDS) {
    const rows = faces[faceId].rows;
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        if (rows[r]?.[c] !== '.') continue;
        const from: FacePosition = { faceId, row: r, col: c };
        const fromId = ensureNode(from);

        for (const dir of ALL_DIRS) {
          const d = dirToDelta(dir);
          const nr = r + d.row;
          const nc = c + d.col;
          if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
          if (rows[nr]?.[nc] !== '.') continue;
          const to: FacePosition = { faceId, row: nr, col: nc };
          const toId = ensureNode(to);
          adjacency.get(fromId)!.push({ toId, to, kind: 'WALK', dir });
        }
      }
    }
  }

  // Register active bidirectional cross-face ROTATE edges
  for (const conn of edgeConnections) {
    if (!conn.active) continue;
    const coordA = edgeIndexToCoord(conn.dirA, conn.indexA, gridSize);
    const coordB = edgeIndexToCoord(conn.dirB, conn.indexB, gridSize);
    const walkA = faces[conn.faceA].rows[coordA.row]?.[coordA.col] === '.';
    const walkB = faces[conn.faceB].rows[coordB.row]?.[coordB.col] === '.';
    if (!walkA || !walkB) continue;

    const posA: FacePosition = { faceId: conn.faceA, row: coordA.row, col: coordA.col };
    const posB: FacePosition = { faceId: conn.faceB, row: coordB.row, col: coordB.col };
    const idA = ensureNode(posA);
    const idB = ensureNode(posB);

    adjacency.get(idA)!.push({ toId: idB, to: posB, kind: 'ROTATE', dir: conn.dirA });
    adjacency.get(idB)!.push({ toId: idA, to: posA, kind: 'ROTATE', dir: conn.dirB });
  }

  return { nodes, adjacency };
}
